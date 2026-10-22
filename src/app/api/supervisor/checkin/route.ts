import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export const dynamic = 'force-dynamic';

/**
 * POST /api/supervisor/checkin
 *
 * Confirms supervisor presence on the jobsite today.
 * Records agreement in user_agreements table (legal audit trail)
 * and verifies supervisor role.
 */
export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);
        if (!member) {
            return NextResponse.json({ error: "No active company" }, { status: 403 });
        }

        const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
        const rolesLower = memberRoles.map(r => r.toLowerCase());
        const allowedRoles = ['superadmin', 'admin', 'manager', 'supervisor'];
        if (!rolesLower.some(r => allowedRoles.includes(r))) {
            return NextResponse.json({ error: "Only supervisors or admins can check into a jobsite" }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const { booking_id, project_id } = body;

        const adminSupabase = await createAdminClient();
        const todayStr = new Date().toISOString().split('T')[0];
        const agreementType = `Supervisor_Jobsite_Checkin_${todayStr}`;

        const ipAddress = request.headers.get("x-forwarded-for") || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";

        // Insert into user_agreements as forensic presence record
        const { data, error } = await adminSupabase.from('user_agreements').insert({
            user_id: user.id,
            company_id: member.company_id,
            booking_id: booking_id || null,
            agreement_type: agreementType,
            signer_role: 'SUPERVISOR_ON_SITE',
            ip_address: ipAddress,
            user_agent: userAgent,
            signature_hash: Buffer.from(`${user.id}:${todayStr}:SUPERVISOR_ON_SITE:${Date.now()}`).toString('base64'),
        }).select().single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            checked_in_at: new Date().toISOString(),
            record_id: data.id,
        });
    } catch (err: any) {
        console.error("Supervisor checkin error:", err);
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}

/**
 * GET /api/supervisor/checkin
 * Checks if the current supervisor is checked in on-site today.
 */
export async function GET(request: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const todayStr = new Date().toISOString().split('T')[0];
        const agreementType = `Supervisor_Jobsite_Checkin_${todayStr}`;

        const adminSupabase = await createAdminClient();
        const checkoutAgreementType = `Supervisor_Jobsite_Checkout_${todayStr}`;

        const [checkinRes, checkoutRes] = await Promise.all([
            adminSupabase
                .from('user_agreements')
                .select('id, timestamp')
                .eq('user_id', user.id)
                .eq('agreement_type', agreementType)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle(),
            adminSupabase
                .from('user_agreements')
                .select('id, timestamp')
                .eq('user_id', user.id)
                .eq('agreement_type', checkoutAgreementType)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle(),
        ]);

        const hasCheckin = !!checkinRes.data;
        const isCheckedOut = hasCheckin && !!checkoutRes.data && !!checkinRes.data && new Date(checkoutRes.data.timestamp).getTime() >= new Date(checkinRes.data.timestamp).getTime();

        return NextResponse.json({
            checked_in: hasCheckin && !isCheckedOut,
            checked_in_at: checkinRes.data?.timestamp || null,
            checked_out_at: checkoutRes.data?.timestamp || null,
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
