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

    // Fetch worker acceptance logs for these bookings to know which are worker-signed
    const bookingIds = (bookings || []).map(b => b.id);
    const workerSignedBookingIds = new Set<string>();

    if (bookingIds.length > 0) {
        const { data: workerAgreements } = await (supabaseAdmin
            .from('user_agreements') as any)
            .select('booking_id, agreement_type, signer_role')
            .in('booking_id', bookingIds)
            .or('signer_role.eq.WORKER,signer_role.eq.LENDER_ADMIN_DUAL_CAPACITY,agreement_type.ilike.%Worker_Acceptance%');

        (workerAgreements || []).forEach((a: any) => {
            if (a.booking_id) workerSignedBookingIds.add(a.booking_id);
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

        if (isWorker) {
            const { labor_burden_rate, markup_rate, service_fee_amount, total_amount, ...cleanBooking } = b as any;
            return {
                ...cleanBooking,
                is_lender: false,
                is_worker: true,
                worker_signed: workerSigned,
            };
        }
        return {
            ...b,
            is_lender: b.lender_company_id === member.company_id,
            is_worker: isWorkerDispatched,
            worker_signed: workerSigned,
        };
    }) || [];

    return NextResponse.json(decoratedBookings);
}
