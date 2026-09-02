"use client";

import { useState, useEffect } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MapPin, AlertTriangle, ShieldCheck, Loader2, CheckCircle2, Clock, CheckSquare, Square, MessageSquare, GitCompare } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { DisputeChatModal } from "@/components/dashboard/dispute-chat-modal";
import { useAuth } from "@/lib/contexts/AuthContext";
import { TablePagination } from "@/components/ui/table-pagination";

interface TimeEntry {
    id: string;
    clock_in: string;
    clock_out: string | null;
    total_break_minutes: number;
    status: string;
    gps_clock_in: { lat: number; lng: number; accuracy: number } | null;
    gps_clock_out: { lat: number; lng: number; accuracy: number } | null;
    auto_approval_at: string | null;
    payout_released: boolean;
    // Story 5.8: original device-recorded times (frozen at first write)
    system_clock_in: string | null;
    system_clock_out: string | null;
    worker?: { full_name: string; email: string } | null;
    project?: { name: string; address: string } | null;
}

function AutoApprovalCountdown({ autoApprovalAt }: { autoApprovalAt: string }) {
    const [remaining, setRemaining] = useState("");

    useEffect(() => {
        const update = () => {
            const diff = new Date(autoApprovalAt).getTime() - Date.now();
            if (diff <= 0) { setRemaining("Auto-approving soon..."); return; }
            const h = Math.floor(diff / 3600000);
            const m = Math.floor((diff % 3600000) / 60000);
            const s = Math.floor((diff % 60000) / 1000);
            setRemaining(`Auto-approves in ${h}h ${m.toString().padStart(2, "0")}m ${s.toString().padStart(2, "0")}s`);
        };
        update();
        const id = setInterval(update, 1000);
        return () => clearInterval(id);
    }, [autoApprovalAt]);

    return (
        <span className="flex items-center text-xs text-orange-600 font-medium">
            <Clock size={11} className="mr-1" /> {remaining}
        </span>
    );
}

export default function TimesheetsPage() {
    const { toast } = useToast();
    const { companyId } = useAuth();
    const [activeTab, setActiveTab] = useState<"Pending_Verification" | "Disputed" | "Verified">("Pending_Verification");
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [batchLoading, setBatchLoading] = useState(false);
    const [chatModalEntryId, setChatModalEntryId] = useState<string | null>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 12;

    const { data, isLoading: loading, mutate } = useSWR(
        `/api/timesheets?status=${activeTab === "Pending_Verification" ? "Pending_Verification" : activeTab}`,
        fetcher,
        { revalidateOnFocus: false, dedupingInterval: 30000 }
    );

    const entries: TimeEntry[] = data?.entries || [];
    const counts: Record<string, number> = data?.counts || { Pending: 0, Disputed: 0, Verified: 0 };

    // Reset selection and page when tab changes
    useEffect(() => {
        setSelectedIds(new Set());
        setCurrentPage(1);
    }, [activeTab]);

    const totalPages = Math.ceil(entries.length / itemsPerPage);
    const currentEntries = entries.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const handleAction = async (entryId: string, action: "approve" | "dispute" | "no_show") => {
        setActionLoading(entryId);
        try {
            const res = await fetch("/api/timesheets", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ time_entry_id: entryId, action }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Action failed");
            }
            const result = await res.json();
            toast({
                title: action === "approve" ? "✅ Approved" : action === "no_show" ? "🚫 Marked as No-Show" : "⚠️ Disputed",
                description: action === "approve"
                    ? result.payout_status === "released"
                        ? `Timesheet verified & $${((result.payout_amount_cents || 0) / 100).toFixed(2)} payout released!`
                        : "Timesheet verified! (Payout pending — lender may need Stripe setup)"
                    : action === "no_show"
                        ? "Worker marked as no-show. 40-hour guarantee will be reduced accordingly."
                        : "Timesheet marked as disputed.",
            });
            await mutate();
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setActionLoading(null);
        }
    };

    const handleBatchApprove = async () => {
        if (selectedIds.size === 0) return;
        setBatchLoading(true);
        let successCount = 0;
        for (const id of selectedIds) {
            try {
                const res = await fetch("/api/timesheets", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ time_entry_id: id, action: "approve" }),
                });
                if (res.ok) successCount++;
            } catch (_) { /* continue */ }
        }
        toast({
            title: `Batch Approved ${successCount}/${selectedIds.size}`,
            description: "Payouts have been queued for verified timesheets.",
        });
        setSelectedIds(new Set());
        await mutate();
        setBatchLoading(false);
    };

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === currentEntries.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(currentEntries.map(e => e.id)));
        }
    };

    const formatHours = (clockIn: string, clockOut: string | null, breakMin: number) => {
        if (!clockOut) return "In Progress";
        const diffMs = new Date(clockOut).getTime() - new Date(clockIn).getTime();
        const totalMin = Math.max(0, Math.round(diffMs / 60000) - (breakMin || 0));
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        return `${h}h ${m.toString().padStart(2, "0")}m`;
    };

    const tabs = [
        { key: "Pending_Verification" as const, label: "Pending", count: counts.Pending },
        { key: "Disputed" as const, label: "Disputed", count: counts.Disputed },
        { key: "Verified" as const, label: "History", count: counts.Verified },
    ];

    return (
        <div className="space-y-dynamic">
            {/* Tabs & Pagination wrapper */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-dynamic">
                <div className="flex space-x-1 bg-gray-100 p-1 rounded-full w-fit">
                    {tabs.map((tab) => (
                        <button
                            key={tab.key}
                            onClick={() => setActiveTab(tab.key)}
                            className={`px-4 py-1.5 text-sm font-medium rounded-full transition-all ${activeTab === tab.key
                                ? "bg-primary text-primary-foreground shadow-sm"
                                : "text-text-tertiary hover:text-gray-900"
                                }`}
                        >
                            {tab.label}
                            {tab.count > 0 && (
                                <span className={`ml-1 px-1.5 py-0.5 text-xs rounded-full ${activeTab === tab.key ? "bg-white/20 text-white" : "bg-gray-200 text-text-tertiary"}`}>
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-3">
                    {/* Batch approve button */}
                    {activeTab === "Pending_Verification" && selectedIds.size > 0 && (
                        <Button className="shadow-sm h-9 px-6 font-medium" onClick={handleBatchApprove} disabled={batchLoading}>
                            {batchLoading
                                ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Approving...</>
                                : <><CheckSquare size={16} className="mr-2" /> Approve Selected ({selectedIds.size})</>
                            }
                        </Button>
                    )}

                    {/* Pagination Controls */}
                    {!loading && entries.length > 0 && totalPages > 1 && (
                        <TablePagination
                            currentPage={currentPage}
                            totalPages={totalPages}
                            totalItems={entries.length}
                            itemsPerPage={itemsPerPage}
                            itemLabel="timesheets"
                            onPageChange={setCurrentPage}
                        />
                    )}
                </div>
            </div>



            {/* Table */}
            <Card noPadding className="shadow-sm border-card-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-table-header border-b border-table-border">
                            <tr>
                                {activeTab === "Pending_Verification" && entries.length > 0 && (
                                    <th className="px-dynamic py-3 w-10">
                                        <button onClick={toggleSelectAll} className="flex items-center">
                                            {selectedIds.size === currentEntries.length && currentEntries.length > 0
                                                ? <CheckSquare size={16} className="text-primary" />
                                                : <Square size={16} className="text-gray-300" />}
                                        </button>
                                    </th>
                                )}
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Worker</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Project</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Date</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Clock In / Out</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Hours</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">GPS</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-table-border">
                            {loading ? (
                                Array.from({ length: 4 }).map((_, i) => (
                                    <tr key={i}>
                                        <td colSpan={activeTab === "Pending_Verification" ? 8 : 7} className="px-dynamic py-4">
                                            <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                                        </td>
                                    </tr>
                                ))
                            ) : entries.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-dynamic py-16 text-center">
                                        <CheckCircle2 className="mx-auto h-10 w-10 text-gray-200 mb-3" />
                                        <p className="text-text-secondary font-medium mb-1">
                                            {activeTab === "Pending_Verification"
                                                ? "No timesheets awaiting review"
                                                : activeTab === "Disputed"
                                                    ? "No disputed timesheets"
                                                    : "No verified timesheets yet"}
                                        </p>
                                        <p className="text-text-tertiary text-xs">
                                            {activeTab === "Pending_Verification"
                                                ? "Timesheets submitted by workers, either in progress or awaiting your approval, will appear here."
                                                : activeTab === "Disputed"
                                                    ? "Timesheets that you or a supervisor has marked as disputed will appear here for resolution."
                                                    : "Once timesheets are approved, they will be archived here for your records."}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                currentEntries.map((item) => {
                                    const workerName = (item.worker as any)?.full_name || "Unknown";
                                    const initials = workerName.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);
                                    const date = new Date(item.clock_in).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                                    const timeIn = new Date(item.clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
                                    const timeOut = item.clock_out ? new Date(item.clock_out).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "—";
                                    const hours = formatHours(item.clock_in, item.clock_out, item.total_break_minutes);
                                    const hasGpsIn = !!item.gps_clock_in;
                                    const hasGpsOut = !!item.gps_clock_out;
                                    const isSelected = selectedIds.has(item.id);

                                    const sysIn = item.system_clock_in ? new Date(item.system_clock_in) : null;
                                    const sysOut = item.system_clock_out ? new Date(item.system_clock_out) : null;
                                    const subIn = new Date(item.clock_in);
                                    const subOut = item.clock_out ? new Date(item.clock_out) : null;
                                    const inDeltaMin = sysIn ? Math.round((subIn.getTime() - sysIn.getTime()) / 60000) : null;
                                    const outDeltaMin = (sysOut && subOut) ? Math.round((subOut.getTime() - sysOut.getTime()) / 60000) : null;
                                    const hasDiff = (inDeltaMin !== null && inDeltaMin !== 0) || (outDeltaMin !== null && outDeltaMin !== 0);
                                    const fmtTime = (d: Date) => d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
                                    const deltaLabel = (d: number) => d === 0 ? "No change" : d > 0 ? `+${d} min later` : `${d} min earlier`;
                                    const deltaBadge = (d: number) => d === 0
                                        ? "bg-green-50 text-green-700 border-green-200"
                                        : Math.abs(d) <= 5
                                            ? "bg-amber-50 text-amber-700 border-amber-200"
                                            : "bg-red-50 text-red-700 border-red-200";

                                    return (
                                        <>
                                            <tr
                                                key={item.id}
                                                className={`hover:bg-gray-50 transition-colors ${
                                                    isSelected ? "bg-primary/5" : hasDiff ? "bg-amber-50/40" : ""
                                                }`}
                                            >
                                                {activeTab === "Pending_Verification" && (
                                                    <td className="px-dynamic py-4">
                                                        <button onClick={() => toggleSelect(item.id)}>
                                                            {isSelected
                                                                ? <CheckSquare size={16} className="text-primary" />
                                                                : <Square size={16} className="text-gray-300 hover:text-text-secondary" />}
                                                        </button>
                                                    </td>
                                                )}
                                                <td className="px-dynamic py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-9 w-9 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                                                            {initials}
                                                        </div>
                                                        <div>
                                                            <p className="font-semibold text-gray-900 text-sm">{workerName}</p>
                                                            <p className="text-xs text-text-tertiary">{(item.worker as any)?.email || ""}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-dynamic py-4 text-sm text-text-secondary">
                                                    {(item.project as any)?.name || <span className="text-gray-300">—</span>}
                                                </td>
                                                <td className="px-dynamic py-4 text-sm font-medium text-gray-900">
                                                    {date}
                                                </td>
                                                <td className="px-dynamic py-4 text-sm font-mono text-text-secondary">
                                                    {timeIn} – {timeOut}
                                                </td>
                                                <td className="px-dynamic py-4">
                                                    <span className="text-sm font-semibold text-gray-900">{hours}</span>
                                                    {activeTab === "Pending_Verification" && item.auto_approval_at && !item.payout_released && (
                                                        <div className="mt-0.5">
                                                            <AutoApprovalCountdown autoApprovalAt={item.auto_approval_at} />
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-dynamic py-4">
                                                    <div className="flex flex-col gap-1">
                                                        <span className={`flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border w-fit ${
                                                            hasGpsIn ? "bg-green-50 text-green-700 border-green-100" : "bg-yellow-50 text-yellow-700 border-yellow-100"
                                                        }`}>
                                                            <MapPin size={10} className="mr-1" />
                                                            In: {hasGpsIn ? `±${Math.round(item.gps_clock_in!.accuracy)}m` : "No GPS"}
                                                        </span>
                                                        <span className={`flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border w-fit ${
                                                            hasGpsOut ? "bg-green-50 text-green-700 border-green-100" : "bg-yellow-50 text-yellow-700 border-yellow-100"
                                                        }`}>
                                                            <MapPin size={10} className="mr-1" />
                                                            Out: {hasGpsOut ? `±${Math.round(item.gps_clock_out!.accuracy)}m` : "No GPS"}
                                                        </span>
                                                        {item.payout_released && (
                                                            <span className="flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border bg-primary/5 text-primary border-primary/20 w-fit">
                                                                <ShieldCheck size={10} className="mr-1" /> Payout Released
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-dynamic py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        {activeTab === "Pending_Verification" && (
                                                            <>
                                                                <Button variant="outline" size="sm" className="h-8 font-medium text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200" onClick={() => handleAction(item.id, "no_show")} disabled={actionLoading === item.id}>
                                                                    No-Show
                                                                </Button>
                                                                <Button variant="outline" size="sm" className="h-8 font-medium text-xs" onClick={() => handleAction(item.id, "dispute")} disabled={actionLoading === item.id}>
                                                                    Dispute
                                                                </Button>
                                                                <Button size="sm" className="h-8 px-4 font-medium text-xs shadow-sm" onClick={() => handleAction(item.id, "approve")} disabled={actionLoading === item.id}>
                                                                    {actionLoading === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Approve"}
                                                                </Button>
                                                            </>
                                                        )}
                                                        {activeTab === "Disputed" && (
                                                            <>
                                                                <Button variant="outline" size="sm" className="h-8 font-medium text-xs" onClick={() => setChatModalEntryId(item.id)}>
                                                                    <MessageSquare size={13} className="mr-1.5" /> Chat
                                                                </Button>
                                                                <Button size="sm" className="h-8 px-4 font-medium text-xs shadow-sm" onClick={() => handleAction(item.id, "approve")} disabled={actionLoading === item.id}>
                                                                    Resolve &amp; Approve
                                                                </Button>
                                                            </>
                                                        )}
                                                        {activeTab === "Verified" && (
                                                            <div className="flex items-center gap-2">
                                                                <Button variant="outline" size="sm" className="h-8 font-medium text-xs" onClick={() => setChatModalEntryId(item.id)}>
                                                                    <MessageSquare size={13} className="mr-1.5" /> Chat
                                                                </Button>
                                                                <span className="flex items-center text-green-600 text-xs font-medium">
                                                                    <ShieldCheck size={13} className="mr-1" /> Verified
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                            {/* Time Edit Diff Strip */}
                                            {hasDiff && sysIn && (
                                                <tr className="bg-amber-50/60 border-t border-amber-200">
                                                    <td colSpan={activeTab === "Pending_Verification" ? 8 : 7} className="px-dynamic py-3">
                                                        <div className="flex items-center gap-1.5 mb-2">
                                                            <GitCompare size={12} className="text-amber-600" />
                                                            <span className="text-[11px] font-semibold text-amber-700 tracking-wide">Time Edit Detected</span>
                                                            <span className="text-[10px] text-amber-500 ml-1">Worker adjusted times in Draft Mode</span>
                                                        </div>
                                                        <div className="grid grid-cols-3 gap-2 max-w-md">
                                                            <span className="text-[10px] font-semibold text-text-secondary tracking-wide">Field</span>
                                                            <span className="text-[10px] font-semibold text-text-secondary tracking-wide">System (Device)</span>
                                                            <span className="text-[10px] font-semibold text-text-secondary tracking-wide">Submitted</span>
                                                            <span className="text-xs text-text-tertiary font-medium">Clock-In</span>
                                                            <span className="text-xs font-mono text-text-secondary">{fmtTime(sysIn)}</span>
                                                            <span className="text-xs font-mono flex items-center gap-1">
                                                                {fmtTime(subIn)}
                                                                {inDeltaMin !== null && (
                                                                    <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded border font-medium ${deltaBadge(inDeltaMin)}`}>{deltaLabel(inDeltaMin)}</span>
                                                                )}
                                                            </span>
                                                            {sysOut && subOut && (
                                                                <>
                                                                    <span className="text-xs text-text-tertiary font-medium">Clock-Out</span>
                                                                    <span className="text-xs font-mono text-text-secondary">{fmtTime(sysOut)}</span>
                                                                    <span className="text-xs font-mono flex items-center gap-1">
                                                                        {fmtTime(subOut)}
                                                                        {outDeltaMin !== null && (
                                                                            <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded border font-medium ${deltaBadge(outDeltaMin)}`}>{deltaLabel(outDeltaMin)}</span>
                                                                        )}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Chat Modal */}
            <DisputeChatModal
                isOpen={!!chatModalEntryId}
                onClose={() => setChatModalEntryId(null)}
                timeEntryId={chatModalEntryId!}
                currentCompanyId={companyId!}
            />
        </div>
    );
}
