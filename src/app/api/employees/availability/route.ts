import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export const dynamic = 'force-dynamic';

// GET /api/workers/availability?worker_id=xxx
export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workerId = searchParams.get("worker_id") || user.id;

    // Use admin client to read availability and bookings to prevent cross-tenant RLS masking
    const { data: availability, error } = await adminSupabase
        .from("worker_availability")
        .select("*")
        .eq("worker_id", workerId)
        .eq("is_active", true)
        .order("start_date", { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const member = await getTenantContext(supabase, user.id);
    let defaultRecallNoticeDays = 3;
    if (member?.company_id) {
        const { data: companyData } = await adminSupabase
            .from("companies")
            .select("recall_notice_days")
            .eq("id", member.company_id)
            .maybeSingle();
        if (companyData && companyData.recall_notice_days !== null && companyData.recall_notice_days !== undefined) {
            defaultRecallNoticeDays = Math.max(3, Number(companyData.recall_notice_days));
        }
    }

    // Fetch active/confirmed/pending bookings for this worker so the calendar can show booked days in blue
    // Cancelled bookings are strictly excluded so dates are released immediately
    const { data: bookings } = await (adminSupabase as any)
        .from("bookings")
        .select("start_date, end_date, status")
        .eq("worker_id", workerId)
        .in("status", ["Confirmed", "Pending", "Active", "confirmed", "pending", "active"]);

    // Expand booking date ranges into individual ISO date strings using UTC arithmetic
    const bookedDates: string[] = [];
    for (const booking of bookings || []) {
        if (!booking.start_date) continue;
        const startStr = String(booking.start_date).slice(0, 10);
        const endStr = String(booking.end_date || booking.start_date).slice(0, 10);

        // Check if start_date and end_date represent a single day shift (including UTC rollover within ~30 hours)
        const s = String(booking.start_date).trim();
        const e = String(booking.end_date || booking.start_date).trim();
        const sNorm = /[+-]\d{2}$/.test(s) ? s + ":00" : s;
        const eNorm = /[+-]\d{2}$/.test(e) ? e + ":00" : e;
        const sDt = new Date(sNorm);
        const eDt = new Date(eNorm);
        const isSingleDayHeuristic = !isNaN(sDt.getTime()) && !isNaN(eDt.getTime()) && Math.abs(eDt.getTime() - sDt.getTime()) <= 30 * 60 * 60 * 1000;

        if (startStr === endStr || isSingleDayHeuristic) {
            bookedDates.push(startStr);
            continue;
        }

        const cur = new Date(startStr + "T00:00:00.000Z");
        const end = new Date(endStr + "T00:00:00.000Z");
        while (cur <= end) {
            bookedDates.push(cur.toISOString().slice(0, 10));
            cur.setUTCDate(cur.getUTCDate() + 1);
        }
    }

    const todayIso = new Date().toISOString().split("T")[0];
    const sanitizedAvailability = (availability || []).map((avail: any) => ({
        ...avail,
        available_dates: Array.isArray(avail.available_dates)
            ? avail.available_dates.filter((d: string) => typeof d === "string" && d.slice(0, 10) >= todayIso)
            : [],
    }));

    return NextResponse.json(
        {
            availability: sanitizedAvailability,
            default_recall_notice_days: defaultRecallNoticeDays,
            booked_dates: Array.from(new Set(bookedDates)),
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
}

// POST /api/workers/availability — Set available dates
export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const body = await request.json();
    const { worker_id, available_dates, recall_notice_days, minimum_shift_length_hours } = body;
    const targetWorkerId = worker_id || user.id;

    // Only managers, admins, supervisors, and superadmins can list/manage worker availability
    const userRoles = Array.isArray(member.roles) ? (member.roles as any[]).map((r: any) => String(r).toLowerCase()) : [];
    const isAuthorizedLender = userRoles.some((r: string) =>
        ['superadmin', 'admin', 'manager', 'supervisor'].includes(r)
    );

    if (!isAuthorizedLender) {
        return NextResponse.json({
            error: "Forbidden. Field workers cannot manage marketplace availability. Only managers and admins can list workers."
        }, { status: 403 });
    }

    // If recall_notice_days is not provided, fetch the company's configured recall_notice_days
    let targetRecallNoticeDays = 3;
    const { data: companyRecord } = await supabase
        .from("companies")
        .select("recall_notice_days")
        .eq("id", member.company_id)
        .maybeSingle();

    if (companyRecord && companyRecord.recall_notice_days !== null && companyRecord.recall_notice_days !== undefined) {
        targetRecallNoticeDays = Math.max(3, Number(companyRecord.recall_notice_days));
    }

    if (recall_notice_days !== undefined && recall_notice_days !== null && recall_notice_days !== "") {
        targetRecallNoticeDays = Math.max(3, Number(recall_notice_days));
    }

    // Verify the admin has permission to modify this worker's availability
    if (targetWorkerId !== user.id) {
        const { data: targetMember } = await supabase
            .from("company_members")
            .select("company_id")
            .eq("user_id", targetWorkerId)
            .eq("status", "Active")
            .maybeSingle();

        if (!targetMember || targetMember.company_id !== member.company_id) {
            return NextResponse.json({ error: "Not authorized to modify this worker" }, { status: 403 });
        }
    }

    // Clean past dates so historical expired dates are not persisted as available days
    const todayIso = new Date().toISOString().split("T")[0];
    const cleanedAvailableDates = Array.isArray(available_dates)
        ? Array.from(new Set(available_dates.filter((d: string) => typeof d === "string" && d.slice(0, 10) >= todayIso))).sort()
        : [];

    // Verification Gates when activating availability dates:
    // 1. Mandatory Insurance Gate (GL, WC, Auto)
    // 2. Worker Profile Approval Gate (user_state must be 'Profile_Complete' or 'Listed')
    // 3. Worker Lending Rate Gate (hourly_rate in worker_rates must be > 0)
    // 4. Worker Marketplace Profile Gate (travel radius, shift times, tools, about me)
    if (cleanedAvailableDates.length > 0) {
        // Fetch worker user state, rate, and profile
        const [userCheck, rateCheck, profileCheck, insuranceCheck] = await Promise.all([
            (adminSupabase.from("users") as any)
                .select("id, full_name, user_state, is_banned")
                .eq("id", targetWorkerId)
                .maybeSingle(),
            adminSupabase
                .from("worker_rates")
                .select("hourly_rate")
                .eq("worker_id", targetWorkerId)
                .eq("company_id", member.company_id)
                .maybeSingle(),
            (adminSupabase.from("worker_profiles") as any)
                .select("travel_radius_miles, max_travel_distance_miles, earliest_start_time, latest_end_time, tools_equipment, about_me, skills")
                .eq("user_id", targetWorkerId)
                .maybeSingle(),
            adminSupabase
                .from("insurance_policies")
                .select("insurance_type, expiration_date, is_active, is_self_certified_by_lender")
                .eq("company_id", member.company_id)
                .eq("is_active", true),
        ]);

        const workerUser = userCheck?.data;
        const workerRate = rateCheck?.data;
        const workerProfile = profileCheck?.data;
        const insuranceRows = insuranceCheck?.data || [];

        // Check 1: User state approval
        const approvedStates = ['Profile_Complete', 'Listed'];
        if (!workerUser || !approvedStates.includes(workerUser.user_state)) {
            const currentStatus = workerUser?.user_state || 'Pending_Profile';
            return NextResponse.json({
                error: `Cannot publish calendar availability to marketplace: Worker profile has not been approved by an administrator yet (current status: ${currentStatus}). Please review and approve their profile first.`
            }, { status: 400 });
        }

        // Check 2: Lending rate configured
        const hourlyRateNum = Number(workerRate?.hourly_rate);
        if (!workerRate || isNaN(hourlyRateNum) || hourlyRateNum <= 0) {
            return NextResponse.json({
                error: "Cannot publish calendar availability to marketplace: An hourly lending rate has not been configured for this worker. Please set a valid hourly rate in the worker's financial settings first."
            }, { status: 400 });
        }

        // Check 3: Marketplace preferences complete
        const travelRadius = workerProfile?.travel_radius_miles ?? workerProfile?.max_travel_distance_miles;
        const hasTravelRadius = typeof travelRadius === 'number' && travelRadius > 0;
        const hasShiftTimes = Boolean(workerProfile?.earliest_start_time && workerProfile?.latest_end_time);
        const hasTools = Boolean(workerProfile?.tools_equipment?.trim());
        const hasAboutMe = Boolean(
            workerProfile?.about_me?.trim() ||
            (workerProfile?.skills?.about_me && typeof workerProfile.skills.about_me === 'string' && workerProfile.skills.about_me.trim())
        );

        if (!hasTravelRadius || !hasShiftTimes || !hasTools || !hasAboutMe) {
            const missingMarketplace = [];
            if (!hasTravelRadius) missingMarketplace.push("Travel Radius");
            if (!hasShiftTimes) missingMarketplace.push("Start & End Times");
            if (!hasTools) missingMarketplace.push("Tools & Equipment");
            if (!hasAboutMe) missingMarketplace.push("About Me");
            return NextResponse.json({
                error: `Cannot publish calendar availability to marketplace: Worker has incomplete marketplace preferences (${missingMarketplace.join(", ")}).`
            }, { status: 400 });
        }

        // Check 4: Insurance
        const now = new Date();
        const isPolicyValid = (p: any) =>
            Boolean(p.is_self_certified_by_lender) || (Boolean(p.expiration_date) && new Date(p.expiration_date) > now);

        const policies = insuranceRows;
        const hasGL = policies.some((p: any) =>
            (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && isPolicyValid(p)
        );
        const hasWC = policies.some((p: any) =>
            (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation' || p.insurance_type === "Workers' Compensation" || p.insurance_type === 'Workers Comp') && isPolicyValid(p)
        );
        const hasAuto = policies.some((p: any) =>
            (p.insurance_type === 'Automobile_Liability' || p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Commercial_Auto' || p.insurance_type === 'Commercial Auto' || p.insurance_type === 'Auto_Liability') && isPolicyValid(p)
        );

        if (!hasGL || !hasWC || !hasAuto) {
            const missing = [];
            if (!hasGL) missing.push("General Liability");
            if (!hasWC) missing.push("Workers' Compensation");
            if (!hasAuto) missing.push("Automobile Liability");
            return NextResponse.json({
                error: `Cannot list worker on the marketplace: Your company lacks active ${missing.join(" and ")} insurance coverage. Please upload proof of insurance in Settings > Insurance.`
            }, { status: 400 });
        }
    }

    // Derive start/end from available_dates for backward compat columns
    const derivedStart = cleanedAvailableDates[0] || new Date().toISOString().split("T")[0];
    const derivedEnd = cleanedAvailableDates[cleanedAvailableDates.length - 1] || null;

    const { data, error } = await supabase
        .from("worker_availability")
        .upsert({
            worker_id: targetWorkerId,
            company_id: member.company_id,
            availability_mode: "available",
            start_date: derivedStart,
            end_date: derivedEnd,
            available_dates: cleanedAvailableDates,
            blocked_dates: [],           // legacy field — no longer used
            recall_notice_days: targetRecallNoticeDays,
            minimum_shift_length_hours: minimum_shift_length_hours || 4,
            is_active: cleanedAvailableDates.length > 0,
            updated_at: new Date().toISOString()
        }, {
            onConflict: 'worker_id,company_id'
        })
        .select()
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, data });
}

// DELETE /api/workers/availability — Clear availability (mark as inactive)
export async function DELETE(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const userRoles = Array.isArray(member.roles) ? (member.roles as any[]).map((r: any) => String(r).toLowerCase()) : [];
    const isAuthorizedLender = userRoles.some((r: string) =>
        ['superadmin', 'admin', 'manager', 'supervisor'].includes(r)
    );

    if (!isAuthorizedLender) {
        return NextResponse.json({
            error: "Forbidden. Field workers cannot manage marketplace availability. Only managers and admins can list/delist workers."
        }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const targetWorkerId = body.worker_id || user.id;

    if (targetWorkerId !== user.id) {
        const { data: targetMember } = await supabase
            .from("company_members")
            .select("company_id")
            .eq("user_id", targetWorkerId)
            .eq("status", "Active")
            .maybeSingle();

        if (!targetMember || targetMember.company_id !== member.company_id) {
            return NextResponse.json({ error: "Not authorized to modify this worker" }, { status: 403 });
        }
    }

    const { error } = await supabase
        .from("worker_availability")
        .update({ is_active: false, available_dates: [] })
        .eq("worker_id", targetWorkerId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
}
