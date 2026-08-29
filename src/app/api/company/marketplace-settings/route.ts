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
            manager_delegation_id,
            delegate_employee_insurance_verification,
        } = body;

        if (!companyId || companyId !== member.company_id) {
            return NextResponse.json({ error: "Company mismatch" }, { status: 400 });
        }

        // If a manager_delegation_id is provided, verify it belongs to this company
        if (manager_delegation_id) {
            const { data: memberCheck } = await adminSupabase
                .from("company_members")
                .select("id")
                .eq("id", manager_delegation_id)
                .eq("company_id", companyId)
                .single();
            if (!memberCheck) {
                return NextResponse.json({ error: "Invalid manager delegation ID" }, { status: 400 });
            }
        }

        const { error } = await adminSupabase
            .from("companies")
            .update({
                same_day_opt_in,
                long_term_opt_in,
                business_hours_start,
                business_hours_end,
                quiet_hours_start,
                quiet_hours_end,
                timezone: timezone || "America/Chicago",
                manager_delegation_id: manager_delegation_id || null,
                delegate_employee_insurance_verification: delegate_employee_insurance_verification ?? false,
                updated_at: new Date().toISOString(),
            })
            .eq("id", companyId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        return NextResponse.json({ success: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
