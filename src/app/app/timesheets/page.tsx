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
    Layers,
    Pencil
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
import { calcScheduledBreakBreakdown, calcNonBillableBreakMinutes, type BreakPolicyConfig } from "@/lib/utils/break-policy";

interface TimeEntry {
    id: string;
    user_id: string;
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
    break_start?: string | null;
    break_end?: string | null;
    edit_audit_log?: any[] | null;
    project_photo_url?: string | null;
    clock_out_photo_url?: string | null;
    created_at?: string;
    worker?: { id: string; full_name: string; email: string } | null;
    project?: { name: string; address: string; lat?: number | null; lng?: number | null; city?: string | null; state?: string | null; zip?: string | null } | null;
    booking?: {
        id: string;
        lender_company_id: string;
        borrower_company_id: string;
        shift_start_time?: string | null;
        shift_end_time?: string | null;
        lender_name?: string;
        borrower_name?: string;
        lender_break_policy?: BreakPolicyConfig | null;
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

function getScheduledHoursNum(start?: string | null, end?: string | null): number {
    if (!start || !end) return 8;
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    if (isNaN(sh) || isNaN(eh)) return 8;
    let totalMin = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
    if (totalMin < 0) totalMin += 24 * 60;
    return totalMin > 0 ? totalMin / 60 : 8;
}

function formatHours(
    clockIn: string,
    clockOut: string | null,
    breakMin: number,
    options?: { start?: string | null; end?: string | null; notes?: string | null; policy?: BreakPolicyConfig | null }
) {
    if (!clockOut) return "In Progress";
    const diffMs = new Date(clockOut).getTime() - new Date(clockIn).getTime();
    const nonBillableMin = calcNonBillableBreakMinutes({
        totalBreakMinutes: breakMin || 0,
        scheduledHours: getScheduledHoursNum(options?.start, options?.end),
        policy: options?.policy,
        notes: options?.notes,
    });
    const totalMin = Math.max(0, Math.round(diffMs / 60000) - nonBillableMin);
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

function formatTimeTo12h(timeStr?: string | null): string {
    if (!timeStr) return "– : –";
    try {
        const d = new Date(timeStr);
        if (isNaN(d.getTime())) {
            // Check if it's already "HH:mm" or "HH:mm:ss"
            const parts = timeStr.split(":");
            if (parts.length >= 2) {
                const hour = parseInt(parts[0], 10);
                const min = parts[1];
                const ampm = hour >= 12 ? "PM" : "AM";
                const h12 = hour % 12 || 12;
                return `${h12.toString().padStart(2, "0")}:${min} ${ampm}`;
            }
            return timeStr;
        }
        return d.toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        });
    } catch {
        return "– : –";
    }
}

function formatScheduledTimeStr(t?: string | null): string {
    if (!t) return "– : –";
    try {
        if (t.includes("AM") || t.includes("PM")) return t;
        const [h, m] = t.split(":");
        const hour = parseInt(h, 10);
        const ampm = hour >= 12 ? "PM" : "AM";
        const h12 = hour % 12 || 12;
        return `${h12}:${m} ${ampm}`;
    } catch {
        return t;
    }
}

function calcScheduledHoursBreakdown(
    start?: string | null,
    end?: string | null,
    policy?: BreakPolicyConfig | null
): {
    billable: string;
    nonBillable: string;
} {
    if (!start || !end) return { billable: "–", nonBillable: "0h 00m" };
    try {
        const [sh, sm] = start.split(":").map(Number);
        const [eh, em] = end.split(":").map(Number);
        let startMin = sh * 60 + sm;
        let endMin = eh * 60 + em;
        if (endMin < startMin) {
            endMin += 24 * 60; // Crosses midnight
        }
        const totalElapsedMin = endMin - startMin;
        const { scheduledNonBillableMins } = calcScheduledBreakBreakdown(totalElapsedMin / 60, policy);
        const unpaidBreakMin = scheduledNonBillableMins;
        const billableMin = Math.max(0, totalElapsedMin - unpaidBreakMin);

        const billableH = Math.floor(billableMin / 60);
        const billableM = billableMin % 60;
        const nonBillableH = Math.floor(unpaidBreakMin / 60);
        const nonBillableM = unpaidBreakMin % 60;

        return {
            billable: `${billableH}h ${billableM.toString().padStart(2, "0")}m`,
            nonBillable: `${nonBillableH}h ${nonBillableM.toString().padStart(2, "0")}m`,
        };
    } catch {
        return { billable: "–", nonBillable: "0h 00m" };
    }
}

function calcActualHoursBreakdown(
    clockIn: string,
    clockOut: string | null,
    totalBreakMin: number,
    options?: { start?: string | null; end?: string | null; notes?: string | null; policy?: BreakPolicyConfig | null }
): {
    actualBillable: string;
    actualNonBillable: string;
    nonBillableMin: number;
} {
    const nonBillableMin = calcNonBillableBreakMinutes({
        totalBreakMinutes: totalBreakMin || 0,
        scheduledHours: getScheduledHoursNum(options?.start, options?.end),
        policy: options?.policy,
        notes: options?.notes,
    });
    if (!clockOut) {
        return {
            actualBillable: "In Progress",
            actualNonBillable: formatDurationMinutes(nonBillableMin) || "0h 00m",
            nonBillableMin,
        };
    }
    const diffMs = new Date(clockOut).getTime() - new Date(clockIn).getTime();
    const elapsedMin = Math.max(0, Math.round(diffMs / 60000));
    const billableMin = Math.max(0, elapsedMin - nonBillableMin);

    const bH = Math.floor(billableMin / 60);
    const bM = billableMin % 60;
    const nbH = Math.floor(nonBillableMin / 60);
    const nbM = nonBillableMin % 60;

    return {
        actualBillable: `${bH}h ${bM.toString().padStart(2, "0")}m`,
        actualNonBillable: `${nbH}h ${nbM.toString().padStart(2, "0")}m`,
        nonBillableMin,
    };
}

function calcScheduledDuration(start?: string | null, end?: string | null): string {
    if (!start || !end) return "–";
    try {
        const [sh, sm] = start.split(":").map(Number);
        const [eh, em] = end.split(":").map(Number);
        let startMin = sh * 60 + sm;
        let endMin = eh * 60 + em;
        if (endMin < startMin) {
            endMin += 24 * 60; // Crosses midnight
        }
        const diffMin = endMin - startMin;
        const h = Math.floor(diffMin / 60);
        const m = diffMin % 60;
        return `${h}h ${m > 0 ? `${m}m` : "00m"}`;
    } catch {
        return "–";
    }
}

function parseBreaksFromNotes(notes?: string | null, fallbackStart?: string | null, fallbackEnd?: string | null) {
    let breakStart = fallbackStart || null;
    let breakEnd = fallbackEnd || null;

    if (notes) {
        const match = notes.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
        if (match && match[1]) {
            try {
                const list = JSON.parse(match[1]);
                if (list && list[0]) {
                    if (list[0].start) breakStart = list[0].start;
                    if (list[0].end) breakEnd = list[0].end;
                }
            } catch {
                // Ignore parse errors
            }
        }
    }

    return { breakStart, breakEnd };
}

function calculateHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radius of Earth in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
}

export default function TimesheetsPage() {
    const { toast } = useToast();
    const { companyId, user, isWorker, isSupervisor, isAdmin, isSuperAdmin, isManager } = useAuth();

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

    // Supervisor Edit Time Modal State
    const [editModal, setEditModal] = useState<{
        open: boolean;
        field: "clock_in" | "clock_out" | "break_start" | "break_end";
        label: string;
        currentISO: string | null;
    } | null>(null);
    const [editTimeInput, setEditTimeInput] = useState("");
    const [editReasonInput, setEditReasonInput] = useState("");
    const [editSaving, setEditSaving] = useState(false);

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
            let result: any = null;
            try {
                result = await res.json();
            } catch (_) {
                // Non-JSON response
            }
            if (!res.ok) {
                throw new Error(result?.error || `Request failed with status ${res.status}`);
            }
            toast({
                title: action === "approve" ? "✅ Approved" : action === "no_show" ? "🚫 Marked as No-Show" : "⚠️ Disputed",
                description: action === "approve"
                    ? result?.payout_status === "released"
                        ? `Timesheet verified & $${((result?.payout_amount_cents || 0) / 100).toFixed(2)} payout released!`
                        : "Timesheet verified! (Payout pending — lender may need Stripe setup)"
                    : action === "no_show"
                        ? "Worker marked as no-show. 40-hour guarantee will be reduced accordingly."
                        : "Timesheet marked as disputed.",
            });
            if (detailEntry?.id === entryId) {
                setDetailEntry(null);
            }
            await mutate();
            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event("timesheetsUpdated"));
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setActionLoading(null);
        }
    };

    const openEditModal = (
        field: "clock_in" | "clock_out" | "break_start" | "break_end",
        label: string,
        currentISO: string | null
    ) => {
        let defaultTime = "08:00";
        if (currentISO) {
            try {
                const d = new Date(currentISO);
                if (!isNaN(d.getTime())) {
                    const h = d.getHours().toString().padStart(2, "0");
                    const m = d.getMinutes().toString().padStart(2, "0");
                    defaultTime = `${h}:${m}`;
                }
            } catch {
                // Keep default
            }
        }
        setEditTimeInput(defaultTime);
        setEditReasonInput("");
        setEditModal({ open: true, field, label, currentISO });
    };

    const handleSaveEdit = async () => {
        if (!editModal || !detailEntry) return;
        if (!editTimeInput) {
            toast({ title: "Time Required", description: "Please enter a valid time (HH:MM).", variant: "destructive" });
            return;
        }

        setEditSaving(true);
        try {
            const res = await fetch("/api/timesheets", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    time_entry_id: detailEntry.id,
                    action: "edit",
                    field: editModal.field,
                    new_time: editTimeInput,
                    reason: editReasonInput || "Supervisor manual edit",
                }),
            });

            const result = await res.json();
            if (!res.ok) {
                throw new Error(result?.error || `Failed to update time`);
            }

            toast({
                title: "Time Updated",
                description: `Successfully updated ${editModal.label}.`,
            });

            // Update local detail entry
            setDetailEntry((prev) => prev ? { ...prev, ...result } : null);
            setEditModal(null);
            await mutate();
        } catch (err: any) {
            toast({ title: "Error Updating Time", description: err.message, variant: "destructive" });
        } finally {
            setEditSaving(false);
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
        if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("timesheetsUpdated"));
        }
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
        const selectableEntries = currentEntries.filter(entry => entry.user_id !== user?.id && entry.worker?.id !== user?.id);
        if (selectedIds.size === selectableEntries.length && selectableEntries.length > 0) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(selectableEntries.map(e => e.id)));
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
                                    {perspective === "borrowed" ? "Lending Company" : "Borrowing Company"}
                                </th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Date</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Hours</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">Status</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider">SLA Timer</th>
                                <th className="px-dynamic py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-table-border">
                            {loading ? (
                                Array.from({ length: 4 }).map((_, i) => (
                                    <tr key={i}>
                                        <td colSpan={perspective === "borrowed" && activeTab === "Pending" ? 8 : 7} className="px-dynamic py-4">
                                            <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                                        </td>
                                    </tr>
                                ))
                            ) : entries.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-dynamic py-16 text-center">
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
                                    const hours = formatHours(item.clock_in, item.clock_out, item.total_break_minutes, {
                                        start: item.booking?.shift_start_time,
                                        end: item.booking?.shift_end_time,
                                        notes: item.notes,
                                        policy: item.booking?.lender_break_policy,
                                    });
                                    const isSelected = selectedIds.has(item.id);

                                    // Device vs Submitted time detection (real edits > 2 min delta)
                                    const sysIn = item.system_clock_in ? new Date(item.system_clock_in) : null;
                                    const sysOut = item.system_clock_out ? new Date(item.system_clock_out) : null;
                                    const subIn = new Date(item.clock_in);
                                    const subOut = item.clock_out ? new Date(item.clock_out) : null;
                                    const inDeltaMin = sysIn ? Math.round((subIn.getTime() - sysIn.getTime()) / 60000) : null;
                                    const outDeltaMin = (sysOut && subOut) ? Math.round((subOut.getTime() - sysOut.getTime()) / 60000) : null;
                                    const hasRealDiff = (inDeltaMin !== null && Math.abs(inDeltaMin) >= 2) || (outDeltaMin !== null && Math.abs(outDeltaMin) >= 2);

                                    const isOwnTimesheet = (item.user_id && item.user_id === user?.id) || (item.worker?.id && item.worker.id === user?.id);

                                    return (
                                        <tr
                                            key={item.id}
                                            onClick={() => setDetailEntry(item)}
                                            className={`cursor-pointer hover:bg-gray-50/80 transition-colors ${
                                                isSelected ? "bg-primary/5" : hasRealDiff ? "bg-amber-50/20" : ""
                                            }`}
                                        >
                                            {perspective === "borrowed" && activeTab === "Pending" && (
                                                <td className="px-dynamic py-3.5" onClick={(e) => e.stopPropagation()}>
                                                    {!isOwnTimesheet ? (
                                                        <button onClick={(e) => toggleSelect(item.id, e)}>
                                                            {isSelected ? (
                                                                <CheckSquare size={16} className="text-primary" />
                                                            ) : (
                                                                <Square size={16} className="text-gray-300 hover:text-text-secondary" />
                                                            )}
                                                        </button>
                                                    ) : (
                                                        <span className="text-xs text-gray-300 font-mono select-none" title="You cannot select your own timesheet">—</span>
                                                    )}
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

                                            {/* Lending or Borrowing Company Column */}
                                            <td className="px-dynamic py-3.5 text-sm text-text-secondary">
                                                {perspective === "borrowed" ? (
                                                    <div>
                                                        <p className="font-medium text-gray-900">{item.booking?.lender_name || "Lending Company"}</p>
                                                        {item.project?.name && (
                                                            <p className="text-xs text-text-tertiary">Site: {item.project.name}</p>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div>
                                                        <p className="font-medium text-gray-900">{item.booking?.borrower_name || "Borrowing Company"}</p>
                                                        {item.project?.name && (
                                                            <p className="text-xs text-text-tertiary">Site: {item.project.name}</p>
                                                        )}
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
                                                    {hasRealDiff && (
                                                        <span className="inline-flex items-center text-[10px] text-amber-600 font-medium">
                                                            <GitCompare size={10} className="mr-1" /> Time edited
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* SLA Timer Column */}
                                            <td className="px-dynamic py-3.5 whitespace-nowrap">
                                                {activeTab === "Pending" && item.auto_approval_at && !item.payout_released ? (
                                                    <AutoApprovalCountdown autoApprovalAt={item.auto_approval_at} />
                                                ) : (
                                                    <span className="text-xs text-text-tertiary">—</span>
                                                )}
                                            </td>

                                            {/* Actions Column: Single Clean "VIEW & APPROVE" or "VIEW DETAILS" button */}
                                            <td className="px-dynamic py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-end">
                                                    {isOwnTimesheet ? (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-8 px-3 text-xs text-text-secondary"
                                                            onClick={() => setDetailEntry(item)}
                                                        >
                                                            View Shift
                                                        </Button>
                                                    ) : perspective === "borrowed" && activeTab === "Pending" ? (
                                                        <Button
                                                            size="sm"
                                                            className="h-8 px-3.5 text-xs font-semibold shadow-sm bg-primary hover:bg-primary/90 text-white"
                                                            onClick={() => setDetailEntry(item)}
                                                        >
                                                            VIEW &amp; APPROVE
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-8 px-3 text-xs"
                                                            onClick={() => setDetailEntry(item)}
                                                        >
                                                            View Details
                                                        </Button>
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
                <DialogContent className="max-w-2xl max-h-[90vh] p-0 flex flex-col overflow-hidden">
                    {detailEntry && (
                        <div className="flex flex-col h-full max-h-[90vh] overflow-hidden">
                            {/* Modal Header */}
                            <div className="px-6 pt-5 pb-4 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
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
                            <div className="p-6 space-y-5 flex-1 overflow-y-auto min-h-0">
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

                                {/* SHIFT DETAILS Section */}
                                {(() => {
                                    const { breakStart, breakEnd } = parseBreaksFromNotes(
                                        detailEntry.notes,
                                        detailEntry.break_start,
                                        detailEntry.break_end
                                    );

                                    const auditLogs: any[] = Array.isArray(detailEntry.edit_audit_log)
                                        ? detailEntry.edit_audit_log
                                        : [];

                                    // Helper to find who edited and the edited time
                                    const getEditInfo = (
                                        field: "clock_in" | "clock_out" | "break_start" | "break_end",
                                        systemVal: string | null,
                                        finalVal: string | null
                                    ) => {
                                        const record = [...auditLogs].reverse().find((l) => l.field === field);
                                        if (record) {
                                            const role = record.edited_by_role === "supervisor" ? "Supervisor" : "Worker";
                                            return {
                                                hasEdit: true,
                                                time: formatTimeTo12h(record.new_value || finalVal),
                                                tag: `(${role})`,
                                                iso: record.new_value || finalVal,
                                            };
                                        }

                                        // If a system punch exists and differs from final submitted time (worker adjusted on mobile before submission)
                                        if (systemVal && finalVal) {
                                            const sMs = new Date(systemVal).getTime();
                                            const fMs = new Date(finalVal).getTime();
                                            if (!isNaN(sMs) && !isNaN(fMs) && Math.abs(fMs - sMs) >= 60000) {
                                                return {
                                                    hasEdit: true,
                                                    time: formatTimeTo12h(finalVal),
                                                    tag: "(Worker)",
                                                    iso: finalVal,
                                                };
                                            }
                                        }

                                        return { hasEdit: false, time: null, tag: null, iso: finalVal };
                                    };

                                    const inEdit = getEditInfo("clock_in", detailEntry.system_clock_in, detailEntry.clock_in);
                                    const outEdit = getEditInfo("clock_out", detailEntry.system_clock_out, detailEntry.clock_out);
                                    const bStartEdit = getEditInfo("break_start", null, breakStart);
                                    const bEndEdit = getEditInfo("break_end", null, breakEnd);

                                    const scheduledStart = formatScheduledTimeStr(detailEntry.booking?.shift_start_time);
                                    const scheduledEnd = formatScheduledTimeStr(detailEntry.booking?.shift_end_time);
                                    const {
                                        billable: scheduledBillableHours,
                                        nonBillable: scheduledNonBillableHours,
                                    } = calcScheduledHoursBreakdown(
                                        detailEntry.booking?.shift_start_time,
                                        detailEntry.booking?.shift_end_time,
                                        detailEntry.booking?.lender_break_policy
                                    );
                                    const {
                                        actualBillable,
                                        actualNonBillable,
                                        nonBillableMin,
                                    } = calcActualHoursBreakdown(
                                        detailEntry.clock_in,
                                        detailEntry.clock_out,
                                        detailEntry.total_break_minutes,
                                        {
                                            start: detailEntry.booking?.shift_start_time,
                                            end: detailEntry.booking?.shift_end_time,
                                            notes: detailEntry.notes,
                                            policy: detailEntry.booking?.lender_break_policy,
                                        }
                                    );

                                    const isOwnShift = detailEntry.user_id === user?.id || detailEntry.worker?.id === user?.id;
                                    const canEdit = !isWorker && !isOwnShift && detailEntry.status !== "Verified";

                                    return (
                                        <div className="border border-slate-200/90 rounded-2xl p-5 bg-white shadow-sm">
                                            {/* Section Header */}
                                            <div className="flex items-center gap-2 mb-4">
                                                <Clock size={16} className="text-[#1e3a8a]" />
                                                <h4 className="text-sm font-bold tracking-wider text-slate-900 uppercase">
                                                    SHIFT <span className="font-extrabold">DETAILS</span>
                                                </h4>
                                            </div>

                                            {/* Top 3 Metric Cards */}
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                                                {/* Card 1: Start / End */}
                                                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 flex flex-col justify-center">
                                                    <div className="flex justify-between items-center text-xs py-0.5">
                                                        <span className="font-bold text-slate-800">Start</span>
                                                        <span className="font-normal text-slate-700">{scheduledStart}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-xs py-0.5">
                                                        <span className="font-bold text-slate-800">End</span>
                                                        <span className="font-normal text-slate-700">{scheduledEnd}</span>
                                                    </div>
                                                </div>

                                                {/* Card 2: Scheduled Billable Hours */}
                                                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 text-center flex flex-col justify-center">
                                                    <p className="text-xs font-bold text-slate-800">Scheduled Billable Hours</p>
                                                    <p className="text-sm font-normal text-[#2563eb] mt-1">{scheduledBillableHours}</p>
                                                </div>

                                                {/* Card 3: Scheduled Non-Billable Hours */}
                                                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 text-center flex flex-col justify-center">
                                                    <p className="text-xs font-bold text-slate-800">Scheduled Non-Billable Hours</p>
                                                    <p className="text-sm font-normal text-[#1e3a8a] mt-1">{scheduledNonBillableHours}</p>
                                                </div>
                                            </div>

                                            {/* Table / Grid of Shift Times */}
                                            <div className="w-full text-xs">
                                                {/* Table Header */}
                                                <div className="grid grid-cols-12 pb-3 border-b border-slate-100 text-slate-700 font-bold">
                                                    <div className="col-span-4"></div>
                                                    <div className="col-span-4 text-left">System Time</div>
                                                    <div className="col-span-4 text-left">Edited Time</div>
                                                </div>

                                                {/* Row 1: Shift Start */}
                                                <div className="grid grid-cols-12 py-3 border-b border-slate-50 items-center">
                                                    <div className="col-span-4 font-bold text-slate-800">Shift Start</div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        <span>{formatTimeTo12h(detailEntry.system_clock_in || (!inEdit.hasEdit ? detailEntry.clock_in : null))}</span>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal("clock_in", "Shift Start", detailEntry.system_clock_in || detailEntry.clock_in)}
                                                                className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                title="Edit Shift Start"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        {inEdit.hasEdit ? (
                                                            <>
                                                                <span>{inEdit.time}</span>
                                                                <span className="text-slate-500 text-[11px]">{inEdit.tag}</span>
                                                                {canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal("clock_in", "Shift Start", inEdit.iso)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Shift Start"
                                                                    >
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                {/* Row 2: Break Start */}
                                                <div className="grid grid-cols-12 py-3 border-b border-slate-50 items-center">
                                                    <div className="col-span-4 font-bold text-slate-800">Break Start</div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        <span>{formatTimeTo12h(breakStart)}</span>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal("break_start", "Break Start", breakStart)}
                                                                className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                title="Edit Break Start"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        {bStartEdit.hasEdit ? (
                                                            <>
                                                                <span>{bStartEdit.time}</span>
                                                                <span className="text-slate-500 text-[11px]">{bStartEdit.tag}</span>
                                                                {canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal("break_start", "Break Start", bStartEdit.iso)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break Start"
                                                                    >
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                {/* Row 3: Break End */}
                                                <div className="grid grid-cols-12 py-3 border-b border-slate-50 items-center">
                                                    <div className="col-span-4 font-bold text-slate-800">Break End</div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        <span>{formatTimeTo12h(breakEnd)}</span>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal("break_end", "Break End", breakEnd)}
                                                                className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                title="Edit Break End"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        {bEndEdit.hasEdit ? (
                                                            <>
                                                                <span>{bEndEdit.time}</span>
                                                                <span className="text-slate-500 text-[11px]">{bEndEdit.tag}</span>
                                                                {canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal("break_end", "Break End", bEndEdit.iso)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break End"
                                                                    >
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                {/* Row 4: Shift End */}
                                                <div className="grid grid-cols-12 py-3 border-b border-slate-50 items-center">
                                                    <div className="col-span-4 font-bold text-slate-800">Shift End</div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        <span>{formatTimeTo12h(detailEntry.system_clock_out || (!outEdit.hasEdit ? detailEntry.clock_out : null))}</span>
                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal("clock_out", "Shift End", detailEntry.system_clock_out || detailEntry.clock_out)}
                                                                className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                title="Edit Shift End"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="col-span-4 flex items-center gap-1.5 font-medium text-slate-800">
                                                        {outEdit.hasEdit ? (
                                                            <>
                                                                <span>{outEdit.time}</span>
                                                                <span className="text-slate-500 text-[11px]">{outEdit.tag}</span>
                                                                {canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal("clock_out", "Shift End", outEdit.iso)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Shift End"
                                                                    >
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                {/* Row 5: Actual Billable Hours */}
                                                <div className="grid grid-cols-12 py-3 border-b border-slate-50 items-center">
                                                    <div className="col-span-4 font-bold text-slate-900">Actual Billable Hours</div>
                                                    <div className="col-span-8 flex items-center gap-1.5 font-bold text-[#1e3a8a] text-sm">
                                                        <span>{actualBillable}</span>
                                                    </div>
                                                </div>

                                                {/* Row 6: Actual Non-Billable Hours */}
                                                <div className="grid grid-cols-12 py-3 items-center">
                                                    <div className="col-span-4 font-bold text-slate-900">Actual Non-Billable Hours</div>
                                                    <div className="col-span-8 flex items-center gap-1.5 font-bold text-[#1e3a8a] text-sm">
                                                        <span>{actualNonBillable}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {nonBillableMin > 0 && (
                                                <div className="flex items-center justify-between text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
                                                    <span>Unpaid Breaks Deducted:</span>
                                                    <span className="font-semibold text-slate-800">
                                                        {formatDurationMinutes(nonBillableMin)}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })()}

                                {/* Clock-in / Clock-out Photo Verification & Metadata */}
                                {(detailEntry.project_photo_url || detailEntry.clock_out_photo_url) && (
                                    <div className="border border-gray-200 rounded-xl p-4 space-y-4">
                                        {detailEntry.project_photo_url && (
                                            <div>
                                                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                                    <FileText size={13} className="text-primary" /> Start of Shift Photo
                                                </h4>
                                                <div className="flex flex-col sm:flex-row gap-4 items-start">
                                                    <a
                                                        href={detailEntry.project_photo_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="group relative rounded-lg overflow-hidden border border-gray-200 bg-gray-100 flex-shrink-0"
                                                    >
                                                        <img
                                                            src={detailEntry.project_photo_url}
                                                            alt="Clock-in proof"
                                                            className="w-36 h-36 object-cover transition-transform group-hover:scale-105"
                                                        />
                                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-medium">
                                                            <ExternalLink size={14} className="mr-1" /> View Full
                                                        </div>
                                                    </a>
                                                    <div className="text-xs space-y-2 flex-1">
                                                        <div>
                                                            <span className="font-semibold text-text-tertiary uppercase text-[10px] tracking-wider block">Captured Timestamp</span>
                                                            <span className="text-gray-900 font-medium">
                                                                {new Date(detailEntry.clock_in).toLocaleString("en-US", {
                                                                    month: "short",
                                                                    day: "numeric",
                                                                    year: "numeric",
                                                                    hour: "2-digit",
                                                                    minute: "2-digit",
                                                                    second: "2-digit",
                                                                })}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {detailEntry.clock_out_photo_url && (
                                            <div className={detailEntry.project_photo_url ? "pt-4 border-t border-gray-100" : ""}>
                                                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                                    <FileText size={13} className="text-red-600" /> End of Shift Photo
                                                </h4>
                                                <div className="flex flex-col sm:flex-row gap-4 items-start">
                                                    <a
                                                        href={detailEntry.clock_out_photo_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="group relative rounded-lg overflow-hidden border border-gray-200 bg-gray-100 flex-shrink-0"
                                                    >
                                                        <img
                                                            src={detailEntry.clock_out_photo_url}
                                                            alt="Clock-out proof"
                                                            className="w-36 h-36 object-cover transition-transform group-hover:scale-105"
                                                        />
                                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-medium">
                                                            <ExternalLink size={14} className="mr-1" /> View Full
                                                        </div>
                                                    </a>
                                                    {detailEntry.clock_out && (
                                                        <div className="text-xs space-y-2 flex-1">
                                                            <div>
                                                                <span className="font-semibold text-text-tertiary uppercase text-[10px] tracking-wider block">Captured Timestamp</span>
                                                                <span className="text-gray-900 font-medium">
                                                                    {new Date(detailEntry.clock_out).toLocaleString("en-US", {
                                                                        month: "short",
                                                                        day: "numeric",
                                                                        year: "numeric",
                                                                        hour: "2-digit",
                                                                        minute: "2-digit",
                                                                        second: "2-digit",
                                                                    })}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* GPS Location Data */}
                                <div className="border border-gray-200 rounded-xl p-4">
                                    <div className="flex items-center justify-between mb-3">
                                        <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                                            <MapPin size={13} className="text-primary" /> LOCATION DATA
                                        </h4>
                                        {(detailEntry.gps_clock_in?.accuracy != null || detailEntry.gps_clock_out?.accuracy != null) && (
                                            <span className="text-xs font-medium px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full inline-flex items-center gap-1">
                                                <span className="text-emerald-600">🛡️</span> Device GPS Accuracy: ±{Math.round(detailEntry.gps_clock_in?.accuracy ?? detailEntry.gps_clock_out?.accuracy ?? 0)}m
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                        {/* Shift Start GPS */}
                                        <div className="p-3 bg-gray-50 rounded-lg flex flex-col justify-between">
                                            <div>
                                                <p className="font-semibold text-gray-900 mb-1">Shift Start</p>
                                                {detailEntry.gps_clock_in ? (
                                                    <p className="font-mono text-gray-800">
                                                        {detailEntry.gps_clock_in.lat.toFixed(5)}, {detailEntry.gps_clock_in.lng.toFixed(5)}
                                                    </p>
                                                ) : (
                                                    <p className="text-amber-600 font-medium">No GPS coordinates recorded</p>
                                                )}
                                            </div>
                                            {detailEntry.gps_clock_in && (
                                                <a
                                                    href={`https://www.google.com/maps?q=${detailEntry.gps_clock_in.lat},${detailEntry.gps_clock_in.lng}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="mt-2.5 inline-flex items-center text-primary font-semibold hover:underline text-xs"
                                                >
                                                    <ExternalLink size={12} className="mr-1" /> View on Google Maps
                                                </a>
                                            )}
                                        </div>

                                        {/* Shift End GPS */}
                                        <div className="p-3 bg-gray-50 rounded-lg flex flex-col justify-between">
                                            <div>
                                                <p className="font-semibold text-gray-900 mb-1">Shift End</p>
                                                {detailEntry.gps_clock_out ? (
                                                    <p className="font-mono text-gray-800">
                                                        {detailEntry.gps_clock_out.lat.toFixed(5)}, {detailEntry.gps_clock_out.lng.toFixed(5)}
                                                    </p>
                                                ) : (
                                                    <p className="text-amber-600 font-medium">No GPS coordinates recorded</p>
                                                )}
                                            </div>
                                            {detailEntry.gps_clock_out && (
                                                <a
                                                    href={`https://www.google.com/maps?q=${detailEntry.gps_clock_out.lat},${detailEntry.gps_clock_out.lng}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="mt-2.5 inline-flex items-center text-primary font-semibold hover:underline text-xs"
                                                >
                                                    <ExternalLink size={12} className="mr-1" /> View on Google Maps
                                                </a>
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
                            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex-shrink-0 flex items-center justify-between">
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

                                    {(() => {
                                        const isDetailOwn = (detailEntry.user_id && detailEntry.user_id === user?.id) || (detailEntry.worker?.id && detailEntry.worker.id === user?.id);
                                        if (isDetailOwn) {
                                            return (
                                                <span className="text-xs text-text-secondary bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-md font-medium">
                                                    Your Shift — Pending Host Review
                                                </span>
                                            );
                                        }

                                        return (
                                            <>
                                                {perspective === "borrowed" && (detailEntry.status === "Pending" || detailEntry.status === "Pending_Verification") && (
                                                    <>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="text-gray-700 hover:bg-gray-100 border-gray-200"
                                                            onClick={(e) => handleAction(detailEntry.id, "dispute", e)}
                                                            disabled={actionLoading === detailEntry.id}
                                                        >
                                                            Dispute
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            className="bg-primary hover:bg-primary/90 text-white font-medium"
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
                                            </>
                                        );
                                    })()}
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

            {/* Supervisor Edit Time Modal */}
            <Dialog open={!!editModal?.open} onOpenChange={(open) => !open && setEditModal(null)}>
                <DialogContent className="max-w-md p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <Pencil size={16} className="text-primary" />
                            Edit {editModal?.label}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Adjust the {editModal?.label?.toLowerCase()} for this shift. This will be marked in the timesheet and audit log.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div>
                            <label className="text-xs font-semibold text-gray-700 block mb-1">
                                Time (24h or HH:MM)
                            </label>
                            <input
                                type="time"
                                value={editTimeInput}
                                onChange={(e) => setEditTimeInput(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-xs font-semibold text-gray-700 block mb-1">
                                Reason for Edit <span className="text-text-tertiary font-normal">(optional)</span>
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Worker phone battery died, manual supervisor punch"
                                value={editReasonInput}
                                onChange={(e) => setEditReasonInput(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={editSaving}
                            onClick={() => setEditModal(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            disabled={editSaving}
                            className="bg-primary hover:bg-primary/90 text-white"
                            onClick={handleSaveEdit}
                        >
                            {editSaving ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
                            Save Edit
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
