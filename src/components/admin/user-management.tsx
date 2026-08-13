"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, UserMinus, UserCheck, EyeOff, Eye, UserSquare } from "lucide-react";
import { setImpersonationSession } from "@/components/dashboard/impersonation-banner";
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
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function UserManagement() {
    const { data, isLoading } = useSWR("/api/admin/users", fetcher);
    const { mutate } = useSWRConfig();
    const [updating, setUpdating] = useState<string | null>(null);
    const { toast } = useToast();

    // Dialog control states
    const [impersonateTarget, setImpersonateTarget] = useState<{ id: string; name: string; email?: string; avatar_url?: string | null } | null>(null);
    const [banTarget, setBanTarget] = useState<{ id: string; name: string; isBanned: boolean } | null>(null);
    const [banReasonInput, setBanReasonInput] = useState("");

    const users = data?.users || [];

    const executeBanToggle = async () => {
        if (!banTarget) return;
        const { id: userId, isBanned } = banTarget;
        
        if (!isBanned && !banReasonInput.trim()) {
            toast({
                title: "Reason Required",
                description: "Please enter a reason for banning this user.",
                variant: "destructive"
            });
            return;
        }

        setUpdating(userId);
        const reason = isBanned ? null : banReasonInput.trim();
        setBanTarget(null);

        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "ban",
                    userId,
                    value: { isBanned: !isBanned, reason }
                })
            });
            if (res.ok) {
                mutate("/api/admin/users");
                mutate("/api/admin/stats");
                toast({
                    title: isBanned ? "User Unbanned" : "User Banned",
                    description: isBanned 
                        ? "Successfully unbanned user." 
                        : `Successfully banned user. Reason: ${reason}`,
                });
            } else {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to update ban status");
            }
        } catch (e: any) {
            toast({
                title: "Error updating status",
                description: e.message,
                variant: "destructive"
            });
        } finally {
            setUpdating(null);
        }
    };

    const handleShadowBanToggle = async (userId: string, currentStatus: boolean) => {
        setUpdating(userId);
        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "shadow_ban",
                    userId,
                    value: { isShadowBanned: !currentStatus }
                })
            });
            if (res.ok) mutate("/api/admin/users");
        } finally {
            setUpdating(null);
        }
    };

    const handleStrikeUpdate = async (userId: string, currentStrikes: number, change: number) => {
        const newStrikes = Math.max(0, currentStrikes + change);
        setUpdating(userId);

        try {
            const res = await fetch("/api/admin/users", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "strike",
                    userId,
                    value: newStrikes
                })
            });
            if (res.ok) {
                mutate("/api/admin/users");
            }
        } finally {
            setUpdating(null);
        }
    };

    const executeImpersonation = async () => {
        if (!impersonateTarget) return;
        const target = impersonateTarget;
        setUpdating(target.id);
        setImpersonateTarget(null);

        try {
            const supabase = createClient();
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) {
                throw new Error("No active session found. Please log in again.");
            }

            // 1. Get the hashed token from our secure API
            const res = await fetch("/api/admin/impersonate", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ targetUserId: target.id }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to generate impersonation link");
            }
            const data = await res.json();

            // 2. Mark impersonation so the banner shows across the whole dashboard
            setImpersonationSession({
                name: target.name,
                email: target.email || "",
                avatar_url: target.avatar_url ?? null,
            });

            // 3. Verify the OTP token directly in the browser — writes the new session
            //    into document.cookie without any redirect needed
            const { error: otpError } = await supabase.auth.verifyOtp({
                token_hash: data.hashedToken,
                type: "magiclink",
            });

            if (otpError) throw new Error(otpError.message);

            // 4. Hard navigation so Next.js server reads the new cookies
            window.location.replace("/app");

        } catch (e: any) {
            console.error(e);
            toast({
                title: "Impersonation failed",
                description: e.message,
                variant: "destructive"
            });
            setUpdating(null);
        }
    };

    const accountUsers = users.filter((u: any) => {
        if (u.is_pending_invite) return true;
        const roles = u.company_members?.[0]?.roles || [];
        const roleStrs = roles.map((r: string) => r.toLowerCase());
        return roleStrs.includes('admin') || roleStrs.includes('owner') || roleStrs.includes('superadmin') || roleStrs.includes('super_admin');
    });

    const employees = users.filter((u: any) => {
        if (u.is_pending_invite) return false;
        const roles = u.company_members?.[0]?.roles || [];
        const roleStrs = roles.map((r: string) => r.toLowerCase());
        return !roleStrs.includes('admin') && !roleStrs.includes('owner') && !roleStrs.includes('superadmin') && !roleStrs.includes('super_admin');
    });

    const UsersTable = ({ dataList }: { dataList: any[] }) => {
        const [page, setPage] = useState(1);
        const pageSize = 10;
        const totalUsers = dataList.length;
        const totalPages = Math.ceil(totalUsers / pageSize) || 1;
        const paginatedUsers = dataList.slice((page - 1) * pageSize, page * pageSize);

        return (
            <Card className="shadow-sm border-card-border overflow-hidden bg-white mt-4">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 border-b border-card-border text-xs font-semibold text-text-secondary">
                            <tr>
                                <th className="px-6 py-3.5">User</th>
                                <th className="px-6 py-3.5">Company</th>
                                <th className="px-6 py-3.5">Status</th>
                                <th className="px-6 py-3.5 text-center">Strikes</th>
                                <th className="px-6 py-3.5 text-right"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {paginatedUsers.map((u: any) => (
                                <tr key={u.id} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="px-6 py-4">
                                        <p className="font-medium text-gray-900">{u.full_name || "—"}</p>
                                        <p className="text-xs text-text-secondary">{u.email}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        {u.company_members?.[0]?.company?.name ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/5 text-primary">
                                                {u.company_members[0].company.name}
                                            </span>
                                        ) : (
                                            <span className="text-text-tertiary">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {u.is_pending_invite ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                Invite Sent
                                            </span>
                                        ) : u.is_banned ? (
                                            <div className="flex flex-col gap-1 items-start">
                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700 border border-red-200">
                                                    Banned
                                                </span>
                                                {u.banned_reason && <span className="text-[10px] text-red-500 max-w-[150px] truncate" title={u.banned_reason}>{u.banned_reason}</span>}
                                            </div>
                                        ) : (
                                            <div className="flex flex-col gap-1 items-start">
                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-green-50 text-green-700 border border-green-100">
                                                    Active
                                                </span>
                                                {u.is_shadow_banned && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-text-secondary border border-card-border">
                                                        <EyeOff size={10} /> Shadow Banned
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <Button variant="outline" size="icon" className="h-6 w-6 rounded-full" disabled={updating === u.id || u.strikes === 0} onClick={() => handleStrikeUpdate(u.id, u.strikes, -1)}
                                            >-</Button>
                                            <span className={`font-bold w-4 text-center ${u.strikes > 0 ? "text-orange-600" : "text-gray-900"}`}>{u.strikes || 0}</span>
                                            <Button variant="outline" size="icon" className="h-6 w-6 rounded-full" disabled={updating === u.id} onClick={() => handleStrikeUpdate(u.id, u.strikes, 1)}
                                            >+</Button>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button variant="ghost" size="sm" className="text-primary hover:text-primary hover:bg-primary/5" disabled={updating === u.id} onClick={() => setImpersonateTarget({ id: u.id, name: u.full_name || u.email, email: u.email, avatar_url: u.avatar_url ?? null })}
                                                title="View platform as this user"
                                            >
                                                {updating === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <><UserSquare className="h-4 w-4 mr-1.5" /> View As</>}
                                            </Button>
                                            <Button variant="ghost" size="sm" className={u.is_shadow_banned ? "hover:bg-gray-100" : ""} disabled={updating === u.id} onClick={() => handleShadowBanToggle(u.id, u.is_shadow_banned)}
                                                title={u.is_shadow_banned ? "Remove Shadow Ban" : "Shadow Ban (Invisible to others)"}
                                            >
                                                {updating === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> :
                                                    u.is_shadow_banned ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />
                                                }
                                            </Button>
                                            <Button variant="ghost" size="sm" className={u.is_banned ? "text-green-600 hover:text-green-700 hover:bg-green-50" : "text-red-600 hover:text-red-700 hover:bg-red-50"} disabled={updating === u.id} onClick={() => {
                                                    setBanTarget({
                                                        id: u.id,
                                                        name: u.full_name || u.email,
                                                        isBanned: u.is_banned
                                                    });
                                                    setBanReasonInput("");
                                                }}
                                            >
                                                {updating === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> :
                                                    u.is_banned ? <><UserCheck className="h-4 w-4 mr-1.5" /> Unban</> :
                                                        <><UserMinus className="h-4 w-4 mr-1.5" /> Ban</>
                                                }
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {dataList.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="py-8 text-center text-text-secondary">No users found.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="px-6 py-4 border-t border-card-border flex items-center justify-between text-xs text-text-secondary bg-gray-50/50">
                    <div>
                        Showing <span className="font-semibold text-gray-900">{totalUsers > 0 ? (page - 1) * pageSize + 1 : 0}</span> to{" "}
                        <span className="font-semibold text-gray-900">{Math.min(page * pageSize, totalUsers)}</span> of{" "}
                        <span className="font-semibold text-gray-900">{totalUsers}</span> total users
                    </div>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 px-3 text-xs"
                                disabled={page === 1}
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                            >
                                Previous
                            </Button>
                            <span className="font-medium text-gray-700">
                                Page {page} of {totalPages}
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 px-3 text-xs"
                                disabled={page >= totalPages}
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            >
                                Next
                            </Button>
                        </div>
                    )}
                </div>
            </Card>
        );
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-text-tertiary" />
            </div>
        );
    }

    return (
        <>
            <Tabs defaultValue="system_users" className="w-full">
                <TabsList className="flex flex-wrap h-auto gap-1 p-1.5 max-w-fit">
                    <TabsTrigger value="system_users">Account Users</TabsTrigger>
                    <TabsTrigger value="employees">Employees</TabsTrigger>
                </TabsList>
                
                <TabsContent value="system_users">
                    <UsersTable dataList={accountUsers} />
                </TabsContent>
                
                <TabsContent value="employees">
                    <UsersTable dataList={employees} />
                </TabsContent>
            </Tabs>

        {/* Custom Dialog: Impersonation / God Mode confirmation */}
        <Dialog open={impersonateTarget !== null} onOpenChange={(open) => !open && setImpersonateTarget(null)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Enter God Mode?</DialogTitle>
                    <DialogDescription>
                        Are you sure you want to enter God Mode as <span className="font-semibold text-gray-900">{impersonateTarget?.name}</span>?
                        <br /><br />
                        This will log you out of your Admin session and log you in as them in <span className="font-semibold text-red-600">READ-ONLY</span> mode.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setImpersonateTarget(null)}>
                        Cancel
                    </Button>
                    <Button onClick={executeImpersonation} >
                        Confirm God Mode
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        {/* Custom Dialog: Ban / Unban confirmation */}
        <Dialog open={banTarget !== null} onOpenChange={(open) => !open && setBanTarget(null)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{banTarget?.isBanned ? "Unban User?" : "Ban User?"}</DialogTitle>
                    <DialogDescription>
                        {banTarget?.isBanned ? (
                            <>Are you sure you want to restore access for <span className="font-semibold text-gray-900">{banTarget?.name}</span>?</>
                        ) : (
                            <>
                                Please enter a reason for banning <span className="font-semibold text-gray-900">{banTarget?.name}</span>. This will restrict their access to the platform.
                            </>
                        )}
                    </DialogDescription>
                </DialogHeader>
                {!banTarget?.isBanned && banTarget !== null && (
                    <div className="py-2">
                        <Input
                            placeholder="Reason for banning"
                            value={banReasonInput}
                            onChange={(e) => setBanReasonInput(e.target.value)}
                            className="w-full"
                        />
                    </div>
                )}
                <DialogFooter>
                    <Button variant="outline" onClick={() => setBanTarget(null)}>
                        Cancel
                    </Button>
                    <Button onClick={executeBanToggle} className={banTarget?.isBanned ? "bg-green-600 hover:bg-green-700 " : "bg-red-600 hover:bg-red-700 "} >
                        {banTarget?.isBanned ? "Unban User" : "Ban User"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </>
);
}
