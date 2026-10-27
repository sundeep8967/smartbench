import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const member = await getTenantContext(supabase, user.id);
        if (!member) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
            return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
        }

        const body = await request.json();
        const {
            companyId,
            same_day_opt_in,
            long_term_opt_in,
            business_hours_start,
            business_hours_end,
            quiet_hours_start,
            quiet_hours_end,
            timezone,
            company_rep_delegation_id,
            min_billable_hours,
        } = body;

        if (!companyId || companyId !== member.company_id) {
            return NextResponse.json({ error: "Company mismatch" }, { status: 400 });
        }

        const effectiveDelegationId = company_rep_delegation_id || null;

        // If a delegation ID is provided, verify it belongs to this company
        if (effectiveDelegationId) {
            const { data: memberCheck } = await adminSupabase
                .from("company_members")
                .select("id")
                .eq("id", effectiveDelegationId)
                .eq("company_id", companyId)
                .single();
            if (!memberCheck) {
                return NextResponse.json({ error: "Invalid delegation ID" }, { status: 400 });
            }
        }

        const updatePayload: any = {
            same_day_opt_in,
            long_term_opt_in,
            business_hours_start,
            business_hours_end,
            notification_hours_start: body.notification_hours_start ?? business_hours_start,
            notification_hours_end: body.notification_hours_end ?? business_hours_end,
            // Quiet Hours are strictly all hours outside Notification Hours
            quiet_hours_start: body.notification_hours_end ?? business_hours_end ?? quiet_hours_start,
            quiet_hours_end: body.notification_hours_start ?? business_hours_start ?? quiet_hours_end,
            company_rep_delegation_id: effectiveDelegationId,
            updated_at: new Date().toISOString(),
        };

        if (timezone) {
            updatePayload.timezone = timezone;
        }

        if (min_billable_hours !== undefined) {
            updatePayload.min_billable_hours = Number(min_billable_hours) || 4;
        }

        if (body.recall_notice_days !== undefined || body.long_term_recall_notice_days !== undefined) {
            const rawNotice = Number(body.long_term_recall_notice_days ?? body.recall_notice_days);
            if (isNaN(rawNotice) || rawNotice < 3) {
                return NextResponse.json({ error: "Recall notice cannot be less than 3 days" }, { status: 400 });
            }
            updatePayload.recall_notice_days = rawNotice;
            updatePayload.long_term_recall_notice_days = rawNotice;
        }

        const { error } = await adminSupabase
            .from("companies")
            .update(updatePayload)
            .eq("id", companyId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        // --- Legal.md §1 Matrix: Rows 6 & 7 (Company SLA Opt-ins) ---
        const ipAddress = request.headers.get("x-forwarded-for") || (request as any).ip || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";
        
        const logs = [];
        if (same_day_opt_in) {
            logs.push({ company_id: companyId, user_id: user.id, agreement_type: 'SLA_SameDay_Company', ip_address: ipAddress, user_agent: userAgent });
        }
        if (long_term_opt_in) {
            logs.push({ company_id: companyId, user_id: user.id, agreement_type: 'SLA_LongTerm_Company', ip_address: ipAddress, user_agent: userAgent });
        }
        
        if (logs.length > 0) {
            const { error: logErr } = await adminSupabase.from('user_agreements').insert(logs);
            if (logErr) console.error("Failed to log company SLA opt-ins:", logErr);
        }
        // -----------------------------------------------------------

        return NextResponse.json({ success: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
