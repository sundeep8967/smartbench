import { SupabaseClient } from "@supabase/supabase-js";

export interface TenantContext {
    company_id: string;
    roles: string[];
    is_primary_company: boolean;
}

/**
 * getTenantContext — resolves the active company for the current request.
 *
 * Priority order:
 * 1. If `requestedCompanyId` is provided (future company-switcher header), use that membership.
 * 2. Otherwise, fall back to the user's PRIMARY company (is_primary_company = true).
 *
 * Returns null if the user is not an Active member of any company.
 */
export async function getTenantContext(
    supabase: SupabaseClient,
    userId: string,
    requestedCompanyId?: string
): Promise<TenantContext | null> {
    if (requestedCompanyId) {
        const { data } = await supabase
            .from("company_members")
            .select("company_id, roles, is_primary_company")
            .eq("user_id", userId)
            .eq("company_id", requestedCompanyId)
            .eq("status", "Active")
            .maybeSingle();
        return (data as TenantContext) ?? null;
    }

    // Default: return primary company membership
    const { data } = await supabase
        .from("company_members")
        .select("company_id, roles, is_primary_company")
        .eq("user_id", userId)
        .eq("status", "Active")
        .eq("is_primary_company", true)
        .maybeSingle();
    return (data as TenantContext) ?? null;
}
