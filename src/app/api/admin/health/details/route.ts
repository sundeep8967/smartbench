import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";

async function verifySuperAdmin() {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;

        const { data: companyMember } = await supabase
            .from('company_members')
            .select('roles')
            .eq('user_id', user.id)
            .eq('status', 'Active')
            .maybeSingle();

        const roles = companyMember?.roles as string[] | null;
        const rolesLower = roles?.map(r => r.toLowerCase()) || [];
        return rolesLower.includes('superadmin') || rolesLower.includes('admin') || user.email?.endsWith("@smartbench.com");
    } catch {
        return false;
    }
}

export async function GET(req: NextRequest) {
    const isAuthorized = await verifySuperAdmin();
    if (!isAuthorized) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const adminSupabase = await createAdminClient();

    // 1. Measure Latencies & Current Status
    const services: Record<string, { status: string; latencyMs: number; details: string; uptimePercent: number }> = {
        database: { status: "OK", latencyMs: 0, details: "Supabase PostgreSQL connected", uptimePercent: 100 },
        stripe: { status: "OK", latencyMs: 0, details: "Stripe API responding", uptimePercent: 99.9 },
        auth: { status: "OK", latencyMs: 0, details: "Supabase Auth active", uptimePercent: 100 },
        cron: { status: "Running", latencyMs: 0, details: "Auto-approve & Insurance crons scheduled", uptimePercent: 99.8 }
    };

    // DB Ping
    const dbStart = Date.now();
    try {
        const { error } = await adminSupabase.from('company_members').select('id').limit(1);
        services.database.latencyMs = Date.now() - dbStart;
        if (error) throw error;
    } catch (e: any) {
        services.database.status = "ERROR";
        services.database.details = e.message;
    }

    // Auth Ping
    const authStart = Date.now();
    try {
        const { error } = await adminSupabase.from('users').select('id').limit(1);
        services.auth.latencyMs = Date.now() - authStart;
        if (error) throw error;
    } catch (e: any) {
        services.auth.status = "ERROR";
        services.auth.details = e.message;
    }

    // Stripe Ping
    const stripeStart = Date.now();
    try {
        if (!process.env.STRIPE_SECRET_KEY) {
            services.stripe.status = "ERROR";
            services.stripe.details = "STRIPE_SECRET_KEY missing";
        } else {
            await stripe.paymentIntents.list({ limit: 1 });
            services.stripe.latencyMs = Date.now() - stripeStart;
        }
    } catch (e: any) {
        services.stripe.status = "ERROR";
        services.stripe.details = e.message;
    }

    // Cron Check
    try {
        const { data: logs } = await adminSupabase
            .from('system_logs')
            .select('created_at, level, resolved')
            .eq('resolved', false)
            .in('level', ['error', 'critical']);

        if (logs && logs.length > 0) {
            services.cron.status = "ERROR";
            services.cron.details = `${logs.length} unresolved cron errors`;
        } else {
            const { data: recent } = await adminSupabase
                .from('system_logs')
                .select('created_at')
                .in('service', ['cron_insurance', 'cron_notifications'])
                .order('created_at', { ascending: false })
                .limit(1);

            if (recent && recent.length > 0) {
                const lastRun = new Date(recent[0].created_at).getTime();
                if (lastRun < Date.now() - 24 * 60 * 60 * 1000) {
                    services.cron.status = "Stale";
                    services.cron.details = "No cron executions in 24h";
                }
            }
        }
    } catch (e: any) {
        services.cron.status = "Stale";
        services.cron.details = e.message;
    }

    // 2. Fetch Historical 30-Day Snapshots for Uptime Bar Graphs
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: snapshots } = await adminSupabase
        .from('health_snapshots' as any)
        .select('*')
        .gte('created_at', thirtyDaysAgo)
        .order('created_at', { ascending: true });

    // Generate 30 daily buckets for each service (defaulting to OK unless snapshot says otherwise)
    const now = new Date();
    const dailyHistory: Record<string, { date: string; status: 'OK' | 'DEGRADED' | 'ERROR' }[]> = {
        database: [],
        stripe: [],
        auth: [],
        cron: []
    };

    const snapshotList = (snapshots || []) as any[];

    for (let i = 29; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const dateStr = d.toISOString().split('T')[0];

        ['database', 'stripe', 'auth', 'cron'].forEach(serviceName => {
            const daySnapshots = snapshotList.filter(
                s => s.service === serviceName && s.created_at?.startsWith(dateStr)
            );
            
            let status: 'OK' | 'DEGRADED' | 'ERROR' = 'OK';
            if (daySnapshots.some(s => s.status === 'ERROR')) {
                status = 'ERROR';
            } else if (daySnapshots.some(s => s.status === 'DEGRADED')) {
                status = 'DEGRADED';
            }

            dailyHistory[serviceName].push({ date: dateStr, status });
        });
    }

    // 3. Fetch Alert Settings
    const { data: alertSettings } = await adminSupabase
        .from('health_alert_settings' as any)
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    return NextResponse.json({
        services,
        dailyHistory,
        alertSettings: alertSettings || {
            email: "",
            notify_on_error: true,
            notify_on_degraded: false
        }
    });
}
