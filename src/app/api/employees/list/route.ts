import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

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
            minimum_shift_length_hours,
            hourly_rate,
            trial_policy,
            no_show_fee_hours,
            cancellation_tier_id,
        } = body;

        if (!workerId || minimum_shift_length_hours === undefined || hourly_rate === undefined || Number(hourly_rate) <= 0) {
            return NextResponse.json({ error: "A valid positive lending rate is required to list this worker on the Marketplace." }, { status: 400 });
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
            .maybeSingle();

        if (!workerMember) {
            return NextResponse.json({ error: "Worker does not belong to your company" }, { status: 403 });
        }

        // Check if user state is Profile_Complete
        const { data: workerUser } = await adminSupabase
            .from('users')
            .select('user_state, full_name, mobile_number')
            .eq('id', workerId)
            .single();

        const workerRolesLower = ((workerMember.roles || []) as string[]).map((r: string) => String(r).toLowerCase());
        const isWorkerAdminOrManager = workerRolesLower.some(r => ['admin', 'superadmin', 'manager', 'supervisor'].includes(r));

        if (!workerUser || workerUser.user_state !== 'Profile_Complete') {
            // Admins/Managers: If their required profile fields are filled, auto-promote to Profile_Complete
            if (isWorkerAdminOrManager) {
                const { data: wp } = await adminSupabase
                    .from('worker_profiles')
                    .select('home_zip_code, home_city, languages')
                    .eq('user_id', workerId)
                    .maybeSingle();

                const hasEnglish = Array.isArray(wp?.languages)
                    ? wp.languages.some((l: any) => l.name === 'English' && l.proficiency)
                    : false;

                const isReady = Boolean(
                    workerUser?.full_name?.trim() &&
                    workerUser?.mobile_number?.trim() &&
                    (wp?.home_zip_code?.trim() || wp?.home_city?.trim()) &&
                    hasEnglish
                );

                if (isReady) {
                    await (adminSupabase.from('users') as any)
                        .update({ user_state: 'Profile_Complete', updated_at: new Date().toISOString() })
                        .eq('id', workerId);
                } else {
                    return NextResponse.json({ error: "Cannot list worker: Worker profile fields are incomplete." }, { status: 400 });
                }
            } else {
                return NextResponse.json({ error: `Worker profile must be complete before listing. Current status: ${workerUser?.user_state || 'Unknown'}.` }, { status: 400 });
            }
        }

        // Validate that worker has a Primary Role configured
        const { data: primaryRole } = await supabase
            .from('worker_roles')
            .select('id, trade_id, role_id')
            .eq('worker_id', workerId)
            .eq('role_type', 'primary')
            .maybeSingle();

        if (!primaryRole || !primaryRole.trade_id || !primaryRole.role_id) {
            return NextResponse.json({ error: "Cannot list worker: Worker must select a Primary Trade & Role in their profile before listing." }, { status: 400 });
        }

        // Check if company has active GL, WC, and Automobile Liability insurance (with 3-day safety gate)
        const { data: policies } = await supabase
            .from('insurance_policies')
            .select('insurance_type, expiration_date, is_self_certified_by_lender')
            .eq('company_id', companyMember.company_id)
            .eq('is_active', true);

        const minValidDate = new Date();
        minValidDate.setDate(minValidDate.getDate() + 3);
        const minValidDateStr = minValidDate.toISOString().split('T')[0];

        const isPolicyValid = (p: any) =>
            Boolean(p.is_self_certified_by_lender) || (Boolean(p.expiration_date) && p.expiration_date > minValidDateStr);

        const hasValidGL = policies?.some(p =>
            (p.insurance_type === 'General Liability' || p.insurance_type === 'General_Liability') &&
            isPolicyValid(p)
        );
        const hasValidWC = policies?.some(p =>
            (p.insurance_type === 'Workers Compensation' || p.insurance_type === 'Workers_Compensation' || p.insurance_type === "Workers' Compensation" || p.insurance_type === "Workers Comp") &&
            isPolicyValid(p)
        );
        const hasValidAuto = policies?.some(p =>
            (p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Automobile_Liability' || p.insurance_type === 'Commercial_Auto' || p.insurance_type === 'Commercial Auto' || p.insurance_type === 'Auto_Liability') &&
            isPolicyValid(p)
        );

        if (!hasValidGL || !hasValidWC || !hasValidAuto) {
            const missing = [];
            if (!hasValidGL) missing.push("General Liability");
            if (!hasValidWC) missing.push("Workers' Compensation");
            if (!hasValidAuto) missing.push("Automobile Liability");
            return NextResponse.json({
                error: `Cannot list worker. Lender company must have active ${missing.join(", ")} insurance expiring more than 3 days in the future. Please update your insurance settings.`
            }, { status: 403 });
        }

        // Require at least 1 available day marked on the worker's Availability calendar before listing
        const { data: existingAvail } = await (adminSupabase as any)
            .from('worker_availability')
            .select('available_dates')
            .eq('worker_id', workerId)
            .eq('company_id', companyMember.company_id)
            .maybeSingle();

        const availableDatesCount = Array.isArray(existingAvail?.available_dates) ? existingAvail.available_dates.length : 0;
        if (availableDatesCount === 0) {
            return NextResponse.json({
                error: "Calendar availability is required: please mark at least 1 available day in the Availability tab before listing this employee."
            }, { status: 400 });
        }

        // Upsert worker availability
        const availabilityPayload: Record<string, any> = {
            worker_id: workerId,
            company_id: companyMember.company_id,
            availability_mode: 'active',
            is_active: true,
            minimum_shift_length_hours: minimum_shift_length_hours,
        };
        if (trial_policy !== undefined) availabilityPayload.trial_policy = trial_policy;
        if (no_show_fee_hours !== undefined) availabilityPayload.no_show_fee_hours = no_show_fee_hours;
        if (cancellation_tier_id !== undefined) availabilityPayload.cancellation_tier_id = cancellation_tier_id || null;

        const { error: availabilityError } = await (adminSupabase as any)
            .from('worker_availability')
            .upsert(availabilityPayload, {
                onConflict: 'worker_id,company_id'
            });

        if (availabilityError) {
            console.error("Error upserting worker availability:", availabilityError);
            return NextResponse.json({ error: "Failed to update availability" }, { status: 500 });
        }

        // Upsert worker rate
        const { error: rateError } = await (adminSupabase as any)
            .from('worker_rates')
            .upsert({
                worker_id: workerId,
                company_id: companyMember.company_id,
                hourly_rate: hourly_rate
            }, {
                onConflict: 'worker_id,company_id'
            });

        if (rateError) {
            console.error("Error upserting worker rate:", rateError);
            return NextResponse.json({ error: "Failed to save lending rate" }, { status: 500 });
        }

        // Update user state to Listed using admin client (bypasses users RLS)
        const { error: userStateError } = await (adminSupabase as any)
            .from('users')
            .update({ user_state: 'Listed', updated_at: new Date().toISOString() })
            .eq('id', workerId);

        if (userStateError) {
            console.error("Error updating user state:", userStateError);
        }

        return NextResponse.json({ success: true });

    } catch (error: any) {
        console.error("Listing error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { workerId } = body;

        if (!workerId) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        // Verify the current user belongs to a company that this worker also belongs to
        const companyMember = await getTenantContext(supabase, user.id);

        if (!companyMember) {
            return NextResponse.json({ error: "No active company found for user" }, { status: 403 });
        }

        const { data: workerMember } = await supabase
            .from('company_members')
            .select('id')
            .eq('user_id', workerId)
            .eq('company_id', companyMember.company_id)
            .maybeSingle();

        if (!workerMember) {
            return NextResponse.json({ error: "Worker does not belong to your company" }, { status: 403 });
        }

        // Update worker availability to inactive (unlisted from marketplace)
        const { error: availabilityError } = await (adminSupabase as any)
            .from('worker_availability')
            .update({ is_active: false })
            .eq('worker_id', workerId)
            .eq('company_id', companyMember.company_id);

        if (availabilityError) {
            console.error("Error unlisting worker availability:", availabilityError);
            return NextResponse.json({ error: "Failed to update availability" }, { status: 500 });
        }

        // Revert user state back to Profile_Complete using admin client (worker remains active in company)
        const { error: userStateError } = await (adminSupabase as any)
            .from('users')
            .update({ user_state: 'Profile_Complete', updated_at: new Date().toISOString() })
            .eq('id', workerId);

        if (userStateError) {
            console.error("Error reverting user state:", userStateError);
        }

        return NextResponse.json({ success: true });

    } catch (error: any) {
        console.error("Unlisting error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
