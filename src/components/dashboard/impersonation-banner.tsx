"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LogOut, UserRound } from "lucide-react";

const STORAGE_KEY = "godmode_impersonation";

export interface ImpersonationData {
    name: string;
    email: string;
    avatar_url: string | null;
}

/** Call this before redirecting to the magic link */
export function setImpersonationSession(data: ImpersonationData) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function clearImpersonationSession() {
    localStorage.removeItem(STORAGE_KEY);
}

export function ImpersonationBanner() {
    const [data, setData] = useState<ImpersonationData | null>(null);
    const [signingOut, setSigningOut] = useState(false);
    const supabase = createClient();

    useEffect(() => {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            try { 
                setData(JSON.parse(raw)); 
                document.documentElement.style.setProperty('--banner-height', '40px');
            } catch {}
        }
        
        return () => {
            document.documentElement.style.removeProperty('--banner-height');
        };
    }, []);

    if (!data) return null;

    const handleExit = async () => {
        setSigningOut(true);
        clearImpersonationSession();
        await supabase.auth.signOut();
        window.location.href = "/login";
    };

    const initials = data.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

    return (
        <div className="fixed top-0 left-0 right-0 h-[40px] w-full bg-amber-500 text-white px-4 flex items-center justify-between gap-3 z-[100] shadow-sm">
            <div className="flex items-center gap-2.5">
                {/* Avatar */}
                <div className="h-6 w-6 rounded-full overflow-hidden flex-shrink-0 bg-amber-700 border border-amber-300">
                    {data.avatar_url ? (
                        <img src={data.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                        <span className="h-full w-full flex items-center justify-center text-[9px] font-bold">{initials}</span>
                    )}
                </div>
                <div className="flex items-center gap-1.5 text-sm font-medium">
                    <UserRound size={13} className="opacity-80" />
                    <span className="opacity-90">Logged in as</span>
                    <span className="font-bold">{data.name}</span>
                    <span className="opacity-60 text-xs hidden sm:inline">({data.email})</span>
                </div>
            </div>
            <button
                onClick={handleExit}
                disabled={signingOut}
                className="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 transition-colors px-3 py-1 rounded-full border border-white/30"
            >
                <LogOut size={11} />
                {signingOut ? "Exiting..." : "Exit & Return"}
            </button>
        </div>
    );
}
