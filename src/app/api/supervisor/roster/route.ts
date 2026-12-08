import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);

export async function GET(req: NextRequest) {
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

        const activeCompanyIds = (memberships || [])
            .filter((m: any) => Array.isArray(m.roles) && m.roles.some((r: string) => ALLOWED_ROLES.has(r.toLowerCase())))
            .map((m: any) => m.company_id);

        if (activeCompanyIds.length === 0) {
            return NextResponse.json({ error: "Forbidden: supervisor role required" }, { status: 403 });
        }

        const projectId = req.nextUrl.searchParams.get("project_id");
        if (!projectId) {
            return NextResponse.json({ error: "project_id is required" }, { status: 400 });
        }

        const { data: project } = await admin
            .from("projects")
            .select("id, company_id")
            .eq("id", projectId)
            .single();

        if (!project || !activeCompanyIds.includes(project.company_id)) {
            return NextResponse.json({ error: "Forbidden: project not in your company" }, { status: 403 });
        }

        const todayStr = new Date().toISOString().split("T")[0];

        const { data: bookings, error: bookingsErr } = await admin
            .from("bookings")
            .select(`
                id,
                worker_id,
                project_id,
                start_date,
                end_date,
                shift_start_time,
                shift_end_time,
                status,
                worker:users!bookings_worker_id_fkey(id, full_name, email)
            `)
            .eq("project_id", projectId)
            .in("status", ["Confirmed", "Active"])
            .lte("start_date", todayStr)
            .gte("end_date", todayStr);

        if (bookingsErr) {
            return NextResponse.json({ error: bookingsErr.message }, { status: 500 });
        }

        const workerIds = (bookings || []).map((b: any) => b.worker_id).filter(Boolean);
        let timeEntriesByWorker: Record<string, any> = {};

        if (workerIds.length > 0) {
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const { data: entries } = await admin
                .from("time_entries")
                .select("id, user_id, clock_in, clock_out, break_start, break_end, status")
                .eq("project_id", projectId)
                .in("user_id", workerIds)
                .gte("clock_in", todayStart.toISOString())
                .order("clock_in", { ascending: false });

            for (const entry of entries || []) {
                if (!timeEntriesByWorker[entry.user_id]) {
                    timeEntriesByWorker[entry.user_id] = entry;
                }
            }
        }

        const roster = (bookings || []).map((b: any) => ({
            booking_id: b.id,
            worker_id: b.worker_id,
            worker_name: b.worker?.full_name || b.worker?.email || "Worker",
            shift_start_time: b.shift_start_time,
            shift_end_time: b.shift_end_time,
            time_entry: timeEntriesByWorker[b.worker_id] || null,
        }));

        return NextResponse.json({ roster });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
