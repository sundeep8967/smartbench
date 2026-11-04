import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sweepExpiredTimesheets } from "@/lib/services/timesheet-auto-approve";

export const dynamic = 'force-dynamic';

/**
 * CRON JOB: Runs daily at 4:00 AM UTC.
 * Auto-approves time entries where auto_approval_at <= NOW() and status is still Pending/Pending_Verification.
 * Per PRD Story 5.9: Funds move exactly 4 hours after clock-out if no dispute filed.
 */
export async function GET(request: NextRequest) {
    // Authenticate the Cron request
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.VERCEL_CRON_SECRET;

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    try {
        // 1. Sweep and auto-approve expired timesheets (§5.9)
        const results = await sweepExpiredTimesheets(supabaseAdmin);
        const approved = results.filter(r => r.status === "auto_approved").length;
        const payoutsFailed = results.filter(r => r.status === "auto_approved_payout_failed").length;

        // 2. Auto-settle uncontested 4-hour contest windows where contest_deadline_at <= NOW() (§10.1 & §14)
        const { sweepExpiredContests } = await import('@/lib/services/contest-auto-settle');
        const settledContests = await sweepExpiredContests(supabaseAdmin);

        return NextResponse.json({
            success: true,
            checked: results.length,
            approved,
            payoutsFailed,
            contestsSettled: settledContests.length,
            results,
        });

    } catch (err: any) {
        console.error('Auto-approval cron error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
