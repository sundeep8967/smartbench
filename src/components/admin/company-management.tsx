"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Shield, ShieldOff, Eye, EyeOff, Search, X, Building2, Coffee, Utensils, AlertCircle } from "lucide-react";
import { useSWRConfig } from "swr";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

function fmtDate(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function CompanyManagement() {
    const { data, isLoading } = useSWR("/api/admin/companies", fetcher);
    const { mutate } = useSWRConfig();
    const [updating, setUpdating] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [page, setPage] = useState(1);
    const [selectedCompany, setSelectedCompany] = useState<any>(null);
    const pageSize = 15;

    const companies: any[] = data?.companies || [];

    const filteredCompanies = useMemo(() => {
        return companies.filter(c => {
            const q = search.toLowerCase();
            if (q && !c.name?.toLowerCase().includes(q) && !c.id?.toLowerCase().includes(q)) {
                return false;
            }
            if (typeFilter !== "all" && c.type?.toLowerCase() !== typeFilter.toLowerCase()) {
                return false;
            }
            if (statusFilter === "active" && (c.is_banned || c.is_shadow_banned)) return false;
            if (statusFilter === "banned" && !c.is_banned) return false;
            if (statusFilter === "shadow" && !c.is_shadow_banned) return false;
            return true;
        });
    }, [companies, search, typeFilter, statusFilter]);

    const total = filteredCompanies.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const paged = filteredCompanies.slice((page - 1) * pageSize, page * pageSize);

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
            if (res.ok) { 
                mutate("/api/admin/companies"); 
                mutate("/api/admin/stats");
                if (selectedCompany && selectedCompany.id === companyId) {
                    setSelectedCompany({ ...selectedCompany, is_banned: !currentBanStatus, banned_reason: reason });
                }
            }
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
            if (res.ok) {
                mutate("/api/admin/companies");
                if (selectedCompany && selectedCompany.id === companyId) {
                    setSelectedCompany({ ...selectedCompany, is_shadow_banned: !currentStatus });
                }
            }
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
            if (res.ok) {
                mutate("/api/admin/companies");
                if (selectedCompany && selectedCompany.id === companyId) {
                    setSelectedCompany({ ...selectedCompany, strikes: newStrikes });
                }
            }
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
            <div className="space-y-4">
                {/* Search and Filters Bar */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[220px] max-w-xs">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                        <Input
                            placeholder="Search companies…"
                            className="pl-8 h-8 text-sm"
                            value={search}
                            onChange={e => { setSearch(e.target.value); setPage(1); }}
                        />
                        {search && (
                            <button className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-gray-900" onClick={() => setSearch("")}>
                                <X size={13} />
                            </button>
                        )}
                    </div>
                    <Select value={typeFilter} onValueChange={v => { setTypeFilter(v); setPage(1); }}>
                        <SelectTrigger className="h-8 text-xs w-32">
                            <SelectValue placeholder="All Types" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Types</SelectItem>
                            <SelectItem value="lender">Lender</SelectItem>
                            <SelectItem value="borrower">Borrower</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                        <SelectTrigger className="h-8 text-xs w-36">
                            <SelectValue placeholder="All Statuses" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Statuses</SelectItem>
                            <SelectItem value="active">Active Only</SelectItem>
                            <SelectItem value="shadow">Shadow Banned</SelectItem>
                            <SelectItem value="banned">Banned</SelectItem>
                        </SelectContent>
                    </Select>
                    {(search || typeFilter !== "all" || statusFilter !== "all") && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs text-text-tertiary hover:text-gray-900"
                            onClick={() => { setSearch(""); setTypeFilter("all"); setStatusFilter("all"); setPage(1); }}
                        >
                            <X size={12} className="mr-1" /> Clear
                        </Button>
                    )}
                    <span className="ml-auto text-xs text-text-tertiary">{total} companies</span>
                </div>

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
                                        {/* COMPANY NAME (Clickable to open Detail Modal) */}
                                        <td className="px-5 py-3.5">
                                            <button
                                                className="text-left group cursor-pointer"
                                                onClick={() => setSelectedCompany(c)}
                                            >
                                                <p className="font-semibold text-gray-900 group-hover:text-primary group-hover:underline transition-colors text-sm">{c.name || "—"}</p>
                                                <p className="text-[10px] text-text-tertiary font-mono">{c.id.slice(0, 8)}…</p>
                                            </button>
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

                                        {/* ACTIONS */}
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
                                {filteredCompanies.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="py-12 text-center text-text-secondary text-sm">No companies match your filters.</td>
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
            </div>

            {/* ── Company Detail Dialog ── */}
            <Dialog open={selectedCompany !== null} onOpenChange={open => !open && setSelectedCompany(null)}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                                <Building2 size={20} />
                            </div>
                            <div>
                                <p className="text-base font-semibold leading-tight">{selectedCompany?.name || "Company Details"}</p>
                                <p className="text-xs text-text-secondary font-mono mt-0.5">{selectedCompany?.id}</p>
                            </div>
                        </DialogTitle>
                    </DialogHeader>

                    {selectedCompany && (
                        <div className="space-y-4 py-2 text-sm">
                            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-100">
                                <div>
                                    <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Company Type</span>
                                    <span className={`inline-flex mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                        selectedCompany.type === "Lender" ? "bg-violet-50 text-violet-700 border-violet-200" : "bg-blue-50 text-blue-700 border-blue-200"
                                    }`}>{selectedCompany.type || "General"}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Status</span>
                                    <span className={`inline-flex mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                        selectedCompany.is_banned ? "bg-red-100 text-red-700 border-red-200" : "bg-green-50 text-green-700 border-green-200"
                                    }`}>{selectedCompany.is_banned ? "Banned" : "Active"}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Strikes</span>
                                    <span className="font-bold text-gray-900 mt-1 block">{selectedCompany.strikes || 0}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Created Date</span>
                                    <span className="font-medium text-gray-900 mt-1 block">{fmtDate(selectedCompany.created_at)}</span>
                                </div>
                            </div>

                            {/* Contact & Location Details */}
                            {(selectedCompany.address || selectedCompany.phone || selectedCompany.city || selectedCompany.zip_code) && (
                                <div className="border border-gray-100 rounded-lg p-3 space-y-2">
                                    <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Contact &amp; Location</span>
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        {selectedCompany.phone && (
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-[10px] text-text-tertiary uppercase font-semibold">Phone</span>
                                                <span className="font-medium text-gray-900">{selectedCompany.phone}</span>
                                            </div>
                                        )}
                                        {(selectedCompany.city || selectedCompany.state || selectedCompany.zip_code) && (
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-[10px] text-text-tertiary uppercase font-semibold">Location</span>
                                                <span className="font-medium text-gray-900">
                                                    {[selectedCompany.city, selectedCompany.state, selectedCompany.zip_code].filter(Boolean).join(", ")}
                                                </span>
                                            </div>
                                        )}
                                        {selectedCompany.address && (
                                            <div className="col-span-2 flex flex-col gap-0.5">
                                                <span className="text-[10px] text-text-tertiary uppercase font-semibold">Street Address</span>
                                                <span className="font-medium text-gray-900">{selectedCompany.address}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Break & Lunch Policy */}
                            <div className="border border-gray-100 rounded-lg p-3 space-y-2">
                                <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Workplace Policies</span>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="flex items-center gap-2">
                                        <Coffee size={14} className="text-amber-600" />
                                        <span>Break: <strong>{selectedCompany.break_policy_type || "Standard"}</strong> ({selectedCompany.break_duration_minutes || 15}m)</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Utensils size={14} className="text-blue-600" />
                                        <span>Lunch: <strong>{selectedCompany.lunch_policy_type || "Standard"}</strong> ({selectedCompany.lunch_duration_minutes || 30}m)</span>
                                    </div>
                                </div>
                                {selectedCompany.break_policy_details && (
                                    <p className="text-xs text-text-secondary bg-gray-50 p-2 rounded">{selectedCompany.break_policy_details}</p>
                                )}
                            </div>

                            {selectedCompany.is_shadow_banned && (
                                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 text-amber-800 text-xs border border-amber-200">
                                    <EyeOff size={14} /> Shadow banned — listings are hidden from public marketplace search.
                                </div>
                            )}

                            {selectedCompany.is_banned && selectedCompany.banned_reason && (
                                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200">
                                    <AlertCircle size={14} className="mt-0.5 shrink-0" />
                                    <div>
                                        <strong className="block font-semibold">Banned Reason:</strong>
                                        {selectedCompany.banned_reason}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setSelectedCompany(null)}>Close</Button>
                        {selectedCompany && (
                            <Button
                                variant={selectedCompany.is_banned ? "default" : "destructive"}
                                onClick={() => handleBanToggle(selectedCompany.id, selectedCompany.is_banned)}
                            >
                                {selectedCompany.is_banned ? "Unban Company" : "Ban Company"}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </TooltipProvider>
    );
}
