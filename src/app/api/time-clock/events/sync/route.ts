import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { reconcileLateEvent } from "@/lib/utils/late-upload-reconcile";

export const dynamic = "force-dynamic";

/**
 * POST /api/time-clock/events/sync
 * Idempotently records an offline or online time-clock event (timesheet_events)
 * and maintains one time_entries row per worker per booked shift.
 */
export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const contentType = request.headers.get("content-type") || "";
        let payload: Record<string, any> = {};
        let photoFile: File | null = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            const rawJson = formData.get("payload");
            if (typeof rawJson === "string") {
                payload = JSON.parse(rawJson);
            }
            const file = formData.get("photo");
            if (file && file instanceof File) {
                photoFile = file;
            }
        } else {
            payload = await request.json();
        }

        const {
            client_event_id,
            booking_id,
            worker_id,
            project_id,
            actor_role = "worker",
            device_source = "worker_pwa",
            event_type,
            tap_time,
            edited_time,
            gps_coords,
            gps_accuracy_m,
            gps_status,
            exception_type,
            exception_reason,
        } = payload;

        const VALID_EVENT_TYPES = new Set(["clock_in", "break_start", "break_end", "clock_out"]);
        if (!client_event_id || !booking_id || !event_type || !tap_time || !VALID_EVENT_TYPES.has(event_type)) {
            return NextResponse.json(
                { error: "Missing or invalid required event fields" },
                { status: 400 }
            );
        }

        const adminDb = await createAdminClient();
        const serverReceivedAt = new Date().toISOString();

        // Check idempotency first
        const { data: existingEvent } = await (adminDb as any)
            .from("timesheet_events")
            .select("id, time_entry_id, server_received_at")
            .eq("client_event_id", client_event_id)
            .maybeSingle();

        if (existingEvent) {
            return NextResponse.json({
                success: true,
                deduplicated: true,
                event_id: existingEvent.id,
                time_entry_id: existingEvent.time_entry_id,
                server_received_at: existingEvent.server_received_at,
            });
        }

        // Upload photo if provided
        let photoUrl: string | null = payload.photo_url || null;
        if (photoFile) {
            const ext = photoFile.type === "image/png" ? "png" : "jpg";
            const filePath = `time-clock/${booking_id}/${client_event_id}.${ext}`;
            const { error: uploadErr } = await adminDb.storage
                .from("time-clock-photos")
                .upload(filePath, photoFile, {
                    contentType: photoFile.type || "image/jpeg",
                    upsert: true,
                });
            if (!uploadErr) {
                const { data: pubUrl } = adminDb.storage
                    .from("time-clock-photos")
                    .getPublicUrl(filePath);
                photoUrl = pubUrl?.publicUrl || null;
            }
        }

        // Fetch booking for company_id and worker_id
        const { data: booking } = await adminDb
            .from("bookings")
            .select("id, worker_id, borrower_company_id, lender_company_id, project_id")
            .eq("id", booking_id)
            .maybeSingle();

        if (!booking) {
            return NextResponse.json(
                { error: "Booking not found" },
                { status: 404 }
            );
        }

        if (booking.worker_id !== user.id) {
            const { data: memberships } = await adminDb
                .from("company_members")
                .select("company_id, roles")
                .eq("user_id", user.id)
                .eq("status", "Active");
            const ALLOWED_PROXY_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);
            const isAuthorizedProxy = (memberships || []).some(
                (m: any) =>
                    (m.company_id === booking.borrower_company_id || m.company_id === booking.lender_company_id) &&
                    Array.isArray(m.roles) &&
                    m.roles.some((r: string) => ALLOWED_PROXY_ROLES.has(r.toLowerCase()))
            );
            if (!isAuthorizedProxy) {
                return NextResponse.json(
                    { error: "Forbidden: not authorized for this booking" },
                    { status: 403 }
                );
            }
        }

        const effectiveWorkerId = booking.worker_id;
        const effectiveProjectId = project_id || booking.project_id;
        const tapDateStr = String(tap_time).slice(0, 10);

        // Locate or create the single time_entry for this booking + shift date
        const { data: existingEntries } = await adminDb
            .from("time_entries")
            .select("*")
            .eq("booking_id", booking_id)
            .eq("user_id", effectiveWorkerId)
            .order("clock_in", { ascending: false });

        let timeEntry =
            (existingEntries || []).find(
                (e: any) =>
                    e.status === "Active" ||
                    String(e.clock_in || "").slice(0, 10) === tapDateStr
            ) || null;

        if (!timeEntry && event_type === "clock_in") {
            const { data: inserted, error: insErr } = await adminDb
                .from("time_entries")
                .insert({
                    user_id: effectiveWorkerId,
                    company_id: booking.borrower_company_id,
                    booking_id,
                    project_id: effectiveProjectId,
                    clock_in: edited_time || tap_time,
                    system_clock_in: tap_time,
                    status: "Active",
                    gps_clock_in: gps_coords || null,
                    project_photo_url: photoUrl,
                })
                .select()
                .single();
            if (insErr) {
                return NextResponse.json({ error: insErr.message }, { status: 500 });
            }
            timeEntry = inserted;
        } else if (timeEntry) {
            const updates: Record<string, any> = { updated_at: serverReceivedAt };
            if (event_type === "break_start") {
                updates.break_start = tap_time;
            } else if (event_type === "break_end") {
                updates.break_end = tap_time;
            } else if (event_type === "clock_out") {
                updates.clock_out = edited_time || tap_time;
                updates.system_clock_out = tap_time;
                updates.gps_clock_out = gps_coords || null;
                if (photoUrl) updates.clock_out_photo_url = photoUrl;
                updates.status = "Pending_Verification";
                if (exception_type && exception_reason) {
                    const existingNotes = timeEntry.notes ? `${timeEntry.notes}\n` : "";
                    updates.notes = `${existingNotes}[EXCEPTION:${exception_type}] ${exception_reason}`;
                }
            }
            const reconciliation = reconcileLateEvent({
                eventType: event_type,
                tapTime: tap_time,
                existingEntry: timeEntry,
            });

            if (reconciliation.outcome === "conflict_pending") {
                const { error: pauseErr } = await adminDb
                    .from("time_entries")
                    .update({ auto_approval_at: null })
                    .eq("id", timeEntry.id);
                if (pauseErr) return NextResponse.json({ error: pauseErr.message }, { status: 500 });
                const { error: notifErr } = await (adminDb as any).from("notifications").insert({
                    user_id: effectiveWorkerId,
                    type: "late_upload_conflict",
                    title: "Timesheet Time Difference",
                    message: `Late ${event_type.replace("_", " ")} (${tap_time}) differs from submitted time (${reconciliation.existingTime}). Auto-approval paused.`,
                    action_url: "/app/time-clock",
                    read: false,
                });
                if (notifErr) return NextResponse.json({ error: notifErr.message }, { status: 500 });
            } else if (reconciliation.outcome === "conflict_approved") {
                const { error: notifErr } = await (adminDb as any).from("notifications").insert({
                    user_id: effectiveWorkerId,
                    type: "late_upload_post_approval",
                    title: "Late Upload Differs From Approved Time",
                    message: `Late ${event_type.replace("_", " ")} (${tap_time}) differs from approved time (${reconciliation.existingTime}). You can accept or open a dispute.`,
                    action_url: "/app/time-clock",
                    read: false,
                });
                if (notifErr) return NextResponse.json({ error: notifErr.message }, { status: 500 });
            } else {
                const { data: updated, error: upErr } = await adminDb
                    .from("time_entries")
                    .update(updates)
                    .eq("id", timeEntry.id)
                    .select()
                    .single();
                if (upErr) {
                    return NextResponse.json({ error: upErr.message }, { status: 500 });
                }
                if (updated) timeEntry = updated;
            }
        }

        // Insert immutable event row
        const { data: evRow, error: evErr } = await (adminDb as any)
            .from("timesheet_events")
            .insert({
                client_event_id,
                time_entry_id: timeEntry?.id || null,
                booking_id,
                worker_id: effectiveWorkerId,
                project_id: effectiveProjectId,
                actor_user_id: user.id,
                actor_role,
                device_source,
                event_type,
                tap_time,
                edited_time: edited_time || null,
                server_received_at: serverReceivedAt,
                gps_coords: gps_coords || null,
                gps_accuracy_m: gps_accuracy_m ?? null,
                gps_status: gps_status || null,
                photo_url: photoUrl,
                exception_type: exception_type || null,
                exception_reason: exception_reason || null,
            })
            .select()
            .single();

        if (evErr) {
            return NextResponse.json({ error: evErr.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            event_id: evRow.id,
            time_entry_id: timeEntry?.id || null,
            server_received_at: serverReceivedAt,
        });
    } catch (err: any) {
        return NextResponse.json(
            { error: err?.message || "Failed to sync time-clock event" },
            { status: 500 }
        );
    }
}
