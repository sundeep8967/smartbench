import { SupabaseClient } from "@supabase/supabase-js";

export interface TenantContext {
    company_id: string;
    roles: string[];
}

/**
 * getTenantContext — resolves the active company for the current request.
 * Single-company design: a user belongs to exactly one Active company.
 * Returns null if the user has no Active company membership.
 */
export async function getTenantContext(
    supabase: SupabaseClient,
    userId: string
): Promise<TenantContext | null> {
    const { data } = await supabase
        .from("company_members")
        .select("company_id, roles")
        .eq("user_id", userId)
        .eq("status", "Active")
        .maybeSingle();

    if (data) {
        return data as TenantContext;
    }

    return null;
}
