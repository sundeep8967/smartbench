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
        // Get cart items to find which lender companies are involved
        const { data: cartItems, error: cartError } = await adminSupabase
            .from('cart_items')
            .select(`
                id,
                worker_id,
                worker:users!cart_items_worker_id_fkey(
                    full_name,
                    company_members(
                        company_id,
                        status,
                        company:companies!company_members_company_id_fkey(id, name)
                    )
                )
            `)
            .eq('borrower_company_id', member.company_id);

        if (cartError) {
            console.error("[/api/cart/lender-insurance] Cart query error:", cartError);
            return NextResponse.json({ error: cartError.message }, { status: 500 });
        }
        if (!cartItems || cartItems.length === 0) {
            return NextResponse.json({ lenderInsurance: [] });
        }

        // Extract unique lender company IDs
        const lenderCompanyIds = new Set<string>();
        const lenderCompanyNames: Record<string, string> = {};

        for (const item of cartItems) {
            const workerData = item.worker as any;
            const companyMembers: any[] = workerData?.company_members || [];
            const companyMember = companyMembers.find((cm: any) => cm.status === 'Active') || companyMembers[0];
            if (companyMember?.company_id) {
                lenderCompanyIds.add(companyMember.company_id);
                lenderCompanyNames[companyMember.company_id] = companyMember.company?.name || 'Lender Partner';
            }
        }

        if (lenderCompanyIds.size === 0) {
            return NextResponse.json({ lenderInsurance: [] });
        }

    // Fetch active insurance policies for each lender company using Admin client to bypass RLS
    const { data: policies, error: policiesError } = await adminSupabase
        .from('insurance_policies')
        .select('id, company_id, insurance_type, expiration_date, document_url, is_self_certified_by_lender, is_active')
        .in('company_id', Array.from(lenderCompanyIds))
        .eq('is_active', true);

    if (policiesError) return NextResponse.json({ error: policiesError.message }, { status: 500 });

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

        return NextResponse.json({ lenderInsurance: Object.values(lenderInsurance) });
    } catch (err: any) {
        console.error("[/api/cart/lender-insurance] Unhandled error:", err);
        return NextResponse.json({ error: err.message || "Failed to load lender insurance" }, { status: 500 });
    }
}
