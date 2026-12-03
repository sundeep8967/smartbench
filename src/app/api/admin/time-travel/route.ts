import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { sweepExpiredTimesheets } from "@/lib/services/timesheet-auto-approve";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/time-travel
 *
 * Local testing helper for PO & Devs to simulate time progression and state triggers.
 *
 * Actions:
 *  - advance_time: Shifts chronological timestamps of a booking (and active time entries) backward by N minutes.
 *                  Runs intermediate checks (e.g. SLA timeout, access window, auto-approval).
 *  - trigger_event:
 *      * "unlock_clock_in": shifts start_date to today and shift_start_time to now (within 1h access window).
 *      * "no_show_30m": shifts shift_start_time to 35 minutes ago, so >= 30min no-show claims unlock.
 *      * "shift_completed": forces shift completion / clock-out with calculated hours.
 *      * "expire_sla": sets sla_deadline_at to 5 minutes ago and triggers SLA enforcement.
 *      * "trigger_cron": runs specific background cron jobs directly (auto_approve, sla_enforcement, wednesday_payout).
 */
export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        // Superadmin or Admin check
        const { data: memberData } = await supabase
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
        const rolesLower = allRoles.map((r: string) => r.toLowerCase());
        const isAuthorized = rolesLower.some((r: string) => ["superadmin", "admin"].includes(r));
        if (!isAuthorized) {
            return NextResponse.json({ error: "Forbidden: Superadmin or Admin only" }, { status: 403 });
        }

        const body = await req.json();
        const { action, booking_id, minutes, event_type, cron_name } = body;

        const adminDb = createAdminClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        const now = new Date();
        const todayStr = now.toISOString().split("T")[0];

        // ─────────────────────────────────────────────────────────────────────────────
        // 1. Direct Cron Trigger
        // ─────────────────────────────────────────────────────────────────────────────
        if (action === "trigger_cron") {
            const cronSecret = process.env.VERCEL_CRON_SECRET || "dev-cron-secret";
            const host = req.headers.get("host") || "localhost:3000";
            const protocol = host.startsWith("localhost") ? "http" : "https";

            let endpoint = "";
            if (cron_name === "auto_approve") endpoint = "/api/cron/auto-approve-timesheets";
            else if (cron_name === "sla_enforcement") endpoint = "/api/cron/sla-enforcement";
            else if (cron_name === "wednesday_payments") endpoint = "/api/cron/wednesday-payments";
            else if (cron_name === "insurance_monitor") endpoint = "/api/cron/insurance-monitor";
            else {
                return NextResponse.json({ error: `Unknown cron: ${cron_name}` }, { status: 400 });
            }

            try {
                const cronRes = await fetch(`${protocol}://${host}${endpoint}`, {
                    headers: { Authorization: `Bearer ${cronSecret}` },
                });
                const cronData = await cronRes.json().catch(() => ({ status: cronRes.status }));
                return NextResponse.json({
                    success: true,
                    message: `Cron ${cron_name} executed`,
                    cron_result: cronData,
                });
            } catch (err: any) {
                return NextResponse.json({ error: `Failed to trigger cron: ${err.message}` }, { status: 500 });
            }
        }

        // ─────────────────────────────────────────────────────────────────────────────
        // Booking-Specific Actions
        // ─────────────────────────────────────────────────────────────────────────────
        if (!booking_id) {
            return NextResponse.json({ error: "booking_id is required" }, { status: 400 });
        }

        // Fetch booking
        const { data: booking, error: bErr } = await adminDb
            .from("bookings")
            .select("*")
            .eq("id", booking_id)
            .single();

        if (bErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        // ─────────────────────────────────────────────────────────────────────────────
        // 2. State Triggers (One-Click Testing Shortcuts)
        // ─────────────────────────────────────────────────────────────────────────────
        if (action === "trigger_event") {
            if (event_type === "unlock_clock_in") {
                // Unlock clock-in: Ensure start_date encompasses today, and set shift_start_time to now
                const currentH = String(now.getHours()).padStart(2, "0");
                const currentM = String(now.getMinutes()).padStart(2, "0");
                const shiftStartTime = `${currentH}:${currentM}:00`;

                const updatePayload: any = {
                    start_date: todayStr,
                    shift_start_time: shiftStartTime,
                    updated_at: now.toISOString(),
                };
                if (new Date(booking.end_date) < new Date(todayStr)) {
                    updatePayload.end_date = todayStr;
                }
                if (booking.status === "Pending") {
                    updatePayload.status = "Confirmed";
                }

                await adminDb.from("bookings").update(updatePayload).eq("id", booking_id);

                return NextResponse.json({
                    success: true,
                    message: "Clock-in unlocked! Start date set to today and scheduled shift start synced to right now.",
                });
            }

            if (event_type === "no_show_30m") {
                // Set scheduled start to 35 minutes ago today so >= 30m no-show claim threshold is satisfied
                const thirtyFiveMinAgo = new Date(now.getTime() - 35 * 60 * 1000);
                const shH = String(thirtyFiveMinAgo.getHours()).padStart(2, "0");
                const shM = String(thirtyFiveMinAgo.getMinutes()).padStart(2, "0");
                const shiftStartTime = `${shH}:${shM}:00`;

                await adminDb
                    .from("bookings")
                    .update({
                        start_date: todayStr,
                        shift_start_time: shiftStartTime,
                        updated_at: now.toISOString(),
                    })
                    .eq("id", booking_id);

                return NextResponse.json({
                    success: true,
                    message: "Fast-forwarded past 30-min No-Show threshold! Shift start set to 35 min ago.",
                });
            }

            if (event_type === "shift_completed") {
                // Find any active time entry or create a completed 8h shift entry
                const { data: activeEntry } = await adminDb
                    .from("time_entries")
                    .select("*")
                    .eq("booking_id", booking_id)
                    .is("clock_out", null)
                    .maybeSingle();

                const eightHoursAgo = new Date(now.getTime() - 8 * 60 * 60 * 1000).toISOString();
                const nowIso = now.toISOString();
                const autoApprovalAt = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString();

                if (activeEntry) {
                    await adminDb
                        .from("time_entries")
                        .update({
                            clock_out: nowIso,
                            system_clock_out: nowIso,
                            status: "Pending_Verification",
                            auto_approval_at: autoApprovalAt,
                            total_hours: 8,
                            regular_hours: 8,
                            overtime_hours: 0,
                            updated_at: nowIso,
                        })
                        .eq("id", activeEntry.id);
                } else {
                    await adminDb.from("time_entries").insert({
                        booking_id: booking_id,
                        user_id: booking.worker_id,
                        company_id: booking.borrower_company_id,
                        clock_in: eightHoursAgo,
                        clock_out: nowIso,
                        status: "Pending_Verification",
                        auto_approval_at: autoApprovalAt,
                        total_hours: 8,
                        regular_hours: 8,
                        overtime_hours: 0,
                    });
                }

                await adminDb
                    .from("bookings")
                    .update({
                        status: "Active",
                        updated_at: nowIso,
                    })
                    .eq("id", booking_id);

                return NextResponse.json({
                    success: true,
                    message: "Shift marked as completed (8 hrs recorded). Ready for supervisor/borrower verification!",
                });
            }

            if (event_type === "expire_sla") {
                // Set SLA deadline to 5 minutes ago and mark pending
                const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
                await adminDb
                    .from("bookings")
                    .update({
                        status: "Pending",
                        sla_deadline_at: fiveMinAgo,
                        updated_at: now.toISOString(),
                    })
                    .eq("id", booking_id);

                return NextResponse.json({
                    success: true,
                    message: "SLA deadline moved to past! Ready to trigger or test auto-cancellation rollback.",
                });
            }

            return NextResponse.json({ error: `Unknown event_type: ${event_type}` }, { status: 400 });
        }

        // ─────────────────────────────────────────────────────────────────────────────
        // 3. Sequential Chronological Stepper (Minutes Advance)
        // ─────────────────────────────────────────────────────────────────────────────
        if (action === "advance_time") {
            const shiftMinutes = Number(minutes);
            if (!shiftMinutes || isNaN(shiftMinutes) || shiftMinutes <= 0) {
                return NextResponse.json({ error: "minutes must be a positive number" }, { status: 400 });
            }

            const shiftMs = shiftMinutes * 60 * 1000;
            const logSteps: string[] = [];

            // 1. Shift Booking Timestamps
            const newCreatedAt = booking.created_at
                ? new Date(new Date(booking.created_at).getTime() - shiftMs).toISOString()
                : null;

            const bookingUpdates: any = {
                created_at: newCreatedAt,
                updated_at: now.toISOString(),
            };

            // If SLA deadline exists, advance it
            if (booking.sla_deadline_at) {
                const newSla = new Date(new Date(booking.sla_deadline_at).getTime() - shiftMs).toISOString();
                bookingUpdates.sla_deadline_at = newSla;
                logSteps.push(`Shifted SLA deadline back by ${shiftMinutes}m (new deadline: ${newSla})`);
            }

            // If time advance shifts across calendar days (>= 24 hours), adjust start_date and end_date proportionally
            const daysToShift = Math.floor(shiftMinutes / 1440);
            if (daysToShift > 0 && booking.start_date) {
                const pad = (n: number) => String(n).padStart(2, "0");
                const formatDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

                const [sY, sM, sD] = booking.start_date.split("-").map(Number);
                const newStartDate = new Date(sY, sM - 1, sD - daysToShift);
                bookingUpdates.start_date = formatDate(newStartDate);
                logSteps.push(`Shifted booking start_date back by ${daysToShift} day(s) to ${bookingUpdates.start_date}`);

                if (booking.end_date) {
                    const [eY, eM, eD] = booking.end_date.split("-").map(Number);
                    const newEndDate = new Date(eY, eM - 1, eD - daysToShift);
                    bookingUpdates.end_date = formatDate(newEndDate);
                    logSteps.push(`Shifted booking end_date back by ${daysToShift} day(s) to ${bookingUpdates.end_date}`);
                }
            }

            // If booking has shift_start_time, shift both shift_start_time and shift_end_time to preserve shift duration
            if (booking.shift_start_time) {
                const [h, m, s] = booking.shift_start_time.split(":").map(Number);
                const shiftDate = new Date(2026, 0, 1, h, m || 0, s || 0);
                shiftDate.setTime(shiftDate.getTime() - shiftMs);
                const newH = String(shiftDate.getHours()).padStart(2, "0");
                const newM = String(shiftDate.getMinutes()).padStart(2, "0");
                bookingUpdates.shift_start_time = `${newH}:${newM}:00`;
                logSteps.push(`Shifted scheduled shift_start_time back to ${bookingUpdates.shift_start_time}`);

                if (booking.shift_end_time) {
                    const [eh, em, es] = booking.shift_end_time.split(":").map(Number);
                    const shiftEndDate = new Date(2026, 0, 1, eh, em || 0, es || 0);
                    shiftEndDate.setTime(shiftEndDate.getTime() - shiftMs);
                    const newEH = String(shiftEndDate.getHours()).padStart(2, "0");
                    const newEM = String(shiftEndDate.getMinutes()).padStart(2, "0");
                    bookingUpdates.shift_end_time = `${newEH}:${newEM}:00`;
                    logSteps.push(`Shifted scheduled shift_end_time back to ${bookingUpdates.shift_end_time}`);
                }
            }

            await adminDb.from("bookings").update(bookingUpdates).eq("id", booking_id);

            // 2. Shift Active or Pending Time Entries for this booking
            const { data: entries } = await adminDb
                .from("time_entries")
                .select("*")
                .eq("booking_id", booking_id);

            if (entries && entries.length > 0) {
                for (const te of entries) {
                    const teUpdates: any = {};
                    if (te.clock_in) {
                        teUpdates.clock_in = new Date(new Date(te.clock_in).getTime() - shiftMs).toISOString();
                    }
                    if (te.system_clock_in) {
                        teUpdates.system_clock_in = new Date(new Date(te.system_clock_in).getTime() - shiftMs).toISOString();
                    }
                    if (te.clock_out) {
                        teUpdates.clock_out = new Date(new Date(te.clock_out).getTime() - shiftMs).toISOString();
                    }
                    if (te.system_clock_out) {
                        teUpdates.system_clock_out = new Date(new Date(te.system_clock_out).getTime() - shiftMs).toISOString();
                    }
                    if (te.break_start) {
                        teUpdates.break_start = new Date(new Date(te.break_start).getTime() - shiftMs).toISOString();
                    }
                    if (te.break_end) {
                        teUpdates.break_end = new Date(new Date(te.break_end).getTime() - shiftMs).toISOString();
                    }
                    if (te.travel_start) {
                        teUpdates.travel_start = new Date(new Date(te.travel_start).getTime() - shiftMs).toISOString();
                    }
                    if (te.submitted_at) {
                        teUpdates.submitted_at = new Date(new Date(te.submitted_at).getTime() - shiftMs).toISOString();
                    }
                    if (te.auto_approval_at) {
                        teUpdates.auto_approval_at = new Date(new Date(te.auto_approval_at).getTime() - shiftMs).toISOString();
                    }
                    if (typeof te.notes === "string" && te.notes.includes("[BREAKS_JSON:")) {
                        const match = te.notes.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
                        if (match?.[1]) {
                            try {
                                const parsedBreaks = JSON.parse(match[1]);
                                if (Array.isArray(parsedBreaks)) {
                                    const shiftedBreaks = parsedBreaks.map((brk: any) => ({
                                        ...brk,
                                        ...(brk?.start ? { start: new Date(new Date(brk.start).getTime() - shiftMs).toISOString() } : {}),
                                        ...(brk?.end ? { end: new Date(new Date(brk.end).getTime() - shiftMs).toISOString() } : {}),
                                    }));
                                    teUpdates.notes = te.notes.replace(
                                        match[0],
                                        `[BREAKS_JSON:${JSON.stringify(shiftedBreaks)}]`
                                    );
                                }
                            } catch {
                                // Leave notes untouched if malformed
                            }
                        }
                    }
                    if (Object.keys(teUpdates).length > 0) {
                        await adminDb.from("time_entries").update(teUpdates).eq("id", te.id);
                    }
                }
                logSteps.push(`Shifted ${entries.length} time entries by ${shiftMinutes}m`);
            }

            // 3. Catch-up evaluation (ensure no intermediate workflows are skipped)
            // If booking is pending and SLA has now expired, run SLA enforcement check
            if (booking.status === "Pending" && bookingUpdates.sla_deadline_at) {
                if (new Date(bookingUpdates.sla_deadline_at) <= now) {
                    logSteps.push(`SLA expired as a result of time jump. Run SLA cron or let auto-canceller process.`);
                }
            }

            // If time entry auto_approval_at has now passed, check if ready for auto-verification
            const { data: readyForAutoApprove } = await adminDb
                .from("time_entries")
                .select("id, auto_approval_at")
                .eq("booking_id", booking_id)
                .in("status", ["Pending", "Pending_Verification"])
                .not("clock_out", "is", null)
                .lte("auto_approval_at", now.toISOString());

            if (readyForAutoApprove && readyForAutoApprove.length > 0) {
                logSteps.push(`${readyForAutoApprove.length} time entry auto-approval window elapsed. Automatically auto-approving...`);
                try {
                    const sweepResults = await sweepExpiredTimesheets(adminDb, { bookingIds: [booking_id] });
                    const autoApprovedCount = sweepResults.filter(r => r.status === "auto_approved").length;
                    logSteps.push(`Auto-approval sweep completed: ${autoApprovedCount} entry(ies) verified.`);
                } catch (sweepErr: any) {
                    logSteps.push(`Auto-approval sweep attempt encountered error: ${sweepErr.message}`);
                }
            }

            return NextResponse.json({
                success: true,
                advanced_minutes: shiftMinutes,
                message: `Successfully advanced booking timeline by ${shiftMinutes} minutes!`,
                logs: logSteps,
            });
        }

        return NextResponse.json({ error: `Invalid action: ${action}` }, { status: 400 });
    } catch (err: any) {
        console.error("Time-Travel Error:", err);
        return NextResponse.json({ error: err.message || "Failed to execute time-travel" }, { status: 500 });
    }
}
