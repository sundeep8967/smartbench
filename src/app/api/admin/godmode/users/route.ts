import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createLocalClient } from "@/lib/supabase/server";
import { verifyImpersonationTicket } from "@/lib/auth/impersonation-ticket";

// GET /api/admin/godmode/users – list all auth users for impersonation panel
export async function GET(request: NextRequest) {
    const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Verify caller via:
    // 1. x-godmode-ticket (cryptographically signed ticket for active impersonation sessions)
    // 2. x-godmode-admin-token or Authorization Bearer token (for initial Super Admin calls)
    // 3. Local cookie session
    const godmodeTicket = request.headers.get("x-godmode-ticket");
    const godmodeAdminToken = request.headers.get("x-godmode-admin-token")?.replace("Bearer ", "");
    const authHeader = request.headers.get("Authorization");
    const authHeaderToken = authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;
    const token = godmodeAdminToken || authHeaderToken;

    let adminUserId: string | null = null;

    if (godmodeTicket) {
        const payload = verifyImpersonationTicket(godmodeTicket);
        if (payload) {
            adminUserId = payload.adminUserId;
        }
    }

    if (!adminUserId && token) {
        const { data: { user } } = await supabaseAdmin.auth.getUser(token);
        if (user) {
            adminUserId = user.id;
        }
    }

    if (!adminUserId) {
        const supabase = await createLocalClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            adminUserId = user.id;
        }
    }

    if (!adminUserId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify caller is superadmin
    const { data: memberData } = await supabaseAdmin
        .from("company_members")
        .select("roles")
        .eq("user_id", adminUserId)
        .eq("status", "Active");

    const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
    const isSuperAdmin = allRoles.some((r: string) => r.toLowerCase() === "superadmin");

    if (!isSuperAdmin) {
        return NextResponse.json({ error: "Forbidden - God Mode requires Super Admin role" }, { status: 403 });
    }

    // Fetch all auth users (paginated, up to 1000)
    const { data: { users }, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Query public.users for live activity timestamp (updated_at) and profile data
    const { data: publicUsers } = await supabaseAdmin
        .from("users")
        .select("id, updated_at, full_name, avatar_url, is_onboarded");

    const publicUserMap = new Map<string, any>();
    if (publicUsers) {
        for (const pu of publicUsers) {
            publicUserMap.set(pu.id, pu);
        }
    }

    // Return fields needed for the UI, computing effective last_seen_at
    const sanitized = users.map(u => {
        const pu = publicUserMap.get(u.id);
        const signInMs = u.last_sign_in_at ? new Date(u.last_sign_in_at).getTime() : 0;
        const updatedMs = pu?.updated_at ? new Date(pu.updated_at).getTime() : 0;

        // Note: u.last_sign_in_at reflects auth session creation and is NEVER cleared on logout by Supabase.
        // pu.updated_at is updated live via client heartbeats while actively using the app.
        // effectiveLastSeen prioritizes live activity (updated_at) over static last_sign_in_at.
        let effectiveLastSeen: string | null = null;
        if (updatedMs > 0 && pu?.updated_at) {
            effectiveLastSeen = pu.updated_at;
        } else if (signInMs > 0 && u.last_sign_in_at) {
            effectiveLastSeen = u.last_sign_in_at;
        }

        return {
            id: u.id,
            email: u.email,
            full_name: u.user_metadata?.full_name || u.user_metadata?.name || pu?.full_name || null,
            avatar_url: u.user_metadata?.avatar_url || pu?.avatar_url || null,
            is_onboarded: u.user_metadata?.is_onboarded ?? pu?.is_onboarded ?? false,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
            last_seen_at: effectiveLastSeen,
            is_anonymous: u.is_anonymous,
        };
    });

    return NextResponse.json({ users: sanitized });
}
