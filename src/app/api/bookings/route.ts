import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const supabaseAdmin = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Borrower Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Check user role
    const isWorker = member.roles?.some((r: string) => r.toLowerCase() === 'worker');

    let query = supabaseAdmin
        .from('bookings')
        .select(`
            *,
            project:projects(*),
            worker:users!bookings_worker_id_fkey(full_name, email),
            primary_site_contact:users!bookings_primary_site_contact_id_fkey(id, full_name, email, mobile_number),
            borrower_company:companies!bookings_borrower_company_id_fkey(id, name, logo_url, address, city, state, zip_code, break_policy_type, break_duration_minutes, lunch_policy_type, lunch_duration_minutes),
            lender_company:companies!bookings_lender_company_id_fkey(id, name, logo_url, address, city, state, zip_code, break_policy_type, break_duration_minutes, lunch_policy_type, lunch_duration_minutes, break_policy_details, long_term_recall_notice_days, trial_policy)
        `);

    if (isWorker) {
        query = query.eq('worker_id', user.id);
    } else {
        query = query.or(`borrower_company_id.eq.${member.company_id},lender_company_id.eq.${member.company_id}`);
    }

    const { data: bookings, error } = await query.order('created_at', { ascending: false });

    if (error) {
        console.error("Error fetching bookings:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Auto-cancel any Pending bookings whose SLA deadline has expired
    try {
        const { sweepExpiredSlaBookings } = await import('@/lib/services/sla-auto-cancel');
        const sweepResults = await sweepExpiredSlaBookings(supabaseAdmin);
        if (sweepResults.length > 0) {
            const cancelledSet = new Set(sweepResults.filter(r => r.cancelled).map(r => r.bookingId));
            for (const b of (bookings || [])) {
                if (cancelledSet.has(b.id)) {
                    b.status = 'Cancelled';
                    (b as any).sla_timed_out = true;
                    (b as any).cancellation_reason = 'SLA Response Window Expired';
                }
            }
        }
    } catch (slaSweepErr) {
        console.error("Error sweeping expired SLA bookings:", slaSweepErr);
    }

    // Auto-settle any uncontested claims whose 4-hour contest window has expired (§10.1 & §14)
    const nowIso = new Date().toISOString();
    if (bookings && bookings.length > 0) {
        const expiredContests = bookings.filter((b: any) =>
            b.disruption_status === 'Pending_Contest' &&
            b.contest_deadline_at &&
            b.contest_deadline_at <= nowIso
        );

        if (expiredContests.length > 0) {
            const { autoSettleExpiredBooking } = await import('@/lib/services/contest-auto-settle');
            for (const expired of expiredContests) {
                await autoSettleExpiredBooking(supabaseAdmin, expired);
                // Mutate the local booking object in place so the response returns the updated state immediately
                (expired as any).disruption_status = 'Settled';
                (expired as any).contest_deadline_at = null;
            }
        }
    }

    // Fetch worker acceptance logs and lender approval logs for these bookings
    const bookingIds = (bookings || []).map(b => b.id);
    const workerSignedBookingIds = new Set<string>();
    const lenderApprovedBookingIds = new Set<string>();

    if (bookingIds.length > 0) {
        const { data: allAgreements } = await (supabaseAdmin
            .from('user_agreements') as any)
            .select('booking_id, agreement_type, signer_role')
            .in('booking_id', bookingIds);

        (allAgreements || []).forEach((a: any) => {
            if (!a.booking_id) return;
            const role = String(a.signer_role || '');
            const type = String(a.agreement_type || '');

            if (
                role === 'WORKER' ||
                role === 'LENDER_ADMIN_DUAL_CAPACITY' ||
                type.toLowerCase().includes('worker_acceptance')
            ) {
                workerSignedBookingIds.add(a.booking_id);
            }

            if (
                role === 'LENDER_ADMIN' ||
                role === 'LENDER_ADMIN_COI' ||
                role === 'LENDER_ADMIN_DUAL_CAPACITY' ||
                type.toLowerCase().includes('lender_approval')
            ) {
                lenderApprovedBookingIds.add(a.booking_id);
            }
        });
    }

    const decoratedBookings = bookings?.map(b => {
        const isWorkerDispatched = b.worker_id === user.id;
        const bAny = b as any;
        const isDualCapacityCoiVerified = Boolean(
            bAny.coi_verified_at &&
            bAny.coi_verified_by_user_id &&
            bAny.coi_verified_by_user_id === b.worker_id
        );
        const workerSigned = workerSignedBookingIds.has(b.id) || isDualCapacityCoiVerified;
        const companySigned = Boolean(bAny.coi_verified_at || lenderApprovedBookingIds.has(b.id));

        // Determine granular acceptance display status
        let displayStatus = b.status;
        const rawStatusLower = (b.status || '').toLowerCase();
        if (['pending', 'confirmed'].includes(rawStatusLower)) {
            if (companySigned && workerSigned) {
                displayStatus = 'Confirmed';
            } else if (companySigned && !workerSigned) {
                displayStatus = 'Company Approved';
            } else if (workerSigned && !companySigned) {
                displayStatus = 'Employee Approved';
            } else {
                displayStatus = 'Pending';
            }
        }

        if (isWorker) {
            const { labor_burden_rate, markup_rate, service_fee_amount, total_amount, ...cleanBooking } = b as any;
            return {
                ...cleanBooking,
                is_lender: false,
                is_worker: true,
                worker_signed: workerSigned,
                company_signed: companySigned,
                display_status: displayStatus,
            };
        }
        return {
            ...b,
            is_lender: b.lender_company_id === member.company_id,
            is_worker: isWorkerDispatched,
            worker_signed: workerSigned,
            company_signed: companySigned,
            display_status: displayStatus,
        };
    }) || [];

    return NextResponse.json(decoratedBookings);
}
