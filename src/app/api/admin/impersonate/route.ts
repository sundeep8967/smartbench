import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createLocalClient } from "@/lib/supabase/server";
import { createImpersonationTicket, verifyImpersonationTicket } from "@/lib/auth/impersonation-ticket";
export async function POST(req: NextRequest) {
    try {
        const { targetUserId } = await req.json();

        if (!targetUserId) {
            return NextResponse.json({ error: "targetUserId is required" }, { status: 400 });
        }

        // Check credentials:
        // 1. Signed HMAC impersonation ticket (resilient against session switching & JWT expiry)
        // 2. Token from x-godmode-admin-token (for backward compatibility)
        // 3. Authorization Bearer token from caller's session
        const godmodeTicket = req.headers.get("x-godmode-ticket");
        const godmodeAdminToken = req.headers.get("x-godmode-admin-token")?.replace("Bearer ", "");
        const authHeaderToken = req.headers.get("Authorization")?.replace("Bearer ", "");
        const tokenToVerify = godmodeAdminToken || authHeaderToken;

        const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        let adminUserId: string | null = null;
        let adminEmail: string | undefined = undefined;

        // Try ticket first
        if (godmodeTicket) {
            const ticketPayload = verifyImpersonationTicket(godmodeTicket);
            if (ticketPayload) {
                adminUserId = ticketPayload.adminUserId;
                adminEmail = ticketPayload.adminEmail;
            }
        }

        // If no valid ticket, try access token verification
        if (!adminUserId && tokenToVerify) {
            const { data: { user } } = await supabaseAdmin.auth.getUser(tokenToVerify);
            if (user) {
                adminUserId = user.id;
                adminEmail = user.email;
            }
        }

        // Fallback to local cookie session
        if (!adminUserId) {
            const supabase = await createLocalClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                adminUserId = user.id;
                adminEmail = user.email;
            }
        }

        if (!adminUserId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Verify admin is an active superadmin
        const { data: memberData } = await supabaseAdmin
            .from("company_members")
            .select("roles")
            .eq("user_id", adminUserId)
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

        // Generate a cryptographically signed impersonation ticket for the Super Admin
        const issuedTicket = createImpersonationTicket(adminUserId, adminEmail);

        return NextResponse.json({
            actionLink: linkData.properties.action_link,
            hashedToken: linkData.properties.hashed_token,
            targetName: targetFullName,
            targetEmail,
            ticket: issuedTicket,
            originalAdminUserId: adminUserId,
            originalAdminEmail: adminEmail
        });

    } catch (e: any) {
        console.error("[God Mode] Error generating link:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
