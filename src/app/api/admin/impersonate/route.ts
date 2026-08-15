import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createLocalClient } from "@/lib/supabase/server";



export async function POST(req: NextRequest) {
    try {
        const { targetUserId } = await req.json();

        if (!targetUserId) {
            return NextResponse.json({ error: "targetUserId is required" }, { status: 400 });
        }

        const supabase = await createLocalClient();
        const token = req.headers.get("Authorization")?.replace("Bearer ", "");
        const { data: { user } } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Verify caller is superadmin
        const { data: memberData } = await supabaseAdmin
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
        const isSuperAdmin = allRoles.some((r: string) => r.toLowerCase() === "superadmin");

        if (!isSuperAdmin) {
            return NextResponse.json({ error: "Forbidden - Impersonation requires Super Admin role" }, { status: 403 });
        }

        // 2. Get target user's email
        const { data: targetUserData, error: targetUserErr } = await supabaseAdmin.auth.admin.getUserById(targetUserId);

        if (targetUserErr || !targetUserData?.user?.email) {
            return NextResponse.json({ error: "Target user not found or has no email" }, { status: 404 });
        }

        const targetEmail = targetUserData.user.email;
        const targetFullName = targetUserData.user.user_metadata?.full_name || "User";

        // 3. Generate Magic Link for the target user
        const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
            type: "magiclink",
            email: targetEmail,
            options: {
                // Admin magic links return hash tokens, not a code.
                // Route to a client-side page that lets the Supabase browser
                // client pick up the hash, write cookies, then go to /dashboard.
                redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/impersonate`
            }
        });

        if (linkErr || !linkData?.properties?.action_link) {
            throw new Error(linkErr?.message || "Failed to generate link");
        }

        return NextResponse.json({
            actionLink: linkData.properties.action_link,
            hashedToken: linkData.properties.hashed_token,
            targetName: targetFullName,
            targetEmail
        });

    } catch (e: any) {
        console.error("[God Mode] Error generating link:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
