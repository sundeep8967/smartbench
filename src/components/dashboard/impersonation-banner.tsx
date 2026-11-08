"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { LogOut, UserRound, ChevronDown, Search, Loader2, Check, ShieldAlert } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/lib/contexts/AuthContext";

const STORAGE_KEY = "godmode_impersonation";
const ADMIN_TOKEN_KEY = "godmode_admin_token";
const TICKET_KEY = "godmode_admin_ticket";
const ORIGINAL_ADMIN_ID_KEY = "godmode_original_admin_id";
const ORIGINAL_ADMIN_EMAIL_KEY = "godmode_original_admin_email";

export interface ImpersonationData {
    name: string;
    email: string;
    avatar_url: string | null;
}

export interface SetImpersonationSessionOptions {
    adminToken?: string;
    ticket?: string;
    originalAdminUserId?: string;
    originalAdminEmail?: string;
}

interface GodModeUserItem {
    id: string;
    email: string | undefined;
    full_name: string | null;
    avatar_url: string | null;
}

/** Call this before redirecting to the magic link */
export function setImpersonationSession(
    data: ImpersonationData,
    optionsOrToken?: string | SetImpersonationSessionOptions
) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

    if (typeof optionsOrToken === "string") {
        if (optionsOrToken) {
            localStorage.setItem(ADMIN_TOKEN_KEY, optionsOrToken);
        }
    } else if (optionsOrToken && typeof optionsOrToken === "object") {
        if (optionsOrToken.adminToken) {
            localStorage.setItem(ADMIN_TOKEN_KEY, optionsOrToken.adminToken);
        }
        if (optionsOrToken.ticket) {
            localStorage.setItem(TICKET_KEY, optionsOrToken.ticket);
        }
        if (optionsOrToken.originalAdminUserId) {
            localStorage.setItem(ORIGINAL_ADMIN_ID_KEY, optionsOrToken.originalAdminUserId);
        }
        if (optionsOrToken.originalAdminEmail) {
            localStorage.setItem(ORIGINAL_ADMIN_EMAIL_KEY, optionsOrToken.originalAdminEmail);
        }
    }
}

export function clearImpersonationSession() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(TICKET_KEY);
    localStorage.removeItem(ORIGINAL_ADMIN_ID_KEY);
    localStorage.removeItem(ORIGINAL_ADMIN_EMAIL_KEY);
}

export function ImpersonationBanner() {
    const [data, setData] = useState<ImpersonationData | null>(null);
    const [signingOut, setSigningOut] = useState(false);
    const [users, setUsers] = useState<GodModeUserItem[]>([]);
    const [usersLoading, setUsersLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [isSwitching, setIsSwitching] = useState<string | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [switchError, setSwitchError] = useState<string | null>(null);

    const [originalAdminEmail, setOriginalAdminEmail] = useState<string | null>(null);

    const supabase = createClient();

    useEffect(() => {
        let isMounted = true;

        async function verifySession() {
            const raw = localStorage.getItem(STORAGE_KEY);
            const origEmail = localStorage.getItem(ORIGINAL_ADMIN_EMAIL_KEY);
            if (origEmail && isMounted) setOriginalAdminEmail(origEmail);

            if (!raw) {
                if (isMounted) setData(null);
                document.documentElement.style.removeProperty('--banner-height');
                return;
            }

            try {
                const parsed = JSON.parse(raw);

                // Fetch real active auth session to ensure ground-truth parity
                const { data: { session } } = await supabase.auth.getSession();
                const sessionUser = session?.user;

                if (!sessionUser) {
                    // Not authenticated in Supabase, purge stale impersonation state
                    clearImpersonationSession();
                    if (isMounted) setData(null);
                    document.documentElement.style.removeProperty('--banner-height');
                    return;
                }

                // If logged in as the original admin (or NOT logged in as the impersonated target email),
                // verify whether this is an active impersonation or stale localStorage
                const sessionEmail = sessionUser.email?.toLowerCase();
                const targetEmail = parsed.email?.toLowerCase();
                const adminEmail = origEmail?.toLowerCase();

                if (sessionEmail && targetEmail && sessionEmail !== targetEmail) {
                    // Session is NOT the impersonated target!
                    // If session is the original admin, the impersonation was ended or never switched
                    if (adminEmail && sessionEmail === adminEmail) {
                        clearImpersonationSession();
                        if (isMounted) setData(null);
                        document.documentElement.style.removeProperty('--banner-height');
                        return;
                    }

                    // Otherwise, the active session is someone else entirely (e.g. switched or logged in elsewhere)
                    clearImpersonationSession();
                    if (isMounted) setData(null);
                    document.documentElement.style.removeProperty('--banner-height');
                    return;
                }

                if (isMounted) {
                    setData(parsed);
                    document.documentElement.style.setProperty('--banner-height', '40px');
                }
            } catch {
                clearImpersonationSession();
                if (isMounted) setData(null);
                document.documentElement.style.removeProperty('--banner-height');
            }
        }

        verifySession();

        // Also listen to auth state changes to auto-clear if admin logs back in or signs out
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (_event === "SIGNED_OUT") {
                clearImpersonationSession();
                if (isMounted) setData(null);
                document.documentElement.style.removeProperty('--banner-height');
            } else if (session?.user?.email) {
                const origEmail = localStorage.getItem(ORIGINAL_ADMIN_EMAIL_KEY);
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw && origEmail) {
                    try {
                        const parsed = JSON.parse(raw);
                        if (session.user.email.toLowerCase() === origEmail.toLowerCase() && parsed.email.toLowerCase() !== origEmail.toLowerCase()) {
                            clearImpersonationSession();
                            if (isMounted) setData(null);
                            document.documentElement.style.removeProperty('--banner-height');
                        }
                    } catch {}
                }
            }
        });

        return () => {
            isMounted = false;
            subscription.unsubscribe();
            document.documentElement.style.removeProperty('--banner-height');
        };
    }, [supabase]);

    // Fetch user list for the switcher when popover opens
    useEffect(() => {
        if (!isOpen || users.length > 0) return;

        async function fetchUserList() {
            setUsersLoading(true);
            setSwitchError(null);
            try {
                const ticket = localStorage.getItem(TICKET_KEY);
                const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY);
                const { data: { session } } = await supabase.auth.getSession();
                const headers: Record<string, string> = {};
                if (ticket) {
                    headers["x-godmode-ticket"] = ticket;
                }
                if (adminToken) {
                    headers["x-godmode-admin-token"] = adminToken;
                }
                if (session?.access_token) {
                    headers["Authorization"] = `Bearer ${session.access_token}`;
                }

                const res = await fetch("/api/admin/godmode/users", { headers });
                const json = await res.json();
                if (!res.ok) throw new Error(json.error || "Failed to load users");
                setUsers(json.users || []);
            } catch (err: any) {
                setSwitchError(err.message || "Failed to load users");
            } finally {
                setUsersLoading(false);
            }
        }

        fetchUserList();
    }, [isOpen, users.length, supabase]);

    if (!data) return null;

    const handleExit = async () => {
        setSigningOut(true);
        setSwitchError(null);
        try {
            const originalAdminId = localStorage.getItem(ORIGINAL_ADMIN_ID_KEY);
            const ticket = localStorage.getItem(TICKET_KEY);
            const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY);
            const { data: { session } } = await supabase.auth.getSession();

            // If we have original admin ID and ticket/token, switch back to Super Admin automatically!
            if (originalAdminId && (ticket || adminToken)) {
                const headers: Record<string, string> = {
                    "Content-Type": "application/json"
                };
                if (ticket) headers["x-godmode-ticket"] = ticket;
                if (adminToken) headers["x-godmode-admin-token"] = adminToken;
                if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

                const res = await fetch("/api/admin/impersonate", {
                    method: "POST",
                    headers,
                    body: JSON.stringify({ targetUserId: originalAdminId })
                });

                const resData = await res.json();
                if (res.ok && resData.hashedToken) {
                    clearImpersonationSession();
                    const { error: otpError } = await supabase.auth.verifyOtp({
                        token_hash: resData.hashedToken,
                        type: "magiclink"
                    });
                    if (!otpError) {
                        window.location.replace("/app");
                        return;
                    }
                }
            }

            // Fallback: clear and sign out to login
            clearImpersonationSession();
            await supabase.auth.signOut();
            window.location.href = "/login";
        } catch {
            clearImpersonationSession();
            await supabase.auth.signOut();
            window.location.href = "/login";
        }
    };

    const handleSwitchUser = async (target: GodModeUserItem) => {
        if (isSwitching) return;
        setIsSwitching(target.id);
        setSwitchError(null);

        try {
            const ticket = localStorage.getItem(TICKET_KEY);
            const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY);
            const originalAdminId = localStorage.getItem(ORIGINAL_ADMIN_ID_KEY);
            const originalAdminEmail = localStorage.getItem(ORIGINAL_ADMIN_EMAIL_KEY);
            const { data: { session } } = await supabase.auth.getSession();

            const headers: Record<string, string> = {
                "Content-Type": "application/json"
            };
            if (ticket) {
                headers["x-godmode-ticket"] = ticket;
            }
            if (adminToken) {
                headers["x-godmode-admin-token"] = adminToken;
            }
            if (session?.access_token) {
                headers["Authorization"] = `Bearer ${session.access_token}`;
            }

            const res = await fetch("/api/admin/impersonate", {
                method: "POST",
                headers,
                body: JSON.stringify({ targetUserId: target.id })
            });

            const resData = await res.json();
            if (!res.ok) throw new Error(resData.error || "Failed to switch user");

            // Update session storage metadata preserving the ticket and original admin details
            setImpersonationSession({
                name: target.full_name || target.email?.split("@")[0] || "User",
                email: target.email || "",
                avatar_url: target.avatar_url,
            }, {
                adminToken: adminToken || session?.access_token,
                ticket: resData.ticket || ticket || undefined,
                originalAdminUserId: resData.originalAdminUserId || originalAdminId || undefined,
                originalAdminEmail: resData.originalAdminEmail || originalAdminEmail || undefined,
            });

            // Verify OTP hash in browser to update Supabase cookies
            const { error: otpError } = await supabase.auth.verifyOtp({
                token_hash: resData.hashedToken,
                type: "magiclink"
            });

            if (otpError) throw new Error(otpError.message);

            // Hard reload so all Next.js server components and active queries reload as the new user
            window.location.replace("/app");
        } catch (err: any) {
            setSwitchError(err.message || "Failed to switch account");
            setIsSwitching(null);
        }
    };

    const filteredUsers = users.filter(u => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return true;
        return (
            (u.full_name && u.full_name.toLowerCase().includes(q)) ||
            (u.email && u.email.toLowerCase().includes(q))
        );
    });

    const initials = data.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

    const isSelfAdmin = Boolean(originalAdminEmail && data.email.toLowerCase() === originalAdminEmail.toLowerCase());

    return (
        <div className="fixed top-0 left-0 right-0 h-[40px] w-full bg-amber-500 text-white px-3 sm:px-4 flex items-center justify-between gap-3 z-[100] shadow-sm">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                {isSelfAdmin ? (
                    <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full overflow-hidden flex-shrink-0 bg-red-600 flex items-center justify-center border border-amber-300">
                            <ShieldAlert size={14} className="text-white" />
                        </div>
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-medium truncate">
                            <span className="font-extrabold uppercase tracking-wide text-amber-950 bg-amber-300/80 px-2 py-0.5 rounded-full text-[11px]">
                                God Mode Active
                            </span>
                            <span className="opacity-90 hidden sm:inline text-xs">· Super Admin</span>
                            <span className="font-bold truncate">{data.name}</span>
                            <span className="opacity-70 text-xs hidden md:inline truncate">({data.email})</span>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Avatar */}
                        <div className="h-6 w-6 rounded-full overflow-hidden flex-shrink-0 bg-amber-700 border border-amber-300">
                            {data.avatar_url ? (
                                <img src={data.avatar_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                                <span className="h-full w-full flex items-center justify-center text-[9px] font-bold">{initials}</span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-medium truncate">
                            <UserRound size={13} className="opacity-80 shrink-0" />
                            <span className="opacity-90 hidden xs:inline shrink-0">Logged in as</span>
                            <span className="font-bold truncate">{data.name}</span>
                            <span className="opacity-60 text-xs hidden md:inline truncate">({data.email})</span>
                        </div>
                    </>
                )}
            </div>

            {/* Actions: Exit & Return + Select User */}
            <div className="flex items-center gap-2 shrink-0">
                <button
                    onClick={handleExit}
                    disabled={signingOut || !!isSwitching}
                    className="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 transition-colors px-3 py-1 rounded-full border border-white/30"
                >
                    <LogOut size={11} />
                    <span>{signingOut ? "Exiting..." : isSelfAdmin ? "Exit God Mode" : "Exit & Return"}</span>
                </button>

                <Popover open={isOpen} onOpenChange={setIsOpen}>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            disabled={signingOut || !!isSwitching}
                            className="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 transition-colors px-3 py-1 rounded-full border border-white/30"
                        >
                            {isSwitching ? (
                                <>
                                    <Loader2 size={11} className="animate-spin" />
                                    <span>Switching...</span>
                                </>
                            ) : (
                                <>
                                    <span>Select User</span>
                                    <ChevronDown size={12} className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                                </>
                            )}
                        </button>
                    </PopoverTrigger>

                    <PopoverContent
                        align="end"
                        sideOffset={6}
                        className="w-80 p-0 shadow-2xl rounded-xl border border-gray-200 bg-white text-gray-900 z-[110]"
                    >
                        <div className="p-3 border-b border-gray-100 bg-gray-50/70 rounded-t-xl">
                            <div className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                                God Mode — Switch User
                            </div>
                            <div className="relative">
                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search by name or email..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                />
                            </div>
                        </div>

                        {switchError && (
                            <div className="p-2.5 text-xs bg-red-50 text-red-700 border-b border-red-100 font-medium">
                                {switchError}
                            </div>
                        )}

                        <div className="max-h-64 overflow-y-auto divide-y divide-gray-50 py-1">
                            {usersLoading ? (
                                <div className="flex items-center justify-center py-8 text-gray-400 text-xs gap-2">
                                    <Loader2 size={16} className="animate-spin text-amber-500" />
                                    Loading accounts...
                                </div>
                            ) : filteredUsers.length === 0 ? (
                                <div className="py-6 text-center text-xs text-gray-400">
                                    No users found
                                </div>
                            ) : (
                                filteredUsers.map((u) => {
                                    const uName = u.full_name || u.email?.split("@")[0] || "User";
                                    const isCurrent = data.email === u.email;
                                    const isTargetSwitching = isSwitching === u.id;
                                    const uInitials = uName.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

                                    return (
                                        <button
                                            key={u.id}
                                            type="button"
                                            disabled={isCurrent || !!isSwitching}
                                            onClick={() => handleSwitchUser(u)}
                                            className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2.5 text-xs transition-colors ${
                                                isCurrent
                                                    ? "bg-amber-50/60 font-semibold cursor-default text-amber-950"
                                                    : "hover:bg-gray-100 text-gray-800"
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="h-6 w-6 rounded-full overflow-hidden flex-shrink-0 bg-gray-200 flex items-center justify-center text-[9px] font-bold text-gray-700">
                                                    {u.avatar_url ? (
                                                        <img src={u.avatar_url} alt="" className="h-full w-full object-cover" />
                                                    ) : (
                                                        uInitials
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-medium truncate leading-tight">{uName}</p>
                                                    <p className="text-[11px] text-gray-500 truncate">{u.email}</p>
                                                </div>
                                            </div>

                                            {isTargetSwitching ? (
                                                <Loader2 size={14} className="animate-spin text-amber-600 shrink-0" />
                                            ) : isCurrent ? (
                                                <span className="flex items-center gap-1 text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded font-bold shrink-0">
                                                    <Check size={11} /> Current
                                                </span>
                                            ) : null}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </PopoverContent>
                </Popover>
            </div>
        </div>
    );
}

