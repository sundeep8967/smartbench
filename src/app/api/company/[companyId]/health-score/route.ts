import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getHealthScoreTier } from "@/lib/services/cancellation-policy";

export const dynamic = 'force-dynamic';

/**
 * GET /api/company/[companyId]/health-score
 * Returns the public or internal account health score and reliability tier (§8.2 & §8.3).
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ companyId: string }> }
) {
    try {
        const { companyId } = await params;
        if (!companyId) {
            return NextResponse.json({ error: "companyId is required" }, { status: 400 });
        }

        const supabase = await createClient();
        const { data: rawCompany, error } = await (supabase as any)
            .from('companies')
            .select('*')
            .eq('id', companyId)
            .single();

        if (error || !rawCompany) {
            return NextResponse.json({ error: "Company not found" }, { status: 404 });
        }
        const company = rawCompany as any;

        const score = typeof company.account_health_score === 'number' ? company.account_health_score : 100;
        const tier = getHealthScoreTier(score);

        return NextResponse.json({
            company_id: company.id,
            company_name: company.name,
            account_health_score: score,
            tier,
            badge: tier === 'Warning' ? "This company has a recent history of cancellations or disruptions." : null,
            is_suspended: tier === 'Suspended',
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
