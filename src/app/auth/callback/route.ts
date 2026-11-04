import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
    const requestUrl = new URL(request.url);
    const code = requestUrl.searchParams.get("code");
    const tokenHash = requestUrl.searchParams.get("token_hash");
    const type = requestUrl.searchParams.get("type");
    // The proxy handles routing (onboarding vs dashboard) based on is_onboarded
    const next = requestUrl.searchParams.get("next") ?? "/app";

    try {
        if (code || tokenHash) {
            const cookieStore = await cookies();

            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fgiiiaaladescndihyqn.supabase.co";
            const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZnaWlpYWFsYWRlc2NuZGloeXFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwMzQzMjAsImV4cCI6MjA4NTYxMDMyMH0.mmqINwKirQgMBMt7U_jUDqYOrltS3lKYe_GI70LlBnE";

            const supabase = createServerClient(
                supabaseUrl,
                supabaseAnonKey,
                {
                    cookies: {
                        getAll() {
                            return cookieStore.getAll();
                        },
                        setAll(cookiesToSet) {
                            try {
                                cookiesToSet.forEach(({ name, value, options }) =>
                                    cookieStore.set(name, value, options)
                                );
                            } catch {
                                // Ignored — proxy will handle cookie refresh
                            }
                        },
                    },
                }
            );

            if (code) {
                const { error } = await supabase.auth.exchangeCodeForSession(code);
                if (error) {
                    console.error('Auth Callback: Error exchanging code:', error.message);
                    return NextResponse.redirect(new URL(`/login?error=auth_callback_error&message=${encodeURIComponent(error.message)}`, requestUrl.origin));
                }
            } else if (tokenHash) {
                const { error } = await supabase.auth.verifyOtp({
                    token_hash: tokenHash,
                    type: (type as any) || "signup",
                });
                if (error) {
                    console.error('Auth Callback: Error verifying OTP:', error.message);
                    return NextResponse.redirect(new URL(`/login?error=auth_callback_error&message=${encodeURIComponent(error.message)}`, requestUrl.origin));
                }
            }

            // --- Check Beta Access Whitelist ---
            const { data: { user } } = await supabase.auth.getUser();
            if (user?.email) {
                const { createAdminClient } = await import("@/lib/supabase/server");
                const adminDb = await createAdminClient();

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
                            betaAllowedEmails = row.value.map((e: string) => e.toLowerCase());
                        } else if (typeof row.value === "string") {
                            try {
                                betaAllowedEmails = JSON.parse(row.value).map((e: string) => e.toLowerCase());
                            } catch {}
                        }
                    }
                });

                if (betaEnabled && !betaAllowedEmails.includes(user.email.toLowerCase())) {
                    console.warn(`Auth Callback: Rejected login for ${user.email} (Beta Access Whitelist Active)`);
                    
                    // Mark this user as beta rejected in their metadata so the proxy can detect them
                    await supabase.auth.updateUser({ data: { beta_rejected: true } });
                    await supabase.auth.signOut();
                    
                    const redirectUrl = new URL(`/beta-access`, requestUrl.origin);
                    const response = NextResponse.redirect(redirectUrl);
                    
                    // Explicitly clear all auth cookies from browser
                    cookieStore.getAll().forEach(c => {
                        if (c.name.includes("auth-token") || c.name.startsWith("sb-")) {
                            response.cookies.delete(c.name);
                        }
                    });
                    return response;
                } else if (user.user_metadata?.beta_rejected) {
                    // If user was previously rejected but is now whitelisted (or beta disabled), clear the flag
                    await supabase.auth.updateUser({ data: { beta_rejected: false } });
                }
            }

            // --- MVP: Check if account is soft-deleted / deactivated ---
            if (user) {
                const { createAdminClient } = await import("@/lib/supabase/server");
                const adminDb = await createAdminClient();
                const { data: userData } = await adminDb.from('users').select('is_deleted').eq('id', user.id).maybeSingle();
                if (userData?.is_deleted) {
                    // Ensure auth metadata strictly matches DB
                    if (!user.user_metadata?.is_deleted) {
                        await adminDb.auth.admin.updateUserById(user.id, { user_metadata: { is_deleted: true } });
                    }
                    // Do NOT sign out immediately — keep session and send user to /reactivate
                    // where they can choose to reactivate their account or start fresh with a new company
                    return NextResponse.redirect(new URL('/reactivate', requestUrl.origin));
                } else if (user.user_metadata?.is_deleted) {
                    // Self-heal: user is active in DB but metadata says deleted
                    await adminDb.auth.admin.updateUserById(user.id, { user_metadata: { is_deleted: false } });
                }
            }

            // Check and accept any pending invites
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user?.email) {
                    const ipAddress = request.headers.get("x-forwarded-for")?.split(',')[0].trim() || "unknown";
                    const userAgent = request.headers.get("user-agent") || "unknown";
                    const { acceptInvite } = await import('@/lib/services/invitations');
                    await acceptInvite(user.id, user.email, ipAddress, userAgent);
                }
            } catch (inviteError) {
                console.error('Auth Callback: Error processing invites:', inviteError);
            }
        } else {
            return NextResponse.redirect(new URL("/login?error=no_code", requestUrl.origin));
        }

        // Redirect to /app — the proxy will handle routing:
        // - If is_onboarded is false → proxy redirects to /onboarding/step-1
        // - If is_onboarded is true → proxy lets dashboard through
        return NextResponse.redirect(new URL(next, requestUrl.origin));
    } catch (globalErr: any) {
        console.error("Auth Callback: Unexpected fatal exception:", globalErr);
        return NextResponse.redirect(
            new URL(`/login?error=unexpected_error&message=${encodeURIComponent(globalErr?.message || "Unknown error")}`, requestUrl.origin)
        );
    }
}

