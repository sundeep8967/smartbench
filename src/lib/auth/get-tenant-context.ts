import { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";

export interface TenantContext {
    company_id: string;
    roles: string[];
}

/**
 * getTenantContext — resolves the active company membership for the current request.
 *
 * Design invariants:
 * - A user belongs to exactly ONE company at a time (single-company policy).
 * - `status = 'Active'`  → fully onboarded, has access.
 * - `status = 'Invited'` → admin sent invite; user must accept (click link or already be logged in).
 *
 * Auto-activation rule (the key insight):
 *   If a user is already authenticated (they're making this server request) AND they have
 *   a `company_members` row with `status = 'Invited'`, we activate it immediately.
 *   Rationale: the invite link goes to /login which triggers the auth callback; but if the
 *   worker was already logged in and just clicks "Join" or navigates in, the auth callback
 *   never fires. Being authenticated IS proof of identity — we honour the invitation.
 *
 * Returns null if the user has no Active or Invited company membership.
 */
export async function getTenantContext(
    supabase: SupabaseClient,
    userId: string
): Promise<TenantContext | null> {
    // Fast path: active memberships
    const { data: activeMemberships } = await supabase
        .from("company_members")
        .select("company_id, roles")
        .eq("user_id", userId)
        .eq("status", "Active");

    if (activeMemberships && activeMemberships.length > 0) {
        // Prioritize admin/manager/supervisor role if present, otherwise first active membership
        const prioritized = activeMemberships.find((m: any) => {
            const roles = Array.isArray(m.roles) ? m.roles.map((r: string) => String(r).toLowerCase()) : [];
            return roles.some((r: string) => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r));
        }) || activeMemberships[0];

        return prioritized as TenantContext;
    }

    // Slow path: check for a pending Invited membership and auto-activate it.
    // Uses admin client so RLS doesn't block the update.
    const { data: invitedMembership } = await supabase
        .from("company_members")
        .select("company_id, roles")
        .eq("user_id", userId)
        .eq("status", "Invited")
        .maybeSingle();

    if (!invitedMembership) {
        return null;
    }

    // Activate the membership. Using admin client ensures RLS never blocks this.
    try {
        const adminSupabase = await createAdminClient();

        await adminSupabase
            .from("company_members")
            .update({ status: "Active", updated_at: new Date().toISOString() })
            .eq("user_id", userId)
            .eq("company_id", invitedMembership.company_id)
            .eq("status", "Invited");

        // Mark the matching invitation as accepted too (best-effort; don't throw on failure)
        const { data: userRow } = await adminSupabase
            .from("users")
            .select("email")
            .eq("id", userId)
            .maybeSingle();

        if (userRow?.email) {
            await adminSupabase
                .from("company_invitations")
                .update({ status: "accepted", updated_at: new Date().toISOString() })
                .ilike("email", userRow.email.trim())
                .eq("company_id", invitedMembership.company_id)
                .eq("status", "pending");
        }

        console.log(`[getTenantContext] Auto-activated Invited membership for user ${userId} in company ${invitedMembership.company_id}`);
    } catch (err) {
        // Non-fatal: log and fall through — return the membership context anyway
        // so the user isn't blocked. The next request will retry.
        console.error("[getTenantContext] Failed to auto-activate invited membership:", err);
    }

    return invitedMembership as TenantContext;
}
