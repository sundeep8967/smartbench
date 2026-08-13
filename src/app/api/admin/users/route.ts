import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// GET /api/admin/users
// Needs service role key to access auth.users + public.users
export async function GET(request: NextRequest) {
    const supabaseServer = await createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // To verify admin status via standard client
    const { createClient: createLocalClient } = await import("@/lib/supabase/server");
    const supabase = await createLocalClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberData } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
    const rolesLower = allRoles.map((r: string) => r.toLowerCase());
    const isSuperAdmin = rolesLower.some((r: string) => ["superadmin", "super_admin"].includes(r));
    const isDevAdmin = user.email?.endsWith("@smartbench.com") || user.email?.startsWith("sundeep8967") || false;

    if (!isSuperAdmin && !isDevAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 1. Fetch registered users with profiles & companies
    const { data: users, error } = await supabaseServer
        .from("users")
        .select(`
            *,
            company_members (
                roles,
                company:companies(name)
            )
        `)
        .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // 2. Fetch pending invitations so unaccepted employees appear on the Users tab
    const registeredEmails = new Set((users || []).map(u => u.email?.toLowerCase()));

    const { data: invitations } = await supabaseServer
        .from("company_invitations" as any)
        .select(`
            id,
            email,
            role,
            status,
            created_at,
            company:companies(name)
        `);

    const pendingUsers = (invitations || [])
        .filter((inv: any) => inv.email && !registeredEmails.has(inv.email.toLowerCase()))
        .map((inv: any) => ({
            id: `invite-${inv.id}`,
            full_name: inv.email.split('@')[0],
            email: inv.email,
            is_pending_invite: true,
            created_at: inv.created_at,
            strikes: 0,
            company_members: [
                {
                    company: {
                        name: inv.company?.name || 'Invited'
                    }
                }
            ]
        }));

    const allUsers = [...(users || []), ...pendingUsers];

    return NextResponse.json({ users: allUsers });
}

export async function PATCH(request: NextRequest) {
    const supabaseServer = await createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { createClient: createLocalClient } = await import("@/lib/supabase/server");
    const supabase = await createLocalClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberData } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
    const rolesLower = allRoles.map((r: string) => r.toLowerCase());
    const isSuperAdmin = rolesLower.some((r: string) => ["superadmin", "super_admin"].includes(r));
    const isDevAdmin = user.email?.endsWith("@smartbench.com") || user.email?.startsWith("sundeep8967") || false;

    if (!isSuperAdmin && !isDevAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { action, userId, value } = await request.json();

    if (action === "ban") {
        const { error } = await supabaseServer
            .from("users")
            .update({
                is_banned: value.isBanned,
                banned_reason: value.reason || null,
                banned_at: value.isBanned ? new Date().toISOString() : null
            })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        // Optionally update auth user meta to prevent token refresh
        await supabaseServer.auth.admin.updateUserById(userId, {
            user_metadata: { is_banned: value.isBanned }
        });

    } else if (action === "strike") {
        const { error } = await supabaseServer
            .from("users")
            .update({ strikes: value })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else if (action === "shadow_ban") {
        const { error } = await supabaseServer
            .from("users")
            .update({ is_shadow_banned: value.isShadowBanned })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
}
