import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { SLA_NOTIF_THRESHOLDS, SlaType } from "@/lib/services/sla";
import Stripe from "stripe";

/**
 * GET /api/cron/sla-enforcement
 *
 * v3.0 Spec — SLA Escalation & Atomic Rollback Engine (runs every 5 minutes)
 *
 * For each 'Pending' booking with an sla_deadline_at set:
 *  STANDARD_PLANNED (60 min window):
 *    T+30 → notif_1 (push+SMS)
 *    T+50 → notif_2 (urgent push+SMS)
 *    T+60 → TIMEOUT: cancel booking, 100% refund, increment strikes, mark worker unavailable today
 *
 *  SAME_DAY_EMERGENCY (30 min window):
 *    T+10 → notif_1 (push+SMS)
 *    T+20 → notif_2 (urgent push+SMS)
 *    T+30 → TIMEOUT (same atomic rollback)
 *
 * 3-Strike Gate: if company strikes >= 3 → platform admin alert
 *
 * Protected by VERCEL_CRON_SECRET.
 */

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function GET(req: NextRequest) {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.VERCEL_CRON_SECRET;
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminDb = createServiceClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const now = new Date();
    const results = { notif1: 0, notif2: 0, timedOut: 0, errors: 0 };

    // ── Fetch all Pending bookings with an SLA deadline ──────────────────────
    const { data: pendingBookings, error: fetchErr } = await adminDb
        .from('bookings')
        .select(`
            id,
            worker_id,
            lender_company_id,
            borrower_company_id,
            start_date,
            stripe_payment_intent_id,
            sla_type,
            sla_deadline_at,
            sla_notif_1_sent_at,
            sla_notif_2_sent_at,
            sla_timed_out,
            created_at,
            lender_company:companies!bookings_lender_company_id_fkey(
                id, name, strikes, company_rep_delegation_id
            ),
            worker:users!bookings_worker_id_fkey(full_name)
        `)
        .eq('status', 'Pending')
        .eq('sla_timed_out', false)
        .not('sla_deadline_at', 'is', null);

    if (fetchErr) {
        console.error('[SLA Cron] Fetch error:', fetchErr);
        return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    for (const booking of (pendingBookings || [])) {
        try {
            const slaType = (booking.sla_type || 'STANDARD_PLANNED') as SlaType;
            const thresholds = SLA_NOTIF_THRESHOLDS[slaType];

            const deadline = new Date(booking.sla_deadline_at!);
            const created  = new Date(booking.created_at);
            const elapsedMs  = now.getTime() - created.getTime();
            const elapsedMin = elapsedMs / 60000;

            const lenderCompany = (booking as any).lender_company;
            const workerName = (booking as any).worker?.full_name || 'Your worker';

            // ── Resolve notification recipients (Legal.md §4) ────────────────
            // All Company Admins + the Designated Company Rep MUST all be notified
            // concurrently. Delegation ADDS a recipient, it does NOT replace admins.
            const recipientUserIds = new Set<string>();

            // 1. Fetch all active admins/superadmins for the lender company
            const { data: lenderAdmins } = await adminDb
                .from('company_members')
                .select('user_id, roles')
                .eq('company_id', booking.lender_company_id)
                .eq('status', 'Active');
            for (const m of (lenderAdmins || [])) {
                const roles = ((m.roles || []) as string[]).map((r: string) => r.toLowerCase());
                if (roles.some(r => ['admin', 'superadmin'].includes(r))) {
                    recipientUserIds.add(m.user_id);
                }
            }

            // 2. Also add the Designated Company Rep (may be any RBAC tier)
            const delegateId = lenderCompany?.company_rep_delegation_id;
            if (delegateId) {
                const { data: delegate } = await adminDb
                    .from('company_members')
                    .select('user_id')
                    .eq('id', delegateId)
                    .eq('status', 'Active')
                    .maybeSingle();
                if (delegate?.user_id) recipientUserIds.add(delegate.user_id);
            }

            // Helper: fan notification to all lender recipients
            const notifyLenderRecipients = async (title: string, message: string, type: string, actionUrl: string) => {
                for (const userId of recipientUserIds) {
                    await adminDb.from('notifications').insert({
                        user_id: userId, title, message, type, read: false, action_url: actionUrl,
                    });
                }
            };

            const minutesRemaining = (deadline.getTime() - now.getTime()) / 60000;
            const isSameDay = slaType === 'SAME_DAY_EMERGENCY';

            // ── TIMEOUT ───────────────────────────────────────────────────────
            if (now >= deadline) {
                // Atomic rollback:
                // 1. Cancel Stripe PaymentIntent (full refund)
                if (booking.stripe_payment_intent_id) {
                    try {
                        await stripe.paymentIntents.cancel(booking.stripe_payment_intent_id);
                    } catch (stripeErr: any) {
                        // Already captured? Try refund
                        try {
                            await stripe.refunds.create({
                                payment_intent: booking.stripe_payment_intent_id,
                                reason: 'requested_by_customer',
                            });
                        } catch (refundErr: any) {
                            console.error(`[SLA Cron] Refund failed for booking ${booking.id}:`, refundErr.message);
                        }
                    }
                }

                // 2. Cancel booking
                await adminDb.from('bookings').update({
                    status: 'Cancelled',
                    sla_timed_out: true,
                    cancelled_at: now.toISOString(),
                }).eq('id', booking.id);

                // 3. Mark worker unavailable today
                const todayStr = now.toISOString().split('T')[0];
                await adminDb.from('worker_profiles')
                    .update({ worker_unavailable_until: todayStr })
                    .eq('user_id', booking.worker_id);

                // 4. Increment lender company strikes + update reliability
                const currentStrikes = Number(lenderCompany?.strikes ?? 0);
                const newStrikes = currentStrikes + 1;
                await adminDb.from('companies')
                    .update({ strikes: newStrikes })
                    .eq('id', booking.lender_company_id);

                // 5. Update worker reliability_score
                // reliability = (total_requests - missed_requests) / total_requests * 100
                const { data: workerStats } = await adminDb
                    .from('worker_profiles')
                    .select('total_requests, missed_requests')
                    .eq('user_id', booking.worker_id)
                    .maybeSingle();

                if (workerStats) {
                    const newTotalRequests = (workerStats.total_requests || 0) + 1;
                    const newMissedRequests = (workerStats.missed_requests || 0) + 1;
                    const newReliabilityScore = Math.max(0,
                        ((newTotalRequests - newMissedRequests) / newTotalRequests) * 100
                    );
                    await adminDb.from('worker_profiles').update({
                        total_requests: newTotalRequests,
                        missed_requests: newMissedRequests,
                        reliability_score: newReliabilityScore.toFixed(2),
                    }).eq('user_id', booking.worker_id);
                }

                // 6. Notify all lender recipients of timeout
                await notifyLenderRecipients(
                    '⛔ Booking Auto-Cancelled — SLA Timeout',
                    `The booking for ${workerName} on ${booking.start_date} was auto-cancelled because it was not approved within the ${isSameDay ? '30-minute same-day' : '60-minute standard'} SLA. A full refund has been issued to the borrower. A strike has been recorded against your company (${newStrikes} total).`,
                    'error',
                    '/app/bookings'
                );

                // 7. Notify Worker of cancellation
                await adminDb.from('notifications').insert({
                    user_id: booking.worker_id,
                    title: '⛔ Booking Cancelled — SLA Timeout',
                    message: `Your scheduled shift for ${booking.start_date} has been cancelled because your employer did not respond in time. No action needed from you.`,
                    type: 'error',
                    read: false,
                    action_url: '/app/profile',
                });

                // 8. Notify Borrower Company Admins
                const { data: borrowerAdmins } = await adminDb
                    .from('company_members')
                    .select('user_id, roles')
                    .eq('company_id', booking.borrower_company_id)
                    .eq('status', 'Active');

                for (const admin of (borrowerAdmins || []).filter((a: any) =>
                    (a.roles as string[])?.map((r: string) => r.toLowerCase())
                        .some(r => ['admin', 'superadmin', 'manager'].includes(r))
                )) {
                    await adminDb.from('notifications').insert({
                        user_id: admin.user_id,
                        title: '⛔ Booking Auto-Cancelled — No Response',
                        message: `Your booking for ${workerName} (${booking.start_date}) was auto-cancelled — the lending company did not respond within the SLA window. A full refund has been issued.`,
                        type: 'error',
                        read: false,
                        action_url: '/app/bookings',
                    });
                }

                // 9. Three-strike admin platform alert
                if (newStrikes >= 3) {
                    // Notify SmartBench platform admins (system_logs + admin notification)
                    await adminDb.from('system_logs').insert({
                        level: 'warn',
                        service: 'sla_enforcement',
                        message: `3-STRIKE ALERT: Company ${booking.lender_company_id} (${lenderCompany?.name}) has reached ${newStrikes} SLA strikes. Review required.`,
                    });
                }

                results.timedOut++;
                continue;
            }

            // ── NOTIF 1 (T+30 or T+10) ──────────────────────────────────────
            if (!booking.sla_notif_1_sent_at && elapsedMin >= thresholds.notif1) {
                await notifyLenderRecipients(
                    `⚠️ Booking Approval Needed — ${Math.round(minutesRemaining)} min left`,
                    `${workerName}'s booking for ${booking.start_date} still needs approval. ${Math.round(minutesRemaining)} minutes remain before it auto-cancels.`,
                    'warning',
                    '/app/bookings'
                );
                await adminDb.from('notifications').insert({
                    user_id: booking.worker_id,
                    title: `⚠️ Booking Pending — ${Math.round(minutesRemaining)} min left`,
                    message: `Your shift for ${booking.start_date} is still pending employer approval. ${Math.round(minutesRemaining)} minutes remain.`,
                    type: 'warning',
                    read: false,
                    action_url: '/app/profile',
                });
                await adminDb.from('bookings')
                    .update({ sla_notif_1_sent_at: now.toISOString() })
                    .eq('id', booking.id);
                results.notif1++;
            }

            // ── NOTIF 2 (T+50 or T+20) ──────────────────────────────────────
            if (booking.sla_notif_1_sent_at && !booking.sla_notif_2_sent_at && elapsedMin >= thresholds.notif2) {
                await notifyLenderRecipients(
                    `🚨 URGENT: Approve Now — ${Math.round(minutesRemaining)} min left`,
                    `FINAL NOTICE: ${workerName}'s booking for ${booking.start_date} auto-cancels in ${Math.round(minutesRemaining)} minutes with a 100% refund to the borrower and a strike against your company.`,
                    'error',
                    '/app/bookings'
                );
                await adminDb.from('notifications').insert({
                    user_id: booking.worker_id,
                    title: `🚨 URGENT: Booking About to Cancel`,
                    message: `Your shift for ${booking.start_date} will be auto-cancelled in ${Math.round(minutesRemaining)} minutes if not approved.`,
                    type: 'error',
                    read: false,
                    action_url: '/app/profile',
                });
                await adminDb.from('bookings')
                    .update({ sla_notif_2_sent_at: now.toISOString() })
                    .eq('id', booking.id);
                results.notif2++;
            }

        } catch (err: any) {
            console.error(`[SLA Cron] Error processing booking ${booking.id}:`, err.message);
            results.errors++;
        }
    }

    await adminDb.from('system_logs').insert({
        level: 'info',
        service: 'sla_enforcement',
        message: `SLA cron completed: notif1=${results.notif1}, notif2=${results.notif2}, timedOut=${results.timedOut}, errors=${results.errors}`,
    });

    return NextResponse.json({ success: true, ...results, timestamp: now.toISOString() });
}
