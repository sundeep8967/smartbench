import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

// GET /api/workers/availability?worker_id=xxx
export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workerId = searchParams.get("worker_id") || user.id;

    const { data: availability, error } = await supabase
        .from("worker_availability")
        .select("*")
        .eq("worker_id", workerId)
        .eq("is_active", true)
        .order("start_date", { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const member = await getTenantContext(supabase, user.id);
    let defaultRecallNoticeDays = 3;
    if (member?.company_id) {
        const { data: companyData } = await supabase
            .from("companies")
            .select("recall_notice_days")
            .eq("id", member.company_id)
            .maybeSingle();
        if (companyData && companyData.recall_notice_days !== null && companyData.recall_notice_days !== undefined) {
            defaultRecallNoticeDays = Math.max(3, Number(companyData.recall_notice_days));
        }
    }

    // Fetch confirmed/pending bookings for this worker so the calendar can show booked days in blue
    const { data: bookings } = await supabase
        .from("bookings")
        .select("start_date, end_date, status")
        .eq("worker_id", workerId)
        .in("status", ["Confirmed", "Pending"]);

    // Expand booking date ranges into individual ISO date strings
    const bookedDates: string[] = [];
    for (const booking of bookings || []) {
        if (!booking.start_date) continue;
        const cur = new Date(booking.start_date);
        const end = booking.end_date ? new Date(booking.end_date) : cur;
        while (cur <= end) {
            bookedDates.push(cur.toISOString().split("T")[0]);
            cur.setDate(cur.getDate() + 1);
        }
    }

    return NextResponse.json({
        availability: availability || [],
        default_recall_notice_days: defaultRecallNoticeDays,
        booked_dates: Array.from(new Set(bookedDates)),
    });
}

// POST /api/workers/availability — Set available dates
export async function POST(request: NextRequest) {
    const supabase = await createClient();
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

    // Derive start/end from available_dates for backward compat columns
    const sortedDates = [...(available_dates || [])].sort();
    const derivedStart = sortedDates[0] || new Date().toISOString().split("T")[0];
    const derivedEnd = sortedDates[sortedDates.length - 1] || null;

    const { data, error } = await supabase
        .from("worker_availability")
        .upsert({
            worker_id: targetWorkerId,
            company_id: member.company_id,
            availability_mode: "available",
            start_date: derivedStart,
            end_date: derivedEnd,
            available_dates: available_dates || [],
            blocked_dates: [],           // legacy field — no longer used
            recall_notice_days: targetRecallNoticeDays,
            minimum_shift_length_hours: minimum_shift_length_hours || 4,
            is_active: true,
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
