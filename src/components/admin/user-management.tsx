"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Loader2, UserMinus, UserCheck, EyeOff, Eye, UserSquare,
    Search, ChevronUp, ChevronDown, ChevronsUpDown, X, Building2, AlertCircle, Info, UserX, Trash2
} from "lucide-react";
import { setImpersonationSession, clearImpersonationSession } from "@/components/dashboard/impersonation-banner";
import { useSWRConfig } from "swr";
import { useToast } from "@/components/ui/use-toast";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string | null | undefined): { date: string; time: string } | null {
    if (!iso) return null;
    const d = new Date(iso);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const yy = String(d.getFullYear()).slice(-2);
    return {
        date: `${mm}-${dd}-${yy}`,
        time: d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true }),
    };
}

function DateCell({ iso }: { iso: string | null | undefined }) {
    const f = fmtDate(iso);
    if (!f) return <span className="text-text-tertiary text-xs">—</span>;
    return (
        <div className="flex flex-col">
            <span className="text-xs font-medium text-gray-800">{f.date}</span>
            <span className="text-[10px] text-text-tertiary">{f.time}</span>
        </div>
    );
}

function getUserRoles(u: any): string[] {
    return (u.company_members || []).flatMap((cm: any) => cm.roles || []).map((x: string) => x.toLowerCase());
}

const ROLE_CONFIG: Record<string, { label: string; className: string }> = {
    superadmin: {
        label: "Super Admin",
        className: "bg-purple-50 text-purple-700 border-purple-200",
    },
    admin: {
        label: "Admin",
        className: "bg-blue-50 text-blue-700 border-blue-200",
    },
    manager: {
        label: "Manager",
        className: "bg-teal-50 text-teal-700 border-teal-200",
    },
    supervisor: {
        label: "Supervisor",
        className: "bg-sky-50 text-sky-700 border-sky-200",
    },
    worker: {
        label: "Worker",
        className: "bg-violet-50 text-violet-700 border-violet-200",
    },
};

function UserRolesBadge({ u }: { u: any }) {
    if (u.is_pending_invite) {
        return (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200 inline-flex items-center justify-center">
                Invited
            </span>
        );
    }
    const roles = getUserRoles(u);
    if (!roles || roles.length === 0) {
        return (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-gray-50 text-gray-500 border-gray-200 inline-flex items-center justify-center">
                No Role
            </span>
        );
    }
    const uniqueRoles = Array.from(new Set(roles));
    return (
        <div className="inline-flex flex-wrap items-center gap-1">
            {uniqueRoles.map((r: string) => {
                const conf = ROLE_CONFIG[r] || {
                    label: r.charAt(0).toUpperCase() + r.slice(1),
                    className: "bg-gray-50 text-gray-700 border-gray-200",
                };
                return (
                    <span
                        key={r}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center justify-center ${conf.className}`}
                    >
                        {conf.label}
                    </span>
                );
            })}
        </div>
    );
}

function fmtMoney(cents: number) {
    if (!cents) return "—";
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cents / 100);
}

function ManDayCell({ count, manDays }: { count: number; manDays: number }) {
    if (!count) return <span className="text-text-tertiary text-xs">—</span>;
    return (
        <span className="text-xs font-semibold text-gray-800" title={`${count} bookings · ${manDays} man-days`}>
            {count} - {manDays}
        </span>
    );
}

function ListingCell({ count, manDays }: { count: number; manDays: number }) {
    if (!count) return <span className="text-text-tertiary text-xs">—</span>;
    return (
        <span className="text-xs font-semibold text-gray-800" title={`${count} listings · ${manDays} man-days`}>
            {count} - {manDays}
        </span>
    );
}

type SortField = "full_name" | "created_at" | "last_sign_in_at" | "revenue" | "strikes";
type SortDir = "asc" | "desc";

// ─── Shared action hooks ──────────────────────────────────────────────────────

function useUserActions(mutate: any, toast: any) {
    const [updating, setUpdating] = useState<string | null>(null);

    const executeBanToggle = async (banTarget: { id: string; name: string; isBanned: boolean }, reason: string, onDone: () => void) => {
        const { id: userId, isBanned } = banTarget;
        if (!isBanned && !reason.trim()) {
            toast({ title: "Reason Required", description: "Please enter a reason for banning this user.", variant: "destructive" });
            return;
        }
        setUpdating(userId);
        onDone();
        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "ban", userId, value: { isBanned: !isBanned, reason: isBanned ? null : reason.trim() } })
            });
            if (res.ok) {
                mutate("/api/admin/users");
                mutate("/api/admin/users?view=users_stats");
                mutate("/api/admin/stats");
                toast({ title: isBanned ? "User Unbanned" : "User Banned" });
            } else throw new Error((await res.json().catch(() => ({}))).error || "Failed");
        } catch (e: any) {
            toast({ title: "Error", description: e.message, variant: "destructive" });
        } finally { setUpdating(null); }
    };

    const handleShadowBanToggle = async (userId: string, current: boolean) => {
        setUpdating(userId);
        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "shadow_ban", userId, value: { isShadowBanned: !current } })
            });
            if (res.ok) { mutate("/api/admin/users"); mutate("/api/admin/users?view=users_stats"); }
        } finally { setUpdating(null); }
    };

    const handleStrikeUpdate = async (userId: string, current: number, change: number) => {
        const next = Math.max(0, current + change);
        setUpdating(userId);
        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "strike", userId, value: next })
            });
            if (res.ok) { mutate("/api/admin/users"); mutate("/api/admin/users?view=users_stats"); }
        } finally { setUpdating(null); }
    };

    const executeImpersonation = async (target: { id: string; name: string; email?: string; avatar_url?: string | null }, onDone: () => void) => {
        setUpdating(target.id);
        onDone();
        try {
            const supabase = createClient();
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) throw new Error("No active session.");
            const res = await fetch("/api/admin/impersonate", {
                method: "POST",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${session.access_token}` },
                body: JSON.stringify({ targetUserId: target.id }),
            });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || "Failed to generate impersonation session");
            const { error: otpError } = await supabase.auth.verifyOtp({ token_hash: d.hashedToken, type: "magiclink" });
            if (otpError) {
                clearImpersonationSession();
                throw new Error(otpError.message);
            }
            setImpersonationSession({ name: target.name, email: target.email || "", avatar_url: target.avatar_url ?? null }, {
                adminToken: session.access_token,
                ticket: d.ticket,
                originalAdminUserId: d.originalAdminUserId || session.user.id,
                originalAdminEmail: d.originalAdminEmail || session.user.email,
            });
            window.location.replace("/app");
        } catch (e: any) {
            clearImpersonationSession();
            toast({ title: "Impersonation failed", description: e.message, variant: "destructive" });
            setUpdating(null);
        }
    };

    const executePurgeAccount = async (target: { id: string; name: string }, onDone: () => void) => {
        setUpdating(target.id);
        onDone();
        try {
            const res = await fetch("/api/admin/users", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ userId: target.id })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Failed to purge user account");
            }
            mutate("/api/admin/users");
            mutate("/api/admin/users?view=users_stats");
            mutate("/api/admin/stats");
            toast({
                title: "Account Purged",
                description: `${target.name}'s account, data, and login credentials have been completely wiped. This email can now be reused for new user testing.`
            });
        } catch (e: any) {
            toast({ title: "Purge Failed", description: e.message, variant: "destructive" });
        } finally {
            setUpdating(null);
        }
    };

    const handleUpdateRoles = async (userId: string, newRoles: string[], companyId?: string) => {
        setUpdating(userId);
        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "update_roles",
                    userId,
                    value: { roles: newRoles, companyId }
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Failed to update roles");
            mutate("/api/admin/users");
            mutate("/api/admin/users?view=users_stats");
            toast({
                title: "Roles Updated ✓",
                description: `Updated roles to: ${newRoles.join(", ")}`
            });
        } catch (e: any) {
            toast({ title: "Role Update Failed", description: e.message, variant: "destructive" });
        } finally {
            setUpdating(null);
        }
    };

    return { updating, executeBanToggle, handleShadowBanToggle, handleStrikeUpdate, executeImpersonation, executePurgeAccount, handleUpdateRoles };
}

// ─── Shared Action Icons ──────────────────────────────────────────────────────

function ActionIcons({ u, updating, onImpersonate, onShadowBan, onBan, onPurge }: {
    u: any; updating: string | null;
    onImpersonate: () => void;
    onShadowBan: () => void;
    onBan: () => void;
    onPurge?: () => void;
}) {
    return (
        <div className="flex items-center justify-end gap-0.5">
            {/* View As (God Mode) */}
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        disabled={updating === u.id || u.is_pending_invite}
                        onClick={onImpersonate}
                        className="p-1.5 rounded-md text-primary hover:bg-primary/10 disabled:opacity-30 cursor-pointer transition-colors"
                    >
                        {updating === u.id ? <Loader2 size={14} className="animate-spin" /> : <UserSquare size={14} />}
                    </button>
                </TooltipTrigger>
                <TooltipContent side="left" className="z-[9999] max-w-xs p-2.5 bg-gray-900 text-white shadow-xl">
                    <p className="font-semibold text-xs text-white">View Platform As User (God Mode)</p>
                    <p className="text-[11px] text-gray-200 mt-0.5">
                        Logs you into their account in <span className="text-amber-300 font-medium">Read-Only</span> mode to view their dashboard and test their view.
                    </p>
                </TooltipContent>
            </Tooltip>

            {/* Shadow Ban */}
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        disabled={updating === u.id || u.is_pending_invite}
                        onClick={onShadowBan}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-30 ${u.is_shadow_banned ? "text-gray-700 hover:bg-gray-100" : "text-text-tertiary hover:bg-gray-100"}`}
                    >
                        {u.is_shadow_banned ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                </TooltipTrigger>
                <TooltipContent side="left" className="z-[9999] max-w-xs p-2.5 bg-gray-900 text-white shadow-xl">
                    <p className="font-semibold text-xs text-white">{u.is_shadow_banned ? "Remove Shadow Ban" : "Shadow Ban User"}</p>
                    <p className="text-[11px] text-gray-200 mt-0.5">
                        {u.is_shadow_banned
                            ? "Restore visibility so their listings and profile are visible to everyone again."
                            : "Silently hide this user's listings and applications from other users without notifying them."}
                    </p>
                </TooltipContent>
            </Tooltip>

            {/* Ban / Unban */}
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        disabled={updating === u.id || u.is_pending_invite}
                        onClick={onBan}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-30 ${u.is_banned ? "text-green-600 hover:bg-green-50" : "text-red-500 hover:bg-red-50"}`}
                    >
                        {u.is_banned ? <UserCheck size={14} /> : <UserMinus size={14} />}
                    </button>
                </TooltipTrigger>
                <TooltipContent side="left" className="z-[9999] max-w-xs p-2.5 bg-gray-900 text-white shadow-xl">
                    <p className="font-semibold text-xs text-white">{u.is_banned ? "Unban User" : "Ban User"}</p>
                    <p className="text-[11px] text-gray-200 mt-0.5">
                        {u.is_banned
                            ? "Reactivate their account and restore full access to SmartBench."
                            : "Revoke login access, cancel active listings, and block this user."}
                    </p>
                </TooltipContent>
            </Tooltip>

            {/* Hard Delete */}
            {onPurge && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            disabled={updating === u.id}
                            onClick={onPurge}
                            className="p-1.5 rounded-md text-red-600 hover:text-red-700 hover:bg-red-50 disabled:opacity-30 cursor-pointer transition-colors"
                        >
                            <Trash2 size={14} />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent side="left" className="z-[9999] max-w-xs p-2.5 bg-red-950 text-white shadow-xl border border-red-800">
                        <p className="font-semibold text-xs text-red-200">Hard Delete</p>
                        <p className="text-[11px] text-gray-200 mt-0.5">
                            Permanently wipe this user's database records and Supabase Auth identity so the email address can be used for brand-new onboarding testing.
                        </p>
                    </TooltipContent>
                </Tooltip>
            )}
        </div>
    );
}

// ─── Shared Modals ────────────────────────────────────────────────────────────

function SharedModals({
    impersonateTarget, setImpersonateTarget, executeImpersonation,
    banTarget, setBanTarget, executeBanToggle,
    banReasonInput, setBanReasonInput,
    purgeTarget, setPurgeTarget, executePurgeAccount,
    userDetail, setUserDetail,
    companyDetail, setCompanyDetail,
    handleUpdateRoles,
}: any) {
    return (
        <>
            <Dialog open={impersonateTarget !== null} onOpenChange={open => !open && setImpersonateTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Enter God Mode?</DialogTitle>
                        <DialogDescription>
                            View platform as <span className="font-semibold text-gray-900">{impersonateTarget?.name}</span>?<br /><br />
                            This logs you out as Admin and in as them in <span className="font-semibold text-red-600">READ-ONLY</span> mode.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setImpersonateTarget(null)}>Cancel</Button>
                        <Button onClick={() => executeImpersonation(impersonateTarget, () => setImpersonateTarget(null))}>Confirm God Mode</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={banTarget !== null} onOpenChange={open => !open && setBanTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{banTarget?.isBanned ? "Unban User?" : "Ban User?"}</DialogTitle>
                        <DialogDescription>
                            {banTarget?.isBanned
                                ? <>Restore access for <span className="font-semibold">{banTarget?.name}</span>?</>
                                : <>Enter a reason for banning <span className="font-semibold">{banTarget?.name}</span>.</>}
                        </DialogDescription>
                    </DialogHeader>
                    {!banTarget?.isBanned && banTarget !== null && (
                        <div className="py-2">
                            <Input placeholder="Reason for banning" value={banReasonInput} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setBanReasonInput(e.target.value)} />
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setBanTarget(null)}>Cancel</Button>
                        <Button onClick={() => executeBanToggle(banTarget, banReasonInput, () => setBanTarget(null))}
                            className={banTarget?.isBanned ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}>
                            {banTarget?.isBanned ? "Unban User" : "Ban User"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Hard Delete Dialog (For Testing & Onboarding Reset) */}
            <Dialog open={purgeTarget !== null} onOpenChange={open => !open && setPurgeTarget?.(null)}>
                <DialogContent className="max-w-md border-red-200">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600">
                            <Trash2 size={18} />
                            Hard Delete User Account?
                        </DialogTitle>
                        <DialogDescription className="text-left text-sm pt-2 space-y-2">
                            <div>
                                Are you sure you want to completely erase the account for <strong className="text-gray-900">{purgeTarget?.name}</strong>?
                            </div>
                            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-900 text-xs leading-relaxed font-normal">
                                <strong>⚠️ This action is permanent and cannot be undone:</strong>
                                <ul className="list-disc list-inside mt-1.5 space-y-1 text-red-800">
                                    <li>Deletes all worker profiles, roles, and company memberships.</li>
                                    <li>Deletes agreements, onboarding sessions, and preferences.</li>
                                    <li>Permanently deletes login identity from Supabase Auth.</li>
                                    <li><strong>The email address will become brand new</strong> so you can test complete fresh user onboarding again.</li>
                                </ul>
                            </div>
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setPurgeTarget?.(null)}>
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            className="bg-red-600 hover:bg-red-700 text-white font-medium"
                            onClick={() => {
                                if (purgeTarget && executePurgeAccount) {
                                    executePurgeAccount(purgeTarget, () => setPurgeTarget?.(null));
                                }
                            }}
                        >
                            Hard Delete Permanently
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={userDetail !== null} onOpenChange={open => !open && setUserDetail(null)}>
                <DialogContent className="max-w-lg">
                    {userDetail && (
                        <>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                                {(userDetail?.full_name?.[0] || userDetail?.email?.[0] || "?").toUpperCase()}
                            </div>
                            <div>
                                <p className="text-base font-semibold leading-tight">{userDetail?.full_name || "—"}</p>
                                <p className="text-xs text-text-secondary font-normal">{userDetail?.email}</p>
                            </div>
                        </DialogTitle>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm pt-1">
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">Role(s)</span>
                            {userDetail ? <UserRolesBadge u={userDetail} /> : <span className="text-text-tertiary">—</span>}
                        </div>
                        {(() => {
                            const companyName = userDetail?.company_members?.[0]?.company?.name;
                            const isUnassigned = !userDetail?.is_pending_invite && !userDetail?.is_banned && !companyName;
                            const statusLabel = userDetail?.is_pending_invite
                                ? "Invite Sent"
                                : userDetail?.is_banned
                                    ? "Banned"
                                    : isUnassigned
                                        ? "Unassigned"
                                        : "Active";
                            const statusColor = userDetail?.is_banned
                                ? "text-red-600"
                                : isUnassigned
                                    ? "text-slate-600"
                                    : "text-green-600";

                            return [
                                { label: "Company", value: companyName || "—" },
                                { label: "Status", value: statusLabel, color: statusColor },
                                { label: "Strikes", value: String(userDetail?.strikes || 0), color: (userDetail?.strikes || 0) > 0 ? "text-orange-600" : undefined },
                            ];
                        })().map(({ label, value, color }) => (
                            <div key={label} className="flex flex-col gap-0.5">
                                <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">{label}</span>
                                <span className={`font-medium text-gray-900 ${color || ""}`}>{value}</span>
                            </div>
                        ))}
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">Created</span>
                            {fmtDate(userDetail?.created_at) ? <span className="font-medium text-gray-900">{fmtDate(userDetail.created_at)!.date} {fmtDate(userDetail.created_at)!.time}</span> : <span className="text-text-tertiary">—</span>}
                        </div>
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">Last Login</span>
                            {fmtDate(userDetail?.last_sign_in_at) ? <span className="font-medium text-gray-900">{fmtDate(userDetail.last_sign_in_at)!.date} {fmtDate(userDetail.last_sign_in_at)!.time}</span> : <span className="text-text-tertiary">—</span>}
                        </div>
                        {userDetail?.mobile_number && (
                            <div className="col-span-2 flex flex-col gap-0.5">
                                <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">Mobile / Phone</span>
                                <span className="font-medium text-gray-900">{userDetail.mobile_number}</span>
                            </div>
                        )}

                        {/* Worker Profile Details */}
                        {userDetail?.worker_profiles && (
                            <div className="col-span-2 border-t pt-3 mt-1 space-y-2">
                                <span className="text-[11px] font-bold text-gray-900 uppercase tracking-wider block text-primary">Worker Profile &amp; Trade Details</span>
                                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
                                    {userDetail.worker_profiles.trade && (
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-text-tertiary uppercase font-semibold">Primary Trade</span>
                                            <span className="font-semibold text-gray-900">{userDetail.worker_profiles.trade}</span>
                                        </div>
                                    )}
                                    {(userDetail.worker_profiles.home_city || userDetail.worker_profiles.home_zip_code) && (
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-text-tertiary uppercase font-semibold">Location</span>
                                            <span className="font-medium text-gray-900">
                                                {[userDetail.worker_profiles.home_city, userDetail.worker_profiles.home_state, userDetail.worker_profiles.home_zip_code].filter(Boolean).join(", ")}
                                            </span>
                                        </div>
                                    )}
                                    {userDetail.worker_profiles.travel_radius_miles && (
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-text-tertiary uppercase font-semibold">Travel Radius</span>
                                            <span className="font-medium text-gray-900">{userDetail.worker_profiles.travel_radius_miles} miles</span>
                                        </div>
                                    )}
                                    {(userDetail.worker_profiles.earliest_start_time || userDetail.worker_profiles.latest_end_time) && (
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-text-tertiary uppercase font-semibold">Working Hours</span>
                                            <span className="font-medium text-gray-900">{userDetail.worker_profiles.earliest_start_time || "06:00"} - {userDetail.worker_profiles.latest_end_time || "17:00"}</span>
                                        </div>
                                    )}
                                    {userDetail.company_members?.[0]?.company && userDetail.worker_rates?.[0]?.hourly_rate && (
                                        <div className="col-span-2 flex flex-col gap-0.5 p-2 bg-emerald-50 rounded border border-emerald-200">
                                            <span className="text-[10px] text-emerald-800 uppercase font-bold">Configured Lending Rate</span>
                                            <span className="font-bold text-emerald-900 text-sm">
                                                ${Number(userDetail.worker_rates[0].hourly_rate).toFixed(2)}/hr
                                                {userDetail.worker_rates[0].base_pay_rate != null && (
                                                    <span className="text-xs font-normal text-emerald-700 ml-2">
                                                        (Base: ${Number(userDetail.worker_rates[0].base_pay_rate).toFixed(2)} + Burden: ${Number(userDetail.worker_rates[0].labor_burden_rate || 0).toFixed(2)} + Markup: ${Number(userDetail.worker_rates[0].markup_rate || 0).toFixed(2)})
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                    )}
                                    {userDetail.worker_profiles.tools_equipment && (
                                        <div className="col-span-2 flex flex-col gap-0.5">
                                            <span className="text-[10px] text-text-tertiary uppercase font-semibold">Tools &amp; Equipment</span>
                                            <span className="font-medium text-gray-700">{userDetail.worker_profiles.tools_equipment}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {userDetail?.stats && (
                            <div className="col-span-2 border-t pt-3 mt-1 grid grid-cols-2 gap-x-6 gap-y-3">
                                {[
                                    { label: "Employees", value: userDetail.stats.employees || "0" },
                                    { label: "Revenue", value: fmtMoney(userDetail.stats.revenueCents) },
                                    { label: "Listings", value: userDetail.stats.listings?.count ? `${userDetail.stats.listings.count} listings · ${userDetail.stats.listings.manDays} man-days` : "—" },
                                    { label: "Lender Bookings", value: userDetail.stats.lenderBookings?.count ? `${userDetail.stats.lenderBookings.count} · ${userDetail.stats.lenderBookings.manDays} man-days` : "—" },
                                    { label: "Borrower Bookings", value: userDetail.stats.borrowerBookings?.count ? `${userDetail.stats.borrowerBookings.count} · ${userDetail.stats.borrowerBookings.manDays} man-days` : "—" },
                                ].map(({ label, value }) => (
                                    <div key={label} className="flex flex-col gap-0.5">
                                        <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">{label}</span>
                                        <span className="font-medium text-gray-900">{value}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                        {userDetail?.is_shadow_banned && (
                            <div className="col-span-2 flex items-center gap-2 p-2 rounded bg-gray-100 text-gray-600 text-xs">
                                <EyeOff size={12} /> Shadow banned
                            </div>
                        )}
                        {userDetail?.is_banned && userDetail?.banned_reason && (
                            <div className="col-span-2 flex items-start gap-2 p-2 rounded bg-red-50 text-red-700 text-xs">
                                <AlertCircle size={12} className="mt-0.5 shrink-0" /> {userDetail.banned_reason}
                            </div>
                        )}

                        {/* Quick Role Toggle (SuperAdmin) */}
                        {!userDetail?.is_pending_invite && (
                            <div className="col-span-2 border-t pt-3 mt-1 space-y-2">
                                <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide block">
                                    Manage Assigned Roles
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(["superadmin", "admin", "manager", "supervisor", "worker"] as const).map(roleKey => {
                                        const currentRoles = getUserRoles(userDetail);
                                        const hasRole = currentRoles.includes(roleKey);
                                        return (
                                            <Button
                                                key={roleKey}
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className={`h-7 px-2.5 text-xs font-semibold rounded-full border transition-all ${
                                                    hasRole
                                                        ? ROLE_CONFIG[roleKey]?.className || "bg-primary text-white border-primary"
                                                        : "opacity-45 hover:opacity-100 bg-gray-50 text-gray-500 border-gray-200"
                                                }`}
                                                onClick={async () => {
                                                    const nextRoles = hasRole
                                                        ? currentRoles.filter(r => r !== roleKey)
                                                        : [...currentRoles, roleKey];
                                                    if (nextRoles.length === 0) return;
                                                    if (handleUpdateRoles) {
                                                        await handleUpdateRoles(userDetail.id, nextRoles);
                                                        setUserDetail((prev: any) => {
                                                            if (!prev) return null;
                                                            const updatedMembers = (prev.company_members || []).map((cm: any) => ({
                                                                ...cm,
                                                                roles: nextRoles
                                                            }));
                                                            return { ...prev, company_members: updatedMembers };
                                                        });
                                                    }
                                                }}
                                            >
                                                {hasRole ? "✓ " : "+ "}{ROLE_CONFIG[roleKey]?.label || roleKey}
                                            </Button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                    <DialogFooter><Button variant="outline" onClick={() => setUserDetail(null)}>Close</Button></DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={companyDetail !== null} onOpenChange={open => !open && setCompanyDetail(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Building2 size={18} className="text-primary" /> {companyDetail?.name}
                        </DialogTitle>
                        <DialogDescription>{companyDetail?.members.length} registered user(s)</DialogDescription>
                    </DialogHeader>
                    <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto -mx-1">
                        {companyDetail?.members.map((m: any) => (
                            <div key={m.id} className="flex items-center justify-between py-2.5 px-1">
                                <div>
                                    <p className="text-sm font-medium text-gray-900">{m.full_name || "—"}</p>
                                    <p className="text-xs text-text-secondary">{m.email}</p>
                                </div>
                                <UserRolesBadge u={m} />
                            </div>
                        ))}
                    </div>
                    <DialogFooter><Button variant="outline" onClick={() => setCompanyDetail(null)}>Close</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

// ─── Search / Filter bar ──────────────────────────────────────────────────────

function FilterBar({
    search, setSearch,
    filterStatus, setFilterStatus,
    totalCount,
    extraFilters,
}: {
    search: string; setSearch: (v: string) => void;
    filterStatus: string; setFilterStatus: (v: string) => void;
    totalCount: number;
    extraFilters?: React.ReactNode;
}) {
    const hasFilters = search || filterStatus !== "all";
    return (
        <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <Input placeholder="Search by name or email…" className="pl-8 h-8 text-sm" value={search} onChange={e => setSearch(e.target.value)} />
                {search && (
                    <button className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-gray-700" onClick={() => setSearch("")}>
                        <X size={13} />
                    </button>
                )}
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    <SelectItem value="banned">Banned</SelectItem>
                    <SelectItem value="invited">Invite Sent</SelectItem>
                </SelectContent>
            </Select>
            {extraFilters}
            {hasFilters && (
                <Button variant="ghost" size="sm" className="h-8 text-xs text-text-tertiary" onClick={() => { setSearch(""); setFilterStatus("all"); }}>
                    <X size={12} className="mr-1" /> Clear
                </Button>
            )}
            <span className="ml-auto text-xs text-text-tertiary">{totalCount} total</span>
        </div>
    );
}

// ─── ALL tab table ────────────────────────────────────────────────────────────

function AllTable({ dataList, allForCompany, onUserClick, onCompanyClick, actions, sortField, sortDir, onToggleSort }: {
    dataList: any[];
    allForCompany: (u: any) => any[];
    onUserClick: (u: any) => void;
    onCompanyClick: (name: string, members: any[]) => void;
    actions: ReturnType<typeof useUserActions>;
    sortField?: SortField;
    sortDir?: SortDir;
    onToggleSort?: (f: SortField) => void;
}) {
    const [page, setPage] = useState(1);
    const pageSize = 15;
    const total = dataList.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const paged = dataList.slice((page - 1) * pageSize, page * pageSize);

    const [impersonateTarget, setImpersonateTarget] = useState<any>(null);
    const [banTarget, setBanTarget] = useState<any>(null);
    const [banReasonInput, setBanReasonInput] = useState("");
    const [purgeTarget, setPurgeTarget] = useState<any>(null);

    function SortIcon({ field }: { field: SortField }) {
        if (!sortField || sortField !== field) return <ChevronsUpDown size={11} className="inline ml-1 opacity-30" />;
        return sortDir === "asc"
            ? <ChevronUp size={11} className="inline ml-1 text-primary" />
            : <ChevronDown size={11} className="inline ml-1 text-primary" />;
    }

    return (
        <>
            <Card className="shadow-sm border-card-border overflow-hidden bg-white">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 border-b border-card-border text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                            <tr>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => onToggleSort?.("full_name")}>
                                    User {onToggleSort && <SortIcon field="full_name" />}
                                </th>
                                <th className="px-5 py-3">Role(s)</th>
                                <th className="px-5 py-3">Company</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3 text-center cursor-pointer select-none" onClick={() => onToggleSort?.("strikes")}>
                                    Strikes {onToggleSort && <SortIcon field="strikes" />}
                                </th>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => onToggleSort?.("created_at")}>
                                    Created {onToggleSort && <SortIcon field="created_at" />}
                                </th>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => onToggleSort?.("last_sign_in_at")}>
                                    Last Login {onToggleSort && <SortIcon field="last_sign_in_at" />}
                                </th>
                                <th className="px-5 py-3" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {paged.map((u: any) => {
                                const companyName = u.company_members?.[0]?.company?.name;
                                return (
                                    <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                                        <td className="px-5 py-3.5">
                                            <button className="text-left group cursor-pointer" onClick={() => onUserClick(u)}>
                                                <p className="font-semibold text-gray-900 group-hover:text-primary group-hover:underline transition-colors text-sm">{u.full_name || "—"}</p>
                                                <p className="text-[11px] text-text-secondary">{u.email}</p>
                                            </button>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <UserRolesBadge u={u} />
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {companyName ? (
                                                <button className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-primary/5 text-primary hover:bg-primary/15 hover:underline cursor-pointer transition-colors"
                                                    onClick={() => onCompanyClick(companyName, allForCompany(u))}>
                                                    {companyName}
                                                </button>
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {u.is_pending_invite ? (
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Invite Sent</span>
                                            ) : u.is_banned ? (
                                                <div className="flex flex-col items-start gap-0.5">
                                                    <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">Banned</span>
                                                    {u.banned_reason && <span className="text-[10px] text-red-400 max-w-[120px] truncate" title={u.banned_reason}>{u.banned_reason}</span>}
                                                </div>
                                            ) : !companyName ? (
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">Unassigned</span>
                                            ) : (
                                                <div className="flex flex-col items-start gap-0.5">
                                                    <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200">Active</span>
                                                    {u.is_shadow_banned && <span className="inline-flex items-center gap-0.5 text-[10px] text-text-secondary"><EyeOff size={9} /> Shadow</span>}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 text-center">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <button className="h-5 w-5 rounded-full border border-gray-200 text-gray-500 hover:bg-gray-100 text-xs flex items-center justify-center disabled:opacity-40"
                                                    disabled={actions.updating === u.id || !u.strikes}
                                                    onClick={() => actions.handleStrikeUpdate(u.id, u.strikes, -1)}>−</button>
                                                <span className={`font-bold text-sm w-4 text-center ${u.strikes > 0 ? "text-orange-600" : "text-gray-700"}`}>{u.strikes || 0}</span>
                                                <button className="h-5 w-5 rounded-full border border-gray-200 text-gray-500 hover:bg-gray-100 text-xs flex items-center justify-center disabled:opacity-40"
                                                    disabled={actions.updating === u.id}
                                                    onClick={() => actions.handleStrikeUpdate(u.id, u.strikes, 1)}>+</button>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5"><DateCell iso={u.created_at} /></td>
                                        <td className="px-5 py-3.5"><DateCell iso={u.last_sign_in_at} /></td>
                                        <td className="px-5 py-3.5">
                                            <ActionIcons u={u} updating={actions.updating}
                                                onImpersonate={() => setImpersonateTarget({ id: u.id, name: u.full_name || u.email, email: u.email, avatar_url: u.avatar_url ?? null })}
                                                onShadowBan={() => actions.handleShadowBanToggle(u.id, u.is_shadow_banned)}
                                                onBan={() => { setBanTarget({ id: u.id, name: u.full_name || u.email, isBanned: u.is_banned }); setBanReasonInput(""); }}
                                                onPurge={() => setPurgeTarget({ id: u.id, name: u.full_name || u.email })} />
                                        </td>
                                    </tr>
                                );
                            })}
                            {dataList.length === 0 && (
                                <tr><td colSpan={8} className="py-12 text-center text-text-secondary text-sm">No users match your filters.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="px-5 py-3 border-t border-card-border flex items-center justify-between text-xs text-text-secondary bg-gray-50/50">
                    <span>Showing <strong className="text-gray-900">{total > 0 ? (page - 1) * pageSize + 1 : 0}</strong>–<strong className="text-gray-900">{Math.min(page * pageSize, total)}</strong> of <strong className="text-gray-900">{total}</strong></span>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</Button>
                            <span className="text-gray-700 font-medium">Page {page} of {totalPages}</span>
                            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Button>
                        </div>
                    )}
                </div>
            </Card>
            <SharedModals
                impersonateTarget={impersonateTarget} setImpersonateTarget={setImpersonateTarget}
                executeImpersonation={actions.executeImpersonation}
                banTarget={banTarget} setBanTarget={setBanTarget}
                executeBanToggle={actions.executeBanToggle}
                banReasonInput={banReasonInput} setBanReasonInput={setBanReasonInput}
                purgeTarget={purgeTarget} setPurgeTarget={setPurgeTarget}
                executePurgeAccount={actions.executePurgeAccount}
                userDetail={null} setUserDetail={() => {}}
                companyDetail={null} setCompanyDetail={() => {}}
            />
        </>
    );
}

// ─── USERS (Account Users) tab ─────────────────────────────────────────────────

function UsersView({ allUsers, allForCompany, actions }: {
    allUsers: any[];
    allForCompany: (u: any) => any[];
    actions: ReturnType<typeof useUserActions>;
}) {
    const { data: statsData, isLoading: statsLoading } = useSWR("/api/admin/users?view=users_stats", fetcher);
    const statsUsers: any[] = statsData?.users || [];

    // Build a map of user id → stats
    const statsMap = useMemo(() => {
        const m: Record<string, any> = {};
        statsUsers.forEach((u: any) => { if (u.stats) m[u.id] = u.stats; });
        return m;
    }, [statsUsers]);

    const [search, setSearch] = useState("");
    const [filterStatus, setFilterStatus] = useState("all");
    const [sortField, setSortField] = useState<"full_name" | "created_at" | "last_sign_in_at" | "revenue">("created_at");
    const [sortDir, setSortDir] = useState<SortDir>("desc");
    const [userDetail, setUserDetail] = useState<any>(null);
    const [companyDetail, setCompanyDetail] = useState<any>(null);
    const [impersonateTarget, setImpersonateTarget] = useState<any>(null);
    const [banTarget, setBanTarget] = useState<any>(null);
    const [banReasonInput, setBanReasonInput] = useState("");
    const [purgeTarget, setPurgeTarget] = useState<any>(null);

    function toggleSort(f: typeof sortField) {
        if (sortField === f) setSortDir(d => d === "asc" ? "desc" : "asc");
        else { setSortField(f); setSortDir("asc"); }
    }
    function SortIcon({ field }: { field: typeof sortField }) {
        if (sortField !== field) return <ChevronsUpDown size={11} className="ml-1 text-text-tertiary inline" />;
        return sortDir === "asc" ? <ChevronUp size={11} className="ml-1 text-primary inline" /> : <ChevronDown size={11} className="ml-1 text-primary inline" />;
    }

    // Only Account Users (non-pending, admin/owner roles)
    const accountUsers = allUsers.filter(u => {
        if (u.is_pending_invite) return true;
        const r = getUserRoles(u);
        return r.includes("admin") || r.includes("superadmin") || r.includes("manager");
    });

    const processed = useMemo(() => {
        let out = accountUsers.filter(u => {
            const q = search.toLowerCase();
            if (q && !u.full_name?.toLowerCase().includes(q) && !u.email?.toLowerCase().includes(q)) return false;
            const hasCompany = Boolean(u.company_members?.[0]?.company?.name);
            if (filterStatus === "active" && (u.is_banned || u.is_pending_invite || !hasCompany)) return false;
            if (filterStatus === "unassigned" && (u.is_banned || u.is_pending_invite || hasCompany)) return false;
            if (filterStatus === "banned" && !u.is_banned) return false;
            if (filterStatus === "invited" && !u.is_pending_invite) return false;
            return true;
        });
        out.sort((a, b) => {
            if (sortField === "revenue") {
                const av = statsMap[a.id]?.revenueCents || 0;
                const bv = statsMap[b.id]?.revenueCents || 0;
                return sortDir === "asc" ? av - bv : bv - av;
            }
            if (sortField === "full_name") {
                const av = (a.full_name || "").toLowerCase();
                const bv = (b.full_name || "").toLowerCase();
                return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
            }
            const da = a[sortField] ? new Date(a[sortField]).getTime() : 0;
            const db = b[sortField] ? new Date(b[sortField]).getTime() : 0;
            return sortDir === "asc" ? da - db : db - da;
        });
        return out;
    }, [accountUsers, search, filterStatus, sortField, sortDir, statsMap]);

    const [page, setPage] = useState(1);
    const pageSize = 15;
    const total = processed.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const paged = processed.slice((page - 1) * pageSize, page * pageSize);

    return (
        <>
            <FilterBar
                search={search}
                setSearch={setSearch}
                filterStatus={filterStatus}
                setFilterStatus={setFilterStatus}
                totalCount={total}
                extraFilters={
                    <Select
                        value={`${sortField}:${sortDir}`}
                        onValueChange={(val) => {
                            const [field, dir] = val.split(":") as [any, SortDir];
                            setSortField(field);
                            setSortDir(dir);
                        }}
                    >
                        <SelectTrigger className="h-8 text-xs w-44"><SelectValue placeholder="Sort by" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="created_at:desc">Created (Newest)</SelectItem>
                            <SelectItem value="created_at:asc">Created (Oldest)</SelectItem>
                            <SelectItem value="full_name:asc">Name (A–Z)</SelectItem>
                            <SelectItem value="full_name:desc">Name (Z–A)</SelectItem>
                            <SelectItem value="revenue:desc">Revenue (High–Low)</SelectItem>
                            <SelectItem value="last_sign_in_at:desc">Last Login (Recent)</SelectItem>
                        </SelectContent>
                    </Select>
                }
            />

            <Card className="shadow-sm border-card-border overflow-hidden bg-white">
                {statsLoading && (
                    <div className="flex items-center gap-2 px-5 py-2 bg-blue-50 border-b border-blue-100 text-xs text-blue-600">
                        <Loader2 size={12} className="animate-spin" /> Loading activity stats…
                    </div>
                )}
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 border-b border-card-border text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                            <tr>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort("full_name")}>User <SortIcon field="full_name" /></th>
                                <th className="px-5 py-3">Company</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3 text-right">Employees</th>
                                <th className="px-5 py-3">Listings</th>
                                <th className="px-5 py-3">Lender Booking</th>
                                <th className="px-5 py-3">Borrow Booking</th>
                                <th className="px-5 py-3 cursor-pointer select-none text-right" onClick={() => toggleSort("revenue")}>Revenue <SortIcon field="revenue" /></th>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort("created_at")}>Created <SortIcon field="created_at" /></th>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort("last_sign_in_at")}>Last Login <SortIcon field="last_sign_in_at" /></th>
                                <th className="px-5 py-3" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {paged.map((u: any) => {
                                const stats = statsMap[u.id];
                                const companyName = u.company_members?.[0]?.company?.name;
                                return (
                                    <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                                        <td className="px-5 py-3.5">
                                            <button className="text-left group cursor-pointer" onClick={() => setUserDetail({ ...u, stats })}>
                                                <p className="font-semibold text-gray-900 group-hover:text-primary group-hover:underline transition-colors text-sm">{u.full_name || "—"}</p>
                                                <p className="text-[11px] text-text-secondary">{u.email}</p>
                                            </button>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {companyName ? (
                                                <button className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-primary/5 text-primary hover:bg-primary/15 hover:underline cursor-pointer transition-colors"
                                                    onClick={() => setCompanyDetail({ name: companyName, members: allForCompany(u) })}>
                                                    {companyName}
                                                </button>
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {u.is_pending_invite ? (
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Invite Sent</span>
                                            ) : u.is_banned ? (
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">Banned</span>
                                            ) : !companyName ? (
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">Unassigned</span>
                                            ) : (
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200">Active</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            {statsLoading ? (
                                                <div className="h-4 w-6 bg-gray-100 animate-pulse rounded ml-auto" />
                                            ) : stats ? (
                                                <span className="text-xs font-semibold text-gray-800">{stats.employees}</span>
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {statsLoading ? (
                                                <div className="h-4 w-12 bg-gray-100 animate-pulse rounded" />
                                            ) : stats ? (
                                                <ListingCell count={stats.listings?.count || 0} manDays={stats.listings?.manDays || 0} />
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {statsLoading ? (
                                                <div className="h-4 w-12 bg-gray-100 animate-pulse rounded" />
                                            ) : stats ? (
                                                <ManDayCell count={stats.lenderBookings?.count || 0} manDays={stats.lenderBookings?.manDays || 0} />
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {statsLoading ? (
                                                <div className="h-4 w-12 bg-gray-100 animate-pulse rounded" />
                                            ) : stats ? (
                                                <ManDayCell count={stats.borrowerBookings?.count || 0} manDays={stats.borrowerBookings?.manDays || 0} />
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            {statsLoading ? (
                                                <div className="h-4 w-14 bg-gray-100 animate-pulse rounded ml-auto" />
                                            ) : stats ? (
                                                <span className={`text-xs font-semibold ${stats.revenueCents > 0 ? "text-green-700" : "text-text-tertiary"}`}>{fmtMoney(stats.revenueCents)}</span>
                                            ) : <span className="text-text-tertiary text-xs">—</span>}
                                        </td>
                                        <td className="px-5 py-3.5"><DateCell iso={u.created_at} /></td>
                                        <td className="px-5 py-3.5"><DateCell iso={u.last_sign_in_at} /></td>
                                        <td className="px-5 py-3.5">
                                            <ActionIcons u={u} updating={actions.updating}
                                                onImpersonate={() => setImpersonateTarget({ id: u.id, name: u.full_name || u.email, email: u.email, avatar_url: u.avatar_url ?? null })}
                                                onShadowBan={() => actions.handleShadowBanToggle(u.id, u.is_shadow_banned)}
                                                onBan={() => { setBanTarget({ id: u.id, name: u.full_name || u.email, isBanned: u.is_banned }); setBanReasonInput(""); }}
                                                onPurge={() => setPurgeTarget({ id: u.id, name: u.full_name || u.email })} />
                                        </td>
                                    </tr>
                                );
                            })}
                            {processed.length === 0 && (
                                <tr><td colSpan={11} className="py-12 text-center text-text-secondary text-sm">No users match your filters.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="px-5 py-3 border-t border-card-border flex items-center justify-between text-xs text-text-secondary bg-gray-50/50">
                    <span>Showing <strong className="text-gray-900">{total > 0 ? (page - 1) * pageSize + 1 : 0}</strong>–<strong className="text-gray-900">{Math.min(page * pageSize, total)}</strong> of <strong className="text-gray-900">{total}</strong></span>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</Button>
                            <span className="text-gray-700 font-medium">Page {page} of {totalPages}</span>
                            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Button>
                        </div>
                    )}
                </div>
            </Card>

            <SharedModals
                impersonateTarget={impersonateTarget} setImpersonateTarget={setImpersonateTarget}
                executeImpersonation={actions.executeImpersonation}
                banTarget={banTarget} setBanTarget={setBanTarget}
                executeBanToggle={actions.executeBanToggle}
                banReasonInput={banReasonInput} setBanReasonInput={setBanReasonInput}
                purgeTarget={purgeTarget} setPurgeTarget={setPurgeTarget}
                executePurgeAccount={actions.executePurgeAccount}
                userDetail={userDetail} setUserDetail={setUserDetail}
                companyDetail={companyDetail} setCompanyDetail={setCompanyDetail}
                handleUpdateRoles={actions.handleUpdateRoles}
            />
        </>
    );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function UserManagement() {
    const { data, isLoading } = useSWR("/api/admin/users", fetcher);
    const { mutate } = useSWRConfig();
    const { toast } = useToast();
    const actions = useUserActions(mutate, toast);

    const allUsers: any[] = data?.users || [];

    // Search/filter/sort state for ALL and EMPLOYEES tabs
    const [allSearch, setAllSearch] = useState("");
    const [allFilterStatus, setAllFilterStatus] = useState("all");
    const [allFilterType, setAllFilterType] = useState("all");
    const [allSortField, setAllSortField] = useState<SortField>("created_at");
    const [allSortDir, setAllSortDir] = useState<SortDir>("desc");

    const [empSearch, setEmpSearch] = useState("");
    const [empFilterStatus, setEmpFilterStatus] = useState("all");
    const [empSortField, setEmpSortField] = useState<SortField>("created_at");
    const [empSortDir, setEmpSortDir] = useState<SortDir>("desc");

    // Detail + action modals for ALL tab
    const [allUserDetail, setAllUserDetail] = useState<any>(null);
    const [allCompanyDetail, setAllCompanyDetail] = useState<any>(null);
    const [allImpersonate, setAllImpersonate] = useState<any>(null);
    const [allBanTarget, setAllBanTarget] = useState<any>(null);
    const [allBanReason, setAllBanReason] = useState("");

    // Detail + action modals for EMPLOYEES tab
    const [empUserDetail, setEmpUserDetail] = useState<any>(null);
    const [empCompanyDetail, setEmpCompanyDetail] = useState<any>(null);
    const [empImpersonate, setEmpImpersonate] = useState<any>(null);
    const [empBanTarget, setEmpBanTarget] = useState<any>(null);
    const [empBanReason, setEmpBanReason] = useState("");

    const allForCompany = (u: any) => {
        const name = u.company_members?.[0]?.company?.name;
        if (!name) return [];
        return allUsers.filter(x => x.company_members?.[0]?.company?.name === name);
    };

    function toggleAllSort(f: SortField) {
        if (allSortField === f) setAllSortDir(d => d === "asc" ? "desc" : "asc");
        else { setAllSortField(f); setAllSortDir("asc"); }
    }
    function toggleEmpSort(f: SortField) {
        if (empSortField === f) setEmpSortDir(d => d === "asc" ? "desc" : "asc");
        else { setEmpSortField(f); setEmpSortDir("asc"); }
    }

    function processUsers(list: any[], search: string, filterStatus: string, filterRole: string, sf: SortField, sd: SortDir) {
        let out = list.filter(u => {
            const q = search.toLowerCase();
            if (q && !u.full_name?.toLowerCase().includes(q) && !u.email?.toLowerCase().includes(q)) return false;
            const roles = getUserRoles(u);
            if (filterRole !== "all") {
                if (filterRole === "invited") {
                    if (!u.is_pending_invite) return false;
                } else if (!roles.includes(filterRole.toLowerCase())) {
                    return false;
                }
            }
            const hasCompany = Boolean(u.company_members?.[0]?.company?.name);
            if (filterStatus === "active" && (u.is_banned || u.is_pending_invite || !hasCompany)) return false;
            if (filterStatus === "unassigned" && (u.is_banned || u.is_pending_invite || hasCompany)) return false;
            if (filterStatus === "banned" && !u.is_banned) return false;
            if (filterStatus === "invited" && !u.is_pending_invite) return false;
            return true;
        });
        out.sort((a, b) => {
            if (sf === "full_name") {
                const av = (a.full_name || "").toLowerCase(), bv = (b.full_name || "").toLowerCase();
                return sd === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
            }
            if (sf === "strikes") {
                const sa = a.strikes || 0, sb = b.strikes || 0;
                return sd === "asc" ? sa - sb : sb - sa;
            }
            const da = a[sf] ? new Date(a[sf]).getTime() : 0;
            const db = b[sf] ? new Date(b[sf]).getTime() : 0;
            return sd === "asc" ? da - db : db - da;
        });
        return out;
    }

    const allProcessed = useMemo(() => processUsers(allUsers, allSearch, allFilterStatus, allFilterType, allSortField, allSortDir),
        [allUsers, allSearch, allFilterStatus, allFilterType, allSortField, allSortDir]);

    const adminUsers = allUsers.filter(u => {
        if (u.is_pending_invite) return false;
        const r = getUserRoles(u);
        return r.includes("admin") || r.includes("superadmin") || r.includes("manager");
    });

    const workerUsers = allUsers.filter(u => {
        if (u.is_pending_invite) return false;
        const r = getUserRoles(u);
        return r.includes("worker") || (!r.includes("admin") && !r.includes("superadmin") && !r.includes("manager"));
    });
    const empProcessed = useMemo(() => processUsers(workerUsers, empSearch, empFilterStatus, "all", empSortField, empSortDir),
        [workerUsers, empSearch, empFilterStatus, empSortField, empSortDir]);

    if (isLoading) return (
        <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-text-tertiary" />
        </div>
    );

    return (
        <TooltipProvider>
            <Tabs defaultValue="all" className="w-full">
                <TabsList className="flex flex-wrap h-auto gap-1 p-1.5 max-w-fit mb-4">
                    <TabsTrigger value="all">All ({allUsers.length})</TabsTrigger>
                    <TabsTrigger value="system_users">Admins &amp; Managers ({adminUsers.length})</TabsTrigger>
                    <TabsTrigger value="employees">Workers ({workerUsers.length})</TabsTrigger>
                </TabsList>

            {/* ── ALL tab ── */}
            <TabsContent value="all" forceMount className="data-[state=inactive]:hidden">
                {/* Filter bar */}
                <div className="flex flex-wrap items-center gap-2 mb-3">
                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                        <Input placeholder="Search…" className="pl-8 h-8 text-sm" value={allSearch} onChange={e => setAllSearch(e.target.value)} />
                        {allSearch && <button className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary" onClick={() => setAllSearch("")}><X size={13} /></button>}
                    </div>
                    <Select value={allFilterStatus} onValueChange={setAllFilterStatus}>
                        <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Statuses</SelectItem>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="unassigned">Unassigned</SelectItem>
                            <SelectItem value="banned">Banned</SelectItem>
                            <SelectItem value="invited">Invite Sent</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select value={allFilterType} onValueChange={setAllFilterType}>
                        <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="All Roles" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Roles</SelectItem>
                            <SelectItem value="superadmin">Super Admin</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="manager">Manager</SelectItem>
                            <SelectItem value="supervisor">Supervisor</SelectItem>
                            <SelectItem value="worker">Worker</SelectItem>
                            <SelectItem value="invited">Invited</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select
                        value={`${allSortField}:${allSortDir}`}
                        onValueChange={(val) => {
                            const [field, dir] = val.split(":") as [SortField, SortDir];
                            setAllSortField(field);
                            setAllSortDir(dir);
                        }}
                    >
                        <SelectTrigger className="h-8 text-xs w-44"><SelectValue placeholder="Sort by" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="created_at:desc">Created (Newest)</SelectItem>
                            <SelectItem value="created_at:asc">Created (Oldest)</SelectItem>
                            <SelectItem value="full_name:asc">Name (A–Z)</SelectItem>
                            <SelectItem value="full_name:desc">Name (Z–A)</SelectItem>
                            <SelectItem value="strikes:desc">Strikes (High–Low)</SelectItem>
                            <SelectItem value="last_sign_in_at:desc">Last Login (Recent)</SelectItem>
                        </SelectContent>
                    </Select>
                    {(allSearch || allFilterStatus !== "all" || allFilterType !== "all" || allSortField !== "created_at" || allSortDir !== "desc") && (
                        <Button variant="ghost" size="sm" className="h-8 text-xs text-text-tertiary"
                            onClick={() => { setAllSearch(""); setAllFilterStatus("all"); setAllFilterType("all"); setAllSortField("created_at"); setAllSortDir("desc"); }}>
                            <X size={12} className="mr-1" /> Clear
                        </Button>
                    )}
                    <span className="ml-auto text-xs text-text-tertiary">{allProcessed.length} results</span>
                </div>
                <AllTable
                    dataList={allProcessed}
                    allForCompany={allForCompany}
                    onUserClick={setAllUserDetail}
                    onCompanyClick={(name, members) => setAllCompanyDetail({ name, members })}
                    actions={actions}
                    sortField={allSortField}
                    sortDir={allSortDir}
                    onToggleSort={toggleAllSort}
                />
            </TabsContent>

            {/* ── USERS tab ── */}
            <TabsContent value="system_users" forceMount className="data-[state=inactive]:hidden">
                <UsersView allUsers={allUsers} allForCompany={allForCompany} actions={actions} />
            </TabsContent>

            {/* ── EMPLOYEES tab ── */}
            <TabsContent value="employees" forceMount className="data-[state=inactive]:hidden">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                        <Input placeholder="Search…" className="pl-8 h-8 text-sm" value={empSearch} onChange={e => setEmpSearch(e.target.value)} />
                        {empSearch && <button className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary" onClick={() => setEmpSearch("")}><X size={13} /></button>}
                    </div>
                    <Select value={empFilterStatus} onValueChange={setEmpFilterStatus}>
                        <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Statuses</SelectItem>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="unassigned">Unassigned</SelectItem>
                            <SelectItem value="banned">Banned</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select
                        value={`${empSortField}:${empSortDir}`}
                        onValueChange={(val) => {
                            const [field, dir] = val.split(":") as [SortField, SortDir];
                            setEmpSortField(field);
                            setEmpSortDir(dir);
                        }}
                    >
                        <SelectTrigger className="h-8 text-xs w-44"><SelectValue placeholder="Sort by" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="created_at:desc">Created (Newest)</SelectItem>
                            <SelectItem value="created_at:asc">Created (Oldest)</SelectItem>
                            <SelectItem value="full_name:asc">Name (A–Z)</SelectItem>
                            <SelectItem value="full_name:desc">Name (Z–A)</SelectItem>
                            <SelectItem value="strikes:desc">Strikes (High–Low)</SelectItem>
                            <SelectItem value="last_sign_in_at:desc">Last Login (Recent)</SelectItem>
                        </SelectContent>
                    </Select>
                    {(empSearch || empFilterStatus !== "all" || empSortField !== "created_at" || empSortDir !== "desc") && (
                        <Button variant="ghost" size="sm" className="h-8 text-xs text-text-tertiary"
                            onClick={() => { setEmpSearch(""); setEmpFilterStatus("all"); setEmpSortField("created_at"); setEmpSortDir("desc"); }}>
                            <X size={12} className="mr-1" /> Clear
                        </Button>
                    )}
                    <span className="ml-auto text-xs text-text-tertiary">{empProcessed.length} results</span>
                </div>
                <AllTable
                    dataList={empProcessed}
                    allForCompany={allForCompany}
                    onUserClick={setEmpUserDetail}
                    onCompanyClick={(name, members) => setEmpCompanyDetail({ name, members })}
                    actions={actions}
                    sortField={empSortField}
                    sortDir={empSortDir}
                    onToggleSort={toggleEmpSort}
                />
            </TabsContent>
            </Tabs>
            <SharedModals
                impersonateTarget={null} setImpersonateTarget={() => {}}
                executeImpersonation={actions.executeImpersonation}
                banTarget={null} setBanTarget={() => {}}
                executeBanToggle={actions.executeBanToggle}
                banReasonInput="" setBanReasonInput={() => {}}
                purgeTarget={null} setPurgeTarget={() => {}}
                executePurgeAccount={actions.executePurgeAccount}
                userDetail={allUserDetail || empUserDetail} setUserDetail={(u: any) => { setAllUserDetail(u); setEmpUserDetail(u); }}
                companyDetail={allCompanyDetail || empCompanyDetail} setCompanyDetail={(c: any) => { setAllCompanyDetail(c); setEmpCompanyDetail(c); }}
                handleUpdateRoles={actions.handleUpdateRoles}
            />
        </TooltipProvider>
    );
}
