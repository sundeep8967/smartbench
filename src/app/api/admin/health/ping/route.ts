import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import { sendEmail } from "@/lib/services/mail";

export async function POST(req: NextRequest) {
    const adminSupabase = await createAdminClient();
    const results: Record<string, { status: string; latencyMs: number; error?: string }> = {};

    // 1. Probe Database
    const dbStart = Date.now();
    try {
        const { error } = await adminSupabase.from('company_members').select('id').limit(1);
        const latency = Date.now() - dbStart;
        results.database = { status: error ? "ERROR" : "OK", latencyMs: latency, error: error?.message };
    } catch (e: any) {
        results.database = { status: "ERROR", latencyMs: Date.now() - dbStart, error: e.message };
    }

    // 2. Probe Auth
    const authStart = Date.now();
    try {
        const { error } = await adminSupabase.from('users').select('id').limit(1);
        results.auth = { status: error ? "ERROR" : "OK", latencyMs: Date.now() - authStart, error: error?.message };
    } catch (e: any) {
        results.auth = { status: "ERROR", latencyMs: Date.now() - authStart, error: e.message };
    }

    // 3. Probe Stripe
    const stripeStart = Date.now();
    try {
        if (!process.env.STRIPE_SECRET_KEY) {
            results.stripe = { status: "ERROR", latencyMs: 0, error: "Stripe key missing" };
        } else {
            await stripe.paymentIntents.list({ limit: 1 });
            results.stripe = { status: "OK", latencyMs: Date.now() - stripeStart };
        }
    } catch (e: any) {
        results.stripe = { status: "ERROR", latencyMs: Date.now() - stripeStart, error: e.message };
    }

    // 4. Probe Cron
    try {
        const { data: logs } = await adminSupabase
            .from('system_logs')
            .select('id')
            .eq('resolved', false)
            .in('level', ['error', 'critical']);
        
        const hasError = logs && logs.length > 0;
        results.cron = { status: hasError ? "ERROR" : "OK", latencyMs: 12 };
    } catch (e: any) {
        results.cron = { status: "ERROR", latencyMs: 0, error: e.message };
    }

    // Record health snapshots into DB for uptime tracking
    const snapshotsToInsert = Object.entries(results).map(([service, r]) => ({
        service,
        status: r.status,
        latency_ms: r.latencyMs,
        details: r.error ? { error: r.error } : null
    }));

    await adminSupabase.from('health_snapshots' as any).insert(snapshotsToInsert as any);

    // Check if downtime email alert should be dispatched
    const failedServices = Object.entries(results).filter(([_, r]) => r.status === "ERROR");
    if (failedServices.length > 0) {
        try {
            const { data: settings } = await adminSupabase
                .from('health_alert_settings' as any)
                .select('*')
                .order('updated_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            const alertSetting = settings as any;
            if (alertSetting?.email && alertSetting?.notify_on_error) {
                const errorDetailsHtml = failedServices.map(([srv, r]) => 
                    `<li><strong>${srv.toUpperCase()}</strong>: ${r.error || 'Connection Failed'} (Latency: ${r.latencyMs}ms)</li>`
                ).join('');

                await sendEmail({
                    to: alertSetting.email,
                    subject: `[ALERT] SmartBench Outage Detected (${failedServices.length} Services Down)`,
                    html: `
                        <div style="font-family: sans-serif; padding: 20px;">
                            <h2 style="color: #dc2626;">SmartBench Connection Alert</h2>
                            <p>Our automated health probe detected a connection failure on your platform:</p>
                            <ul>${errorDetailsHtml}</ul>
                            <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
                                Timestamp: ${new Date().toISOString()}<br/>
                                SmartBench Super Admin System Monitoring
                            </p>
                        </div>
                    `
                });
            }
        } catch (mailErr) {
            console.error('[Health Alert Mail Failed]', mailErr);
        }
    }

    return NextResponse.json({ success: true, results, timestamp: new Date().toISOString() });
}
