import { createClient } from "@/lib/supabase/server";

export type Role = 'superadmin' | 'admin' | 'manager' | 'supervisor' | 'worker' | 'field worker';

export async function getCurrentUserRole(userId: string, companyId: string): Promise<Role[]> {
    const supabase = await createClient();

    const { data: member, error } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .eq('status', 'Active')
        .maybeSingle();

    if (error || !member) {
        return [];
    }

    // Ensure roles are strings and normalize to lowercase
    return (member.roles as unknown as string[]).map(r => String(r).toLowerCase() as Role);
}

export async function verifyRole(userId: string, companyId: string, allowedRoles: Role[]): Promise<boolean> {
    const userRoles = await getCurrentUserRole(userId, companyId);
    const normalizedAllowed = allowedRoles.map(r => r.toLowerCase());
    return userRoles.some(role => normalizedAllowed.includes(role));
}

export function hasRole(userRoles: Role[], requiredRoles: Role[]): boolean {
    const normalizedUser = userRoles.map(r => r.toLowerCase());
    const normalizedReq = requiredRoles.map(r => r.toLowerCase());
    return normalizedUser.some(role => normalizedReq.includes(role));
}
