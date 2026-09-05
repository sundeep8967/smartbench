"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2, UserRound } from "lucide-react";

/**
 * /impersonate — landing page for God Mode magic links.
 *
 * Admin-generated magic links return tokens as URL hash fragments:
 *   /impersonate#access_token=...&refresh_token=...&type=magiclink
 *
 * The Supabase browser client automatically detects these hash tokens on
 * page load and fires an `onAuthStateChange(SIGNED_IN)` event.
 * Once that fires we know the session cookies are written, so we can
 * safely navigate to /dashboard with the impersonated user's session.
 */
export default function ImpersonatePage() {
    const supabase = createClient();
    const redirected = useRef(false);

    useEffect(() => {
        const handleTokens = async () => {
            if (typeof window === "undefined") return;
            const hash = window.location.hash;
            if (hash && hash.includes("access_token")) {
                const params = new URLSearchParams(hash.replace(/^#/, ""));
                const access_token = params.get("access_token");
                const refresh_token = params.get("refresh_token");
                if (access_token && refresh_token) {
                    const { error } = await supabase.auth.setSession({
                        access_token,
                        refresh_token
                    });
                    if (!error && !redirected.current) {
                        redirected.current = true;
                        window.location.replace("/app");
                        return;
                    }
                }
            }
        };

        handleTokens();

        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session && !redirected.current) {
                    redirected.current = true;
                    subscription.unsubscribe();
                    window.location.replace("/app");
                }
            }
        );

        return () => subscription.unsubscribe();
    }, [supabase]);

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-5 text-center px-4">
            {/* Animated icon */}
            <div className="relative">
                <div className="h-16 w-16 rounded-full bg-amber-500 flex items-center justify-center shadow-lg">
                    <UserRound size={28} className="text-white" />
                </div>
                <div className="absolute inset-0 rounded-full bg-amber-400 animate-ping opacity-25" />
            </div>

            <div>
                <p className="text-xl font-bold text-gray-900">Switching session…</p>
                <p className="text-sm text-text-secondary mt-1">Setting up your impersonated session</p>
            </div>

            <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
        </div>
    );
}
