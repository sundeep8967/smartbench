import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

/**
 * POST /api/admin/force-close-shift
 * Body: { time_entry_id: string }
 *
 * Force-closes a stuck Active time_entry (sets clock_out = now, status = Pending_Verification)
 * and auto-completes its booking if the booking's end_date has passed.
 * Requires admin or superadmin role.
 */
export async function POST(req: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);
    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const isAdmin = member.roles?.some((r: string) =>
        ["admin", "superadmin"].includes(r.toLowerCase())
    );
    if (!isAdmin) return NextResponse.json({ error: "Forbidden: admin only" }, { status: 403 });

    const body = await req.json();
    const { time_entry_id } = body;
    if (!time_entry_id) return NextResponse.json({ error: "time_entry_id required" }, { status: 400 });

    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const autoApprovalAt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();

    // Fetch the entry first
    const { data: entry, error: fetchErr } = await supabase
        .from('time_entries')
        .select('id, status, clock_out, booking_id, user_id, clock_in')
        .eq('id', time_entry_id)
        .single();

    if (fetchErr || !entry) {
        return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
    }

    if (entry.clock_out) {
        return NextResponse.json({ error: "This entry already has a clock_out — not stuck." }, { status: 409 });
    }

    // Force clock-out
    const { error: updateErr } = await supabase
        .from('time_entries')
        .update({
            clock_out: now,
            system_clock_out: now,
            status: 'Pending_Verification',
            auto_approval_at: autoApprovalAt,
            notes: `[Force-closed by admin ${user.email} at ${now}]`,
            updated_at: now,
        } as any)
        .eq('id', time_entry_id);

    if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // Auto-complete booking if its end_date has passed
    let bookingUpdated = false;
    if (entry.booking_id) {
        const { data: bk } = await supabase
            .from('bookings')
            .select('id, end_date, status')
            .eq('id', entry.booking_id)
            .single();

        if (bk && (bk.status === 'Active' || bk.status === 'active') && bk.end_date <= today) {
            const { data: stillActive } = await supabase
                .from('time_entries')
                .select('id')
                .eq('booking_id', entry.booking_id)
                .eq('status', 'Active')
                .is('clock_out', null)
                .limit(1);

            if (!stillActive || stillActive.length === 0) {
                const { error: bkErr } = await supabase
                    .from('bookings')
                    .update({ status: 'Completed' })
                    .eq('id', entry.booking_id);
                if (!bkErr) bookingUpdated = true;
            }
        }
    }

    return NextResponse.json({
        success: true,
        time_entry_id,
        clock_out: now,
        booking_completed: bookingUpdated,
    });
}
