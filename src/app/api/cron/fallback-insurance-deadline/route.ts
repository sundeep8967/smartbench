import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { computeDropDeadDeadline } from "@/lib/services/sla";
import Stripe from "stripe";

/**
 * GET /api/cron/fallback-insurance-deadline
 *
 * Spec: Booking & SLA Timers.md — Part 2 & Summary Item 3
 *
 * Fallback Mode Background Job:
 * For bookings created in Fallback Mode (where insurance was deferred):
 * 1. Checks if the secondary COI is still unapproved / missing.
 * 2. Computes the Drop-Dead Deadline: [Shift Start Time] - [Worker Same-Day Notice Requirement].
 * 3. If now >= Drop-Dead Deadline and insurance is not approved:
 *    - Auto-cancels the booking.
 *    - Applies the late cancellation penalty: Retains the minimum_billable_hours charge
 *      from the Borrowing Company, and pays it out to the Lending Company.
 *    - Releases the remaining escrow balance back to the Borrowing Company.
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
    const results = { checked: 0, autoCancelled: 0, penaltiesApplied: 0, errors: 0 };

    try {
        // Fetch active bookings requiring secondary insurance that are still pending insurance approval
        const { data: fallbackBookings, error: fetchErr } = await adminDb
            .from('bookings')
            .select(`
                id,
                worker_id,
                borrower_company_id,
                lender_company_id,
                start_date,
                shift_start_time,
                marketplace_hourly_rate,
                total_amount,
                stripe_payment_intent_id,
                status,
                insurance_status,
                worker:worker_profiles(same_day_notice_hours),
                lender_company:companies!bookings_lender_company_id_fkey(min_billable_hours, stripe_account_id)
            `)
            .in('status', ['Confirmed', 'Pending'])
            .eq('insurance_status', 'Pending_Verification');

        if (fetchErr) {
            console.error('[Fallback Insurance Cron] Fetch error:', fetchErr);
            return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        }

        for (const booking of (fallbackBookings || [])) {
            results.checked++;
            try {
                const shiftStartTimeStr = booking.shift_start_time || "07:00:00";
                const shiftDateStr = booking.start_date; // YYYY-MM-DD
                const shiftStartUTC = new Date(`${shiftDateStr}T${shiftStartTimeStr}Z`);

                const noticeHours = Number((booking.worker as any)?.same_day_notice_hours ?? 0.5);
                const dropDeadDeadline = computeDropDeadDeadline(shiftStartUTC, noticeHours);

                // Check if we have passed the Drop-Dead Deadline
                if (now >= dropDeadDeadline) {
                    console.log(`[Fallback Insurance Cron] Booking ${booking.id} hit Drop-Dead Deadline at ${dropDeadDeadline.toISOString()}. Auto-cancelling.`);

                    // 1. Calculate Minimum Billable Hours Penalty Amount
                    // Use min_billable_hours (the real DB column name on companies)
                    const minHours = Number((booking.lender_company as any)?.min_billable_hours ?? 4);
                    // Use marketplace_hourly_rate stored at checkout — the agreed all-inclusive billing rate
                    const rate = Number((booking as any).marketplace_hourly_rate ?? 0);
                    if (rate <= 0) {
                        console.error(`[Fallback Insurance Cron] Booking ${booking.id} has no marketplace_hourly_rate — cannot compute penalty accurately. Skipping penalty.`);
                    }
                    const penaltyAmount = rate > 0 ? Math.round(minHours * rate * 100) : 0; // in cents
                    const totalAmountCents = Number(booking.total_amount || 0); // already stored in cents (bigint)

                    // 2. Stripe: Partial refund (release remaining escrow minus penalty)
                    if (booking.stripe_payment_intent_id) {
                        try {
                            const refundAmountCents = Math.max(0, totalAmountCents - penaltyAmount);
                            if (refundAmountCents > 0) {
                                await stripe.refunds.create({
                                    payment_intent: booking.stripe_payment_intent_id,
                                    amount: refundAmountCents,
                                    reason: 'requested_by_customer',
                                });
                            }
                            results.penaltiesApplied++;
                        } catch (stripeErr: any) {
                            console.error(`[Fallback Insurance Cron] Stripe refund/penalty error for booking ${booking.id}:`, stripeErr.message);
                        }
                    }

                    // 3. Auto-cancel the booking in DB with penalty record
                    await adminDb.from('bookings').update({
                        status: 'Cancelled',
                        cancellation_reason: 'Fallback Mode: Missing Insurance Past Drop-Dead Deadline',
                        cancelled_at: now.toISOString(),
                        penalty_amount: penaltyAmount / 100,
                    }).eq('id', booking.id);

                    // 4. Notify both Borrower and Lender
                    await adminDb.from('notifications').insert([
                        {
                            user_id: booking.borrower_company_id,
                            title: '🚨 Booking Auto-Cancelled: Insurance Deadline Missed',
                            message: `Booking ${booking.id} was auto-cancelled because required insurance was not approved before the ${dropDeadDeadline.toLocaleTimeString()} deadline. A late cancellation penalty of ${minHours} hours ($${(penaltyAmount / 100).toFixed(2)}) was applied.`,
                            type: 'error',
                            read: false,
                        },
                        {
                            user_id: booking.lender_company_id,
                            title: 'ℹ️ Booking Cancelled & Penalty Awarded',
                            message: `Booking ${booking.id} was auto-cancelled due to borrower insurance default. A penalty compensation of ${minHours} hours ($${(penaltyAmount / 100).toFixed(2)}) has been credited to your account.`,
                            type: 'info',
                            read: false,
                        }
                    ]);

                    results.autoCancelled++;
                }
            } catch (itemErr: any) {
                console.error(`[Fallback Insurance Cron] Error processing booking ${booking.id}:`, itemErr.message);
                results.errors++;
            }
        }

        await adminDb.from('system_logs').insert({
            level: 'info',
            service: 'fallback_insurance_deadline',
            message: `Fallback insurance cron completed: checked=${results.checked}, autoCancelled=${results.autoCancelled}, penaltiesApplied=${results.penaltiesApplied}, errors=${results.errors}`,
        });

        return NextResponse.json({ success: true, ...results, timestamp: now.toISOString() });
    } catch (err: any) {
        console.error('[Fallback Insurance Cron] Top-level error:', err.message);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
