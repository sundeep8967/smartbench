import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function GET(
    _req: NextRequest,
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
        const { data: entry, error: entryErr } = await admin
            .from("time_entries")
            .select("id, user_id, company_id")
            .eq("id", id)
            .single();

        if (entryErr || !entry) {
            return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
        }

        if (entry.user_id !== user.id) {
            const { data: memberships } = await admin
                .from("company_members")
                .select("company_id")
                .eq("user_id", user.id)
                .eq("status", "Active");
            const memberCompanyIds = (memberships || []).map((m: any) => m.company_id);
            if (!entry.company_id || !memberCompanyIds.includes(entry.company_id)) {
                return NextResponse.json({ error: "Forbidden" }, { status: 403 });
            }
        }
        const [{ data: versions, error: verErr }, { data: events, error: evErr }] = await Promise.all([
            (admin as any).from("timesheet_versions")
                .select("*")
                .eq("time_entry_id", id)
                .order("version_number", { ascending: false }),
            (admin as any).from("timesheet_events")
                .select("*")
                .eq("time_entry_id", id)
                .order("tap_time", { ascending: true }),
        ]);

        if (verErr || evErr) {
            return NextResponse.json({ error: verErr?.message || evErr?.message }, { status: 500 });
        }

        return NextResponse.json({
            versions: versions || [],
            events: events || [],
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
