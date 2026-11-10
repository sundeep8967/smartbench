"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useRouter } from "next/navigation";
import {
    ShieldAlert, Search, LogIn, Loader2,
    Clock, CheckCircle2, XCircle, RefreshCw, User as UserIcon, AlertTriangle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { setImpersonationSession } from "@/components/dashboard/impersonation-banner";
import { TimeTravelControl } from "@/components/admin/time-travel-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface GodModeUser {
    id: string;
    email: string | undefined;
    full_name: string | null;
    avatar_url: string | null;
    is_onboarded: boolean;
    created_at: string;
    last_sign_in_at: string | null;
    last_seen_at?: string | null;
    is_anonymous: boolean;
}

interface ConfirmTarget {
    id: string;
    name: string;
    email: string | undefined;
    avatar_url: string | null;
}

function formatRelative(dateStr: string | null | undefined): string {
    if (!dateStr) return "Never";
    const diff = Date.now() - new Date(dateStr).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function GodModePage() {
    const { user, loading: authLoading, isSuperAdmin } = useAuth();
    const router = useRouter();
    const [users, setUsers] = useState<GodModeUser[]>([]);
    const [filtered, setFiltered] = useState<GodModeUser[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [impersonating, setImpersonating] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
    const supabase = createClient();

    // Auth guard: only superadmin
    useEffect(() => {
        if (!authLoading && !isSuperAdmin) {
            router.replace("/app");
        }
    }, [isSuperAdmin, authLoading, router]);

    const fetchUsers = useCallback(async (isBackground = false) => {
        if (!isBackground) {
            setLoading(true);
        }
        setError(null);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error("No session");
            const res = await fetch("/api/admin/godmode/users", {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to fetch");
            setUsers(data.users || []);
            setFiltered(data.users || []);
        } catch (err: any) {
            setError(err.message);
        } finally {
            if (!isBackground) {
                setLoading(false);
            }
        }
    }, [supabase]);

    useEffect(() => {
        if (isSuperAdmin) {
            fetchUsers(false);
            // Automatically update presence in the background every 30 seconds without showing loading skeleton or flashing screen
            const interval = setInterval(() => {
                if (document.visibilityState === "visible") {
                    fetchUsers(true);
                }
            }, 30000);
            return () => clearInterval(interval);
        }
    }, [isSuperAdmin, fetchUsers]);

    // Filter
    useEffect(() => {
        const q = search.toLowerCase().trim();
        if (!q) { setFiltered(users); return; }
        setFiltered(users.filter(u =>
            u.email?.toLowerCase().includes(q) ||
            u.full_name?.toLowerCase().includes(q)
        ));
    }, [search, users]);

    const executeImpersonate = async () => {
        if (!confirmTarget) return;
        setImpersonating(confirmTarget.id);
        setConfirmTarget(null);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error("No session");

            // 1. Get the hashed token from our secure API
            const res = await fetch("/api/admin/impersonate", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ targetUserId: confirmTarget.id }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed");

            // 2. Mark impersonation so the banner shows across the whole dashboard
            setImpersonationSession({
                name: confirmTarget.name,
                email: confirmTarget.email || "",
                avatar_url: confirmTarget.avatar_url,
            }, {
                adminToken: session.access_token,
                ticket: data.ticket,
                originalAdminUserId: data.originalAdminUserId || session.user.id,
                originalAdminEmail: data.originalAdminEmail || session.user.email,
            });

            // 3. Verify the OTP token directly in the browser using @supabase/ssr's
            //    browser client — this writes Peter's session into document.cookie
            //    (cookie-based storage) without any redirect needed.
            const { error: otpError } = await supabase.auth.verifyOtp({
                token_hash: data.hashedToken,
                type: "magiclink",
            });

            if (otpError) throw new Error(otpError.message);

            // 4. Hard navigation so the Next.js server reads the new cookies
            window.location.replace("/app");
        } catch (err: any) {
            setError(err.message);
            setImpersonating(null);
        }
    };

    if (authLoading) {
        return (
            <div className="flex items-center justify-center py-32">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
            </div>
        );
    }

    if (!isSuperAdmin) return null;


    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex items-start justify-between">
                <div>
                    <div className="flex items-center gap-2.5 mb-2">
                        <div className="h-8 w-8 bg-red-600 rounded-lg flex items-center justify-center">
                            <ShieldAlert size={16} className="text-white" />
                        </div>
                        <span className="text-xs font-black text-red-600 tracking-widest">God Mode</span>
                    </div>
                    <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">User Impersonation</h1>
                    <p className="text-text-secondary mt-1 text-sm">
                        Click <strong>Login As</strong> to instantly enter any user's session.
                        Your session will be replaced — sign out &amp; back in with Google to return.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => fetchUsers(false)} disabled={loading} className="flex items-center gap-2" >
                    <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                    Refresh
                </Button>
            </div>

            <Tabs defaultValue="impersonation" className="w-full space-y-6">
                <TabsList className="p-1 bg-gray-100">
                    <TabsTrigger value="impersonation" className="text-xs">
                        <UserIcon size={13} className="mr-1.5" />User Impersonation
                    </TabsTrigger>
                    <TabsTrigger value="time-travel" className="text-xs">
                        <Clock size={13} className="mr-1.5" />Time Simulator &amp; Triggers
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="time-travel" className="pt-2">
                    <TimeTravelControl />
                </TabsContent>

                <TabsContent value="impersonation" className="space-y-6">
                    {/* Stats bar */}
                    <div className="flex items-center gap-6 text-sm text-text-secondary border-b border-card-border pb-6">
                        <span><strong className="text-gray-900 font-bold">{users.length}</strong> total users</span>
                        <span><strong className="text-gray-900 font-bold">{users.filter(u => u.is_onboarded).length}</strong> onboarded</span>
                        <span><strong className="text-gray-900 font-bold">{users.filter(u => !u.is_anonymous).length}</strong> real accounts</span>
                    </div>

            {/* Inline Confirm Banner */}
            {confirmTarget && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-4 animate-in slide-in-from-top-2 duration-200">
                    <div className="h-9 w-9 rounded-full overflow-hidden flex-shrink-0 bg-gray-200">
                        {confirmTarget.avatar_url ? (
                            <img src={confirmTarget.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                            <div className="h-full w-full flex items-center justify-center bg-gray-800 text-white text-xs font-bold">
                                {(confirmTarget.name || confirmTarget.email || "?")[0].toUpperCase()}
                            </div>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 text-sm">
                            Login as <span className="text-amber-700">{confirmTarget.name}</span>?
                        </p>
                        <p className="text-xs text-text-secondary truncate">{confirmTarget.email} · Your current session will be replaced</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        <Button size="sm" variant="outline" onClick={() => setConfirmTarget(null)}
                            className="text-xs border-table-border"
                        >
                            Cancel
                        </Button>
                        <Button size="sm" onClick={executeImpersonate} className="text-xs bg-amber-600 hover:bg-amber-700 flex items-center gap-1.5" >
                            <LogIn size={13} />
                            Confirm Login
                        </Button>
                    </div>
                </div>
            )}

            {/* Error */}
            {error && (
                <Card className="border-red-100 bg-red-50">
                    <CardContent className="p-4 flex items-center gap-3 text-red-700 text-sm">
                        <XCircle size={16} className="flex-shrink-0" />
                        {error}
                        <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-600">
                            <XCircle size={14} />
                        </button>
                    </CardContent>
                </Card>
            )}

            {/* Search */}
            <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none" />
                <Input
                    placeholder="Search by name or email..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="pl-9 bg-white"
                />
            </div>

            {/* User list */}
            {loading ? (
                <div className="space-y-3">
                    {[...Array(6)].map((_, i) => (
                        <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />
                    ))}
                </div>
            ) : (
                <div className="space-y-2">
                    {filtered.length === 0 ? (
                        <div className="text-center py-16 text-text-tertiary">
                            <UserIcon size={40} className="mx-auto mb-3 opacity-30" />
                            <p>No users found</p>
                        </div>
                    ) : filtered.map(u => {
                        const isSelf = u.id === user?.id || u.email === user?.email;

                        const isConfirming = confirmTarget?.id === u.id;
                        const initials = (u.full_name || u.email || "?")
                            .split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
                        return (
                            <Card
                                key={u.id}
                                className={`border shadow-none transition-all ${isConfirming ? "border-amber-300 bg-amber-50/60" : isSelf ? "border-red-200 bg-red-50/50" : "border-gray-100 bg-white hover:shadow-sm"}`}
                            >
                                <CardContent className="p-4 flex items-center gap-4">
                                    {/* Avatar */}
                                    <div className="relative flex-shrink-0">
                                        {u.avatar_url ? (
                                            <img
                                                src={u.avatar_url}
                                                alt={u.full_name || u.email || "User"}
                                                className="h-10 w-10 rounded-full object-cover"
                                            />
                                        ) : (
                                            <div className="h-10 w-10 rounded-full bg-gray-900 text-white flex items-center justify-center text-xs font-bold">
                                                {initials}
                                            </div>
                                        )}
                                        {/* Online indicator: active within last 5 minutes (300,000 ms) based on live presence */}
                                        {(() => {
                                            const activeTimestamp = u.last_seen_at;
                                            const isRecentlyActive = isSelf || (activeTimestamp && Date.now() - new Date(activeTimestamp).getTime() < 300000);
                                            return isRecentlyActive ? (
                                                <span
                                                    title={isSelf ? "Active now (You)" : "Active now (active within last 5 minutes)"}
                                                    className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-green-500 border-2 border-white ring-1 ring-green-400/50"
                                                />
                                            ) : null;
                                        })()}
                                    </div>

                                    {/* Info */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <p className="font-semibold text-gray-900 text-sm truncate">
                                                {u.full_name || <span className="text-text-tertiary italic">No name</span>}
                                            </p>
                                            {isSelf && (
                                                <span className="text-[10px] font-bold bg-red-600 text-white px-1.5 py-0.5 rounded-full">YOU</span>
                                            )}
                                            {u.is_onboarded ? (
                                                <CheckCircle2 size={13} className="text-green-500 flex-shrink-0" />
                                            ) : (
                                                <XCircle size={13} className="text-gray-300 flex-shrink-0" />
                                            )}
                                        </div>
                                        <p className="text-xs text-text-secondary truncate">{u.email}</p>
                                    </div>

                                    {/* Last login / Active status */}
                                    <div className="hidden md:flex items-center gap-1.5 text-xs text-text-tertiary flex-shrink-0">
                                        {isSelf ? (
                                            <span className="text-emerald-600 font-semibold flex items-center gap-1">
                                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                Active now
                                            </span>
                                        ) : (() => {
                                            const activeTimestamp = u.last_seen_at;
                                            const isOnline = activeTimestamp && Date.now() - new Date(activeTimestamp).getTime() < 300000;
                                            return isOnline ? (
                                                <span className="text-emerald-600 font-semibold flex items-center gap-1">
                                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                    Active now
                                                </span>
                                            ) : (
                                                <>
                                                    <Clock size={12} />
                                                    <span>{formatRelative(activeTimestamp || u.last_sign_in_at)}</span>
                                                </>
                                            );
                                        })()}
                                    </div>

                                    {/* Impersonate button */}
                                    <Button size="sm" variant={isSelf ? "outline" : "default"} disabled={isSelf || impersonating !== null} onClick={() => !isSelf && setConfirmTarget({
                                            id: u.id,
                                            name: u.full_name || u.email || "this user",
                                            email: u.email,
                                            avatar_url: u.avatar_url,
                                        })}
                                        className={`flex-shrink-0 flex items-center gap-1.5 text-xs ${
                                            isSelf ? "opacity-40 cursor-not-allowed" :
                                            isConfirming ? "bg-amber-500 hover:bg-amber-600 text-white" :
                                            "bg-primary hover:bg-primary/90 text-primary-foreground"
                                        }`}
                                    >
                                        {impersonating === u.id ? (
                                            <Loader2 size={13} className="animate-spin" />
                                        ) : (
                                            <LogIn size={13} />
                                        )}
                                        {isSelf ? "That's you" : isConfirming ? "Selected" : "Login As"}
                                    </Button>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}
                </TabsContent>
            </Tabs>
        </div>
    );
}
