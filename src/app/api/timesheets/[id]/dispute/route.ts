import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["supervisor", "manager", "admin", "superadmin", "worker"]);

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

        const SUPERVISOR_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);
        const supervisorCompanyIds = (memberships || [])
            .filter((m: any) => Array.isArray(m.roles) && m.roles.some((r: string) => SUPERVISOR_ROLES.has(r.toLowerCase())))
            .map((m: any) => m.company_id);

        const hasRole = (memberships || []).some((m: any) =>
            Array.isArray(m.roles) && m.roles.some((r: string) => ALLOWED_ROLES.has(r.toLowerCase()))
        );
        if (!hasRole) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const body = await req.json();
        const {
            reason,
            resolve = false,
            clock_in,
            clock_out,
            total_break_minutes,
        } = body || {};

        if (resolve && supervisorCompanyIds.length === 0) {
            return NextResponse.json({ error: "Forbidden: only supervisors or admins can resolve disputes" }, { status: 403 });
        }

        if (!reason || typeof reason !== "string" || !reason.trim()) {
            return NextResponse.json({ error: "Dispute reason is required" }, { status: 400 });
        }

        const { data: entry, error: entryErr } = await admin
            .from("time_entries")
            .select("id, user_id, company_id, clock_in, clock_out, total_break_minutes, status")
            .eq("id", id)
            .single();

        if (entryErr || !entry) {
            return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
        }

        const isOwnerWorker = entry.user_id === user.id;
        const isAuthorizedSupervisor = entry.company_id ? supervisorCompanyIds.includes(entry.company_id) : supervisorCompanyIds.length > 0;
        if (!isOwnerWorker && !isAuthorizedSupervisor) {
            return NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 });
        }

        const { data: existingVersions } = await (admin as any)
            .from("timesheet_versions")
            .select("version_number")
            .eq("time_entry_id", id)
            .order("version_number", { ascending: false })
            .limit(1);

        const nextVersion = (existingVersions?.[0]?.version_number ?? 0) + 1;
        const versionStatus = resolve ? "approved" : "disputed";
        const entryStatus = resolve ? "Verified" : "Disputed";
        const nowIso = new Date().toISOString();

        const { data: version, error: verErr } = await (admin as any)
            .from("timesheet_versions")
            .insert({
                time_entry_id: entry.id,
                version_number: nextVersion,
                status: versionStatus,
                submitted_by: entry.user_id,
                submitted_by_role: isOwnerWorker ? "worker" : "supervisor",
                reviewer_id: resolve ? user.id : null,
                reviewer_role: resolve ? "supervisor" : "worker",
                reviewed_at: resolve ? nowIso : null,
                submitted_clock_in: entry.clock_in,
                submitted_clock_out: entry.clock_out,
                submitted_break_minutes: entry.total_break_minutes ?? 0,
                final_clock_in: clock_in || entry.clock_in,
                final_clock_out: clock_out || entry.clock_out,
                final_break_minutes: total_break_minutes ?? entry.total_break_minutes ?? 0,
                change_reason: reason.trim(),
            })
            .select("id, version_number, status")
            .single();

        if (verErr) {
            return NextResponse.json({ error: verErr.message }, { status: 500 });
        }

        const updatePayload: Record<string, any> = {
            status: entryStatus,
            auto_approval_at: null,
            current_version_id: version.id,
        };
        if (resolve) {
            updatePayload.verified_by = user.id;
            updatePayload.verified_at = nowIso;
            if (clock_in) updatePayload.clock_in = clock_in;
            if (clock_out) updatePayload.clock_out = clock_out;
            if (total_break_minutes != null) updatePayload.total_break_minutes = total_break_minutes;
        }

        const { error: updateErr } = await (admin
            .from("time_entries") as any)
            .update(updatePayload)
            .eq("id", entry.id);

        if (updateErr) {
            return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, version });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
