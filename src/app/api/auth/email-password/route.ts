import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { acceptInvite } from "@/lib/services/invitations";
import { sendVerificationEmail } from "@/lib/services/mail";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/email-password
 *
 * Local server helper allowing testing with any email domain (e.g. name@company.com).
 * Supports:
 *   - "login": Sign in with email and password
 *   - "register": Sign up with email, password, and optional full name (auto-confirms email for seamless local testing)
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { action, email, password, fullName } = body;

        const normalizedEmail = (email || "").trim().toLowerCase();
        if (!normalizedEmail || !password) {
            return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
        }

        const cookieStore = await cookies();
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fgiiiaaladescndihyqn.supabase.co";
        const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

        const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options)
                        );
                    } catch {}
                },
            },
        });

        const adminDb = await createAdminClient();

        // Helper: Check Beta Access whitelist from system_settings
        async function checkBetaAllowed(emailToCheck: string): Promise<boolean> {
            try {
                const { data: betaSettings } = await adminDb
                    .from("system_settings")
                    .select("key, value")
                    .in("key", ["beta_access_enabled", "beta_allowed_emails"]);

                let betaEnabled = false;
                let betaAllowedEmails: string[] = [];

                (betaSettings || []).forEach((row: any) => {
                    if (row.key === "beta_access_enabled") {
                        betaEnabled = row.value === true || row.value === "true";
                    }
                    if (row.key === "beta_allowed_emails") {
                        if (Array.isArray(row.value)) {
                            betaAllowedEmails = row.value.map((e: string) => String(e).toLowerCase().trim());
                        } else if (typeof row.value === "string") {
                            try {
                                betaAllowedEmails = JSON.parse(row.value).map((e: string) => String(e).toLowerCase().trim());
                            } catch {}
                        }
                    }
                });

                if (!betaEnabled) return true; // Beta restriction is disabled

                // Check direct email inclusion
                if (betaAllowedEmails.includes(emailToCheck)) return true;

                // Also allow if there is an active company invite for this email
                const { data: invite } = await adminDb
                    .from("company_invitations")
                    .select("id")
                    .ilike("email", emailToCheck)
                    .eq("status", "Pending")
                    .maybeSingle();

                if (invite) return true;

                return false;
            } catch (err) {
                console.error("Error checking beta access:", err);
                return true; // fail-open for DB errors so legitimate users aren't locked out
            }
        }

        if (action === "register") {
            if (password.length < 6) {
                return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
            }

            // Enforce Beta Access restriction on account creation
            const isBetaAllowed = await checkBetaAllowed(normalizedEmail);
            if (!isBetaAllowed) {
                return NextResponse.json({
                    error: "SmartBench is currently in closed private beta. Access is strictly limited to invited users only.",
                    code: "BETA_ACCESS_RESTRICTED"
                }, { status: 403 });
            }

            // Check if user already exists
            const { data: existingUser } = await adminDb
                .from("users")
                .select("id")
                .ilike("email", normalizedEmail)
                .maybeSingle();

            if (existingUser) {
                // If they exist, attempt login instead or tell them
                const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
                    email: normalizedEmail,
                    password,
                });

                if (!signInError && signInData?.user) {
                    return NextResponse.json({
                        success: true,
                        message: "Account already exists. Logged in successfully.",
                        user: signInData.user,
                    });
                }

                return NextResponse.json(
                    { error: "An account with this email already exists. Please log in." },
                    { status: 400 }
                );
            }

            // Create user via Supabase admin (unconfirmed email so verification is required)
            const { data: createData, error: createError } = await adminDb.auth.admin.createUser({
                email: normalizedEmail,
                password,
                email_confirm: false,
                user_metadata: {
                    full_name: fullName?.trim() || normalizedEmail.split("@")[0],
                    name: fullName?.trim() || normalizedEmail.split("@")[0],
                    is_onboarded: false,
                },
            });

            if (createError || !createData.user) {
                // Fallback to standard client signUp if admin createUser is restricted
                const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin || "https://smartbench.app";
                const { data: fallbackData, error: fallbackError } = await supabase.auth.signUp({
                    email: normalizedEmail,
                    password,
                    options: {
                        data: {
                            full_name: fullName?.trim() || normalizedEmail.split("@")[0],
                            name: fullName?.trim() || normalizedEmail.split("@")[0],
                        },
                        emailRedirectTo: `${siteUrl}/auth/callback`,
                    },
                });

                if (fallbackError) {
                    return NextResponse.json({ error: fallbackError.message }, { status: 400 });
                }

                return NextResponse.json({
                    success: true,
                    requiresVerification: true,
                    email: normalizedEmail,
                    message: "Account created! Please check your email to verify your account before logging in.",
                });
            }

            // Ensure public.users entry is created/synced
            await adminDb.from("users").upsert({
                id: createData.user.id,
                email: normalizedEmail,
                full_name: fullName?.trim() || normalizedEmail.split("@")[0],
                avatar_url: null,
            }, { onConflict: "id" });

            // Generate verification link and send confirmation email
            const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin || "https://smartbench.app";
            const displayName = fullName?.trim() || normalizedEmail.split("@")[0];

            try {
                const { data: linkData, error: linkError } = await adminDb.auth.admin.generateLink({
                    type: "signup",
                    email: normalizedEmail,
                    password,
                    options: {
                        redirectTo: `${siteUrl}/auth/callback`,
                    },
                });

                if (linkError) {
                    console.error("Failed to generate signup verification link:", linkError);
                } else if (linkData?.properties) {
                    // Build verification callback link with token_hash for direct verification
                    const verifyUrl = `${siteUrl}/auth/callback?token_hash=${linkData.properties.hashed_token}&type=signup`;
                    await sendVerificationEmail(normalizedEmail, displayName, verifyUrl);
                }
            } catch (emailErr) {
                console.error("Error sending verification email:", emailErr);
            }

            return NextResponse.json({
                success: true,
                requiresVerification: true,
                email: normalizedEmail,
                message: `We sent a verification link to ${normalizedEmail}. Please check your inbox and verify your email to continue.`,
            });
        }

        // Action: "login"
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
        });

        if (signInError || !signInData?.user) {
            const errorMsg = signInError?.message || "Invalid email or password.";
            const isUnconfirmed = errorMsg.toLowerCase().includes("email not confirmed");
            return NextResponse.json(
                {
                    error: isUnconfirmed
                        ? "Please verify your email address before signing in. Check your inbox for the confirmation link."
                        : errorMsg,
                    unconfirmed: isUnconfirmed,
                },
                { status: 401 }
            );
        }

        // Check Beta Access on login (superadmins are always allowed)
        const isBetaAllowed = await checkBetaAllowed(normalizedEmail);
        if (!isBetaAllowed) {
            // Check if user is superadmin
            const { data: memberData } = await adminDb
                .from("company_members")
                .select("roles")
                .eq("user_id", signInData.user.id)
                .eq("status", "Active");

            const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
            const isSuperAdmin = allRoles.some((r: string) => r.toLowerCase() === "superadmin");

            if (!isSuperAdmin) {
                // Sign them out from supabase
                await supabase.auth.signOut();
                return NextResponse.json({
                    error: "SmartBench is currently in closed private beta. Access is strictly limited to invited users only.",
                    code: "BETA_ACCESS_RESTRICTED"
                }, { status: 403 });
            }
        }

        // Auto-accept any pending invitations if any
        try {
            const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1";
            const userAgent = req.headers.get("user-agent") || "local-test-client";
            await acceptInvite(signInData.user.id, normalizedEmail, ipAddress, userAgent);
        } catch (invErr) {
            console.warn("Could not check invites during local email login:", invErr);
        }

        return NextResponse.json({
            success: true,
            message: "Logged in successfully.",
            user: signInData.user,
        });
    } catch (err: any) {
        console.error("Local email-password auth error:", err);
        return NextResponse.json({ error: err.message || "Authentication failed." }, { status: 500 });
    }
}
