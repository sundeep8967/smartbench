"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Shield, ShieldOff, Eye, EyeOff } from "lucide-react";
import { useSWRConfig } from "swr";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function CompanyManagement() {
    const { data, isLoading } = useSWR("/api/admin/companies", fetcher);
    const { mutate } = useSWRConfig();
    const [updating, setUpdating] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const pageSize = 15;

    const companies = data?.companies || [];
    const total = companies.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const paged = companies.slice((page - 1) * pageSize, page * pageSize);

    const handleBanToggle = async (companyId: string, currentBanStatus: boolean) => {
        setUpdating(companyId);
        const reason = currentBanStatus ? null : prompt("Reason for banning this company and ALL its users?");
        if (!currentBanStatus && reason === null) { setUpdating(null); return; }

        try {
            const res = await fetch("/api/admin/companies", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "ban", companyId, value: { isBanned: !currentBanStatus, reason } })
            });
            if (res.ok) { mutate("/api/admin/companies"); mutate("/api/admin/stats"); }
        } finally { setUpdating(null); }
    };

    const handleShadowBanToggle = async (companyId: string, currentStatus: boolean) => {
        setUpdating(companyId);
        try {
            const res = await fetch("/api/admin/companies", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "shadow_ban", companyId, value: { isShadowBanned: !currentStatus } })
            });
            if (res.ok) mutate("/api/admin/companies");
        } finally { setUpdating(null); }
    };

    const handleStrikeUpdate = async (companyId: string, currentStrikes: number, change: number) => {
        const newStrikes = Math.max(0, currentStrikes + change);
        setUpdating(companyId);
        try {
            const res = await fetch("/api/admin/companies", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "strike", companyId, value: newStrikes })
            });
            if (res.ok) mutate("/api/admin/companies");
        } finally { setUpdating(null); }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-text-tertiary" />
            </div>
        );
    }

    return (
        <TooltipProvider>
            <Card className="shadow-sm border-card-border overflow-hidden bg-white">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 border-b border-card-border text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                            <tr>
                                <th className="px-5 py-3">Company</th>
                                <th className="px-5 py-3">Type</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3 text-center">Strikes</th>
                                <th className="px-5 py-3" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {paged.map((c: any) => (
                                <tr key={c.id} className="hover:bg-gray-50/50 transition-colors">
                                    {/* COMPANY NAME */}
                                    <td className="px-5 py-3.5">
                                        <p className="font-semibold text-gray-900 text-sm">{c.name || "—"}</p>
                                    </td>

                                    {/* TYPE */}
                                    <td className="px-5 py-3.5">
                                        <span className={`inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                            c.type === "Lender"
                                                ? "bg-violet-50 text-violet-700 border-violet-200"
                                                : "bg-blue-50 text-blue-700 border-blue-200"
                                        }`}>
                                            {c.type || "—"}
                                        </span>
                                    </td>

                                    {/* STATUS */}
                                    <td className="px-5 py-3.5">
                                        {c.is_banned ? (
                                            <div className="flex flex-col items-start gap-0.5">
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">Banned</span>
                                                {c.banned_reason && <span className="text-[10px] text-red-400 max-w-[140px] truncate" title={c.banned_reason}>{c.banned_reason}</span>}
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-start gap-0.5">
                                                <span className="inline-flex items-center justify-center w-fit px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200">Active</span>
                                                {c.is_shadow_banned && (
                                                    <span className="inline-flex items-center gap-0.5 text-[10px] text-text-secondary"><EyeOff size={9} /> Shadow</span>
                                                )}
                                            </div>
                                        )}
                                    </td>

                                    {/* STRIKES */}
                                    <td className="px-5 py-3.5 text-center">
                                        <div className="flex items-center justify-center gap-1.5">
                                            <button
                                                className="h-5 w-5 rounded-full border border-gray-200 text-gray-500 hover:bg-gray-100 text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
                                                disabled={updating === c.id || !c.strikes}
                                                onClick={() => handleStrikeUpdate(c.id, c.strikes, -1)}
                                            >−</button>
                                            <span className={`font-bold text-sm w-4 text-center ${c.strikes > 0 ? "text-orange-600" : "text-gray-700"}`}>{c.strikes || 0}</span>
                                            <button
                                                className="h-5 w-5 rounded-full border border-gray-200 text-gray-500 hover:bg-gray-100 text-xs flex items-center justify-center disabled:opacity-40 cursor-pointer"
                                                disabled={updating === c.id}
                                                onClick={() => handleStrikeUpdate(c.id, c.strikes, 1)}
                                            >+</button>
                                        </div>
                                    </td>

                                    {/* ACTIONS — icons only */}
                                    <td className="px-5 py-3.5">
                                        <div className="flex items-center justify-end gap-0.5">
                                            {/* Shadow Ban */}
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <button
                                                        disabled={updating === c.id}
                                                        onClick={() => handleShadowBanToggle(c.id, c.is_shadow_banned)}
                                                        className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-30 ${c.is_shadow_banned ? "text-gray-700 hover:bg-gray-100" : "text-text-tertiary hover:bg-gray-100"}`}
                                                    >
                                                        {updating === c.id ? <Loader2 size={14} className="animate-spin" /> : c.is_shadow_banned ? <Eye size={14} /> : <EyeOff size={14} />}
                                                    </button>
                                                </TooltipTrigger>
                                                <TooltipContent side="left" className="z-[9999] max-w-xs p-2.5 bg-gray-900 text-white shadow-xl">
                                                    <p className="font-semibold text-xs text-white">{c.is_shadow_banned ? "Remove Shadow Ban" : "Shadow Ban Company"}</p>
                                                    <p className="text-[11px] text-gray-200 mt-0.5">
                                                        {c.is_shadow_banned
                                                            ? "Restore visibility of all company listings in marketplace search."
                                                            : "Silently hide all of this company's listings from marketplace search."}
                                                    </p>
                                                </TooltipContent>
                                            </Tooltip>

                                            {/* Ban / Unban */}
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <button
                                                        disabled={updating === c.id}
                                                        onClick={() => handleBanToggle(c.id, c.is_banned)}
                                                        className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-30 ${c.is_banned ? "text-green-600 hover:bg-green-50" : "text-red-500 hover:bg-red-50"}`}
                                                    >
                                                        {c.is_banned ? <Shield size={14} /> : <ShieldOff size={14} />}
                                                    </button>
                                                </TooltipTrigger>
                                                <TooltipContent side="left" className="z-[9999] max-w-xs p-2.5 bg-gray-900 text-white shadow-xl">
                                                    <p className="font-semibold text-xs text-white">{c.is_banned ? "Unban Company" : "Ban Company"}</p>
                                                    <p className="text-[11px] text-gray-200 mt-0.5">
                                                        {c.is_banned
                                                            ? "Reactivate this company and restore full platform access to its members."
                                                            : "Revoke platform access and block all users associated with this company."}
                                                    </p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {companies.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center text-text-secondary text-sm">No companies found.</td>
                                </tr>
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
        </TooltipProvider>
    );
}
