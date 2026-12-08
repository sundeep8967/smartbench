import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
    const authHeader = req.headers.get("authorization");
    if (!process.env.VERCEL_CRON_SECRET || authHeader !== `Bearer ${process.env.VERCEL_CRON_SECRET}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const admin = await createAdminClient();
        const todayStr = new Date().toISOString().split("T")[0];
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const { data: bookings, error: bookingsErr } = await (admin as any)
            .from("bookings")
            .select("id, worker_id, project_id, borrower_company_id, shift_end_time, start_date, end_date")
            .in("status", ["Confirmed", "Active"])
            .lte("start_date", todayStr)
            .gte("end_date", todayStr);

        if (bookingsErr) {
            return NextResponse.json({ error: bookingsErr.message }, { status: 500 });
        }

        let alertsSent = 0;
        const now = Date.now();

        for (const b of bookings || []) {
            if (!b.shift_end_time || !b.worker_id) continue;
            const rawEnd = String(b.shift_end_time);
            const endIso = rawEnd.includes("T") ? rawEnd : `${todayStr}T${rawEnd}`;
            const shiftEndMs = new Date(endIso).getTime();
            // Only flag shifts that ended at least 30 minutes ago
            if (isNaN(shiftEndMs) || now - shiftEndMs < 30 * 60 * 1000) continue;

            const { data: entries } = await admin
                .from("time_entries")
                .select("id, clock_out")
                .eq("user_id", b.worker_id)
                .eq("project_id", b.project_id)
                .gte("clock_in", todayStart.toISOString())
                .limit(1);

            const entry = entries?.[0];
            if (entry?.clock_out) continue;

            const { data: existingAlert } = await (admin as any)
                .from("notifications")
                .select("id")
                .eq("user_id", b.worker_id)
                .eq("type", "missing_timesheet")
                .gte("created_at", todayStart.toISOString())
                .limit(1);

            if (existingAlert && existingAlert.length > 0) continue;

            // Notify worker about missing clock-out / timesheet
            const { error: notifErr } = await (admin as any).from("notifications").insert({
                user_id: b.worker_id,
                type: "missing_timesheet",
                title: "Missing Timesheet / Clock-Out",
                message: entry
                    ? "Your shift has ended, but you haven't clocked out yet. Please submit your clock-out."
                    : "Your shift has ended with no clock-in/timesheet recorded. Please contact your supervisor.",
                action_url: "/app/time-clock",
                read: false,
            });
            if (!notifErr) {
                alertsSent++;
                if (entry?.id) {
                    await (admin as any)
                        .from("time_entries")
                        .update({ missing_prompted_at: new Date().toISOString() })
                        .eq("id", entry.id);
                }
            }
        }

        return NextResponse.json({ success: true, alerts_sent: alertsSent });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
