"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { createBrowserClient } from "@supabase/ssr";

export default function ReactivateAccountPage() {
    const [isLoading, setIsLoading] = useState(false);
    const router = useRouter();
    const { toast } = useToast();
    
    // Quick logout for Back to Login button
    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const handleReactivate = async () => {
        setIsLoading(true);
        try {
            const res = await fetch("/api/account/reactivate", {
                method: "POST"
            });
            const data = await res.json();
            
            if (!res.ok) throw new Error(data.error);
            
            toast({
                title: "Welcome Back!",
                description: "Your account has been successfully reactivated.",
            });
            
            // Full refresh to clear proxy cache and route correctly
            window.location.href = "/dashboard";
        } catch (error: any) {
            toast({
                title: "Reactivation Failed",
                description: error.message || "An unexpected error occurred.",
                variant: "destructive"
            });
            setIsLoading(false);
        }
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.push("/login");
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-gray-900 px-4">
            {/* Full Screen Background Image */}
            <div
                className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1541888946425-d81bb19240f5?q=80&w=2070&auto=format&fit=crop')] bg-cover bg-center"
            />
            {/* Gradient Overlay for Text Readability */}
            <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/60 to-blue-900/40" />

            {/* Content Container */}
            <div className="relative z-10 w-full max-w-md mx-auto">
                <div className="bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl p-8 rounded-2xl ring-1 ring-white/5 text-center">
                    <div className="mb-6 flex justify-center">
                        <div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
                            <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                        </div>
                    </div>
                    
                    <h2 className="text-2xl font-bold text-white tracking-tight mb-4">
                        Reactivate your account
                    </h2>
                    
                    <p className="text-sm text-gray-300 mb-8 leading-relaxed text-balance">
                        Your account is currently deactivated. By clicking below, you can instantly restore your profile, data, and dashboard access.
                    </p>

                    <div className="space-y-4">
                        <Button
                            onClick={handleReactivate}
                            disabled={isLoading}
                            className="w-full h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-base shadow-lg transition-all"
                        >
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            {isLoading ? "Restoring..." : "Reactivate Account"}
                        </Button>
                        
                        <Button
                            onClick={handleLogout}
                            variant="ghost"
                            className="w-full h-12 text-text-tertiary font-medium hover:text-white hover:bg-white/10 border-0"
                            disabled={isLoading}
                        >
                            Sign out instead
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
