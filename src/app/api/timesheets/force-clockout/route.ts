import { NextRequest, NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

/**
 * POST /api/timesheets/force-clockout
 * 
 * Supervisor/Admin can force clock out a worker who forgot to clock out.
 * Body: { user_id, time_entry_id, actual_clock_out? }
 */
export async function POST(req: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Verify the actor has supervisor/admin role
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
    const rolesLower = memberRoles.map(r => r.toLowerCase());
    const allowedRoles = ["superadmin", "admin", "manager", "supervisor"];
    if (!rolesLower.some(r => allowedRoles.includes(r))) {
        return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const body = await req.json();
    const { time_entry_id, actual_clock_out } = body;

    if (!time_entry_id) {
        return NextResponse.json({ error: "time_entry_id required" }, { status: 400 });
    }

    const clockOut = actual_clock_out ? new Date(actual_clock_out) : new Date();
    const autoApprovalAt = new Date(clockOut.getTime() + 4 * 60 * 60 * 1000);

    const { createAdminClient: getAdminClient } = await import("@/lib/supabase/server");
    const adminSupabase = await getAdminClient();

    // Verify target entry exists and belongs to lender or borrower company
    const { data: targetEntry, error: targetError } = await adminSupabase
        .from("time_entries")
        .select("id, company_id, booking_id, status, booking:bookings(borrower_company_id, lender_company_id)")
        .eq("id", time_entry_id)
        .maybeSingle();

    if (targetError || !targetEntry) {
        return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
    }

    if (targetEntry.status !== "Active") {
        return NextResponse.json({ error: "Shift is not active" }, { status: 400 });
    }

    const bookingData = (targetEntry as any).booking;
    const isLender = targetEntry.company_id === member.company_id || bookingData?.lender_company_id === member.company_id;
    const isBorrower = bookingData?.borrower_company_id === member.company_id;

    if (!isLender && !isBorrower) {
        return NextResponse.json({ error: "Forbidden: Not authorized to manage this shift" }, { status: 403 });
    }

    // Force clock out
    const { data, error } = await adminSupabase
        .from("time_entries")
        .update({
            clock_out: clockOut.toISOString(),
            status: "Pending_Verification",
            auto_approval_at: autoApprovalAt.toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq("id", time_entry_id)
        .select()
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "No active shift found for that entry ID" }, { status: 404 });

    return NextResponse.json({
        success: true,
        message: `Worker force-clocked out at ${clockOut.toLocaleTimeString()}`,
        time_entry: data,
    });
}
