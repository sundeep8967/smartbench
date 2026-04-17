import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const SUPER_ADMIN_EMAIL_PREFIX = "sundeep8967";

export async function POST(req: NextRequest) {
    try {
        const { targetUserId } = await req.json();

        if (!targetUserId) {
            return NextResponse.json({ error: "targetUserId is required" }, { status: 400 });
        }

        const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // 1. Verify caller is the platform super admin (via JWT token)
        const authHeader = req.headers.get("Authorization");
        if (!authHeader?.startsWith("Bearer ")) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
        const token = authHeader.split(" ")[1];

        const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Only sundeep8967 can use this endpoint
        if (!user.email?.startsWith(SUPER_ADMIN_EMAIL_PREFIX)) {
            return NextResponse.json({ error: "Forbidden - God Mode requires sundeep8967 account" }, { status: 403 });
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
