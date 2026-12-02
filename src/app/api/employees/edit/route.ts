import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { getZipCoordinates } from "@/lib/services/zip-codes";

export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const {
            workerId,
            role,
            minimum_shift_length_hours,
            hourly_rate,
            base_pay_rate,
            labor_burden_rate,
            markup_rate,
            overtime_rate,
            ot_base_pay_rate,
            ot_labor_burden_rate,
            ot_markup_rate,
            approve, // boolean flag to approve worker profile and onboarding
            reject, // boolean flag to reject and send worker back to edit their profile
            rejectNote, // optional note from admin explaining what needs to change
            // Profile page fields
            same_day_opt_in,
            same_day_notice_hours,
            long_term_eligible,
            home_zip_code,
            max_travel_distance_miles,
            earliest_start_time,
            latest_end_time,
            tools_equipment,
            // Performance Metrics Editor
            shifts_worked,
            on_time_rating,
            overall_rating,
        } = body;

        if (!workerId) {
            return NextResponse.json({ error: "Missing workerId" }, { status: 400 });
        }

        // Verify the current user belongs to a company that this worker also belongs to
        const companyMember = await getTenantContext(supabase, user.id);

        if (!companyMember) {
            return NextResponse.json({ error: "No active company found for user" }, { status: 403 });
        }

        const { data: workerMember } = await supabase
            .from('company_members')
            .select('id, roles')
            .eq('user_id', workerId)
            .eq('company_id', companyMember.company_id)
            .eq('status', 'Active')
            .maybeSingle();

        if (!workerMember) {
            return NextResponse.json({ error: "Worker does not belong to your company" }, { status: 403 });
        }

        const callerRoles = ((companyMember.roles as string[]) || []).map(r => r.toLowerCase());
        const isCallerAdminOrManager = callerRoles.some(r => ['admin', 'manager', 'superadmin'].includes(r));

        // If editing someone else's profile, caller MUST be Admin, Manager, or Superadmin
        if (user.id !== workerId && !isCallerAdminOrManager) {
            return NextResponse.json({ error: "Forbidden: Only admins and managers can edit other employee profiles" }, { status: 403 });
        }

        // Guard: Approve/Reject must NEVER run on non-worker roles.
        // Admins, managers, supervisors are not subject to the profile approval workflow.
        // If this is attempted, it would corrupt their global user_state across all companies.
        if (approve || reject) {
            if (!isCallerAdminOrManager) {
                return NextResponse.json({ error: "Forbidden: Only admins and managers can approve or reject worker profiles" }, { status: 403 });
            }

            const rawRoles = Array.isArray(workerMember.roles) ? workerMember.roles : [];
            const memberRoles: string[] = rawRoles.map((r: any) => String(r).toLowerCase());
            const isNonWorkerRole = memberRoles.some(r =>
                ['admin', 'superadmin', 'manager', 'supervisor'].includes(r)
            );
            if (isNonWorkerRole) {
                return NextResponse.json(
                    { error: "Cannot approve or reject a member with admin, manager, or supervisor role." },
                    { status: 403 }
                );
            }
        }

        // Performance ratings may only be updated by Admins or Managers
        if (shifts_worked !== undefined || on_time_rating !== undefined || overall_rating !== undefined) {
            if (!isCallerAdminOrManager) {
                return NextResponse.json({ error: "Forbidden: Only admins and managers can modify performance ratings" }, { status: 403 });
            }
        }

        // Update worker_profiles with any provided fields
        const profileUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
        if (same_day_opt_in !== undefined) profileUpdates.same_day_opt_in = same_day_opt_in;
        if (same_day_notice_hours !== undefined) profileUpdates.same_day_notice_hours = same_day_notice_hours;
        if (long_term_eligible !== undefined) profileUpdates.long_term_eligible = long_term_eligible;
        if (home_zip_code !== undefined) {
            const cleanZip = String(home_zip_code).match(/\b\d{5}\b/)?.[0] || String(home_zip_code).replace(/[^\d]/g, "").slice(0, 5);
            profileUpdates.home_zip_code = cleanZip || null;
            if (cleanZip) {
                try {
                    const coords = await getZipCoordinates(cleanZip, adminSupabase);
                    if (coords) {
                        profileUpdates.lat = coords.lat;
                        profileUpdates.lng = coords.lng;
                    }
                } catch (geoErr) {
                    console.warn("Could not geocode employee zip:", geoErr);
                }
            }
        }
        if (max_travel_distance_miles !== undefined) {
            profileUpdates.max_travel_distance_miles = max_travel_distance_miles;
            profileUpdates.travel_radius_miles = max_travel_distance_miles;
        }
        if (earliest_start_time !== undefined) profileUpdates.earliest_start_time = earliest_start_time;
        if (latest_end_time !== undefined) profileUpdates.latest_end_time = latest_end_time;
        if (tools_equipment !== undefined) profileUpdates.tools_equipment = tools_equipment;
        if (shifts_worked !== undefined) profileUpdates.shifts_worked = shifts_worked;
        if (on_time_rating !== undefined) profileUpdates.on_time_rating = on_time_rating;
        if (overall_rating !== undefined) profileUpdates.overall_rating = overall_rating;

        if (Object.keys(profileUpdates).length > 1) {
            let { error: profileError } = await adminSupabase
                .from('worker_profiles')
                .upsert({ user_id: workerId, ...profileUpdates }, { onConflict: 'user_id' });

            if (profileError) {
                const retry = await supabase
                    .from('worker_profiles')
                    .upsert({ user_id: workerId, ...profileUpdates }, { onConflict: 'user_id' });
                profileError = retry.error;
            }

            if (profileError) {
                console.error("Profile error:", profileError);
                return NextResponse.json({ error: profileError.message || "Failed to update worker profile" }, { status: 500 });
            }
        }

        // Update availability (min shift length) — only if provided
        if (minimum_shift_length_hours !== undefined) {
            const { data: currentAvailability } = await supabase
                .from('worker_availability')
                .select('is_active')
                .eq('worker_id', workerId)
                .eq('company_id', companyMember.company_id)
                .maybeSingle();

            const isActive = currentAvailability ? currentAvailability.is_active : false;

            let { error: availabilityError } = await adminSupabase
                .from('worker_availability')
                .upsert({
                    worker_id: workerId,
                    company_id: companyMember.company_id,
                    availability_mode: 'active',
                    is_active: isActive,
                    minimum_shift_length_hours: minimum_shift_length_hours
                }, { onConflict: 'worker_id,company_id' });

            if (availabilityError) {
                const retry = await supabase
                    .from('worker_availability')
                    .upsert({
                        worker_id: workerId,
                        company_id: companyMember.company_id,
                        availability_mode: 'active',
                        is_active: isActive,
                        minimum_shift_length_hours: minimum_shift_length_hours
                    }, { onConflict: 'worker_id,company_id' });
                availabilityError = retry.error;
            }

            if (availabilityError) {
                console.error("Availability error:", availabilityError);
                return NextResponse.json({ error: availabilityError.message || "Failed to update availability" }, { status: 500 });
            }
        }

        // Update rates breakdown — if provided
        const ratePayload: Record<string, any> = {
            worker_id: workerId,
            company_id: companyMember.company_id,
        };
        if (hourly_rate !== undefined && hourly_rate !== null && !isNaN(Number(hourly_rate))) {
            ratePayload.hourly_rate = Number(hourly_rate);
        }
        if (base_pay_rate !== undefined && base_pay_rate !== null && !isNaN(Number(base_pay_rate))) {
            ratePayload.base_pay_rate = Number(base_pay_rate);
        }
        if (labor_burden_rate !== undefined && labor_burden_rate !== null && !isNaN(Number(labor_burden_rate))) {
            ratePayload.labor_burden_rate = Number(labor_burden_rate);
        }
        if (markup_rate !== undefined && markup_rate !== null && !isNaN(Number(markup_rate))) {
            ratePayload.markup_rate = Number(markup_rate);
        }
        if (overtime_rate !== undefined && overtime_rate !== null && !isNaN(Number(overtime_rate))) {
            ratePayload.overtime_rate = Number(overtime_rate);
        }
        if (ot_base_pay_rate !== undefined && ot_base_pay_rate !== null && !isNaN(Number(ot_base_pay_rate))) {
            ratePayload.ot_base_pay_rate = Number(ot_base_pay_rate);
        }
        if (ot_labor_burden_rate !== undefined && ot_labor_burden_rate !== null && !isNaN(Number(ot_labor_burden_rate))) {
            ratePayload.ot_labor_burden_rate = Number(ot_labor_burden_rate);
        }
        if (ot_markup_rate !== undefined && ot_markup_rate !== null && !isNaN(Number(ot_markup_rate))) {
            ratePayload.ot_markup_rate = Number(ot_markup_rate);
        }

        if (Object.keys(ratePayload).length > 2) {
            // RBAC Enforcement: Only Company Admins/SuperAdmins can modify marketplace lending rates
            const callerRoles = ((companyMember.roles as string[]) || []).map(r => r.toLowerCase());
            if (!callerRoles.includes('admin') && !callerRoles.includes('superadmin')) {
                return NextResponse.json({ error: "Forbidden: Only company admins can modify marketplace lending rates" }, { status: 403 });
            }

            let { error: rateError } = await adminSupabase
                .from('worker_rates')
                .upsert(ratePayload as any, { onConflict: 'worker_id,company_id' });

            if (rateError) {
                const retry = await supabase
                    .from('worker_rates')
                    .upsert(ratePayload as any, { onConflict: 'worker_id,company_id' });
                rateError = retry.error;
            }

            if (rateError) {
                console.error("Rate error:", rateError);
                return NextResponse.json({ error: rateError.message || "Failed to save lending rates" }, { status: 500 });
            }
        }

        // Update company member role if provided
        if (role) {
            if (!callerRoles.includes('admin') && !callerRoles.includes('superadmin')) {
                return NextResponse.json({ error: "Forbidden: Only company admins can modify member roles" }, { status: 403 });
            }

            const canonicalRole = (() => {
                const r = role.toString().toLowerCase().trim();
                if (r === 'admin' || r === 'superadmin') return r;
                if (r === 'office manager' || r === 'manager') return 'manager';
                if (r === 'field supervisor' || r === 'supervisor') return 'supervisor';
                if (r === 'field worker' || r === 'worker' || r === 'employee') return 'worker';
                if (r === 'member') return 'member';
                return r;
            })();

            if (canonicalRole === 'member') {
                return NextResponse.json(
                    { error: "The 'member' role is currently disabled for new role assignments." },
                    { status: 400 }
                );
            }

            await adminSupabase
                .from('company_members')
                .update({ roles: [canonicalRole] })
                .eq('user_id', workerId)
                .eq('company_id', companyMember.company_id);
        }

        // If approve flag is true, validate profile completeness before marking user_state as 'Profile_Complete'
        if (approve) {
            const [workerUserData, workerProfileData, primaryRoleData, certsData, rateData, companyOtData] = await Promise.all([
                (adminSupabase.from('users') as any).select('full_name, mobile_number').eq('id', workerId).maybeSingle(),
                (adminSupabase.from('worker_profiles') as any).select('home_zip_code, home_city, languages, skills, travel_radius_miles, max_travel_distance_miles, earliest_start_time, latest_end_time, tools_equipment').eq('user_id', workerId).maybeSingle(),
                adminSupabase.from('worker_roles').select('id, trade_id, role_id').eq('worker_id', workerId).eq('role_type', 'primary').maybeSingle(),
                adminSupabase.from('worker_certifications').select('id').eq('worker_id', workerId),
                (adminSupabase.from('worker_rates') as any).select('hourly_rate, overtime_rate').eq('worker_id', workerId).eq('company_id', companyMember.company_id).maybeSingle(),
                (adminSupabase.from('companies') as any).select('ot_rate_type').eq('id', companyMember.company_id).maybeSingle(),
            ]);

            const hasName = Boolean(workerUserData.data?.full_name?.trim());
            const hasPhone = Boolean(workerUserData.data?.mobile_number?.trim());
            const hasAddress = Boolean(workerProfileData.data?.home_zip_code?.trim() || workerProfileData.data?.home_city?.trim());
            const hasPrimaryRole = Boolean(primaryRoleData.data?.trade_id && primaryRoleData.data?.role_id);
            const hasEnglishProficiency = Array.isArray(workerProfileData.data?.languages)
                ? workerProfileData.data.languages.some((l: any) => l.name === 'English' && l.proficiency)
                : false;

            const workerSkills = (workerProfileData.data?.skills && typeof workerProfileData.data.skills === 'object' && !Array.isArray(workerProfileData.data.skills))
                ? workerProfileData.data.skills
                : {};
            const holdsRecommended = workerSkills.holds_recommended_credentials !== false;
            const certsCount = Array.isArray(certsData.data) ? certsData.data.length : 0;
            const hasCredentialsRequirement = !holdsRecommended || certsCount > 0;

            const travelRadius = workerProfileData.data?.travel_radius_miles ?? workerProfileData.data?.max_travel_distance_miles;
            const hasTravelRadius = typeof travelRadius === 'number' && travelRadius > 0;
            const hasShiftTimes = Boolean(workerProfileData.data?.earliest_start_time && workerProfileData.data?.latest_end_time);
            const hasTools = Boolean(workerProfileData.data?.tools_equipment?.trim());
            const hasAboutMe = Boolean(
                (workerProfileData.data?.about_me && typeof workerProfileData.data.about_me === 'string' && workerProfileData.data.about_me.trim()) ||
                (workerProfileData.data?.skills?.about_me && typeof workerProfileData.data.skills.about_me === 'string' && workerProfileData.data.skills.about_me.trim())
            );
            const hasStandardRate = Number(rateData.data?.hourly_rate) > 0;
            const otRateType = String(companyOtData.data?.ot_rate_type || '').toLowerCase();
            const isCustomOvertime = otRateType === 'custom_rate' || otRateType === 'custom rate';
            const hasOvertimeRate = !isCustomOvertime || Number(rateData.data?.overtime_rate) > 0;

            if (!hasPrimaryRole || !hasName || !hasPhone || !hasAddress || !hasEnglishProficiency || !hasCredentialsRequirement || !hasTravelRadius || !hasShiftTimes || !hasTools || !hasAboutMe || !hasStandardRate || !hasOvertimeRate) {
                const missing = [];
                if (!hasPrimaryRole) missing.push("Primary Trade & Role");
                if (!hasName) missing.push("Full Name");
                if (!hasPhone) missing.push("Phone Number");
                if (!hasAddress) missing.push("Home Address / Zip");
                if (!hasEnglishProficiency) missing.push("English Proficiency");
                if (!hasCredentialsRequirement) missing.push("Credentials (or toggle No)");
                if (!hasTravelRadius) missing.push("Travel Radius");
                if (!hasShiftTimes) missing.push("Shift Start & End Times");
                if (!hasTools) missing.push("Tools & Equipment");
                if (!hasAboutMe) missing.push("About Me");
                if (!hasStandardRate) missing.push("Standard Lending Rate (Hourly Rate tab)");
                if (!hasOvertimeRate) missing.push("Overtime Lending Rate (Hourly Rate tab)");
                return NextResponse.json(
                    { error: `Cannot approve profile: Worker is missing required fields (${missing.join(", ")}).` },
                    { status: 400 }
                );
            }

            await (adminSupabase.from('users') as any)
                .update({
                    user_state: 'Profile_Complete',
                    updated_at: new Date().toISOString()
                })
                .eq('id', workerId);

            // Send in-app notification to the approved worker
            await (adminSupabase.from('notifications') as any).insert({
                user_id: workerId,
                title: "Profile Approved & Verified",
                message: "Your company administrator has approved your onboarding profile and configured your marketplace lending rates.",
                type: "team_member_joined",
                action_url: "/app/profile",
                read: false,
                created_at: new Date().toISOString()
            });
        }

        // If reject flag is true, send worker back to Pending_Profile state so they can revise
        if (reject) {
            await (adminSupabase.from('users') as any)
                .update({
                    user_state: 'Profile_Rejected',
                    updated_at: new Date().toISOString()
                })
                .eq('id', workerId);

            // Notify the worker that their profile needs revision (include admin's note if provided)
            const baseMessage = "Your company administrator has reviewed your profile and requires some changes before approval.";
            const fullMessage = rejectNote
                ? `${baseMessage}\n\nNote from your administrator: ${rejectNote}`
                : `${baseMessage} Please review your profile and resubmit.`;

            await (adminSupabase.from('notifications') as any).insert({
                user_id: workerId,
                title: "Profile Needs Revision",
                message: fullMessage,
                type: "team_member_joined",
                action_url: "/app/profile",
                read: false,
                created_at: new Date().toISOString()
            });
        }

        return NextResponse.json({ success: true });

    } catch (error: any) {
        console.error("Employee edit error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
