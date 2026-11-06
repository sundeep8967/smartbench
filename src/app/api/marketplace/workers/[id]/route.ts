import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { getStateAbbreviation } from "@/lib/utils/format-location";

export const dynamic = 'force-dynamic';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> } // Note: using 'id' to match folder name
) {
    const { id: workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Verify requesting user has a valid company
    const requesterMember = await getTenantContext(supabase, user.id);

    if (!requesterMember) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Pull availability record directly (active preferred, fallback to any)
    let { data: availability, error } = await (adminSupabase as any)
        .from('worker_availability')
        .select(`
            id,
            company_id,
            start_date,
            end_date,
            minimum_shift_length_hours,
            is_active,
            available_dates,
            blocked_dates,
            companies (
                id,
                name,
                break_policy_type,
                break_duration_minutes,
                break_required_after_hours,
                lunch_policy_type,
                lunch_duration_minutes,
                lunch_required_after_hours,
                break_policy_details,
                is_shadow_banned
            )
        `)
        .eq('worker_id', workerId)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

    if (!availability) {
        const { data: anyAvailability } = await (adminSupabase as any)
            .from('worker_availability')
            .select(`
                id,
                company_id,
                start_date,
                end_date,
                minimum_shift_length_hours,
                is_active,
                available_dates,
                blocked_dates,
                companies (
                    id,
                    name,
                    break_policy_type,
                    break_duration_minutes,
                    break_required_after_hours,
                    lunch_policy_type,
                    lunch_duration_minutes,
                    lunch_required_after_hours,
                    break_policy_details,
                    is_shadow_banned
                )
            `)
            .eq('worker_id', workerId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        availability = anyAvailability;
    }

    let lenderCompanyId = availability?.company_id;

    if (!lenderCompanyId) {
        // Fallback to worker's company membership
        const { data: membership } = await adminSupabase
            .from('company_members')
            .select('company_id, companies(id, name, break_policy_type, break_duration_minutes, break_required_after_hours, lunch_policy_type, lunch_duration_minutes, lunch_required_after_hours, break_policy_details, is_shadow_banned)')
            .eq('user_id', workerId)
            .limit(1)
            .maybeSingle();

        if (membership) {
            lenderCompanyId = membership.company_id;
            availability = {
                id: workerId,
                company_id: membership.company_id,
                start_date: null,
                end_date: null,
                minimum_shift_length_hours: 4,
                is_active: false,
                companies: membership.companies,
            } as any;
        }
    }

    if (error) {
        console.error("Error fetching worker availability:", error);
    }

    // If still no company or worker, return 404
    if (!availability || !lenderCompanyId || (availability.companies as any)?.is_shadow_banned) {
        return NextResponse.json({ error: "Worker not found or unavailable." }, { status: 404 });
    }

    // Get the worker's user profile (masked) and verification status
    const { data: workerUser } = await adminSupabase
        .from('users')
        .select('full_name, user_state, is_banned')
        .eq('id', workerId)
        .maybeSingle();

    if (!workerUser || workerUser.is_banned) {
        return NextResponse.json({ error: "Worker not found or unavailable." }, { status: 404 });
    }

    const approvedStates = ['Profile_Complete', 'Listed'];
    if (!approvedStates.includes(workerUser.user_state)) {
        return NextResponse.json({ error: "This worker is not currently listed or available on the marketplace." }, { status: 404 });
    }

    const nameParts = (workerUser?.full_name || "Worker").split(" ");
    const displayName = nameParts[0] + (nameParts[1] ? ` ${nameParts[1][0]}.` : "");

    // Get worker profile for base details
    const { data: profile } = await adminSupabase
        .from('worker_profiles')
        .select('*')
        .eq('user_id', workerId)
        .maybeSingle();

    // Get their listed hourly rate for this lending company
    const { data: rate } = await adminSupabase
        .from('worker_rates')
        .select('hourly_rate, overtime_rate')
        .eq('worker_id', workerId)
        .eq('company_id', lenderCompanyId)
        .maybeSingle();

    const hourlyRateNum = Number(rate?.hourly_rate);
    if (!rate || isNaN(hourlyRateNum) || hourlyRateNum <= 0) {
        return NextResponse.json({ error: "This worker does not have an active lending rate and is unavailable for booking." }, { status: 404 });
    }

    // Roles & Specialties
    const { data: workerRoles } = await adminSupabase
        .from('worker_roles')
        .select(`
            id,
            role_type,
            years_of_experience,
            average_rating,
            review_count,
            trade_id,
            role_id,
            trades!inner(id, name),
            roles!inner(id, name)
        `)
        .eq('worker_id', workerId)
        .order('role_type');

    let roleSpecialties: any[] = [];
    const roleIds = (workerRoles || []).map(r => r.id);
    if (roleIds.length > 0) {
        const { data: specs } = await adminSupabase
            .from('worker_role_specialties')
            .select(`
                worker_role_id,
                specialty_id,
                specialties!inner(id, name)
            `)
            .in('worker_role_id', roleIds);
        roleSpecialties = specs || [];
    }

    const rolesWithSpecialties = (workerRoles || []).map((role: any) => ({
        id: role.id,
        trade_id: role.trade_id,
        trade_name: role.trades?.name || "",
        role_id: role.role_id,
        role_name: role.roles?.name || "",
        role_type: role.role_type,
        years_of_experience: role.years_of_experience || 0,
        average_rating: role.average_rating,
        specialties: roleSpecialties
            .filter(s => s.worker_role_id === role.id)
            .map(s => (s as any).specialties)
    }));

    const primaryRole = rolesWithSpecialties.find(r => r.role_type?.toLowerCase() === 'primary') || null;
    const secondaryRoles = rolesWithSpecialties.filter(r => r.role_type?.toLowerCase() === 'secondary');

    // Certifications
    const { data: certifications } = await adminSupabase
        .from('worker_certifications')
        .select(`
            id,
            custom_name,
            expiration_date,
            document_url,
            credential_type,
            cert_number,
            issuing_org,
            system_certification_id,
            system_certifications(id, name)
        `)
        .eq('worker_id', workerId)
        .order('created_at');

    const normalizedCerts = (certifications || []).map((c: any) => ({
        id: c.id,
        name: c.system_certifications?.name || c.custom_name || 'Unnamed',
        is_system: !!c.system_certification_id,
        credential_type: c.credential_type || 'training_cert',
        cert_number: c.cert_number || null,
        issuing_org: c.issuing_org || null,
        expiration_date: c.expiration_date,
        document_url: c.document_url,
    }));

    // Compliance & Company Metrics
    // Calculate fulfillment score (based on company metrics - simplified here since we just want the UI to run)
    const { data: companyMetrics } = await (adminSupabase as any)
        .from('company_metrics')
        .select('*')
        .eq('company_id', lenderCompanyId)
        .maybeSingle();

    // Setup Insurance Policies
    const { data: policies } = await adminSupabase
        .from('insurance_policies')
        .select('*')
        .eq('company_id', lenderCompanyId)
        .eq('is_active', true);

    const lenderInsurances = policies?.map((p: any) => ({
        type: p.insurance_type,
        // is_self_certified_by_lender is the correct column name in DB
        self_insured: p.is_self_certified_by_lender ?? false,
        expiration_date: p.expiration_date,
        document_url: p.document_url,
        name: p.insurance_type
    })) || [];

    // Reviews (just aggregate rating)
    const { data: reviewStats } = await (adminSupabase as any)
        .from('worker_reviews')
        .select('aggregate_rating')
        .eq('worker_id', workerId);

    let dbOverall = null;
    let reviewCount = 0;
    if (reviewStats && reviewStats.length > 0) {
        const sum = reviewStats.reduce((acc: number, row: any) => acc + Number(row.aggregate_rating), 0);
        dbOverall = sum / reviewStats.length;
        reviewCount = reviewStats.length;
    }

    // Fetch pre-booked conflict dates for this worker (only Pending, Confirmed, Active bookings)
    // Cancelled bookings and expired Pending bookings are strictly excluded so dates are released immediately
    const { data: workerBookings } = await (adminSupabase as any)
        .from('bookings')
        .select('start_date, end_date, status, sla_deadline_at')
        .eq('worker_id', workerId)
        .in('status', ['Pending', 'Confirmed', 'Active', 'pending', 'confirmed', 'active']);

    const nowIso = new Date().toISOString();
    const conflictDates: string[] = [];
    for (const b of (workerBookings || [])) {
        if (!b.start_date) continue;
        const isPending = b.status?.toLowerCase() === 'pending';
        if (isPending && b.sla_deadline_at && b.sla_deadline_at < nowIso) {
            continue;
        }

        const startStr = String(b.start_date).slice(0, 10);
        const endStr = String(b.end_date || b.start_date).slice(0, 10);

        const s = String(b.start_date).trim();
        const e = String(b.end_date || b.start_date).trim();
        const sNorm = /[+-]\d{2}$/.test(s) ? s + ":00" : s;
        const eNorm = /[+-]\d{2}$/.test(e) ? e + ":00" : e;
        const sDt = new Date(sNorm);
        const eDt = new Date(eNorm);
        const isSingleDayHeuristic = !isNaN(sDt.getTime()) && !isNaN(eDt.getTime()) && Math.abs(eDt.getTime() - sDt.getTime()) <= 30 * 60 * 60 * 1000;

        if (startStr === endStr || isSingleDayHeuristic) {
            conflictDates.push(startStr);
            continue;
        }

        const cur = new Date(startStr + "T00:00:00.000Z");
        const end = new Date(endStr + "T00:00:00.000Z");
        while (cur <= end) {
            conflictDates.push(cur.toISOString().slice(0, 10));
            cur.setUTCDate(cur.getUTCDate() + 1);
        }
    }

    // Compose final output matching WorkerData format required by the UI
    const workerData = {
        id: availability.id, // using availability record id as main list id
        user_id: workerId,
        display_name: displayName,
        full_name: workerUser?.full_name || displayName,
        photo_url: profile?.photo_url || null,
        home_zip_code: profile?.home_zip_code || null,
        lender_city: profile?.home_city || null,
        lender_state: getStateAbbreviation(profile?.home_state) || null,
        primary_role: primaryRole || null,
        secondary_roles: secondaryRoles,
        certifications: normalizedCerts,
        trade: profile?.trade || null,
        skills: Array.isArray(profile?.skills) && profile.skills.length ? profile.skills : [],
        tools_equipment: profile?.tools_equipment || null,
        languages: profile?.languages || null,
        hourly_rate: rate?.hourly_rate ?? 0,
        shifts_worked: profile?.shifts_worked || 0,
        on_time_pct: profile?.on_time_rating || null,
        overall_rating: profile?.overall_rating || (dbOverall ? dbOverall.toFixed(1) : null),
        review_count: reviewCount || 0,
        long_term_eligible: profile?.long_term_eligible !== undefined ? profile.long_term_eligible : false,
        minimum_shift_length_hours: availability.minimum_shift_length_hours,
        start_date: availability.start_date,
        end_date: availability.end_date,
        available_dates: availability?.available_dates || [],
        blocked_dates: availability?.blocked_dates || [],
        conflict_dates: Array.from(new Set(conflictDates)),
        distance: null,
        lender_company_id: lenderCompanyId,
        company_name: (availability.companies as any)?.name || null,
        lender_break_policy: (availability.companies as any)?.break_policy_type || null,
        lender_break_duration_minutes: (availability.companies as any)?.break_duration_minutes || null,
        lender_break_required_after_hours: (availability.companies as any)?.break_required_after_hours || null,
        lender_lunch_policy: (availability.companies as any)?.lunch_policy_type || null,
        lender_lunch_duration_minutes: (availability.companies as any)?.lunch_duration_minutes || null,
        lender_lunch_required_after_hours: (availability.companies as any)?.lunch_required_after_hours || null,
        lender_break_policy_details: (availability.companies as any)?.break_policy_details || null,
        lender_insurances: lenderInsurances,
        fulfillment_score: companyMetrics ? Number(companyMetrics.shifts_completed) / (Number(companyMetrics.shifts_completed) + Number(companyMetrics.shifts_cancelled)) * 100 : null,
        reliable_partner: companyMetrics ? (Number(companyMetrics.shifts_completed) / (Number(companyMetrics.shifts_completed) + Number(companyMetrics.shifts_cancelled)) * 100) > 95 : false,
        earliest_start_time: profile?.earliest_start_time || null,
        latest_end_time: profile?.latest_end_time || null,
        overtime_available: Boolean(rate?.overtime_rate),
        travel_radius_miles: profile?.travel_radius_miles || profile?.max_travel_distance_miles || 50,
        lat: profile?.lat ? Number(profile.lat) : null,
        lng: profile?.lng ? Number(profile.lng) : null,
        same_day_opt_in: Boolean((profile as any)?.same_day_opt_in),
        reliability_score: (profile as any)?.reliability_score != null ? Number((profile as any).reliability_score) : 100,
        avg_response_time_minutes: (profile as any)?.avg_response_time_minutes != null ? Number((profile as any).avg_response_time_minutes) : null,
    };

    return NextResponse.json(
        { worker: workerData },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
}
