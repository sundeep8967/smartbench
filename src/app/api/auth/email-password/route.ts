import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { acceptInvite } from "@/lib/services/invitations";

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

        if (action === "register") {
            if (password.length < 6) {
                return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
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

            // Create user via Supabase admin (auto-confirms email so local testers don't need real inbox)
            const { data: createData, error: createError } = await adminDb.auth.admin.createUser({
                email: normalizedEmail,
                password,
                email_confirm: true,
                user_metadata: {
                    full_name: fullName?.trim() || normalizedEmail.split("@")[0],
                    name: fullName?.trim() || normalizedEmail.split("@")[0],
                    is_onboarded: false,
                },
            });

            if (createError || !createData.user) {
                // Fallback to standard client signUp if admin createUser is restricted
                const { data: fallbackData, error: fallbackError } = await supabase.auth.signUp({
                    email: normalizedEmail,
                    password,
                    options: {
                        data: {
                            full_name: fullName?.trim() || normalizedEmail.split("@")[0],
                            name: fullName?.trim() || normalizedEmail.split("@")[0],
                        },
                    },
                });

                if (fallbackError) {
                    return NextResponse.json({ error: fallbackError.message }, { status: 400 });
                }

                return NextResponse.json({
                    success: true,
                    message: "Account created successfully.",
                    user: fallbackData.user,
                });
            }

            // Ensure public.users entry is created/synced
            await adminDb.from("users").upsert({
                id: createData.user.id,
                email: normalizedEmail,
                full_name: fullName?.trim() || normalizedEmail.split("@")[0],
                avatar_url: null,
            }, { onConflict: "id" });

            // Automatically check and accept any pending company invitations for this email
            try {
                const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1";
                const userAgent = req.headers.get("user-agent") || "local-test-client";
                await acceptInvite(createData.user.id, normalizedEmail, ipAddress, userAgent);
            } catch (invErr) {
                console.warn("Could not auto-process invite during local email registration:", invErr);
            }

            // Now sign the user in to establish the session cookies
            const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
                email: normalizedEmail,
                password,
            });

            if (loginError) {
                return NextResponse.json({
                    success: true,
                    message: "Account created. Please log in with your credentials.",
                });
            }

            return NextResponse.json({
                success: true,
                message: "Account created and logged in successfully.",
                user: loginData.user,
            });
        }

        // Action: "login"
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
        });

        if (signInError || !signInData?.user) {
            return NextResponse.json(
                { error: signInError?.message || "Invalid email or password." },
                { status: 401 }
            );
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
