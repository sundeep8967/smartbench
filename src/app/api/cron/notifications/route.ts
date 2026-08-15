import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { 
    sendBulkShiftReminderEmail, 
    sendBulkVerifyTimesheetEmail 
} from "@/lib/services/mail";

/**
 * GET /api/cron/notifications
 *
 * Epic 5.7 — Full notification ladder, runs every 30 minutes.
 * Pre-shift:
 *   T-16h → shift reminder email/SMS to worker (day before)
 *   T-1h  → urgent shift reminder email/SMS to worker (morning of)
 *
 * Post-shift (timesheets):
 *   T+1h  → "please verify" email/SMS to supervisor
 *   T+3h  → "URGENT: auto-approves in 1h" email/SMS to supervisor
 *
 * Protected by VERCEL_CRON_SECRET bearer token.
 */
export async function GET(req: NextRequest) {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.VERCEL_CRON_SECRET;
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminDb = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const now = new Date();
    const results = { preShift16h: 0, preShift1h: 0, postShift1h: 0, postShift3h: 0 };

    // Helper to safely get nested preferences
    const getPrefs = (user: any) => {
        const p = user?.user_preferences;
        if (Array.isArray(p)) return p[0] || {};
        return p || {};
    };

    const checkPref = (user: any, event: string, channel: 'email'|'sms') => {
        const p = getPrefs(user);
        const granular = p.notification_settings?.[event]?.[channel];
        if (granular !== undefined) return granular;
        return p[`${channel}_enabled`] !== false;
    };

    // ─── PRE-SHIFT: T-16h reminders ─────────────────────────────────────────
    const t16hStart = new Date(now.getTime() + 15 * 60 * 60 * 1000);
    const t16hEnd = new Date(now.getTime() + 17 * 60 * 60 * 1000);

    const { data: upcoming16h } = await adminDb
        .from("bookings")
        .select(`
            id, start_date,
            worker:users!bookings_worker_id_fkey(
                id, full_name, email, phone_number,
                user_preferences(email_enabled, sms_enabled, notification_settings)
            ),
            project:projects(name, address)
        `)
        .eq("status", "Confirmed")
        .gte("start_date", t16hStart.toISOString().split("T")[0])
        .lte("start_date", t16hEnd.toISOString().split("T")[0])
        .not("worker", "is", null);

    const upcoming16hBookings = (upcoming16h || []) as any[];
    
    const emailBatch16h = upcoming16hBookings.filter(b => checkPref(b.worker, "Shift Reminders", "email"));

    await Promise.all([
        sendBulkShiftReminderEmail(emailBatch16h, 16)
    ]);
    results.preShift16h = upcoming16hBookings.length;


    // ─── PRE-SHIFT: T-1h reminders ──────────────────────────────────────────
    const t1hStart = new Date(now.getTime() + 45 * 60 * 1000);
    const t1hEnd = new Date(now.getTime() + 75 * 60 * 1000);

    const { data: upcoming1h } = await adminDb
        .from("bookings")
        .select(`
            id, start_date,
            worker:users!bookings_worker_id_fkey(
                id, full_name, email, phone_number,
                user_preferences(email_enabled, sms_enabled, notification_settings)
            ),
            project:projects(name, address)
        `)
        .eq("status", "Confirmed")
        .gte("start_date", t1hStart.toISOString())
        .lte("start_date", t1hEnd.toISOString())
        .not("worker", "is", null);

    const upcoming1hBookings = (upcoming1h || []) as any[];

    const emailBatch1h = upcoming1hBookings.filter(b => checkPref(b.worker, "Shift Reminders", "email"));

    await Promise.all([
        sendBulkShiftReminderEmail(emailBatch1h, 1)
    ]);
    results.preShift1h = upcoming1hBookings.length;


    // ─── POST-SHIFT T+1h: "Please verify" to supervisor ─────────────────────
    const t1hAgo = new Date(now.getTime() - 45 * 60 * 1000);
    const t1hAgoStart = new Date(now.getTime() - 75 * 60 * 1000);

    const { data: pendingT1h } = await adminDb
        .from("time_entries")
        .select(`
            id, clock_in, clock_out, company_id,
            worker:users!time_entries_worker_id_fkey(full_name),
            project:projects(name)
        `)
        .eq("status", "Pending_Verification")
        .gte("clock_out", t1hAgoStart.toISOString())
        .lte("clock_out", t1hAgo.toISOString())
        .not("clock_out", "is", null);

    const t1hEntries = (pendingT1h || []) as any[];
    
    if (t1hEntries.length > 0) {
        const companyIds = Array.from(new Set(t1hEntries.map(e => e.company_id)));
        const { data: supervisors1h } = await adminDb
            .from("company_members")
            .select("company_id, user_id, users(full_name, email, phone_number, user_preferences(email_enabled, sms_enabled, notification_settings))")
            .in("company_id", companyIds)
            .eq("status", "Active")
            .contains("roles", ["Supervisor"]);

        for (const entry of t1hEntries) {
            const sup = supervisors1h?.find(s => s.company_id === entry.company_id);
            entry.supervisor = sup?.users;
            entry.supervisor_user_id = sup?.user_id;
        }
    }

    const emailBatchPost1h = t1hEntries.filter(e => checkPref(e.supervisor, "Timesheet Activity", "email"));

    await Promise.all([
        sendBulkVerifyTimesheetEmail(emailBatchPost1h, 1)
    ]);
    results.postShift1h = t1hEntries.length;


    // ─── POST-SHIFT T+3h: "URGENT: auto-approves in 1h" ────────────────────
    const t3hAgo = new Date(now.getTime() - 2.75 * 60 * 60 * 1000);
    const t3hAgoStart = new Date(now.getTime() - 3.25 * 60 * 60 * 1000);

    const { data: pendingT3h } = await adminDb
        .from("time_entries")
        .select(`
            id, clock_in, clock_out, company_id,
            worker:users!time_entries_worker_id_fkey(full_name),
            project:projects(name)
        `)
        .eq("status", "Pending_Verification")
        .gte("clock_out", t3hAgoStart.toISOString())
        .lte("clock_out", t3hAgo.toISOString())
        .not("clock_out", "is", null);

    const t3hEntries = (pendingT3h || []) as any[];

    if (t3hEntries.length > 0) {
        const companyIds3h = Array.from(new Set(t3hEntries.map(e => e.company_id)));
        const { data: supervisors3h } = await adminDb
            .from("company_members")
            .select("company_id, user_id, users(full_name, email, phone_number, user_preferences(email_enabled, sms_enabled, notification_settings))")
            .in("company_id", companyIds3h)
            .eq("status", "Active")
            .contains("roles", ["Supervisor"]);

        for (const entry of t3hEntries) {
            const sup = supervisors3h?.find(s => s.company_id === entry.company_id);
            entry.supervisor = sup?.users;
            entry.supervisor_user_id = sup?.user_id;
        }
    }

    const emailBatchPost3h = t3hEntries.filter(e => checkPref(e.supervisor, "Timesheet Activity", "email"));

    await Promise.all([
        sendBulkVerifyTimesheetEmail(emailBatchPost3h, 3)
    ]);
    results.postShift3h = t3hEntries.length;

    await adminDb.from('system_logs').insert({
        level: 'info',
        service: 'cron_notifications',
        message: `Notifications cron completed. Pre-16h: ${results.preShift16h}, Pre-1h: ${results.preShift1h}, Post-1h: ${results.postShift1h}, Post-3h: ${results.postShift3h}.`
    });

    console.log("[Notifications Cron]", results);
    return NextResponse.json({ success: true, ...results, timestamp: now.toISOString() });
}
