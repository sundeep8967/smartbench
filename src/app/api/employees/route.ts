import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Get user's company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Get all company members (the employees)
    const { data: members, error } = await supabase
        .from('company_members')
        .select(`
            id,
            user_id,
            roles,
            status,
            user:users!inner(full_name, email, user_state, mobile_number)
        `)
        .eq('company_id', member.company_id)
        .eq('status', 'Active');

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Get employee profiles separately using admin client (bypasses user-only RLS)
    const userIds = (members || []).map(m => m.user_id);
    const { data: profiles } = userIds.length > 0
        ? await (adminSupabase.from('worker_profiles') as any)
            .select('user_id, trade, skills, photo_url, home_zip_code, home_city, max_travel_distance_miles, travel_radius_miles, earliest_start_time, latest_end_time, tools_equipment, shifts_worked, on_time_rating, overall_rating, languages')
            .in('user_id', userIds)
        : { data: [] };

    // Fetch certifications from the relational table (not the legacy JSON column)
    const { data: rawCerts } = userIds.length > 0
        ? await adminSupabase
            .from('worker_certifications')
            .select('worker_id, custom_name, system_certifications(id, name)')
            .in('worker_id', userIds)
        : { data: [] };

    const certsMap = new Map<string, { id: string; name: string }[]>();
    for (const c of (rawCerts || [])) {
        const list = certsMap.get(c.worker_id) || [];
        list.push({
            id: (c.system_certifications as any)?.id ?? c.custom_name ?? 'custom',
            name: (c.system_certifications as any)?.name || c.custom_name || 'Unnamed',
        });
        certsMap.set(c.worker_id, list);
    }

    const profilesMap = new Map<string, any>((profiles || []).map((p: any) => [p.user_id, p]));

    // Get structured roles (with specialties + experience)
    const { data: workerRoles } = userIds.length > 0
        ? await adminSupabase
            .from('worker_roles')
            .select(`
                worker_id,
                role_type,
                years_of_experience,
                trades!inner(name),
                roles!inner(name),
                worker_role_specialties(
                    specialties(id, name)
                )
            `)
            .in('worker_id', userIds)
        : { data: [] };

    const rolesByWorker = new Map<string, any[]>();
    for (const r of (workerRoles || [])) {
        const list = rolesByWorker.get(r.worker_id) || [];
        list.push({
            role_type: r.role_type,
            trade_name: (r.trades as any)?.name || "",
            role_name: (r.roles as any)?.name || "",
            years_of_experience: r.years_of_experience || 0,
            specialties: ((r as any).worker_role_specialties || []).map((s: any) => s.specialties).filter(Boolean),
        });
        rolesByWorker.set(r.worker_id, list);
    }


    // Get employee rates for this company using admin client
    const { data: rates } = await adminSupabase
        .from('worker_rates')
        .select('worker_id, hourly_rate, base_pay_rate, labor_burden_rate, markup_rate')
        .eq('company_id', member.company_id);

    const ratesMap = new Map((rates || []).map(r => [r.worker_id, r]));

    // Get active bookings using admin client (only current/future bookings count as actively deployed)
    const todayStr = new Date().toISOString().slice(0, 10);
    const { data: bookings } = await adminSupabase
        .from('bookings')
        .select('worker_id, end_date')
        .or(`borrower_company_id.eq.${member.company_id},lender_company_id.eq.${member.company_id}`)
        .in('status', ['Active', 'Confirmed']);

    const deployedWorkerIds = new Set(
        (bookings || [])
            .filter((b: any) => !b.end_date || String(b.end_date).slice(0, 10) >= todayStr)
            .map((b: any) => b.worker_id)
    );

    // Get employee availability using admin client
    const { data: availability } = await adminSupabase
        .from('worker_availability')
        .select('worker_id')
        .eq('company_id', member.company_id)
        .eq('is_active', true);

    const listedWorkerIds = new Set((availability || []).map(a => a.worker_id));

    // Get pending invitations using adminSupabase (bypasses RLS issues)
    const { data: invitations } = await adminSupabase
        .from('company_invitations')
        .select('id, email, role, status, created_at, full_name')
        .eq('company_id', member.company_id)
        .eq('status', 'pending');

    // Get any invited company_members
    const { data: invitedMembers } = await adminSupabase
        .from('company_members')
        .select(`
            id,
            user_id,
            roles,
            status,
            user:users!inner(full_name, email, user_state)
        `)
        .eq('company_id', member.company_id)
        .eq('status', 'Invited');

    // Get company settings
    const { data: companyDetails } = await supabase
        .from('companies')
        .select('minimum_shift_length_hours')
        .eq('id', member.company_id)
        .maybeSingle();

    // Check insurance compliance
    const { data: insurancePolicies } = await supabase
        .from('insurance_policies')
        .select('insurance_type, expiration_date, is_self_certified_by_lender')
        .eq('company_id', member.company_id)
        .eq('is_active', true);

    const activePolicies = insurancePolicies || [];
    const isPolicyValid = (p: any) =>
        Boolean(p.is_self_certified_by_lender) || (Boolean(p.expiration_date) && new Date(p.expiration_date) > new Date());

    const hasGL = activePolicies.some(p =>
        (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') &&
        isPolicyValid(p)
    );
    const hasWC = activePolicies.some(p =>
        (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation' || p.insurance_type === "Workers' Compensation" || p.insurance_type === 'Workers Comp') &&
        isPolicyValid(p)
    );
    const hasAuto = activePolicies.some(p =>
        (p.insurance_type === 'Automobile_Liability' || p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Commercial_Auto' || p.insurance_type === 'Commercial Auto' || p.insurance_type === 'Auto_Liability') &&
        isPolicyValid(p)
    );
    const hasAllInsurance = hasGL && hasWC && hasAuto;

    const companySettings = {
        minimum_shift_length_hours: companyDetails?.minimum_shift_length_hours ?? 8,
        has_all_insurance: hasAllInsurance
    };

    // Build employee items
    const employees = (members || []).map(m => {
        // Supabase returns aliased joins as arrays — normalize to single object
        const userRow = Array.isArray(m.user) ? m.user[0] : (m.user as any);
        const isDeployed = deployedWorkerIds.has(m.user_id);
        const isListed = listedWorkerIds.has(m.user_id);
        const workerProfile = profilesMap.get(m.user_id);
        
        const structuredRoles = rolesByWorker.get(m.user_id) || [];
        const primaryRole = structuredRoles.find((r: any) => r.role_type === "primary") || null;
        const secondaryRoles = structuredRoles.filter((r: any) => r.role_type === "secondary").map((r: any) => r.role_name);

        const hasEnglish = Array.isArray(workerProfile?.languages)
            ? workerProfile.languages.some((l: any) => l.name === 'English' && l.proficiency)
            : false;

        const workerSkills = (workerProfile?.skills && typeof workerProfile.skills === 'object' && !Array.isArray(workerProfile.skills))
            ? workerProfile.skills
            : {};
        const holdsRecommended = workerSkills.holds_recommended_credentials !== false;
        const certsCount = (certsMap.get(m.user_id) || []).length;
        const meetsCredentials = !holdsRecommended || certsCount > 0;

        const travelRadius = workerProfile?.travel_radius_miles ?? workerProfile?.max_travel_distance_miles;
        const hasTravelRadius = typeof travelRadius === 'number' && travelRadius > 0;
        const hasShiftTimes = Boolean(workerProfile?.earliest_start_time && workerProfile?.latest_end_time);
        const hasTools = Boolean(workerProfile?.tools_equipment?.trim());
        const hasAboutMe = Boolean(
            (workerSkills?.about_me && typeof workerSkills.about_me === 'string' && workerSkills.about_me.trim())
        );

        const isProfileReady = Boolean(
            primaryRole?.role_name &&
            (workerProfile?.home_zip_code?.trim() || workerProfile?.home_city?.trim()) &&
            userRow?.full_name?.trim() &&
            userRow?.mobile_number?.trim() &&
            hasEnglish &&
            meetsCredentials &&
            hasTravelRadius &&
            hasShiftTimes &&
            hasTools &&
            hasAboutMe
        );

        let deploymentStatus: string = 'Onboarding';
        const memberRolesLower = ((m.roles || []) as string[]).map((r: string) => String(r).toLowerCase());
        const isManagerOrAdminMember = memberRolesLower.some(r => ['admin', 'superadmin', 'manager', 'supervisor'].includes(r));

        let effectiveUserState = userRow?.user_state || 'Pending_Profile';

        if (isDeployed) {
            deploymentStatus = 'Hired';
        } else if (isListed && effectiveUserState === 'Listed' && isProfileReady) {
            deploymentStatus = 'Listed';
        } else if (effectiveUserState === 'Pending_Review') {
            deploymentStatus = 'Pending Approval';
        } else if (effectiveUserState === 'Profile_Rejected') {
            deploymentStatus = 'Profile Rejected';
        } else if ((effectiveUserState === 'Profile_Complete' && isProfileReady) || (isManagerOrAdminMember && isProfileReady)) {
            deploymentStatus = 'Available';
            effectiveUserState = 'Profile_Complete';
        } else {
            // Worker is in the onboarding stage (profile not submitted/completed or missing required fields)
            deploymentStatus = 'Onboarding';
        }

        return {
            id: m.id,
            user_id: m.user_id,
            name: userRow?.full_name || 'Unknown',
            email: userRow?.email || '',
            user_state: effectiveUserState,
            roles: m.roles,
            primary_role: primaryRole ? {
                role_name: primaryRole.role_name,
                trade_name: primaryRole.trade_name,
                years_of_experience: primaryRole.years_of_experience || 0,
                specialties: primaryRole.specialties || [],
            } : null,
            secondary_roles: secondaryRoles,
            status: m.status,
            deployment_status: deploymentStatus,
            trade: workerProfile?.trade || null,
            skills: workerProfile?.skills || [],
            certifications: certsMap.get(m.user_id) || [],
            tools_equipment: workerProfile?.tools_equipment || null,
            max_travel_distance_miles: workerProfile?.max_travel_distance_miles || null,
            photo_url: workerProfile?.photo_url || null,
            hourly_rate: ratesMap.get(m.user_id)?.hourly_rate || null,
            base_pay_rate: ratesMap.get(m.user_id)?.base_pay_rate || null,
            labor_burden_rate: ratesMap.get(m.user_id)?.labor_burden_rate || null,
            markup_rate: ratesMap.get(m.user_id)?.markup_rate || null,
            home_zip_code: workerProfile?.home_zip_code || null,
            shifts_worked: (workerProfile as any)?.shifts_worked ?? 0,
            on_time_rating: (workerProfile as any)?.on_time_rating ?? null,
            overall_rating: (workerProfile as any)?.overall_rating ?? null,
        };
    });

    const memberEmails = new Set((members || []).map(m => {
        const u = Array.isArray(m.user) ? m.user[0] : (m.user as any);
        return u?.email?.toLowerCase();
    }).filter(Boolean));
    const processedInviteEmails = new Set<string>();

    const inviteEmployees = (invitations || [])
        .filter(inv => inv.email && !memberEmails.has(inv.email.toLowerCase()))
        .map(inv => {
            processedInviteEmails.add(inv.email.toLowerCase());
            return {
                id: inv.id,
                user_id: inv.id,
                name: (inv as any).full_name || inv.email.split('@')[0],
                email: inv.email,
                user_state: 'Invited',
                roles: [inv.role],
                primary_role: null,
                secondary_roles: [],
                status: 'Invite Sent',
                deployment_status: 'Invite Sent',
                trade: null,
                skills: [],
                photo_url: null,
                hourly_rate: null,
                home_zip_code: null,
                is_invitation: true
            };
        });

    const pendingMemberEmployees = (invitedMembers || [])
        .filter(m => {
            const u = Array.isArray(m.user) ? m.user[0] : (m.user as any);
            const email = u?.email?.toLowerCase();
            return email && !memberEmails.has(email) && !processedInviteEmails.has(email);
        })
        .map(m => {
            const u = Array.isArray(m.user) ? m.user[0] : (m.user as any);
            return {
                id: m.id,
                user_id: m.user_id,
                name: u?.full_name || u?.email?.split('@')[0] || 'Invited User',
                email: u?.email || '',
                user_state: 'Invited',
                roles: m.roles,
                primary_role: null,
                secondary_roles: [],
                status: 'Invite Sent',
                deployment_status: 'Invite Sent',
                trade: null,
                skills: [],
                photo_url: null,
                hourly_rate: null,
                home_zip_code: null,
                is_invitation: true
            };
        });

    const allEmployees = [...employees, ...inviteEmployees, ...pendingMemberEmployees];

    // Compute metrics
    const totalEmployees = employees.length;
    const hired = employees.filter(r => r.deployment_status === 'Hired').length;
    const listed = employees.filter(r => r.deployment_status === 'Listed').length;
    const available = employees.filter(r => r.deployment_status === 'Available').length;

    return NextResponse.json({
        employees: allEmployees,
        invitations: invitations || [],
        companySettings: companySettings,
        metrics: { totalEmployees, deployed: hired, listed, bench: available },
    });
}
