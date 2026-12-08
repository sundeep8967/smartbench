import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await context.params;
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
            return NextResponse.json({ error: "Forbidden: supervisor or admin role required" }, { status: 403 });
        }

        const body = await req.json().catch(() => ({}));
        const reason = typeof body?.reason === "string" ? body.reason.trim() : "Approved timesheet";

        const { data: entry, error: entryErr } = await admin
            .from("time_entries")
            .select("id, user_id, company_id, project_id, booking_id, clock_in, clock_out, total_break_minutes, status")
            .eq("id", id)
            .single();

        if (entryErr || !entry) {
            return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
        }
        if (entry.user_id === user.id) {
            return NextResponse.json({ error: "Forbidden: cannot approve your own timesheet" }, { status: 403 });
        }
        if (entry.company_id && !authorizedCompanyIds.includes(entry.company_id)) {
            return NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 });
        }

        const { data: existingVersions } = await (admin as any)
            .from("timesheet_versions")
            .select("version_number")
            .eq("time_entry_id", id)
            .order("version_number", { ascending: false })
            .limit(1);

        const nextVersion = (existingVersions?.[0]?.version_number ?? 0) + 1;
        const nowIso = new Date().toISOString();

        const { data: version, error: verErr } = await (admin as any)
            .from("timesheet_versions")
            .insert({
                time_entry_id: entry.id,
                version_number: nextVersion,
                status: "approved",
                submitted_by: entry.user_id,
                submitted_by_role: "worker",
                reviewer_id: user.id,
                reviewer_role: "supervisor",
                reviewed_at: nowIso,
                submitted_clock_in: entry.clock_in,
                submitted_clock_out: entry.clock_out,
                submitted_break_minutes: entry.total_break_minutes ?? 0,
                final_clock_in: entry.clock_in,
                final_clock_out: entry.clock_out,
                final_break_minutes: entry.total_break_minutes ?? 0,
                change_reason: reason,
            })
            .select("id, version_number, status, reviewed_at")
            .single();

        if (verErr) {
            return NextResponse.json({ error: verErr.message }, { status: 500 });
        }

        const { error: updateErr } = await (admin
            .from("time_entries") as any)
            .update({
                status: "Verified",
                verified_by: user.id,
                verified_at: nowIso,
                auto_approval_at: null,
                current_version_id: version.id,
            })
            .eq("id", entry.id);

        if (updateErr) {
            return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, version });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
