import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

/**
 * GET /api/company/buyer-compliance
 * 
 * Checks the authenticated user's company insurance compliance status for buying/booking.
 * Requirements matching /api/bookings/checkout:
 * - General Liability (or 'General_Liability') unexpired
 * - Workers' Compensation (or 'Workers_Compensation' / self-certified) unexpired
 * - Automobile Liability (or 'Automobile_Liability' / 'Commercial_Auto' / 'Auto_Liability') unexpired
 * 
 * Also supports an optional ?targetDate=YYYY-MM-DD query parameter to check validity
 * through booking end date + 3 days buffer.
 */
export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const member = await getTenantContext(supabase, user.id);
    if (!member) {
        return NextResponse.json({ error: "No active company" }, { status: 403 });
    }

    const adminDb = await createAdminClient();

    try {
        const { data: policies, error: polError } = await adminDb
            .from("insurance_policies")
            .select("*")
            .eq("company_id", member.company_id)
            .eq("is_active", true);

        if (polError) {
            console.error("[/api/company/buyer-compliance] DB error:", polError);
            return NextResponse.json({ error: polError.message }, { status: 500 });
        }

        // Determine target threshold date
        const searchParams = request.nextUrl.searchParams;
        const targetDateParam = searchParams.get("targetDate");
        
        let requiredValidUntil = new Date();
        if (targetDateParam) {
            const parsed = new Date(targetDateParam);
            if (!isNaN(parsed.getTime())) {
                requiredValidUntil = new Date(parsed);
                requiredValidUntil.setDate(requiredValidUntil.getDate() + 3);
            }
        }

        const polList = policies || [];

        const hasGL = polList.some(p => 
            (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && 
            new Date(p.expiration_date) > requiredValidUntil
        );

        const hasWC = polList.some(p => 
            (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation') && 
            (p.is_self_certified_by_lender || new Date(p.expiration_date) > requiredValidUntil)
        );

        const hasAuto = polList.some(p => 
            (p.insurance_type === 'Automobile_Liability' || 
             p.insurance_type === 'Automobile Liability' || 
             p.insurance_type === 'Commercial_Auto' || 
             p.insurance_type === 'Commercial Auto' || 
             p.insurance_type === 'Auto_Liability') && 
            new Date(p.expiration_date) > requiredValidUntil
        );

        const missingTypes: string[] = [];
        if (!hasGL) missingTypes.push("General Liability");
        if (!hasWC) missingTypes.push("Workers' Compensation");
        if (!hasAuto) missingTypes.push("Automobile Liability");

        const isCompliant = missingTypes.length === 0;

        return NextResponse.json({
            isCompliant,
            missingTypes,
            requiredValidUntil: requiredValidUntil.toISOString(),
            policies: polList.map((p: any) => ({
                id: p.id,
                insurance_type: p.insurance_type,
                carrier_name: p.carrier_name || null,
                policy_number: p.policy_number || null,
                expiration_date: p.expiration_date,
                is_self_certified_by_lender: p.is_self_certified_by_lender,
            })),
        });
    } catch (err: any) {
        console.error("[/api/company/buyer-compliance] Unhandled error:", err);
        return NextResponse.json({ error: err.message || "Failed to check compliance" }, { status: 500 });
    }
}
