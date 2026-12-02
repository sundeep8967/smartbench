"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import tzlookup from "tz-lookup";
import { getZipCoordinates } from "@/lib/services/zip-codes";

async function resolveTargetWorker(supabase: any, user: any, targetWorkerId?: string) {
    if (!targetWorkerId || targetWorkerId === user.id) {
        return user.id;
    }

    // Fetch all active company memberships for the authenticated user
    const { data: userMemberships } = await supabase
        .from('company_members')
        .select('company_id, roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    if (!userMemberships || userMemberships.length === 0) {
        throw new Error("No active company");
    }

    // Collect all company IDs where the caller has administrative permissions
    const adminCompanyIds = userMemberships
        .filter((m: any) => {
            const roles: string[] = Array.isArray(m.roles)
                ? m.roles.map((r: any) => String(r).toLowerCase())
                : [];
            return roles.some(r => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r));
        })
        .map((m: any) => m.company_id);

    if (adminCompanyIds.length === 0) {
        throw new Error("Forbidden: insufficient permissions to edit employee");
    }

    // Verify target worker belongs to at least one of the companies the user administers
    const { data: targetMember } = await supabase
        .from('company_members')
        .select('id, company_id')
        .eq('user_id', targetWorkerId)
        .in('company_id', adminCompanyIds)
        .maybeSingle();

    if (!targetMember) {
        throw new Error("Target employee does not belong to your company");
    }

    return targetWorkerId;
}

export async function updateGeneralProfileAction(data: {
    worker_id?: string;
    full_name: string;
    phone?: string;
    avatar_url?: string;
    languages?: Array<{ name: string; proficiency: string }>;
    home_city?: string;
    home_state?: string;
    home_zip_code?: string;
    home_street_address?: string;
    home_formatted_address?: string;
    lat?: number;
    lng?: number;
}) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const targetUserId = await resolveTargetWorker(supabase, user, data.worker_id);

    // 1. Update public.users using adminSupabase
    const userUpdates: Record<string, any> = {
        full_name: data.full_name,
        updated_at: new Date().toISOString(),
    };
    if (data.phone !== undefined) {
        userUpdates.mobile_number = data.phone.trim() === "" ? null : data.phone;
    }
    const avatarValue = data.avatar_url ? data.avatar_url : null;
    if (data.avatar_url !== undefined) {
        userUpdates.avatar_url = avatarValue;
    }

    const { error: userError } = await adminSupabase
        .from('users')
        .update(userUpdates)
        .eq('id', targetUserId);

    if (userError) {
        if (userError.message?.includes('users_mobile_number_key') || userError.code === '23505') {
            return { error: "This phone number is already registered to another user. Please use a different number." };
        }
        return { error: `Failed to update user profile: ${userError.message}` };
    }

    // 2. Update Supabase Auth user_metadata via admin
    try {
        await adminSupabase.auth.admin.updateUserById(targetUserId, {
            user_metadata: {
                full_name: data.full_name,
                name: data.full_name,
                phone: data.phone,
                avatar_url: avatarValue,
                picture: avatarValue,
            }
        });
    } catch (metaErr) {
        console.warn("Could not update auth user_metadata:", metaErr);
    }

    // 3. Upsert worker_profiles record with address & languages using adminSupabase
    const workerUpdates: Record<string, any> = {
        user_id: targetUserId,
        updated_at: new Date().toISOString(),
    };
    if (data.languages !== undefined) workerUpdates.languages = data.languages;
    if (data.home_city !== undefined) workerUpdates.home_city = data.home_city || null;
    if (data.home_state !== undefined) workerUpdates.home_state = data.home_state || null;

    // Extract clean 5-digit zip code from home_zip_code or formatted address
    let extractedZip = data.home_zip_code
        ? (String(data.home_zip_code).match(/\b\d{5}\b/)?.[0] || String(data.home_zip_code).replace(/[^\d]/g, "").slice(0, 5))
        : null;
    if (!extractedZip && data.home_formatted_address) {
        extractedZip = String(data.home_formatted_address).match(/\b\d{5}\b/)?.[0] || null;
    }
    if (extractedZip) {
        workerUpdates.home_zip_code = extractedZip;
    } else if (data.home_zip_code !== undefined) {
        workerUpdates.home_zip_code = null;
    }

    let lat = data.lat && Number(data.lat) !== 0 ? Number(data.lat) : null;
    let lng = data.lng && Number(data.lng) !== 0 ? Number(data.lng) : null;

    // Auto-resolve coordinates if not provided from Google Places autocomplete
    if ((!lat || !lng) && workerUpdates.home_zip_code) {
        try {
            const resolvedCoords = await getZipCoordinates(workerUpdates.home_zip_code, adminSupabase);
            if (resolvedCoords) {
                lat = resolvedCoords.lat;
                lng = resolvedCoords.lng;
            }
        } catch (geoErr) {
            console.warn("Could not geocode zip code:", geoErr);
        }
    }

    if (lat !== null) workerUpdates.lat = lat;
    if (lng !== null) workerUpdates.lng = lng;

    if (workerUpdates.lat && workerUpdates.lng) {
        try {
            workerUpdates.home_timezone = tzlookup(workerUpdates.lat, workerUpdates.lng);
        } catch (e) {
            console.warn("Could not derive worker home_timezone:", e);
        }
    }
    if (data.avatar_url !== undefined) workerUpdates.photo_url = avatarValue;

    const { error: workerError } = await (adminSupabase
        .from('worker_profiles') as any)
        .upsert(workerUpdates, { onConflict: 'user_id' });

    if (workerError) return { error: `Failed to update worker profile: ${workerError.message}` };

    revalidatePath("/app/profile");
    revalidatePath(`/app/employee/${targetUserId}`);
    revalidatePath("/app/employees");
    revalidatePath("/app/settings");
    revalidatePath("/app/marketplace");
    return { success: true };
}

export async function removeAvatarAction() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    await (supabase.from('users') as any).update({ avatar_url: null, updated_at: new Date().toISOString() }).eq('id', user.id);
    await (supabase.from('worker_profiles') as any).update({ photo_url: null, updated_at: new Date().toISOString() }).eq('user_id', user.id);
    await supabase.auth.updateUser({
        data: { avatar_url: null }
    });

    revalidatePath("/app/profile");
    revalidatePath("/app/marketplace");
    return { success: true };
}



export async function getWorkerRolesAction(targetUserId?: string) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { primaryRole: null, secondaryRoles: [], certifications: [] };

    const effectiveUserId = await resolveTargetWorker(supabase, user, targetUserId);

    const { data: workerRoles } = await adminSupabase
        .from('worker_roles')
        .select(`
            id,
            role_type,
            years_of_experience,
            trade_id,
            role_id,
            sectors,
            project_types,
            trades(id, name),
            roles(id, name)
        `)
        .eq('worker_id', effectiveUserId)
        .order('role_type');

    const roleIds = (workerRoles || []).map((r: any) => r.id);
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

    const { data: profileRow } = await adminSupabase
        .from('worker_profiles')
        .select('years_of_experience')
        .eq('user_id', effectiveUserId)
        .maybeSingle();

    const storedExp = (profileRow?.years_of_experience && typeof profileRow.years_of_experience === 'object')
        ? (profileRow.years_of_experience as any)
        : {};

    const rolesWithSpecialties = (workerRoles || []).map((role: any) => {
        const isPrimary = role.role_type === 'primary';
        const roleExp = isPrimary ? (storedExp.primary || {}) : (storedExp.secondary?.[role.id] || {});
        return {
            ...role,
            specialty_years: roleExp.specialties || {},
            sector_years: roleExp.sectors || {},
            project_type_years: roleExp.project_types || {},
            specialties: (roleSpecialties || [])
                .filter((s: any) => s.worker_role_id === role.id)
                .map((s: any) => s.specialties || { id: s.specialty_id, name: "" })
        };
    });

    const primaryRole = rolesWithSpecialties.find((r: any) => r.role_type === 'primary') || null;
    const secondaryRoles = rolesWithSpecialties.filter((r: any) => r.role_type === 'secondary');

    const { data: certs } = await adminSupabase
        .from('worker_certifications')
        .select(`
            id,
            credential_type,
            cert_number,
            issuing_org,
            issue_date,
            expiration_date,
            document_url,
            years_experience,
            appointing_employer,
            custom_name,
            admin_note,
            system_certification_id,
            system_certifications(id, name, credential_type)
        `)
        .eq('worker_id', effectiveUserId)
        .order('created_at');

    const certifications = (certs || []).map((c: any) => {
        let meta: any = {};
        if (c.admin_note) {
            try { meta = JSON.parse(c.admin_note); } catch { /* ignore non-JSON notes */ }
        }
        return {
            id: c.id,
            name: c.system_certifications?.name || c.custom_name || '',
            custom_name: c.custom_name || '',
            system_certification_id: c.system_certification_id,
            credential_type: c.credential_type || c.system_certifications?.credential_type || 'training_cert',
            cert_number: c.cert_number || '',
            issuing_org: c.issuing_org || '',
            issue_date: c.issue_date || '',
            expiration_date: c.expiration_date || '',
            document_url: c.document_url || '',
            years_experience: c.years_experience || null,
            appointing_employer: c.appointing_employer || '',
            issuing_state: c.credential_type === 'license' ? (c.issuing_org || '') : '',
            does_not_expire: Boolean(meta.does_not_expire),
            last_operated: meta.last_operated || '',
            verification_type: meta.verification_type || 'self_reported',
            supporting_course: c.credential_type === 'designation' ? (c.custom_name || meta.supporting_course || '') : (meta.supporting_course || ''),
        };
    });

    const { data: member } = await adminSupabase
        .from('company_members')
        .select('company_id, companies(name)')
        .eq('user_id', effectiveUserId)
        .eq('status', 'Active')
        .maybeSingle();

    const companyName = (member as any)?.companies?.name || '';

    // Fetch skills from worker_profiles to get holds_recommended_credentials flag
    const { data: skillsRow } = await adminSupabase
        .from('worker_profiles')
        .select('skills')
        .eq('user_id', effectiveUserId)
        .maybeSingle();

    const workerSkills = (skillsRow?.skills && typeof skillsRow.skills === 'object' && !Array.isArray(skillsRow.skills))
        ? skillsRow.skills
        : {};

    const holdsRecommendedCredentials = workerSkills.holds_recommended_credentials !== false;

    return { primaryRole, secondaryRoles, certifications, companyName, holdsRecommendedCredentials };
}

export async function saveWorkerRolesAction(data: {
    targetUserId?: string;
    holdsRecommendedCredentials?: boolean;
    /** When omitted (undefined), roles and experience sync is skipped entirely.
     *  Pass primaryRole/secondaryRoles only from JobProfileTab — never from CredentialsProfileTab. */
    primaryRole?: {
        trade_id: string;
        role_id: string;
        years_of_experience: number;
        specialty_ids: string[];
        specialty_years?: Record<string, string>;
        sectors: string[];
        sector_years?: Record<string, string>;
        project_types: string[];
        project_type_years?: Record<string, string>;
    };
    secondaryRoles?: Array<{
        id?: string;
        trade_id: string;
        role_id: string;
        years_of_experience: number;
        specialty_ids: string[];
        specialty_years?: Record<string, string>;
        sectors: string[];
        sector_years?: Record<string, string>;
        project_types: string[];
        project_type_years?: Record<string, string>;
    }>;
    /** When omitted (undefined), the certifications sync is skipped entirely.
     *  Pass an array only from CredentialsProfileTab — never from JobProfileTab. */
    certifications?: Array<{
        id?: string;
        name: string;
        system_certification_id?: string | null;
        custom_name?: string | null;
        credential_type?: string;
        cert_number?: string;
        issuing_org?: string;
        issue_date?: string | null;
        expiration_date?: string | null;
        document_url?: string;
        years_experience?: number | null;
        appointing_employer?: string;
        issuing_state?: string;
        does_not_expire?: boolean;
        last_operated?: string;
        verification_type?: string;
        supporting_course?: string;
    }> | null;
}) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const effectiveUserId = await resolveTargetWorker(supabase, user, data.targetUserId);

    const savedSecExpMap: Record<string, any> = {};
    let primaryTradeName = "";

    if (data.primaryRole) {
    // 1. Save Primary Role
    if (data.primaryRole.trade_id && data.primaryRole.role_id) {
        const { data: existingPrimary } = await adminSupabase
            .from('worker_roles')
            .select('id')
            .eq('worker_id', effectiveUserId)
            .eq('role_type', 'primary')
            .maybeSingle();

        let primaryRoleId = existingPrimary?.id;
        if (primaryRoleId) {
            await adminSupabase
                .from('worker_roles')
                .update({
                    trade_id: data.primaryRole.trade_id,
                    role_id: data.primaryRole.role_id,
                    years_of_experience: data.primaryRole.years_of_experience || 0,
                    sectors: data.primaryRole.sectors || [],
                    project_types: data.primaryRole.project_types || [],
                    updated_at: new Date().toISOString()
                })
                .eq('id', primaryRoleId);
        } else {
            const { data: newRole, error } = await adminSupabase
                .from('worker_roles')
                .insert({
                    worker_id: effectiveUserId,
                    trade_id: data.primaryRole.trade_id,
                    role_id: data.primaryRole.role_id,
                    role_type: 'primary',
                    years_of_experience: data.primaryRole.years_of_experience || 0,
                    sectors: data.primaryRole.sectors || [],
                    project_types: data.primaryRole.project_types || [],
                })
                .select()
                .single();
            if (error) throw new Error(`Failed to save primary role: ${error.message}`);
            primaryRoleId = newRole.id;
        }

        // Update primary specialties
        await adminSupabase.from('worker_role_specialties').delete().eq('worker_role_id', primaryRoleId);
        if (data.primaryRole.specialty_ids && data.primaryRole.specialty_ids.length > 0) {
            await adminSupabase.from('worker_role_specialties').insert(
                data.primaryRole.specialty_ids.map(sid => ({ worker_role_id: primaryRoleId, specialty_id: sid }))
            );
        }
    }

    // 2. Save Secondary Roles
    if (data.secondaryRoles) {
    const incomingSecIds = data.secondaryRoles.map(r => r.id).filter(Boolean);
    const { data: currentSecRoles } = await adminSupabase
        .from('worker_roles')
        .select('id')
        .eq('worker_id', effectiveUserId)
        .eq('role_type', 'secondary');

    const toDelete = (currentSecRoles || []).filter((r: any) => !incomingSecIds.includes(r.id)).map((r: any) => r.id);
    if (toDelete.length > 0) {
        await adminSupabase.from('worker_role_specialties').delete().in('worker_role_id', toDelete);
        await adminSupabase.from('worker_roles').delete().in('id', toDelete);
    }

    for (const sr of data.secondaryRoles) {
        if (!sr.trade_id || !sr.role_id) continue;
        let secRoleId = sr.id;
        if (secRoleId) {
            await adminSupabase
                .from('worker_roles')
                .update({
                    trade_id: sr.trade_id,
                    role_id: sr.role_id,
                    years_of_experience: sr.years_of_experience || 0,
                    sectors: sr.sectors || [],
                    project_types: sr.project_types || [],
                    updated_at: new Date().toISOString()
                })
                .eq('id', secRoleId);
        } else {
            const { data: newSec, error } = await adminSupabase
                .from('worker_roles')
                .insert({
                    worker_id: effectiveUserId,
                    trade_id: sr.trade_id,
                    role_id: sr.role_id,
                    role_type: 'secondary',
                    years_of_experience: sr.years_of_experience || 0,
                    sectors: sr.sectors || [],
                    project_types: sr.project_types || [],
                })
                .select()
                .single();
            if (error) throw new Error(`Failed to save secondary role: ${error.message}`);
            secRoleId = newSec.id;
        }

        if (secRoleId) {
            savedSecExpMap[secRoleId] = {
                specialties: sr.specialty_years || {},
                sectors: sr.sector_years || {},
                project_types: sr.project_type_years || {},
            };
        }

        // Update specialties for secondary role
        await adminSupabase.from('worker_role_specialties').delete().eq('worker_role_id', secRoleId);
        if (sr.specialty_ids && sr.specialty_ids.length > 0) {
            await adminSupabase.from('worker_role_specialties').insert(
                sr.specialty_ids.map(sid => ({ worker_role_id: secRoleId, specialty_id: sid }))
            );
        }
    }
    }

    // 3. Sync primary trade name to worker_profiles
    if (data.primaryRole.trade_id) {
        const { data: tradeObj } = await adminSupabase
            .from('trades')
            .select('name')
            .eq('id', data.primaryRole.trade_id)
            .maybeSingle();
        primaryTradeName = tradeObj?.name || "";
    }
    }

    // 4. Sync 5-section certifications relationally.
    // IMPORTANT: Only run if certifications were explicitly provided (non-null).
    // JobProfileTab passes undefined — we must NOT touch certifications in that case.
    if (data.certifications != null) {
        const { data: currentCerts } = await adminSupabase
            .from('worker_certifications')
            .select('id')
            .eq('worker_id', effectiveUserId);

        const incomingCertIds = data.certifications.map(c => c.id).filter(Boolean);
        const certsToDelete = (currentCerts || []).filter((c: any) => !incomingCertIds.includes(c.id)).map((c: any) => c.id);

        if (certsToDelete.length > 0) {
            await adminSupabase.from('worker_certifications').delete().in('id', certsToDelete);
        }

        for (const cert of data.certifications as any[]) {
            const metaPayload: any = {};
            if (cert.does_not_expire) metaPayload.does_not_expire = true;
            if (cert.last_operated) metaPayload.last_operated = cert.last_operated;
            if (cert.verification_type) metaPayload.verification_type = cert.verification_type;
            if (cert.supporting_course) metaPayload.supporting_course = cert.supporting_course;

            const adminNoteVal = Object.keys(metaPayload).length > 0 ? JSON.stringify(metaPayload) : null;
            const issuingOrgVal = cert.credential_type === 'license'
                ? (cert.issuing_state || cert.issuing_org || null)
                : (cert.issuing_org || null);
            const customNameVal = cert.credential_type === 'designation'
                ? (cert.supporting_course || cert.custom_name || null)
                : (cert.custom_name || null);
            const expDateVal = cert.does_not_expire ? null : (cert.expiration_date || null);

            if (cert.id) {
                await adminSupabase
                    .from('worker_certifications')
                    .update({
                        custom_name: customNameVal,
                        cert_number: cert.cert_number || null,
                        issuing_org: issuingOrgVal,
                        issue_date: cert.issue_date || null,
                        expiration_date: expDateVal,
                        document_url: cert.document_url || null,
                        years_experience: cert.years_experience !== undefined ? cert.years_experience : null,
                        appointing_employer: cert.appointing_employer || null,
                        admin_note: adminNoteVal,
                    })
                    .eq('id', cert.id);
            } else {
                await adminSupabase.from('worker_certifications').insert({
                    worker_id: effectiveUserId,
                    system_certification_id: cert.system_certification_id || null,
                    custom_name: customNameVal,
                    credential_type: (cert.credential_type as any) || 'training_cert',
                    cert_number: cert.cert_number || null,
                    issuing_org: issuingOrgVal,
                    issue_date: cert.issue_date || null,
                    expiration_date: expDateVal,
                    document_url: cert.document_url || null,
                    years_experience: cert.years_experience !== undefined ? cert.years_experience : null,
                    appointing_employer: cert.appointing_employer || null,
                    admin_note: adminNoteVal,
                });
            }
        }
    }

    // 5. Update worker_profiles with trade and years_of_experience breakdown (and skills if holdsRecommendedCredentials passed)
    const { data: existingProf } = await adminSupabase
        .from('worker_profiles')
        .select('years_of_experience, skills')
        .eq('user_id', effectiveUserId)
        .maybeSingle();

    const workerProfileUpsertData: Record<string, any> = {
        user_id: effectiveUserId,
        updated_at: new Date().toISOString()
    };

    if (data.primaryRole) {
        const existingExp = (existingProf?.years_of_experience && typeof existingProf.years_of_experience === 'object')
            ? (existingProf.years_of_experience as any)
            : {};

        const updatedExp = {
            ...existingExp,
            primary: {
                specialties: data.primaryRole.specialty_years || {},
                sectors: data.primaryRole.sector_years || {},
                project_types: data.primaryRole.project_type_years || {},
            },
            secondary: {
                ...(existingExp.secondary || {}),
                ...savedSecExpMap,
            },
        };

        workerProfileUpsertData.trade = primaryTradeName || null;
        workerProfileUpsertData.years_of_experience = updatedExp;
    }

    if (data.holdsRecommendedCredentials !== undefined) {
        const curSkills = (existingProf?.skills && typeof existingProf.skills === 'object' && !Array.isArray(existingProf.skills))
            ? existingProf.skills
            : {};
        workerProfileUpsertData.skills = {
            ...curSkills,
            holds_recommended_credentials: Boolean(data.holdsRecommendedCredentials),
        };
    }

    await adminSupabase
        .from('worker_profiles')
        .upsert(workerProfileUpsertData as any, { onConflict: 'user_id' });

    revalidatePath("/app/profile");
    revalidatePath(`/app/employee/${effectiveUserId}`);
    revalidatePath("/app/employees");
    revalidatePath("/app/marketplace");
    return { success: true };
}

export async function updateMarketplacePreferencesAction(data: {
    worker_id?: string;
    travel_radius_miles?: number | null;
    earliest_start_time?: string | null;
    latest_end_time?: string | null;
    tools_equipment?: string;
    about_me?: string;
    same_day_opt_in?: boolean;
    same_day_notice_hours?: number;
    long_term_eligible?: boolean;
}) {
    try {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const effectiveUserId = await resolveTargetWorker(supabase, user, data.worker_id);

    // Fetch existing skills JSONB so about_me can be safely preserved
    const { data: existingProfile } = await adminSupabase
        .from('worker_profiles')
        .select('skills')
        .eq('user_id', effectiveUserId)
        .maybeSingle();

    const currentSkills = (existingProfile?.skills && typeof existingProfile.skills === 'object' && !Array.isArray(existingProfile.skills))
        ? existingProfile.skills
        : {};

    const updatedSkills = {
        ...currentSkills,
        about_me: data.about_me || '',
    };

    const { error } = await adminSupabase
        .from('worker_profiles')
        .upsert({
            user_id: effectiveUserId,
            travel_radius_miles: data.travel_radius_miles ?? null,
            max_travel_distance_miles: data.travel_radius_miles ?? null,
            earliest_start_time: data.earliest_start_time || null,
            latest_end_time: data.latest_end_time || null,
            tools_equipment: data.tools_equipment || null,
            skills: updatedSkills,
            same_day_opt_in: data.same_day_opt_in ?? false,
            same_day_notice_hours: data.same_day_notice_hours ?? 1.5,
            long_term_eligible: data.long_term_eligible ?? false,
            updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

    if (error) throw new Error(`Failed to update marketplace preferences: ${error.message}`);

    // --- Legal.md §1 Matrix: Rows 4 & 5 (Worker SLA Opt-ins) ---
    try {
        const { headers } = await import("next/headers");
        const headersList = await headers();
        const ipAddress = headersList.get("x-forwarded-for") || "unknown";
        const userAgent = headersList.get("user-agent") || "unknown";
        
        const logs = [];
        if (data.same_day_opt_in) {
            logs.push({ user_id: effectiveUserId, agreement_type: 'SLA_SameDay_Worker', ip_address: ipAddress, user_agent: userAgent });
        }
        if (data.long_term_eligible) {
            logs.push({ user_id: effectiveUserId, agreement_type: 'SLA_LongTerm_Worker', ip_address: ipAddress, user_agent: userAgent });
        }
        
        if (logs.length > 0) {
            const { error: logErr } = await adminSupabase.from('user_agreements').insert(logs);
            if (logErr) console.error("Failed to log worker SLA opt-ins:", logErr);
        }
    } catch (err) {
        console.error("Failed to extract headers for logging:", err);
    }
    // -----------------------------------------------------------

    revalidatePath("/app/profile");
    revalidatePath(`/app/employee/${effectiveUserId}`);
    revalidatePath("/app/employees");
    revalidatePath("/app/marketplace");
    return { success: true };
    } catch (err: any) {
        return { error: err?.message || "Failed to update marketplace preferences." };
    }
}

export async function updateWorkerProfileAction(formData: {
    travel_radius_miles?: number | null;
    earliest_start_time?: string | null;
    latest_end_time?: string | null;
    home_zip_code: string;
    home_city?: string;
    home_state?: string;
    home_timezone?: string;
    lat?: number;
    lng?: number;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase
        .from('worker_profiles')
        .upsert({
            user_id: user.id,
            travel_radius_miles: formData.travel_radius_miles,
            earliest_start_time: formData.earliest_start_time,
            latest_end_time: formData.latest_end_time,
            home_zip_code: formData.home_zip_code,
            home_city: formData.home_city || null,
            home_state: formData.home_state || null,
            home_timezone: formData.home_timezone || null,
            lat: formData.lat || null,
            lng: formData.lng || null,
            updated_at: new Date().toISOString()
        }, {
            onConflict: 'user_id'
        });

    if (error) throw new Error(error.message);

    revalidatePath("/app/settings");
    return { success: true };
}

export async function updateCompanyProfileAction(companyId: string, data: {
    name?: string;
    website?: string;
    contact_phone?: string;
    address?: string;
    city?: string;
    state?: string;
    zip_code?: string;
    lat?: number | null;
    lng?: number | null;
    minimum_shift_length_hours?: number;
    logo_url?: string | null;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Verify company member
    const { data: member } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('company_id', companyId)
        .eq('status', 'Active')
        .single();

    if (!member) throw new Error("Forbidden");

    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('superadmin')) {
        throw new Error("Insufficient permissions");
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.name !== undefined) {
        // If company is already verified via Stripe KYB, company name is locked and cannot be overridden manually
        const { data: currentCompany } = await supabase
            .from('companies')
            .select('kyb_status, name')
            .eq('id', companyId)
            .maybeSingle();

        if (currentCompany?.kyb_status === 'verified') {
            // Keep verified name intact
            updates.name = currentCompany.name;
        } else {
            updates.name = data.name;
        }
    }
    if (data.contact_phone !== undefined) updates.contact_phone = data.contact_phone;
    if (data.address !== undefined) updates.address = data.address;
    if (data.city !== undefined) updates.city = data.city;
    if (data.state !== undefined) updates.state = data.state;
    if (data.zip_code !== undefined) updates.zip_code = data.zip_code;
    if (data.lat !== undefined) updates.lat = data.lat;
    if (data.lng !== undefined) updates.lng = data.lng;
    if (data.minimum_shift_length_hours !== undefined) updates.minimum_shift_length_hours = data.minimum_shift_length_hours;
    if (data.logo_url !== undefined) updates.logo_url = data.logo_url;

    const { error } = await supabase
        .from('companies')
        .update(updates)
        .eq('id', companyId);

    if (error) throw new Error(error.message);

    revalidatePath("/app/settings");
    return { success: true };
}

export async function updateTeamMemberRoleAction(memberId: string, newRole: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Fetch the target member to find their company
    const { data: targetMember, error: targetError } = await supabase
        .from('company_members')
        .select('company_id, user_id')
        .eq('id', memberId)
        .single();

    if (targetError || !targetMember) throw new Error("Member not found");

    // Verify caller is admin/owner of this company
    const { data: callerMember } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('company_id', targetMember.company_id)
        .eq('status', 'Active')
        .single();

    if (!callerMember) throw new Error("Forbidden");

    const callerRoles = (callerMember.roles as string[]).map(r => r.toLowerCase());
    if (!callerRoles.includes('admin') && !callerRoles.includes('manager') && !callerRoles.includes('superadmin')) {
        throw new Error("Insufficient permissions to change member roles");
    }

    if (newRole.toLowerCase().trim() === 'member') {
        throw new Error("The 'member' role is currently disabled for new role assignments.");
    }

    const { error: updateError } = await supabase
        .from('company_members')
        .update({
            roles: [newRole],
            updated_at: new Date().toISOString()
        })
        .eq('id', memberId);

    if (updateError) throw new Error(updateError.message);

    revalidatePath("/app/settings");
    return { success: true };
}

export async function removeTeamMemberAction(memberId: string) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Fetch the target member
    const { data: targetMember, error: targetError } = await adminSupabase
        .from('company_members')
        .select('company_id, user_id')
        .eq('id', memberId)
        .single();

    if (targetError || !targetMember) throw new Error("Member not found");

    if (targetMember.user_id === user.id) {
        throw new Error("You cannot remove yourself from the company");
    }

    // Verify caller is admin/owner
    const { data: callerMember } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('company_id', targetMember.company_id)
        .eq('status', 'Active')
        .single();

    if (!callerMember) throw new Error("Forbidden");

    const callerRoles = (callerMember.roles as string[]).map(r => r.toLowerCase());
    if (!callerRoles.includes('admin') && !callerRoles.includes('superadmin')) {
        throw new Error("Only an Admin can remove team members");
    }

    // Guard: Prevent removing a member who has active, pending, or in-progress bookings
    const { data: activeBookings } = await adminSupabase
        .from('bookings')
        .select('id, status')
        .eq('worker_id', targetMember.user_id)
        .or(`lender_company_id.eq.${targetMember.company_id},borrower_company_id.eq.${targetMember.company_id}`)
        .in('status', ['Pending', 'pending', 'Confirmed', 'confirmed', 'In_Progress', 'in_progress'])
        .limit(1);

    if (activeBookings && activeBookings.length > 0) {
        throw new Error("Cannot remove employee with active or pending bookings. Please complete or cancel all active bookings first.");
    }

    // 1. Completely hard delete from company_members
    const { error: deleteError } = await adminSupabase
        .from('company_members')
        .delete()
        .eq('id', memberId);

    if (deleteError) throw new Error(deleteError.message);

    // 2. Look up target user's email to purge any related company invitations
    const { data: targetUser } = await adminSupabase
        .from('users')
        .select('email')
        .eq('id', targetMember.user_id)
        .maybeSingle();

    if (targetUser?.email) {
        await adminSupabase
            .from('company_invitations')
            .delete()
            .ilike('email', targetUser.email.trim())
            .eq('company_id', targetMember.company_id);
    }

    // 3. Clear worker availability and company-specific rates
    await Promise.all([
        adminSupabase
            .from('worker_availability')
            .delete()
            .eq('worker_id', targetMember.user_id)
            .eq('company_id', targetMember.company_id),
        adminSupabase
            .from('worker_rates')
            .delete()
            .eq('worker_id', targetMember.user_id)
            .eq('company_id', targetMember.company_id)
    ]);
    // 4. Reset user_state back to Pending_Profile.
    //    NOTE: We intentionally do NOT set is_deleted here. Removing a member
    //    from a company only revokes their company access — it does NOT ban them
    //    from SmartBench. They can log back in and start their own company.
    //    Only self-delete (/api/account/delete) sets is_deleted = true.
    await adminSupabase
        .from('users')
        .update({ user_state: 'Pending_Profile', updated_at: new Date().toISOString() })
        .eq('id', targetMember.user_id);

    revalidatePath("/app/settings");
    return { success: true };
}

export async function submitWorkerOnboardingAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Validate required fields before allowing submission
    const [userData, workerProfile, primaryRole, certs] = await Promise.all([
        (adminSupabase.from('users') as any).select('full_name, mobile_number').eq('id', user.id).maybeSingle(),
        (adminSupabase.from('worker_profiles') as any).select('home_zip_code, home_city, languages, skills, travel_radius_miles, max_travel_distance_miles, earliest_start_time, latest_end_time, tools_equipment, about_me').eq('user_id', user.id).maybeSingle(),
        adminSupabase.from('worker_roles').select('id, trade_id, role_id').eq('worker_id', user.id).eq('role_type', 'primary').maybeSingle(),
        adminSupabase.from('worker_certifications').select('id').eq('worker_id', user.id),
    ]);

    const hasName = Boolean(userData.data?.full_name?.trim());
    const hasPhone = Boolean(userData.data?.mobile_number?.trim());
    const hasAddress = Boolean(workerProfile.data?.home_zip_code?.trim() || workerProfile.data?.home_city?.trim());
    const hasPrimaryRole = Boolean(primaryRole.data?.trade_id && primaryRole.data?.role_id);
    const hasEnglishProficiency = Array.isArray(workerProfile.data?.languages) 
        ? workerProfile.data.languages.some((l: any) => l.name === 'English' && l.proficiency)
        : false;

    // Credentials requirement:
    // If holds_recommended_credentials === false (user toggled No to holding recommended credentials), requirement is satisfied.
    // If holds_recommended_credentials is true (default Yes), user must have chosen/added at least 1 credential.
    const workerSkills = (workerProfile.data?.skills && typeof workerProfile.data.skills === 'object' && !Array.isArray(workerProfile.data.skills))
        ? workerProfile.data.skills
        : {};
    const holdsRecommended = workerSkills.holds_recommended_credentials !== false;
    const certsCount = Array.isArray(certs.data) ? certs.data.length : 0;
    const hasCredentialsRequirement = !holdsRecommended || certsCount > 0;

    // Marketplace Preferences tab requirements:
    const travelRadius = workerProfile.data?.travel_radius_miles ?? workerProfile.data?.max_travel_distance_miles;
    const hasTravelRadius = typeof travelRadius === 'number' && travelRadius > 0;
    const hasShiftTimes = Boolean(workerProfile.data?.earliest_start_time && workerProfile.data?.latest_end_time);
    const hasTools = Boolean(workerProfile.data?.tools_equipment?.trim());
    const hasAboutMe = Boolean(
        (workerProfile.data?.about_me && typeof workerProfile.data.about_me === 'string' && workerProfile.data.about_me.trim()) ||
        (workerSkills?.about_me && typeof workerSkills.about_me === 'string' && workerSkills.about_me.trim())
    );

    if (!hasName || !hasPhone || !hasAddress || !hasEnglishProficiency || !hasPrimaryRole || !hasCredentialsRequirement || !hasTravelRadius || !hasShiftTimes || !hasTools || !hasAboutMe) {
        const missing = [];
        if (!hasName) missing.push("Full Name");
        if (!hasPhone) missing.push("Phone Number");
        if (!hasAddress) missing.push("Home Address / Zip");
        if (!hasEnglishProficiency) missing.push("English Proficiency");
        if (!hasPrimaryRole) missing.push("Primary Trade & Role");
        if (!hasCredentialsRequirement) missing.push("At least one Credential (or toggle No)");
        if (!hasTravelRadius) missing.push("Travel Radius (Marketplace tab)");
        if (!hasShiftTimes) missing.push("Start & End Times (Marketplace tab)");
        if (!hasTools) missing.push("Tools & Equipment (Marketplace tab)");
        if (!hasAboutMe) missing.push("About Me (Marketplace tab)");
        return { error: `Cannot submit for approval. Missing required fields: ${missing.join(", ")}` };
    }

    // 1. Fetch company_id and admin users of this worker's company
    const member = await getTenantContext(supabase, user.id);
    const isAdmin = member?.roles?.some((r: string) => ['admin', 'superadmin', 'manager', 'supervisor'].includes(r.toLowerCase())) || false;

    const nextState = isAdmin ? 'Profile_Complete' : 'Pending_Review';

    // 2. Update user_state
    const { error: userError } = await (adminSupabase.from('users') as any)
        .update({
            user_state: nextState,
            updated_at: new Date().toISOString()
        })
        .eq('id', user.id);

    if (userError) {
        // Fallback to standard client
        await (supabase.from('users') as any)
            .update({
                user_state: nextState,
                updated_at: new Date().toISOString()
            })
            .eq('id', user.id);
    }

    if (isAdmin) {
        revalidatePath("/app/profile");
        revalidatePath("/app/employees");
        return { success: true };
    }

    if (member?.company_id) {
        const { data: userRecord } = await adminSupabase.from('users').select('full_name, email').eq('id', user.id).maybeSingle();
        const workerName = userRecord?.full_name || userRecord?.email || "An employee";

        // Find all admins/managers in this company to notify
        const { data: adminMembers } = await adminSupabase
            .from('company_members')
            .select('user_id, roles')
            .eq('company_id', member.company_id)
            .eq('status', 'Active');

        const adminUserIds = (adminMembers || [])
            .filter((m: any) => {
                const roles = Array.isArray(m.roles) ? m.roles.map((r: any) => String(r).toLowerCase()) : [];
                return roles.some((r: string) => ['admin', 'superadmin', 'manager'].includes(r));
            })
            .map((m: any) => m.user_id);

        // Create in-app notifications for admins
        if (adminUserIds.length > 0) {
            const notifications = adminUserIds.map((adminId: string) => ({
                user_id: adminId,
                title: "Employee Onboarding Submitted",
                message: `${workerName} has completed their onboarding profile and is waiting for your review and rate approval.`,
                type: "team_member_joined",
                action_url: "/app/employees",
                read: false,
                created_at: new Date().toISOString()
            }));

            await (adminSupabase.from('notifications') as any).insert(notifications);
        }
    }

    revalidatePath("/app/profile");
    revalidatePath("/app/employees");
    return { success: true };
}

export async function designateCompanyRepresentativeAction(data: {
    memberId: string;
    typedName: string;
    designeeIsAlsoWorker?: boolean;
}) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Verify caller is an active Company Admin
    const { data: callerMember } = await adminSupabase
        .from('company_members')
        .select('id, company_id, roles, status')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .single();

    if (!callerMember) throw new Error("Company membership not found or inactive");

    const callerRoles = Array.isArray(callerMember.roles)
        ? callerMember.roles.map((r: any) => String(r).toLowerCase())
        : [];
    if (!callerRoles.some((r: string) => ['admin', 'superadmin', 'manager'].includes(r))) {
        throw new Error("Forbidden: Only active Company Admins can designate representatives");
    }

    // Verify designee belongs to the same company
    const { data: designeeMember } = await adminSupabase
        .from('company_members')
        .select('id, user_id, company_id')
        .eq('id', data.memberId)
        .eq('company_id', callerMember.company_id)
        .single();

    if (!designeeMember) throw new Error("Designee not found in your company");

    // Update company representative delegation ID
    const { error: updateError } = await adminSupabase
        .from('companies')
        .update({
            company_rep_delegation_id: data.memberId,
            updated_at: new Date().toISOString()
        })
        .eq('id', callerMember.company_id);

    if (updateError) throw new Error(`Failed to update company representative: ${updateError.message}`);

    // Log legal e-signature to user_agreements (Legal.md §4 / combined.md §3.1)
    try {
        const { headers } = await import("next/headers");
        const headersList = await headers();
        const ipAddress = headersList.get("x-forwarded-for") || "unknown";
        const userAgent = headersList.get("user-agent") || "unknown";

        // Fetch designee's full name for the audit record (Legal.md §4 — designee_name required)
        const { data: designeeUser } = await adminSupabase
            .from('users')
            .select('full_name')
            .eq('id', designeeMember.user_id)
            .maybeSingle();
        const designeeFullName = (designeeUser as any)?.full_name || data.typedName || 'Unknown';

        const baseLog = {
            user_id: user.id,
            ip_address: ipAddress,
            user_agent: userAgent,
            company_id: callerMember.company_id,
            typed_name: data.typedName,
            designee_name: designeeFullName,
            signer_role: 'COMPANY_ADMIN_POA',
            document_version: 'CToU_v1',
            signature_hash: Buffer.from(`${user.id}:POA:${data.memberId}:${Date.now()}`).toString('base64'),
        };

        const logs = [
            {
                ...baseLog,
                agreement_type: `CToU_PoA_Delegation_${data.memberId}`,
            }
        ];

        if (data.designeeIsAlsoWorker) {
            logs.push({
                ...baseLog,
                agreement_type: `CToU_Dual_Capacity_Delegation_${data.memberId}`,
                signature_hash: Buffer.from(`${user.id}:DUAL_CAPACITY:${data.memberId}:${Date.now()}`).toString('base64'),
            });
        }

        await adminSupabase.from('user_agreements').insert(logs);

        // Legal.md §4 — One-time notice to the designee's notification feed:
        // "Your company has authorized you to review and confirm bookings on their behalf."
        // This fires every time the designation is set (covers first-time and re-designation).
        await adminSupabase.from('notifications').insert({
            user_id: designeeMember.user_id,
            title: '📋 You Have Been Designated as Company Representative',
            message: `Your company has authorized you to review and confirm bookings on their behalf. Please make sure to ask for training and instruction on what to look for at each booking. You will now receive all booking approval notifications in addition to the Company Admin(s).`,
            type: 'info',
            read: false,
            action_url: '/app/bookings',
        });
    } catch (logErr) {
        console.error("Failed to log delegation e-signature:", logErr);
    }


    revalidatePath("/app/settings");
    revalidatePath("/app/settings/team");
    return { success: true };
}

export async function fetchCompanySettingsDataAction(targetCompanyId?: string) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { company: null, members: [], currentUserId: null };

    let companyIdToUse = targetCompanyId;
    if (!companyIdToUse) {
        const tenantContext = await getTenantContext(supabase, user.id);
        companyIdToUse = tenantContext?.company_id;
    }

    if (!companyIdToUse) {
        const { data: callerMembers } = await adminSupabase
            .from('company_members')
            .select('company_id, status')
            .eq('user_id', user.id)
            .eq('status', 'Active')
            .limit(1);
        companyIdToUse = callerMembers?.[0]?.company_id;
    }

    if (!companyIdToUse) return { company: null, members: [], currentUserId: user.id };

    const { data: companyData } = await adminSupabase
        .from('companies')
        .select('*')
        .eq('id', companyIdToUse)
        .single();

    const { data: members, error } = await adminSupabase
        .from('company_members')
        .select('id, user_id, roles, status')
        .eq('company_id', companyIdToUse)
        .neq('status', 'Inactive')
        .order('created_at', { ascending: true });

    if (error || !members || members.length === 0) {
        return { company: companyData || null, members: [], currentUserId: user.id };
    }

    const userIds = members.map(m => m.user_id);
    const { data: userRecords } = userIds.length > 0
        ? await adminSupabase
            .from('users')
            .select('id, full_name, email, mobile_number')
            .in('id', userIds)
        : { data: [] };

    const userMap = new Map((userRecords || []).map(u => [u.id, u]));

    const validMembers = members
        .filter(m => {
            const u = userMap.get(m.user_id);
            // Skip orphaned rows (no user record) and ghost accounts with no email
            return u && u.email;
        })
        .map(m => {
            const u = userMap.get(m.user_id)!;
            const rawRoles: string[] = Array.isArray(m.roles) 
                ? (m.roles as string[]) 
                : (typeof m.roles === "string" ? [m.roles] : []);
            return {
                id: m.id,
                user_id: m.user_id,
                roles: rawRoles,
                status: m.status,
                users: {
                    full_name: u.full_name || "Team Member",
                    email: u.email || "",
                    mobile_number: u.mobile_number || null,
                }
            };
        });

    return { company: companyData || null, members: validMembers, currentUserId: user.id };
}

export async function fetchTeamMembersAction() {
    const res = await fetchCompanySettingsDataAction();
    return { members: res.members };
}

export async function checkWorkerDelegateStatusAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { isDelegate: false, hasAcknowledged: false };

    // Check if user is a member of any company
    const { data: member } = await adminSupabase
        .from('company_members')
        .select('id, company_id, roles')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return { isDelegate: false, hasAcknowledged: false };

    // Check if company's representative delegation matches this member
    const { data: company } = await (adminSupabase
        .from('companies') as any)
        .select('company_rep_delegation_id')
        .eq('id', member.company_id)
        .maybeSingle();

    const isDelegate = Boolean(company?.company_rep_delegation_id && company.company_rep_delegation_id === member.id);
    if (!isDelegate) return { isDelegate: false, hasAcknowledged: false };

    // Check if user has already acknowledged
    const { data: agreement } = await adminSupabase
        .from('user_agreements')
        .select('id')
        .eq('user_id', user.id)
        .eq('agreement_type', 'CToU_Worker_Representative_Notice')
        .maybeSingle();

    return {
        isDelegate: true,
        hasAcknowledged: Boolean(agreement),
    };
}

export async function acknowledgeWorkerDelegateAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    try {
        const { headers } = await import("next/headers");
        const headersList = await headers();
        const ipAddress = headersList.get("x-forwarded-for") || "unknown";
        const userAgent = headersList.get("user-agent") || "unknown";

        await adminSupabase.from('user_agreements').insert({
            user_id: user.id,
            agreement_type: 'CToU_Worker_Representative_Notice',
            ip_address: ipAddress,
            user_agent: userAgent,
        });
    } catch (err) {
        console.error("Failed to log worker delegate acknowledgment:", err);
    }

    revalidatePath("/app/profile");
    revalidatePath("/app/bookings");
    return { success: true };
}

export async function leaveCompanyAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Fetch the user's active company membership
    const { data: member, error: memberError } = await adminSupabase
        .from('company_members')
        .select('id, company_id, roles')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (memberError || !member) {
        throw new Error("No active company affiliation found.");
    }

    const memberRoles = Array.isArray(member.roles)
        ? member.roles.map((r: any) => String(r).toLowerCase())
        : [];

    // Company Admins/SuperAdmins cannot leave while any other members are still in the company.
    // They must remove all members first before they can leave (like a clan leader in a game).
    if (memberRoles.includes('admin') || memberRoles.includes('superadmin')) {
        const { data: remainingMembers } = await adminSupabase
            .from('company_members')
            .select('id')
            .eq('company_id', member.company_id)
            .eq('status', 'Active')
            .neq('user_id', user.id);

        const hasOtherMembers = (remainingMembers || []).length > 0;
        if (hasOtherMembers) {
            throw new Error("Please remove all members from your company before leaving. You cannot leave while other people are still in your company.");
        }
    }

    // 1. Remove company membership
    const { error: deleteError } = await adminSupabase
        .from('company_members')
        .delete()
        .eq('id', member.id);

    if (deleteError) throw new Error(`Failed to leave company: ${deleteError.message}`);

    // 2. Clear any pending invitations for this email in this company
    const { data: targetUser } = await adminSupabase
        .from('users')
        .select('email')
        .eq('id', user.id)
        .maybeSingle();

    if (targetUser?.email) {
        await adminSupabase
            .from('company_invitations')
            .delete()
            .ilike('email', targetUser.email.trim())
            .eq('company_id', member.company_id);
    }

    // 3. Clear company-specific availability and rates
    await Promise.all([
        adminSupabase
            .from('worker_availability')
            .delete()
            .eq('worker_id', user.id)
            .eq('company_id', member.company_id),
        adminSupabase
            .from('worker_rates')
            .delete()
            .eq('worker_id', user.id)
            .eq('company_id', member.company_id),
    ]);

    // 4. Reset user_state to Pending_Profile so they are clean to join a new company
    await adminSupabase
        .from('users')
        .update({ user_state: 'Pending_Profile', updated_at: new Date().toISOString() })
        .eq('id', user.id);

    revalidatePath("/app/profile");
    revalidatePath("/app/settings");
    revalidatePath("/app/employees");
    return { success: true };
}

/**
 * Hard delete / purge current user's entire account:
 * - Purges all DB records tied to this user across all tables
 * - Deletes user identity from Supabase Auth (auth.users)
 * - Allows testing with the exact same email (e.g. Gmail) as a 100% brand-new user
 */
export async function purgeUserAccountAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Strictly enforce: Only users with 'superadmin' role can purge accounts
    const { data: memberData } = await adminSupabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    const allRoles: string[] = (memberData || []).flatMap((m: any) =>
        Array.isArray(m.roles) ? m.roles.map((r: any) => String(r).toLowerCase()) : []
    );

    const isSuperAdmin = allRoles.includes('superadmin');
    if (!isSuperAdmin) {
        throw new Error("Access Denied: Only Super Admin users are authorized to delete accounts.");
    }

    const userId = user.id;

    // 1. Fetch user's roles in worker_roles to clean up worker_role_specialties first
    const { data: workerRoles } = await adminSupabase
        .from('worker_roles')
        .select('id')
        .eq('worker_id', userId);

    const roleIds = (workerRoles || []).map((r: any) => r.id);
    if (roleIds.length > 0) {
        await adminSupabase
            .from('worker_role_specialties')
            .delete()
            .in('worker_role_id', roleIds);
    }

    // 2. Fetch email to purge invitations
    const { data: userRecord } = await adminSupabase
        .from('users')
        .select('email')
        .eq('id', userId)
        .maybeSingle();

    const userEmail = user.email || userRecord?.email;

    // 3. Identify any companies where this user is the sole member
    const { data: userMemberships } = await adminSupabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', userId);

    const companyIds = (userMemberships || []).map((m: any) => m.company_id);
    const soleCompanyIds: string[] = [];

    for (const cid of companyIds) {
        const { data: otherMembers } = await adminSupabase
            .from('company_members')
            .select('id')
            .eq('company_id', cid)
            .neq('user_id', userId);

        if (!otherMembers || otherMembers.length === 0) {
            soleCompanyIds.push(cid);
        }
    }

    // Helper to cascade delete bookings and all child tables
    const cascadeDeleteBookings = async (targetBookingIds: string[]) => {
        if (!targetBookingIds || targetBookingIds.length === 0) return;

        // 1. Time entries & disputes
        const { data: timeEntries } = await adminSupabase
            .from('time_entries')
            .select('id')
            .in('booking_id', targetBookingIds);
        const teIds = (timeEntries || []).map(t => t.id);
        if (teIds.length > 0) {
            await adminSupabase.from('dispute_messages').delete().in('time_entry_id', teIds);
            await adminSupabase.from('time_entries').delete().in('id', teIds);
        }

        // 2. Booking child dependencies
        await Promise.all([
            adminSupabase.from('user_agreements').delete().in('booking_id', targetBookingIds),
            adminSupabase.from('incident_reports').delete().in('booking_id', targetBookingIds),
            (adminSupabase as any).from('account_health_ledger').delete().in('booking_id', targetBookingIds),
            adminSupabase.from('overtime_requests').delete().in('booking_id', targetBookingIds),
            (adminSupabase as any).from('booking_shifts').delete().in('booking_id', targetBookingIds)
        ]);

        // 3. Delete the bookings themselves
        const { error: delBookingsErr } = await adminSupabase.from('bookings').delete().in('id', targetBookingIds);
        if (delBookingsErr) {
            console.error("[deleteUserSelfAccountAction] Error deleting bookings:", delBookingsErr);
            throw new Error(`Failed to cascade delete bookings: ${delBookingsErr.message}`);
        }
    };

    // 4. If the user is the sole member of any companies, purge those companies and their related data
    for (const cid of soleCompanyIds) {
        const { data: compBookings } = await adminSupabase
            .from('bookings')
            .select('id')
            .or(`borrower_company_id.eq.${cid},lender_company_id.eq.${cid}`);
        const compBookingIds = (compBookings || []).map(b => b.id);
        await cascadeDeleteBookings(compBookingIds);

        await Promise.all([
            adminSupabase.from('dispute_messages').delete().eq('sender_company_id', cid),
            adminSupabase.from('saved_searches').delete().eq('borrower_company_id', cid),
            adminSupabase.from('incident_reports').delete().eq('company_id', cid),
            adminSupabase.from('worker_rates').delete().eq('company_id', cid),
            adminSupabase.from('favorites').delete().eq('company_id', cid),
            adminSupabase.from('time_entries').delete().eq('company_id', cid),
            adminSupabase.from('direct_messages').delete().eq('recipient_company_id', cid),
            adminSupabase.from('direct_messages').delete().eq('sender_company_id', cid),
            adminSupabase.from('projects').delete().eq('company_id', cid),
            adminSupabase.from('company_break_lunch_policies').delete().eq('company_id', cid),
            adminSupabase.from('cart_items').delete().eq('borrower_company_id', cid),
            adminSupabase.from('onboarding_sessions').delete().eq('company_id', cid),
            adminSupabase.from('worker_availability').delete().eq('company_id', cid),
            adminSupabase.from('insurance_policies').delete().eq('company_id', cid),
            adminSupabase.from('company_invitations').delete().eq('company_id', cid),
            adminSupabase.from('company_members').delete().eq('company_id', cid),
        ]);

        const { error: compDelError } = await adminSupabase
            .from('companies')
            .delete()
            .eq('id', cid);

        if (compDelError) {
            console.error(`Error deleting company ${cid}:`, compDelError);
        }
    }

    // 5. Decouple non-worker booking references, then cascade-delete bookings where user is the worker
    await Promise.all([
        adminSupabase.from('bookings').update({ cancelled_by: null }).eq('cancelled_by', userId),
        adminSupabase.from('bookings').update({ primary_site_contact_id: null }).eq('primary_site_contact_id', userId)
    ]);

    const { data: userBookings } = await adminSupabase
        .from('bookings')
        .select('id')
        .eq('worker_id', userId);
    const userBookingIds = (userBookings || []).map(b => b.id);
    await cascadeDeleteBookings(userBookingIds);

    // 6. Purge direct time entries, dispute messages, and system settings references
    const { data: userDirectTimeEntries } = await adminSupabase
        .from('time_entries')
        .select('id')
        .or(`user_id.eq.${userId},verified_by.eq.${userId}`);
    const directTeIds = (userDirectTimeEntries || []).map((t: any) => t.id);
    if (directTeIds.length > 0) {
        await adminSupabase.from('dispute_messages').delete().in('time_entry_id', directTeIds);
        await adminSupabase.from('time_entries').delete().in('id', directTeIds);
    }
    await adminSupabase.from('dispute_messages').delete().eq('sender_id', userId);
    await adminSupabase.from('system_settings').update({ updated_by: null }).eq('updated_by', userId);

    // 7. Purge all related user relational rows and foreign key references
    await Promise.all([
        adminSupabase.from('company_members').delete().eq('user_id', userId),
        adminSupabase.from('company_invitations').delete().eq('invited_by', userId),
        adminSupabase.from('worker_roles').delete().eq('worker_id', userId),
        adminSupabase.from('worker_certifications').delete().eq('worker_id', userId),
        adminSupabase.from('worker_profiles').delete().eq('user_id', userId),
        adminSupabase.from('worker_rates').delete().eq('worker_id', userId),
        adminSupabase.from('worker_availability').delete().eq('worker_id', userId),
        adminSupabase.from('user_preferences').delete().eq('user_id', userId),
        adminSupabase.from('user_agreements').delete().eq('user_id', userId),
        adminSupabase.from('onboarding_sessions').delete().eq('user_id', userId),
        adminSupabase.from('favorites').delete().eq('user_id', userId),
        adminSupabase.from('favorites').delete().eq('worker_id', userId),
        adminSupabase.from('cart_items').delete().eq('worker_id', userId),
        adminSupabase.from('notifications').delete().eq('user_id', userId),
        adminSupabase.from('incident_reports').delete().eq('reported_by', userId),
        adminSupabase.from('overtime_requests').delete().eq('worker_id', userId),
        adminSupabase.from('overtime_requests').delete().eq('requested_by', userId),
        adminSupabase.from('direct_messages').delete().eq('sender_user_id', userId),
        adminSupabase.from('direct_messages').delete().eq('worker_id', userId),
        ...(userEmail ? [
            adminSupabase.from('company_invitations').delete().ilike('email', userEmail.trim())
        ] : [])
    ]);

    // 6. Delete from public.users table
    const { error: userDeleteError } = await adminSupabase
        .from('users')
        .delete()
        .eq('id', userId);

    if (userDeleteError) {
        console.error("Error deleting from public.users:", userDeleteError);
        throw new Error(`Failed to delete from users: ${userDeleteError.message}`);
    }

    // 7. Delete permanently from Supabase Auth (auth.users)
    const { error: authDeleteError } = await adminSupabase.auth.admin.deleteUser(userId);
    if (authDeleteError) {
        console.error("Error deleting from auth.users:", authDeleteError);
        throw new Error(`Failed to delete auth account: ${authDeleteError.message}`);
    }

    return { success: true };
}







