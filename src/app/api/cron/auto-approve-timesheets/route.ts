import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
    const authHeader = req.headers.get("authorization");
    if (!process.env.VERCEL_CRON_SECRET || authHeader !== `Bearer ${process.env.VERCEL_CRON_SECRET}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const admin = await createAdminClient();
        const nowIso = new Date().toISOString();

        const { data: dueEntries, error: fetchErr } = await (admin as any)
            .from("time_entries")
            .select("id, current_version_id")
            .eq("status", "Pending_Verification")
            .not("auto_approval_at", "is", null)
            .lte("auto_approval_at", nowIso);

        if (fetchErr) {
            return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        }

        let autoApproved = 0;
        for (const entry of dueEntries || []) {
            if (!entry.current_version_id) continue;

            // Ensure we only auto-approve the current active version (never superseded/paused)
            const { data: version } = await (admin as any)
                .from("timesheet_versions")
                .select("id, status")
                .eq("id", entry.current_version_id)
                .single();

            if (!version || version.status !== "pending") continue;

            const { error: verErr } = await (admin as any)
                .from("timesheet_versions")
                .update({ status: "approved", reviewed_at: nowIso })
                .eq("id", version.id);

            if (verErr) continue;

            const { error: entryErr } = await (admin as any)
                .from("time_entries")
                .update({ status: "Verified", verified_at: nowIso, auto_approval_at: null })
                .eq("id", entry.id)
                .eq("current_version_id", version.id);

            if (!entryErr) autoApproved++;
        }

        return NextResponse.json({ success: true, auto_approved: autoApproved });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
