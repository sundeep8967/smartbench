import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

/**
 * GET /api/cart/lender-insurance
 * Returns active insurance policies for all lender companies that are represented
 * in the borrower's current cart. Used during checkout so the Borrower can review
 * the Lender's credentials before making payment.
 */
export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Borrower Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Use admin client for all subsequent queries to bypass RLS for related lender data
    const adminSupabase = await createAdminClient();

    try {
        // Get cart items to find which workers are involved
        const { data: cartItems, error: cartError } = await adminSupabase
            .from('cart_items')
            .select('id, worker_id')
            .eq('borrower_company_id', member.company_id);

        if (cartError) {
            console.error("[/api/cart/lender-insurance] Cart query error:", cartError);
            return NextResponse.json({ error: cartError.message }, { status: 500 });
        }
        if (!cartItems || cartItems.length === 0) {
            return NextResponse.json({ lenderInsurance: [] });
        }

        const employeeIds = cartItems.map(item => item.worker_id);

        // Fetch lender companies directly from company_members and worker_availability using adminSupabase
        const [membersRes, availRes] = await Promise.all([
            adminSupabase
                .from('company_members')
                .select(`
                    user_id,
                    company_id,
                    status,
                    company:companies!company_members_company_id_fkey(id, name)
                `)
                .in('user_id', employeeIds)
                .eq('status', 'Active'),
            adminSupabase
                .from('worker_availability')
                .select(`
                    worker_id,
                    company_id,
                    company:companies(id, name)
                `)
                .in('worker_id', employeeIds)
                .eq('is_active', true)
        ]);

        const lenderMembers = membersRes.data || [];
        const workerAvail = availRes.data || [];

        // Extract unique lender company IDs
        const lenderCompanyIds = new Set<string>();
        const lenderCompanyNames: Record<string, string> = {};

        for (const lm of lenderMembers) {
            const comp = lm.company as any;
            if (lm.company_id) {
                lenderCompanyIds.add(lm.company_id);
                lenderCompanyNames[lm.company_id] = comp?.name || lenderCompanyNames[lm.company_id] || 'Lending Company';
            }
        }

        for (const wa of workerAvail) {
            const comp = wa.company as any;
            if (wa.company_id) {
                lenderCompanyIds.add(wa.company_id);
                if (!lenderCompanyNames[wa.company_id]) {
                    lenderCompanyNames[wa.company_id] = comp?.name || 'Lending Company';
                }
            }
        }

        if (lenderCompanyIds.size === 0) {
            return NextResponse.json({ lenderInsurance: [] });
        }

    // Fetch active insurance policies for each lender company using Admin client to bypass RLS
    const { data: rawPolicies, error: policiesError } = await (adminSupabase
        .from('insurance_policies') as any)
        .select(`
            id,
            company_id,
            insurance_type,
            expiration_date,
            document_url,
            is_self_certified_by_lender,
            is_active,
            carrier_name,
            policy_number,
            blanket_waiver_of_subrogation,
            per_occurrence_limit,
            general_aggregate_limit,
            additional_insured_type,
            wc_part1_type,
            wc_part2_employer_liability_limit,
            wc_part3_other_states,
            wc_specific_states,
            aee_coverage_type,
            auto_covered_autos,
            auto_csl_limit,
            auto_additional_insured
        `)
        .in('company_id', Array.from(new Set([...Array.from(lenderCompanyIds), member.company_id])))
        .eq('is_active', true);

    if (policiesError) return NextResponse.json({ error: policiesError.message }, { status: 500 });
    const policies: any[] = rawPolicies || [];

    // Generate signed URLs for policies that have documents
    if (policies && policies.length > 0) {
        for (let i = 0; i < policies.length; i++) {
            if (policies[i].document_url && !policies[i].is_self_certified_by_lender) {
                let path = policies[i].document_url as string;
                if (path.includes('/object/public/insurance-docs/')) {
                    path = path.split('/object/public/insurance-docs/')[1];
                }
                const { data } = await adminSupabase.storage
                    .from('insurance-docs')
                    .createSignedUrl(path, 3600); // 1 hour expiry
                
                if (data?.signedUrl) {
                    policies[i].document_url = data.signedUrl;
                }
            }
        }
    }

    // Group by company and enrich with company name
    const lenderInsurance: Record<string, any> = {};
    for (const companyId of Array.from(lenderCompanyIds)) {
        lenderInsurance[companyId] = {
            company_id: companyId,
            company_name: lenderCompanyNames[companyId],
            policies: (policies || []).filter(p => p.company_id === companyId),
        };
    }

    // Also get borrower company policies
    const borrowerPolicies = (policies || []).filter(p => p.company_id === member.company_id);

    return NextResponse.json({ 
        lenderInsurance: Object.values(lenderInsurance),
        borrowerInsurance: {
            company_id: member.company_id,
            policies: borrowerPolicies,
        }
    });
    } catch (err: any) {
        console.error("[/api/cart/lender-insurance] Unhandled error:", err);
        return NextResponse.json({ error: err.message || "Failed to load lender insurance" }, { status: 500 });
    }
}
