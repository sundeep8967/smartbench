import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sendVerificationEmail } from "@/lib/services/mail";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { email } = body;

        const normalizedEmail = (email || "").trim().toLowerCase();
        if (!normalizedEmail) {
            return NextResponse.json({ error: "Email is required." }, { status: 400 });
        }

        const adminDb = await createAdminClient();

        // Check if user exists in auth.users
        const { data: usersData, error: userError } = await adminDb.auth.admin.listUsers();
        const targetUser = usersData?.users?.find(u => u.email?.toLowerCase() === normalizedEmail);

        if (!targetUser) {
            return NextResponse.json({ error: "No account found with this email." }, { status: 404 });
        }

        if (targetUser.email_confirmed_at) {
            return NextResponse.json({ error: "This email address is already verified. Please sign in." }, { status: 400 });
        }

        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin || "https://smartbench.app";
        const displayName = targetUser.user_metadata?.full_name || targetUser.user_metadata?.name || normalizedEmail.split("@")[0];

        // Generate magic link / signup verification link
        const { data: linkData, error: linkError } = await adminDb.auth.admin.generateLink({
            type: "magiclink",
            email: normalizedEmail,
            options: {
                redirectTo: `${siteUrl}/auth/callback`,
            },
        });

        if (linkError || !linkData?.properties) {
            return NextResponse.json({ error: linkError?.message || "Failed to generate verification link." }, { status: 500 });
        }

        const verifyUrl = `${siteUrl}/auth/callback?token_hash=${linkData.properties.hashed_token}&type=magiclink`;
        await sendVerificationEmail(normalizedEmail, displayName, verifyUrl);

        return NextResponse.json({
            success: true,
            message: `Verification email resent to ${normalizedEmail}. Please check your inbox.`,
        });
    } catch (err: any) {
        console.error("Resend verification error:", err);
        return NextResponse.json({ error: err.message || "Failed to resend verification email." }, { status: 500 });
    }
}

