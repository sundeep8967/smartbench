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
        // The Supabase browser client processes the hash fragment automatically.
        // Listen for the resulting SIGNED_IN event and then go to /dashboard.
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session && !redirected.current) {
                    redirected.current = true;
                    subscription.unsubscribe();
                    // Hard navigate so SSR picks up the new session cookies
                    window.location.replace("/dashboard");
                }
            }
        );

        // Fallback: if SIGNED_IN fires before the listener attaches, check now
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session && !redirected.current) {
                redirected.current = true;
                subscription.unsubscribe();
                window.location.replace("/dashboard");
            }
        });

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
