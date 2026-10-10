"use client";

import { useState, useEffect } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    MapPin,
    AlertTriangle,
    ShieldCheck,
    Loader2,
    CheckCircle2,
    Clock,
    CheckSquare,
    Square,
    MessageSquare,
    GitCompare,
    ArrowUpRight,
    Building2,
    Calendar,
    Briefcase,
    FileText,
    Info,
    ExternalLink,
    UserCheck,
    DollarSign,
    Layers
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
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
    payout_amount?: number | null;
    stripe_transfer_id?: string | null;
    notes?: string | null;
    verified_at?: string | null;
    verified_by?: string | null;
    // Original device-recorded times
    system_clock_in: string | null;
    system_clock_out: string | null;
    worker?: { id: string; full_name: string; email: string } | null;
    project?: { name: string; address: string } | null;
    booking?: {
        id: string;
        lender_company_id: string;
        borrower_company_id: string;
        lender_name?: string;
        borrower_name?: string;
    } | null;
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

function formatHours(clockIn: string, clockOut: string | null, breakMin: number) {
    if (!clockOut) return "In Progress";
    const diffMs = new Date(clockOut).getTime() - new Date(clockIn).getTime();
    const totalMin = Math.max(0, Math.round(diffMs / 60000) - (breakMin || 0));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return `${h}h ${m.toString().padStart(2, "0")}m`;
}

function formatDurationMinutes(min: number) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m > 0 ? `${m}m` : ""}`;
}

export default function TimesheetsPage() {
    const { toast } = useToast();
    const { companyId } = useAuth();

    // Tier 1: Macro Switcher (Segmented Control)
    const [perspective, setPerspective] = useState<"borrowed" | "lent">("borrowed");

    // Tier 2: Micro Filter (Status Underline Tab)
    const [activeTab, setActiveTab] = useState<"Pending" | "Disputed" | "Verified">("Pending");

    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [batchLoading, setBatchLoading] = useState(false);
    const [chatModalEntryId, setChatModalEntryId] = useState<string | null>(null);

    // Detail Modal State
    const [detailEntry, setDetailEntry] = useState<TimeEntry | null>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 12;

    const { data, isLoading: loading, mutate } = useSWR(
        `/api/timesheets?perspective=${perspective}&status=${activeTab}`,
        fetcher,
        { revalidateOnFocus: false, dedupingInterval: 30000 }
    );

    const entries: TimeEntry[] = data?.entries || [];
    const counts: Record<string, number> = data?.counts || { Pending: 0, Disputed: 0, Verified: 0 };

    // Reset selection and pagination when perspective or tab changes
    useEffect(() => {
        setSelectedIds(new Set());
        setCurrentPage(1);
    }, [perspective, activeTab]);

    const totalPages = Math.ceil(entries.length / itemsPerPage);
    const currentEntries = entries.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const handleAction = async (entryId: string, action: "approve" | "dispute" | "no_show", e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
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
            if (detailEntry?.id === entryId) {
                setDetailEntry(null);
            }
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

    const toggleSelect = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setSelectedIds(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const toggleSelectAll = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (selectedIds.size === currentEntries.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(currentEntries.map(e => e.id)));
        }
    };

    // Tier 2 Tabs tailored to perspective
    const tabs = perspective === "borrowed"
        ? [
            { key: "Pending" as const, label: "Needs My Approval", count: counts.Pending },
            { key: "Disputed" as const, label: "Disputed", count: counts.Disputed },
            { key: "Verified" as const, label: "Approved / History", count: counts.Verified },
        ]
        : [
            { key: "Pending" as const, label: "Awaiting Host", count: counts.Pending },
            { key: "Disputed" as const, label: "In Dispute", count: counts.Disputed },
            { key: "Verified" as const, label: "Paid / History", count: counts.Verified },
        ];

    return (
        <div className="space-y-6">
            {/* Header + Tier 1 Macro Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1 border-b border-gray-100">
                <div>
                    <h1 className="text-xl font-bold text-gray-900 tracking-tight">Timesheets</h1>
                    <p className="text-xs text-text-secondary mt-0.5">
                        {perspective === "borrowed"
                            ? "Review, approve, and verify hours for workers borrowed from lending partners."
                            : "Track timesheets and payout releases for your workers currently lent to host companies."}
                    </p>
                </div>

                {/* Tier 1: Segmented Control (Pill Capsule) */}
                <div className="inline-flex items-center p-1 bg-gray-100/90 border border-gray-200/70 rounded-full shadow-inner">
                    <button
                        type="button"
                        onClick={() => setPerspective("borrowed")}
                        className={`flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full transition-all duration-150 ${perspective === "borrowed"
                            ? "bg-white text-gray-900 shadow-sm border border-gray-200/50"
                            : "text-text-secondary hover:text-gray-900"
                            }`}
                    >
                        <UserCheck size={14} className={perspective === "borrowed" ? "text-primary" : "text-text-tertiary"} />
                        Borrowed Workers
                    </button>
                    <button
                        type="button"
                        onClick={() => setPerspective("lent")}
                        className={`flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full transition-all duration-150 ${perspective === "lent"
                            ? "bg-white text-gray-900 shadow-sm border border-gray-200/50"
                            : "text-text-secondary hover:text-gray-900"
                            }`}
                    >
                        <Briefcase size={14} className={perspective === "lent" ? "text-primary" : "text-text-tertiary"} />
                        Lent Workers
                    </button>
                </div>
            </div>

            {/* Tier 2: Underline Tab Bar & Actions/Pagination */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200">
                {/* Underline Tabs */}
                <nav className="flex space-x-8 -mb-px" aria-label="Status filter">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`group inline-flex items-center py-3 px-1 border-b-2 text-sm font-medium transition-all ${isActive
                                    ? "border-primary text-primary font-semibold"
                                    : "border-transparent text-text-secondary hover:text-gray-900 hover:border-gray-300"
                                    }`}
                            >
                                <span>{tab.label}</span>
                                {tab.count > 0 && (
                                    <span
                                        className={`ml-2.5 px-2 py-0.5 text-xs rounded-full font-medium transition-colors ${isActive
                                            ? "bg-primary/10 text-primary"
                                            : "bg-gray-100 text-text-secondary group-hover:bg-gray-200 group-hover:text-gray-900"
                                            }`}
                                    >
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                <div className="flex items-center gap-3 pb-2 sm:pb-0">
                    {/* Batch approve button (Only for Borrowed Workers in Pending state) */}
                    {perspective === "borrowed" && activeTab === "Pending" && selectedIds.size > 0 && (
                        <Button
                            className="shadow-sm h-8 px-4 text-xs font-medium"
                            onClick={handleBatchApprove}
                            disabled={batchLoading}
                        >
                            {batchLoading ? (
                                <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Approving...</>
                            ) : (
                                <><CheckSquare size={14} className="mr-1.5" /> Approve Selected ({selectedIds.size})</>
                            )}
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
                                {perspective === "borrowed" && activeTab === "Pending" && entries.length > 0 && (
                                    <th className="px-dynamic py-3 w-10">
                                        <button onClick={toggleSelectAll} className="flex items-center">
                                            {selectedIds.size === currentEntries.length && currentEntries.length > 0 ? (
                                                <CheckSquare size={16} className="text-primary" />
                                            ) : (
                                                <Square size={16} className="text-gray-300" />
                                            )}
                                        </button>
                                    </th>
                                )}
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Worker</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                    {perspective === "borrowed" ? "Project / Site" : "Host Company & Project"}
                                </th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Date</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Hours</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Status</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-table-border">
                            {loading ? (
                                Array.from({ length: 4 }).map((_, i) => (
                                    <tr key={i}>
                                        <td colSpan={perspective === "borrowed" && activeTab === "Pending" ? 7 : 6} className="px-dynamic py-4">
                                            <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                                        </td>
                                    </tr>
                                ))
                            ) : entries.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-dynamic py-16 text-center">
                                        <CheckCircle2 className="mx-auto h-10 w-10 text-gray-200 mb-3" />
                                        <p className="text-text-secondary font-medium mb-1">
                                            {perspective === "borrowed"
                                                ? activeTab === "Pending"
                                                    ? "No timesheets awaiting your approval"
                                                    : activeTab === "Disputed"
                                                        ? "No disputed timesheets"
                                                        : "No verified timesheets yet"
                                                : activeTab === "Pending"
                                                    ? "No timesheets awaiting host approval"
                                                    : activeTab === "Disputed"
                                                        ? "No timesheets in dispute"
                                                        : "No verified timesheet records yet"}
                                        </p>
                                        <p className="text-text-tertiary text-xs max-w-sm mx-auto">
                                            {perspective === "borrowed"
                                                ? activeTab === "Pending"
                                                    ? "Timesheets submitted by borrowed workers will appear here for you to verify or dispute."
                                                    : activeTab === "Disputed"
                                                        ? "Flagged timesheets appear here for resolution."
                                                        : "Approved timesheets are recorded here."
                                                : activeTab === "Pending"
                                                    ? "Your workers' shifts currently awaiting verification from host company supervisors."
                                                    : activeTab === "Disputed"
                                                        ? "Timesheets flagged by the host employer for discussion."
                                                        : "Approved shifts with released payouts are archived here."}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                currentEntries.map((item) => {
                                    const workerName = item.worker?.full_name || "Unknown Worker";
                                    const initials = workerName.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);
                                    const date = new Date(item.clock_in).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                                    const hours = formatHours(item.clock_in, item.clock_out, item.total_break_minutes);
                                    const isSelected = selectedIds.has(item.id);

                                    // Device vs Submitted time detection
                                    const sysIn = item.system_clock_in ? new Date(item.system_clock_in) : null;
                                    const sysOut = item.system_clock_out ? new Date(item.system_clock_out) : null;
                                    const subIn = new Date(item.clock_in);
                                    const subOut = item.clock_out ? new Date(item.clock_out) : null;
                                    const inDeltaMin = sysIn ? Math.round((subIn.getTime() - sysIn.getTime()) / 60000) : null;
                                    const outDeltaMin = (sysOut && subOut) ? Math.round((subOut.getTime() - sysOut.getTime()) / 60000) : null;
                                    const hasDiff = (inDeltaMin !== null && inDeltaMin !== 0) || (outDeltaMin !== null && outDeltaMin !== 0);

                                    return (
                                        <tr
                                            key={item.id}
                                            onClick={() => setDetailEntry(item)}
                                            className={`cursor-pointer hover:bg-gray-50/80 transition-colors ${
                                                isSelected ? "bg-primary/5" : hasDiff ? "bg-amber-50/20" : ""
                                            }`}
                                        >
                                            {perspective === "borrowed" && activeTab === "Pending" && (
                                                <td className="px-dynamic py-3.5" onClick={(e) => e.stopPropagation()}>
                                                    <button onClick={(e) => toggleSelect(item.id, e)}>
                                                        {isSelected ? (
                                                            <CheckSquare size={16} className="text-primary" />
                                                        ) : (
                                                            <Square size={16} className="text-gray-300 hover:text-text-secondary" />
                                                        )}
                                                    </button>
                                                </td>
                                            )}
                                            {/* Worker Column */}
                                            <td className="px-dynamic py-3.5">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-8 w-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                                                        {initials}
                                                    </div>
                                                    <div>
                                                        <p className="font-semibold text-gray-900 text-sm">{workerName}</p>
                                                        <p className="text-xs text-text-tertiary">{item.worker?.email || ""}</p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Project / Host Column */}
                                            <td className="px-dynamic py-3.5 text-sm text-text-secondary">
                                                {perspective === "borrowed" ? (
                                                    <div>
                                                        <p className="font-medium text-gray-900">{item.project?.name || "Standard Assignment"}</p>
                                                        {item.booking?.lender_name && (
                                                            <p className="text-xs text-text-tertiary">From: {item.booking.lender_name}</p>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div>
                                                        <p className="font-medium text-gray-900">{item.booking?.borrower_name || "Host Company"}</p>
                                                        <p className="text-xs text-text-tertiary">{item.project?.name || "Direct Shift"}</p>
                                                    </div>
                                                )}
                                            </td>

                                            {/* Date Column */}
                                            <td className="px-dynamic py-3.5 text-sm font-medium text-gray-900 whitespace-nowrap">
                                                {date}
                                            </td>

                                            {/* Hours Column */}
                                            <td className="px-dynamic py-3.5">
                                                <span className="text-sm font-semibold text-gray-900">{hours}</span>
                                                {activeTab === "Pending" && item.auto_approval_at && !item.payout_released && (
                                                    <div className="mt-0.5">
                                                        <AutoApprovalCountdown autoApprovalAt={item.auto_approval_at} />
                                                    </div>
                                                )}
                                            </td>

                                            {/* Status Badge */}
                                            <td className="px-dynamic py-3.5">
                                                <div className="flex flex-col gap-1">
                                                    {item.status === "Verified" ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200 w-fit">
                                                            <ShieldCheck size={11} className="mr-1" />
                                                            {item.payout_released ? "Paid & Verified" : "Verified"}
                                                        </span>
                                                    ) : item.status === "Disputed" ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200 w-fit">
                                                            <AlertTriangle size={11} className="mr-1" /> Disputed
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 w-fit">
                                                            <Clock size={11} className="mr-1" /> {perspective === "borrowed" ? "Needs Review" : "Awaiting Host"}
                                                        </span>
                                                    )}
                                                    {hasDiff && (
                                                        <span className="inline-flex items-center text-[10px] text-amber-600 font-medium">
                                                            <GitCompare size={10} className="mr-1" /> Time edited
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Actions Column */}
                                            <td className="px-dynamic py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-end gap-2">
                                                    {perspective === "borrowed" ? (
                                                        <>
                                                            {activeTab === "Pending" && (
                                                                <>
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="h-7 px-2.5 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                                                        onClick={(e) => handleAction(item.id, "no_show", e)}
                                                                        disabled={actionLoading === item.id}
                                                                    >
                                                                        No-Show
                                                                    </Button>
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="h-7 px-2.5 text-xs"
                                                                        onClick={(e) => handleAction(item.id, "dispute", e)}
                                                                        disabled={actionLoading === item.id}
                                                                    >
                                                                        Dispute
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-7 px-3.5 text-xs shadow-sm font-medium"
                                                                        onClick={(e) => handleAction(item.id, "approve", e)}
                                                                        disabled={actionLoading === item.id}
                                                                    >
                                                                        {actionLoading === item.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Approve"}
                                                                    </Button>
                                                                </>
                                                            )}
                                                            {activeTab === "Disputed" && (
                                                                <>
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="h-7 px-2.5 text-xs"
                                                                        onClick={() => setChatModalEntryId(item.id)}
                                                                    >
                                                                        <MessageSquare size={12} className="mr-1.5" /> Chat
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-7 px-3 text-xs shadow-sm font-medium"
                                                                        onClick={(e) => handleAction(item.id, "approve", e)}
                                                                        disabled={actionLoading === item.id}
                                                                    >
                                                                        Resolve &amp; Approve
                                                                    </Button>
                                                                </>
                                                            )}
                                                            {activeTab === "Verified" && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="h-7 px-2.5 text-xs text-text-secondary hover:text-gray-900"
                                                                    onClick={() => setDetailEntry(item)}
                                                                >
                                                                    View Details
                                                                </Button>
                                                            )}
                                                        </>
                                                    ) : (
                                                        /* Lent Workers Perspective Actions */
                                                        <>
                                                            {activeTab === "Disputed" && (
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-7 px-2.5 text-xs"
                                                                    onClick={() => setChatModalEntryId(item.id)}
                                                                >
                                                                    <MessageSquare size={12} className="mr-1.5" /> Dispute Chat
                                                                </Button>
                                                            )}
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-7 px-2.5 text-xs"
                                                                onClick={() => setDetailEntry(item)}
                                                            >
                                                                View Details
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Timesheet Details Modal */}
            <Dialog open={!!detailEntry} onOpenChange={(open) => !open && setDetailEntry(null)}>
                <DialogContent className="max-w-xl p-0 overflow-hidden">
                    {detailEntry && (
                        <div>
                            {/* Modal Header */}
                            <div className="px-6 pt-6 pb-4 border-b border-gray-100 bg-gray-50/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="h-8 w-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-xs">
                                            {(detailEntry.worker?.full_name || "W").slice(0, 2).toUpperCase()}
                                        </div>
                                        <div>
                                            <DialogTitle className="text-base font-bold text-gray-900">
                                                {detailEntry.worker?.full_name || "Worker"}
                                            </DialogTitle>
                                            <DialogDescription className="text-xs text-text-tertiary">
                                                {detailEntry.worker?.email}
                                            </DialogDescription>
                                        </div>
                                    </div>

                                    {/* Status Badge */}
                                    {detailEntry.status === "Verified" ? (
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                                            <ShieldCheck size={12} className="mr-1.5" />
                                            {detailEntry.payout_released ? "Verified & Paid" : "Verified"}
                                        </span>
                                    ) : detailEntry.status === "Disputed" ? (
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                                            <AlertTriangle size={12} className="mr-1.5" /> Disputed
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                            <Clock size={12} className="mr-1.5" /> Pending Verification
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Modal Body */}
                            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
                                {/* Assignment Meta */}
                                <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                                    <div>
                                        <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">Perspective</p>
                                        <p className="text-sm font-semibold text-gray-900 mt-0.5">
                                            {perspective === "borrowed" ? "Borrowed Worker" : "Lent Worker"}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">Date</p>
                                        <p className="text-sm font-semibold text-gray-900 mt-0.5">
                                            {new Date(detailEntry.clock_in).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">Project / Jobsite</p>
                                        <p className="text-sm font-medium text-gray-900 mt-0.5">
                                            {detailEntry.project?.name || "General Work Order"}
                                        </p>
                                        {detailEntry.project?.address && (
                                            <p className="text-xs text-text-tertiary mt-0.5 truncate">{detailEntry.project.address}</p>
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">Partner Company</p>
                                        <p className="text-sm font-medium text-gray-900 mt-0.5">
                                            {perspective === "borrowed"
                                                ? detailEntry.booking?.lender_name || "Lending Contractor"
                                                : detailEntry.booking?.borrower_name || "Host Jobsite"}
                                        </p>
                                    </div>
                                </div>

                                {/* Hours Breakdown */}
                                <div className="border border-gray-200 rounded-xl p-4">
                                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                        <Clock size={13} className="text-primary" /> Shift Time &amp; Hours
                                    </h4>
                                    <div className="grid grid-cols-3 gap-3 text-center">
                                        <div className="p-2.5 bg-gray-50 rounded-lg">
                                            <p className="text-[11px] text-text-tertiary">Clock In</p>
                                            <p className="text-sm font-semibold text-gray-900 font-mono mt-0.5">
                                                {new Date(detailEntry.clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                            </p>
                                        </div>
                                        <div className="p-2.5 bg-gray-50 rounded-lg">
                                            <p className="text-[11px] text-text-tertiary">Clock Out</p>
                                            <p className="text-sm font-semibold text-gray-900 font-mono mt-0.5">
                                                {detailEntry.clock_out ? new Date(detailEntry.clock_out).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "In Progress"}
                                            </p>
                                        </div>
                                        <div className="p-2.5 bg-primary/5 rounded-lg border border-primary/20">
                                            <p className="text-[11px] text-primary font-medium">Billable Hours</p>
                                            <p className="text-sm font-bold text-primary font-mono mt-0.5">
                                                {formatHours(detailEntry.clock_in, detailEntry.clock_out, detailEntry.total_break_minutes)}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-text-secondary mt-3 pt-3 border-t border-gray-100">
                                        <span>Unpaid Breaks Deducted:</span>
                                        <span className="font-semibold text-gray-900">{formatDurationMinutes(detailEntry.total_break_minutes || 0)}</span>
                                    </div>
                                </div>

                                {/* System vs Submitted Time Diff (Story 5.8) */}
                                {(detailEntry.system_clock_in || detailEntry.system_clock_out) && (
                                    <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-4">
                                        <div className="flex items-center gap-1.5 mb-2">
                                            <GitCompare size={14} className="text-amber-700" />
                                            <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wider">Device Punch Comparison</h4>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 text-xs">
                                            <span className="font-semibold text-amber-900/70">Punch</span>
                                            <span className="font-semibold text-amber-900/70">Raw Device Time</span>
                                            <span className="font-semibold text-amber-900/70">Submitted Time</span>

                                            <span className="text-text-secondary">Clock In</span>
                                            <span className="font-mono text-gray-700">
                                                {detailEntry.system_clock_in ? new Date(detailEntry.system_clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "—"}
                                            </span>
                                            <span className="font-mono text-gray-900 font-medium">
                                                {new Date(detailEntry.clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                            </span>

                                            {detailEntry.system_clock_out && detailEntry.clock_out && (
                                                <>
                                                    <span className="text-text-secondary">Clock Out</span>
                                                    <span className="font-mono text-gray-700">
                                                        {new Date(detailEntry.system_clock_out).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                                    </span>
                                                    <span className="font-mono text-gray-900 font-medium">
                                                        {new Date(detailEntry.clock_out).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* GPS Verification */}
                                <div className="border border-gray-200 rounded-xl p-4">
                                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                        <MapPin size={13} className="text-primary" /> Geofence Verification
                                    </h4>
                                    <div className="grid grid-cols-2 gap-3 text-xs">
                                        <div className="p-3 bg-gray-50 rounded-lg">
                                            <p className="font-semibold text-gray-900 mb-1">Clock-In GPS</p>
                                            {detailEntry.gps_clock_in ? (
                                                <div>
                                                    <p className="text-green-700 font-medium flex items-center">
                                                        <ShieldCheck size={12} className="mr-1" /> Captured (±{Math.round(detailEntry.gps_clock_in.accuracy)}m)
                                                    </p>
                                                    <p className="font-mono text-[11px] text-text-tertiary mt-0.5">
                                                        {detailEntry.gps_clock_in.lat.toFixed(5)}, {detailEntry.gps_clock_in.lng.toFixed(5)}
                                                    </p>
                                                </div>
                                            ) : (
                                                <p className="text-amber-600 font-medium">No GPS coordinates recorded</p>
                                            )}
                                        </div>
                                        <div className="p-3 bg-gray-50 rounded-lg">
                                            <p className="font-semibold text-gray-900 mb-1">Clock-Out GPS</p>
                                            {detailEntry.gps_clock_out ? (
                                                <div>
                                                    <p className="text-green-700 font-medium flex items-center">
                                                        <ShieldCheck size={12} className="mr-1" /> Captured (±{Math.round(detailEntry.gps_clock_out.accuracy)}m)
                                                    </p>
                                                    <p className="font-mono text-[11px] text-text-tertiary mt-0.5">
                                                        {detailEntry.gps_clock_out.lat.toFixed(5)}, {detailEntry.gps_clock_out.lng.toFixed(5)}
                                                    </p>
                                                </div>
                                            ) : (
                                                <p className="text-amber-600 font-medium">No GPS coordinates recorded</p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Financial & Settlement Info */}
                                {detailEntry.payout_released && (
                                    <div className="border border-green-200 bg-green-50/50 rounded-xl p-4 text-xs">
                                        <div className="flex items-center gap-1.5 mb-1 text-green-800 font-bold">
                                            <ShieldCheck size={14} /> Settlement &amp; Escrow Release
                                        </div>
                                        <p className="text-green-700">
                                            Funds have been released from escrow to the lending company.
                                        </p>
                                        {detailEntry.stripe_transfer_id && (
                                            <p className="font-mono text-[11px] text-green-800 mt-1">
                                                Transfer Ref: {detailEntry.stripe_transfer_id}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer / Actions */}
                            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setDetailEntry(null)}
                                >
                                    Close
                                </Button>

                                <div className="flex items-center gap-2">
                                    {detailEntry.status === "Disputed" && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setChatModalEntryId(detailEntry.id);
                                            }}
                                        >
                                            <MessageSquare size={13} className="mr-1.5" /> Open Dispute Chat
                                        </Button>
                                    )}

                                    {perspective === "borrowed" && detailEntry.status === "Pending" && (
                                        <>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                                onClick={(e) => handleAction(detailEntry.id, "no_show", e)}
                                                disabled={actionLoading === detailEntry.id}
                                            >
                                                Mark No-Show
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={(e) => handleAction(detailEntry.id, "dispute", e)}
                                                disabled={actionLoading === detailEntry.id}
                                            >
                                                Dispute
                                            </Button>
                                            <Button
                                                size="sm"
                                                onClick={(e) => handleAction(detailEntry.id, "approve", e)}
                                                disabled={actionLoading === detailEntry.id}
                                            >
                                                {actionLoading === detailEntry.id ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
                                                Approve Timesheet
                                            </Button>
                                        </>
                                    )}

                                    {perspective === "borrowed" && detailEntry.status === "Disputed" && (
                                        <Button
                                            size="sm"
                                            onClick={(e) => handleAction(detailEntry.id, "approve", e)}
                                            disabled={actionLoading === detailEntry.id}
                                        >
                                            Resolve &amp; Approve
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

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
