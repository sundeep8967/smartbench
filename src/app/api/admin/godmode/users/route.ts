import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";



// GET /api/admin/godmode/users – list all auth users for impersonation panel
export async function GET(request: NextRequest) {
    const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Verify caller via x-godmode-admin-token or Authorization Bearer token
    const godmodeAdminToken = request.headers.get("x-godmode-admin-token")?.replace("Bearer ", "");
    const authHeader = request.headers.get("Authorization");
    const authHeaderToken = authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;
    const token = godmodeAdminToken || authHeaderToken;

    if (!token) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Verify caller is superadmin
    const { data: memberData } = await supabaseAdmin
        .from("company_members")
        .select("roles")
        .eq("user_id", user.id)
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

    // Return only the fields we need for the UI
    const sanitized = users.map(u => ({
        id: u.id,
        email: u.email,
        full_name: u.user_metadata?.full_name || u.user_metadata?.name || null,
        avatar_url: u.user_metadata?.avatar_url || null,
        is_onboarded: u.user_metadata?.is_onboarded || false,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        is_anonymous: u.is_anonymous,
    }));

    return NextResponse.json({ users: sanitized });
}
