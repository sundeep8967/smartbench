import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";

// Verify user is super admin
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

    const health = {
        database: "OK",
        stripe: "OK",
        auth: "OK",
        cron: "Running",
        details: [] as string[]
    };

    const adminSupabase = await createAdminClient();

    // 1. Check Database & Auth (query company_members table)
    try {
        const { error } = await adminSupabase.from('company_members').select('id').limit(1);
        if (error) throw error;
    } catch (e: any) {
        health.database = "ERROR";
        health.auth = "ERROR";
        health.details.push(`Database/Auth query failed: ${e.message}`);
    }

    // 2. Check Stripe API
    try {
        if (!process.env.STRIPE_SECRET_KEY) {
            health.stripe = "ERROR";
            health.details.push("Stripe API key is missing");
        } else {
            // Quick ping to Stripe
            await stripe.paymentIntents.list({ limit: 1 });
        }
    } catch (e: any) {
        health.stripe = "ERROR";
        health.details.push(`Stripe connection error: ${e.message}`);
    }

    // 3. Check Cron Jobs (via system_logs table)
    try {
        const { data: logs, error } = await adminSupabase
            .from('system_logs')
            .select('created_at, resolved, level')
            .eq('resolved', false)
            .in('level', ['error', 'critical']);
        
        if (error) throw error;

        if (logs && logs.length > 0) {
            health.cron = "ERROR";
            health.details.push(`${logs.length} unresolved system/cron errors detected`);
        } else {
            // Check if crons have run in the last 24h
            const { data: recentLogs } = await adminSupabase
                .from('system_logs')
                .select('created_at')
                .in('service', ['cron_insurance', 'cron_notifications'])
                .order('created_at', { ascending: false })
                .limit(1);

            if (recentLogs && recentLogs.length > 0) {
                const lastRun = new Date(recentLogs[0].created_at).getTime();
                const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
                if (lastRun < oneDayAgo) {
                    health.cron = "Stale";
                    health.details.push("No cron activity in the last 24 hours");
                }
            }
        }
    } catch (e: any) {
        // If logs table check fails, cron is marked stale
        health.cron = "Stale";
        health.details.push(`Could not query cron logs: ${e.message}`);
    }

    return NextResponse.json(health);
}
