import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import Stripe from "stripe";
import { computeArtMinutes, SlaConfig } from "@/lib/services/sla";
import { getStatutoryRider } from "@/lib/services/agreements";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

/**
 * POST /api/bookings/verify-coi
 *
 * v3.0 Spec §6.2 — COI (Certificate of Insurance) Verification
 *
 * Called when the lender's Owner, Manager, or Designated Representative completes the 4-field
 * insurance checklist and clicks "Verify & Accept Dispatch".
 *
 * Actions performed:
 * 1. Validates caller is authorized (lender admin/manager or delegated worker)
 * 2. Marks booking coi_verified_at + coi_verified_by_user_id
 * 3. Sets booking status → Confirmed
 * 4. Captures the Stripe PaymentIntent (releases escrow)
 * 5. Updates worker avg_response_time_minutes + total_requests
 * 6. Notifies borrower company admins
 */
export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { bookingId, coiChecks } = await request.json();
    if (!bookingId) return NextResponse.json({ error: "bookingId required" }, { status: 400 });

    // Support 3-policy check (cgl, workersComp, autoLiability) or legacy 4-check (policyActive, glLimits, workersComp, blanketAee)
    const is3PolicyCheck = coiChecks?.cgl && coiChecks?.workersComp && coiChecks?.autoLiability;
    const isLegacy4Check = coiChecks?.policyActive && coiChecks?.glLimits && coiChecks?.workersComp && coiChecks?.blanketAee;

    if (!is3PolicyCheck && !isLegacy4Check) {
        return NextResponse.json({
            error: "All required insurance checks (CGL, Workers' Comp, Auto Liability) must be verified before proceeding."
        }, { status: 400 });
    }

    const adminSupabase = await createAdminClient();

    // Fetch booking with lender company settings and project state
    const { data: booking, error: bookingErr } = await adminSupabase
        .from('bookings')
        .select(`
            *,
            lender_company:companies!bookings_lender_company_id_fkey(
                id, name, company_rep_delegation_id,
                timezone, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end
            ),
            projects(state)
        `)
        .eq('id', bookingId)
        .single();

    if (bookingErr || !booking) {
        return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }
    if (booking.status?.toLowerCase() === 'confirmed') {
        // Idempotency guard: already confirmed — do not re-capture Stripe or re-write status
        return NextResponse.json({ error: "Booking is already confirmed" }, { status: 409 });
    }
    if (booking.status?.toLowerCase() !== 'pending') {
        return NextResponse.json({ error: "Booking is no longer pending" }, { status: 400 });
    }
    if ((booking as any).sla_timed_out) {
        return NextResponse.json({ error: "SLA has expired — this booking was auto-cancelled" }, { status: 400 });
    }

    const lenderCompany = (booking as any).lender_company;

    // ── Authorization check ─────────────────────────────────────────────────
    // Allowed: lender admin/manager/superadmin, designated representative
    const { data: callerMembership } = await adminSupabase
        .from('company_members')
        .select('id, roles, user_id')
        .eq('user_id', user.id)
        .eq('company_id', booking.lender_company_id)
        .eq('status', 'Active')
        .maybeSingle();

    const callerRoles = ((callerMembership?.roles as string[]) || []).map(r => r.toLowerCase());
    const isLenderAdmin = callerRoles.some(r => ['admin', 'superadmin', 'manager'].includes(r));
    const isRepDelegate = Boolean(
        callerMembership?.id && callerMembership.id === lenderCompany?.company_rep_delegation_id
    );

    if (!isLenderAdmin && !isRepDelegate) {
        return NextResponse.json({
            error: "Forbidden: Only the lending company's admin/manager or designated representative can verify insurance"
        }, { status: 403 });
    }

    const now = new Date();
    const isWorkerDispatched = booking.worker_id === user.id;

    // Check if worker has already accepted dispatch
    const { data: workerAgreements } = await adminSupabase
        .from('user_agreements')
        .select('id, signer_role, agreement_type')
        .eq('booking_id', bookingId);

    const hasWorkerSigned = isWorkerDispatched || (workerAgreements || []).some(
        (a: any) => a.signer_role === 'WORKER' || a.signer_role === 'LENDER_ADMIN_DUAL_CAPACITY' || String(a.agreement_type || '').toLowerCase().includes('worker_acceptance')
    );

    // ── Capture Stripe PaymentIntent ONLY if BOTH Lender and Worker have accepted ──
    if (hasWorkerSigned && booking.stripe_payment_intent_id) {
        try {
            await stripe.paymentIntents.capture(booking.stripe_payment_intent_id);
        } catch (stripeErr: any) {
            // Already captured (e.g. race condition) is fine
            if (!stripeErr.message?.includes('already captured')) {
                return NextResponse.json({ error: `Payment capture failed: ${stripeErr.message}` }, { status: 400 });
            }
        }
    }

    // ── Update booking: mark coi_verified_at; status only becomes Confirmed if worker has also accepted ──
    const targetStatus = hasWorkerSigned ? 'Confirmed' : 'Pending';

    const { error: updateErr } = await adminSupabase
        .from('bookings')
        .update({
            status: targetStatus,
            insurance_status: 'Verified',
            coi_verified_at: now.toISOString(),
            coi_verified_by_user_id: user.id,
            updated_at: now.toISOString(),
        })
        .eq('id', bookingId);

    if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 });

    // --- Legal.md §1 Matrix: Row 9 (Lending Company Approval & COI Verification) ---
    const ipAddress = request.headers.get("x-forwarded-for") || (request as any).ip || "unknown";
    const userAgent = request.headers.get("user-agent") || "unknown";
    const projState = (booking as any).projects?.state;
    const statutory = getStatutoryRider(projState);
    const swoPrefix = statutory.stateCode === 'MN' ? 'SWO_MN_Danek' : statutory.stateCode === 'WI' ? 'SWO_WI_Seaman' : 'SWO';

    await adminSupabase.from('user_agreements').insert({
        user_id: user.id,
        agreement_type: `${swoPrefix}_Lender_Approval_Booking_${bookingId}`,
        ip_address: ipAddress,
        user_agent: userAgent,
        booking_id: bookingId,
        company_id: (booking as any).lender_company_id,
        signer_role: isWorkerDispatched ? 'LENDER_ADMIN_DUAL_CAPACITY' : 'LENDER_ADMIN_COI',
        signature_hash: Buffer.from(`${user.id}:${bookingId}:COI:${Date.now()}`).toString('base64'),
        document_version: swoPrefix,
    });

    // Dual Capacity: If the lender approver is also the dispatched worker,
    // record Row 10 (Worker Dispatch Acceptance) and Row 3 Reaffirmation if applicable
    if (isWorkerDispatched) {
        await adminSupabase.from('user_agreements').insert({
            user_id: user.id,
            agreement_type: `${swoPrefix}_Worker_Acceptance_Booking_${bookingId}`,
            ip_address: ipAddress,
            user_agent: userAgent,
            booking_id: bookingId,
            company_id: (booking as any).lender_company_id,
            signer_role: 'WORKER',
            signature_hash: Buffer.from(`${user.id}:${bookingId}:WORKER:${Date.now()}`).toString('base64'),
            document_version: swoPrefix,
        });

        // Row 3: Special Employer Reaffirmation (if first dispatch to this borrower)
        const { data: priorBookings } = await (adminSupabase
            .from('bookings') as any)
            .select('id')
            .eq('worker_id', user.id)
            .eq('borrower_company_id', booking.borrower_company_id)
            .in('status', ['Confirmed', 'Active', 'Completed'])
            .neq('id', bookingId)
            .limit(1);

        if (!priorBookings || priorBookings.length === 0) {
            await adminSupabase.from('user_agreements').insert({
                user_id: user.id,
                agreement_type: `WToU_Special_Employer_Reaffirmation_Borrower_${booking.borrower_company_id}`,
                ip_address: ipAddress,
                user_agent: userAgent,
                booking_id: bookingId,
                company_id: (booking as any).lender_company_id,
                signer_role: 'WORKER_REAFFIRMATION',
                signature_hash: Buffer.from(`${user.id}:${bookingId}:REAFFIRMATION:${Date.now()}`).toString('base64'),
            });
        }
    }

    // ── Update worker avg_response_time + total_requests (Spec §4.1 — quiet-hours-aware) ─────────────
    try {
        const createdAt = new Date(booking.created_at ?? Date.now());
        const lc = (booking as any).lender_company;
        const slaConfig: SlaConfig = {
            businessHoursStart: lc?.business_hours_start?.slice(0,5) ?? '05:00',
            businessHoursEnd:   lc?.business_hours_end?.slice(0,5)   ?? '16:00',
            quietHoursStart:    lc?.quiet_hours_start?.slice(0,5)    ?? '20:00',
            quietHoursEnd:      lc?.quiet_hours_end?.slice(0,5)      ?? '05:00',
            timezone:           lc?.timezone ?? 'America/Chicago',
        };
        const responseMinutes = computeArtMinutes(slaConfig, createdAt, now);

        const { data: workerStats } = await (adminSupabase as any)
            .from('worker_profiles')
            .select('total_requests, avg_response_time_minutes')
            .eq('user_id', booking.worker_id)
            .maybeSingle();

        if (workerStats) {
            const ws = workerStats as any;
            const oldTotal = ws.total_requests || 0;
            const oldAvg = ws.avg_response_time_minutes;
            const newTotal = oldTotal + 1;
            // Rolling average
            const newAvg = oldAvg != null
                ? ((oldAvg * oldTotal) + responseMinutes) / newTotal
                : responseMinutes;

            // @ts-ignore: new columns not yet in generated types
            await (adminSupabase.from('worker_profiles') as any).update({
                total_requests: newTotal,
                avg_response_time_minutes: newAvg.toFixed(1),
            }).eq('user_id', booking.worker_id);
        }
    } catch (statsErr) {
        console.error('Failed to update worker stats:', statsErr);
    }

    // ── Notify Borrower Company Admins ──────────────────────────────────────
    try {
        const { data: borrowerAdmins } = await adminSupabase
            .from('company_members')
            .select('user_id, roles')
            .eq('company_id', booking.borrower_company_id)
            .eq('status', 'Active');

        for (const admin of (borrowerAdmins || []).filter((a: any) =>
            (a.roles as string[])?.map((r: string) => r.toLowerCase())
                .some(r => ['admin', 'superadmin', 'manager'].includes(r))
        )) {
            await adminSupabase.from('notifications').insert({
                user_id: admin.user_id,
                title: hasWorkerSigned ? '✅ Booking Confirmed & Approved' : '📋 Lender Approved — Awaiting Worker Acceptance',
                message: hasWorkerSigned 
                    ? `${lenderCompany?.name || 'The lending company'} and worker have fully approved your booking. Dispatched for ${booking.start_date}.`
                    : `${lenderCompany?.name || 'The lending company'} has verified insurance and approved your booking request. Awaiting dispatched worker acceptance.`,
                type: 'info',
                read: false,
                action_url: '/app/bookings',
            });
        }

        // Also notify the worker
        if (isWorkerDispatched) {
            await adminSupabase.from('notifications').insert({
                user_id: booking.worker_id,
                title: '✅ Your Shift is Confirmed!',
                message: `Your shift for ${booking.start_date} has been approved and confirmed. See you there!`,
                type: 'success',
                read: false,
                action_url: '/app/bookings',
            });
        } else {
            await adminSupabase.from('notifications').insert({
                user_id: booking.worker_id,
                title: '📋 Shift Dispatch Assignment',
                message: `Your company confirmed a shift for ${booking.start_date}. Please review and accept your dispatch assignment.`,
                type: 'info',
                read: false,
                action_url: '/app/bookings',
            });
        }
    } catch (notifErr) {
        console.error('Failed to send confirmation notifications:', notifErr);
    }

    return NextResponse.json({ success: true, bookingId });
}
