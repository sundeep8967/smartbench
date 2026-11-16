import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ workerId: string }> }
) {
    const { workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Get the requesting user's company
    const requesterMember = await getTenantContext(supabase, user.id);

    if (!requesterMember) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Get the target employee's membership at the same company
    const { data: member, error } = await supabase
        .from('company_members')
        .select(`
            id,
            user_id,
            roles,
            status,
            user:users!inner(full_name, email, mobile_number, user_state)
        `)
        .eq('user_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .maybeSingle();

    if (error || !member) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    // Supabase returns joined relations as arrays — extract the first element
    const userRow = Array.isArray(member.user) ? member.user[0] : (member.user as any);

    // Get full worker profile using admin client
    const { data: profile } = await adminSupabase
        .from('worker_profiles')
        .select('*')
        .eq('user_id', workerId)
        .maybeSingle();

    // Get company overtime policy using admin client
    const { data: companyData } = await adminSupabase
        .from('companies')
        .select('ot_rate_type')
        .eq('id', requesterMember.company_id)
        .maybeSingle();

    // Get hourly rate and overtime rate breakdown for this company using admin client
    const { data: rate } = await adminSupabase
        .from('worker_rates')
        .select('hourly_rate, base_pay_rate, labor_burden_rate, markup_rate, overtime_rate, ot_base_pay_rate, ot_labor_burden_rate, ot_markup_rate')
        .eq('worker_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .maybeSingle();

    // Get deployment status using admin client (only current/future bookings count as actively deployed)
    const todayStr = new Date().toISOString().slice(0, 10);
    const { data: bookings } = await adminSupabase
        .from('bookings')
        .select('id, end_date')
        .or(`borrower_company_id.eq.${requesterMember.company_id},lender_company_id.eq.${requesterMember.company_id}`)
        .eq('worker_id', workerId)
        .in('status', ['Active', 'Confirmed']);

    const isCurrentlyDeployed = (bookings || []).some(
        (b: any) => !b.end_date || String(b.end_date).slice(0, 10) >= todayStr
    );

    const { data: availability } = await adminSupabase
        .from('worker_availability')
        .select('id, is_active, minimum_shift_length_hours')
        .eq('worker_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .maybeSingle();

    const resolvedUserState = userRow?.user_state || 'Pending_Profile';
    let deploymentStatus = 'Onboarding';
    if (isCurrentlyDeployed) {
        deploymentStatus = 'Hired';
    } else if (availability?.is_active && resolvedUserState === 'Listed') {
        deploymentStatus = 'Listed';
    } else if (resolvedUserState === 'Pending_Review') {
        deploymentStatus = 'Pending Approval';
    } else if (resolvedUserState === 'Profile_Rejected') {
        deploymentStatus = 'Profile Rejected';
    } else if (resolvedUserState === 'Profile_Complete') {
        deploymentStatus = 'Available';
    } else {
        deploymentStatus = 'Onboarding';
    }

    // Get worker's structured roles (primary + secondary)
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
            trades(id, name),
            roles(id, name)
        `)
        .eq('worker_id', workerId)
        .order('role_type');

    // Get specialties for each worker role
    const roleIds = (workerRoles || []).map(r => r.id);
    let roleSpecialties: any[] = [];
    if (roleIds.length > 0) {
        const { data: specs } = await adminSupabase
            .from('worker_role_specialties')
            .select(`
                worker_role_id,
                specialty_id,
                specialties(id, name)
            `)
            .in('worker_role_id', roleIds);
        roleSpecialties = specs || [];
    }

    const rolesWithSpecialties = (workerRoles || []).map((role: any) => ({
        ...role,
        specialties: roleSpecialties
            .filter(s => s.worker_role_id === role.id)
            .map(s => (s as any).specialties)
    }));

    const primaryRole = rolesWithSpecialties.find(r => r.role_type === 'primary') || null;
    const secondaryRoles = rolesWithSpecialties.filter(r => r.role_type === 'secondary');

    // Get worker certifications
    const { data: certifications } = await adminSupabase
        .from('worker_certifications')
        .select(`
            id,
            custom_name,
            expiration_date,
            document_url,
            system_certification_id,
            system_certifications(id, name)
        `)
        .eq('worker_id', workerId)
        .order('created_at');

    const normalizedCerts = (certifications || []).map((c: any) => ({
        id: c.id,
        name: c.system_certifications?.name || c.custom_name || 'Unnamed',
        is_system: !!c.system_certification_id,
        system_certification_id: c.system_certification_id,
        expiration_date: c.expiration_date,
        document_url: c.document_url,
    }));

    const employee = {
        id: member.id,
        user_id: member.user_id,
        name: userRow?.full_name || 'Unknown',
        email: userRow?.email || '',
        phone: userRow?.mobile_number || '',
        user_state: resolvedUserState,
        roles: member.roles,
        status: member.status,
        deployment_status: deploymentStatus,
        // Legacy fields
        trade: profile?.trade || null,
        skills: profile?.skills || [],
        // Full profile data
        photo_url: profile?.photo_url || null,
        home_city: profile?.home_city || '',
        home_state: profile?.home_state || '',
        home_zip_code: profile?.home_zip_code || null,
        home_street_address: (profile as any)?.home_street_address || null,
        home_formatted_address: (profile as any)?.home_formatted_address || null,
        lat: profile?.lat ?? null,
        lng: profile?.lng ?? null,
        languages: profile?.languages || [],
        travel_radius_miles: profile?.travel_radius_miles ?? profile?.max_travel_distance_miles ?? null,
        max_travel_distance_miles: profile?.max_travel_distance_miles ?? profile?.travel_radius_miles ?? null,
        earliest_start_time: profile?.earliest_start_time ?? null,
        latest_end_time: profile?.latest_end_time ?? null,
        tools_equipment: profile?.tools_equipment || '',
        about_me: (profile as any)?.about_me || (profile as any)?.skills?.about_me || '',
        same_day_opt_in: (profile as any)?.same_day_opt_in ?? false,
        same_day_notice_hours: (profile as any)?.same_day_notice_hours ? Number((profile as any).same_day_notice_hours) : 1.5,
        long_term_eligible: profile?.long_term_eligible ?? false,
        shifts_worked: profile?.shifts_worked || 0,
        on_time_rating: profile?.on_time_rating || null,
        overall_rating: profile?.overall_rating || null,
        // Structured data & Rates
        hourly_rate: rate?.hourly_rate || null,
        base_pay_rate: rate?.base_pay_rate || null,
        labor_burden_rate: rate?.labor_burden_rate || null,
        markup_rate: rate?.markup_rate || null,
        overtime_rate: rate?.overtime_rate || null,
        ot_base_pay_rate: rate?.ot_base_pay_rate || null,
        ot_labor_burden_rate: rate?.ot_labor_burden_rate || null,
        ot_markup_rate: rate?.ot_markup_rate || null,
        ot_rate_type: companyData?.ot_rate_type || 'No_OT',
        primary_role: primaryRole,
        secondary_roles: secondaryRoles,
        certifications: normalizedCerts,
        minimum_shift_length_hours: availability?.minimum_shift_length_hours || 8,
    };

    return NextResponse.json({ employee });
}
