import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const admin = await createAdminClient();
        const { data: memberships } = await admin
            .from("company_members")
            .select("company_id, roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const authorizedCompanyIds = (memberships || [])
            .filter((m: any) => Array.isArray(m.roles) && m.roles.some((r: string) => ALLOWED_ROLES.has(r.toLowerCase())))
            .map((m: any) => m.company_id);

        if (authorizedCompanyIds.length === 0) {
            return NextResponse.json({ error: "Forbidden: supervisor role required" }, { status: 403 });
        }

        const body = await req.json();
        const { action, booking_id, project_id, worker_id, time_entry_id, expected_finish_time, clock_in, clock_out } = body || {};

        if (!action || !booking_id || !project_id || !worker_id) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const { data: project } = await admin
            .from("projects")
            .select("id, company_id")
            .eq("id", project_id)
            .single();

        if (!project || !authorizedCompanyIds.includes(project.company_id)) {
            return NextResponse.json({ error: "Forbidden: project not in your company" }, { status: 403 });
        }

        const nowIso = new Date().toISOString();

        if (action === "still_working") {
            if (!expected_finish_time) {
                return NextResponse.json({ error: "expected_finish_time is required" }, { status: 400 });
            }
            if (time_entry_id) {
                const { error: upErr } = await (admin as any)
                    .from("time_entries")
                    .update({ still_working_until: expected_finish_time })
                    .eq("id", time_entry_id)
                    .eq("booking_id", booking_id);
                if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
            }
            return NextResponse.json({ success: true, action });
        }

        if (action === "cannot_verify") {
            if (time_entry_id) {
                const { error: upErr } = await (admin as any)
                    .from("time_entries")
                    .update({ unverifiable_at: nowIso, auto_approval_at: null })
                    .eq("id", time_entry_id)
                    .eq("booking_id", booking_id);
                if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
            }
            return NextResponse.json({ success: true, action });
        }

        if (action === "complete_timesheet") {
            if (!clock_out) {
                return NextResponse.json({ error: "clock_out is required" }, { status: 400 });
            }
            if (time_entry_id) {
                const { error: upErr } = await (admin as any)
                    .from("time_entries")
                    .update({
                        ...(clock_in ? { clock_in } : {}),
                        clock_out,
                        status: "Pending_Verification",
                        notes: "Supervisor-supplied missing timesheet",
                    })
                    .eq("id", time_entry_id)
                    .eq("booking_id", booking_id);
                if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
            } else {
                const { error: insErr } = await (admin as any)
                    .from("time_entries")
                    .insert({
                        user_id: worker_id,
                        project_id,
                        booking_id,
                        company_id: project.company_id,
                        clock_in: clock_in || nowIso,
                        clock_out,
                        status: "Pending_Verification",
                        notes: "Supervisor-supplied missing timesheet",
                    });
                if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
            }
            return NextResponse.json({ success: true, action });
        }

        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
