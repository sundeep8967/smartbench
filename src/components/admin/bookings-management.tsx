"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, X, ChevronUp, ChevronDown, ChevronsUpDown, Building2, User } from "lucide-react";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtMoney(cents: number | null | undefined) {
    if (!cents) return "—";
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(cents) / 100);
}

function fmtDate(iso: string | null | undefined) {
    if (!iso) return null;
    const d = new Date(iso);
    return {
        date: d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "2-digit" }),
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

const STATUS_STYLES: Record<string, string> = {
    Confirmed:              "bg-green-50 text-green-700 border-green-200",
    Active:                 "bg-blue-50 text-blue-700 border-blue-200",
    Completed:              "bg-gray-100 text-gray-600 border-gray-200",
    Cancelled:              "bg-red-50 text-red-600 border-red-100",
    Pending_Payment:        "bg-amber-50 text-amber-700 border-amber-200",
    Disputed:               "bg-orange-50 text-orange-700 border-orange-200",
    Payment_Paused_Dispute: "bg-orange-50 text-orange-700 border-orange-200",
    Suspended_Insurance:    "bg-red-50 text-red-700 border-red-200",
};

function StatusBadge({ status }: { status: string }) {
    const cls = STATUS_STYLES[status] || "bg-gray-100 text-gray-600 border-gray-200";
    return (
        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${cls}`}>
            {status.replace(/_/g, " ")}
        </span>
    );
}

type SortField = "created_at" | "start_date" | "total_amount" | "shifts";
type SortDir = "asc" | "desc";

// ─── Booking detail modal ─────────────────────────────────────────────────────

function BookingDetailModal({ booking, onClose }: { booking: any; onClose: () => void }) {
    if (!booking) return null;
    const rows = [
        { label: "Booking ID", value: <span className="font-mono text-xs text-primary">{booking.id}</span> },
        { label: "Status", value: <StatusBadge status={booking.status} /> },
        { label: "Payment Type", value: booking.payment_type?.replace(/_/g, " ") || "—" },
        { label: "Start Date", value: booking.start_date || "—" },
        { label: "End Date", value: booking.end_date || "—" },
        { label: "Shifts (days)", value: booking.shifts },
        { label: "Hours Worked", value: booking.hours?.totalHours ? `${booking.hours.totalHours.toFixed(1)} hrs (${booking.hours.regularHours.toFixed(1)} reg + ${booking.hours.overtimeHours.toFixed(1)} OT)` : "—" },
        { label: "Gross Total", value: fmtMoney(booking.total_amount) },
        { label: "Service Fee", value: fmtMoney(booking.service_fee_amount) },
        { label: "Worker Payout", value: fmtMoney(booking.worker_payout_amount) },
        { label: "Termination Notice", value: booking.termination_notice_days ? `${booking.termination_notice_days} days` : "—" },
        { label: "Cancelled At", value: booking.cancelled_at ? fmtDate(booking.cancelled_at)?.date + " " + fmtDate(booking.cancelled_at)?.time : "—" },
        { label: "Created", value: booking.created_at ? fmtDate(booking.created_at)?.date + " " + fmtDate(booking.created_at)?.time : "—" },
    ];

    return (
        <Dialog open={true} onOpenChange={open => !open && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <span className="font-mono text-primary text-sm">#{booking.id.slice(0, 8)}</span>
                        <StatusBadge status={booking.status} />
                    </DialogTitle>
                    <DialogDescription>Full booking details</DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm max-h-[60vh] overflow-y-auto pr-1">
                    {rows.map(({ label, value }) => (
                        <div key={label} className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">{label}</span>
                            <span className="font-medium text-gray-900">{value}</span>
                        </div>
                    ))}

                    {/* Worker */}
                    <div className="col-span-2 border-t pt-3">
                        <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide block mb-1.5">Worker</span>
                        <div className="flex items-center gap-2">
                            <div className="h-7 w-7 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold text-xs">
                                {(booking.worker?.full_name?.[0] || "?").toUpperCase()}
                            </div>
                            <div>
                                <p className="text-sm font-medium text-gray-900">{booking.worker?.full_name || "—"}</p>
                                <p className="text-xs text-text-secondary">{booking.worker?.email}</p>
                            </div>
                        </div>
                    </div>

                    {/* Lender */}
                    <div className="col-span-1 border-t pt-3">
                        <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide block mb-1.5">Lending Company</span>
                        <p className="text-sm font-medium text-gray-900">{booking.lender_company?.name || "—"}</p>
                        {booking.lender_company?.phone && <p className="text-xs text-text-secondary">{booking.lender_company.phone}</p>}
                    </div>

                    {/* Borrower */}
                    <div className="col-span-1 border-t pt-3">
                        <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide block mb-1.5">Borrowing Company</span>
                        <p className="text-sm font-medium text-gray-900">{booking.borrower_company?.name || "—"}</p>
                        {booking.borrower_company?.phone && <p className="text-xs text-text-secondary">{booking.borrower_company.phone}</p>}
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ─── Worker detail modal ──────────────────────────────────────────────────────

function WorkerModal({ worker, onClose }: { worker: any; onClose: () => void }) {
    if (!worker) return null;
    return (
        <Dialog open={true} onOpenChange={open => !open && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold">
                            {(worker.full_name?.[0] || "?").toUpperCase()}
                        </div>
                        <div>
                            <p className="text-base font-semibold">{worker.full_name || "—"}</p>
                            <p className="text-xs text-text-secondary font-normal">{worker.email}</p>
                        </div>
                    </DialogTitle>
                </DialogHeader>
                <div className="text-sm space-y-2">
                    <div>
                        <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">User ID</span>
                        <p className="font-mono text-xs text-primary">{worker.id}</p>
                    </div>
                </div>
                <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ─── Company detail modal ─────────────────────────────────────────────────────

function CompanyModal({ company, onClose }: { company: any; onClose: () => void }) {
    if (!company) return null;
    return (
        <Dialog open={true} onOpenChange={open => !open && onClose()}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Building2 size={18} className="text-primary" /> {company.name}
                    </DialogTitle>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-3 text-sm">
                    {[
                        { label: "Type", value: company.type || "—" },
                        { label: "Phone", value: company.contact_phone || company.phone || "—" },
                        { label: "EIN", value: company.ein || "—" },
                        { label: "Company ID", value: <span className="font-mono text-xs text-primary">{company.id?.slice(0, 8)}…</span> },
                    ].map(({ label, value }) => (
                        <div key={label} className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-text-tertiary uppercase font-semibold tracking-wide">{label}</span>
                            <span className="font-medium text-gray-900">{value}</span>
                        </div>
                    ))}
                </div>
                <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function BookingsManagement() {
    const { data, isLoading } = useSWR("/api/admin/bookings-list", fetcher);
    const bookings: any[] = data?.bookings || [];

    const [search, setSearch] = useState("");
    const [filterStatus, setFilterStatus] = useState("all");
    const [sortField, setSortField] = useState<SortField>("created_at");
    const [sortDir, setSortDir] = useState<SortDir>("desc");
    const [page, setPage] = useState(1);
    const pageSize = 20;

    // Modals
    const [bookingDetail, setBookingDetail] = useState<any>(null);
    const [workerModal, setWorkerModal] = useState<any>(null);
    const [companyModal, setCompanyModal] = useState<any>(null);

    function toggleSort(f: SortField) {
        if (sortField === f) setSortDir(d => d === "asc" ? "desc" : "asc");
        else { setSortField(f); setSortDir("asc"); }
    }

    function SortIcon({ field }: { field: SortField }) {
        if (sortField !== field) return <ChevronsUpDown size={11} className="ml-1 text-text-tertiary inline" />;
        return sortDir === "asc" ? <ChevronUp size={11} className="ml-1 text-primary inline" /> : <ChevronDown size={11} className="ml-1 text-primary inline" />;
    }

    const processed = useMemo(() => {
        let out = bookings.filter(b => {
            const q = search.toLowerCase();
            if (q) {
                const hit = b.id.toLowerCase().includes(q)
                    || b.worker?.full_name?.toLowerCase().includes(q)
                    || b.worker?.email?.toLowerCase().includes(q)
                    || b.lender_company?.name?.toLowerCase().includes(q)
                    || b.borrower_company?.name?.toLowerCase().includes(q);
                if (!hit) return false;
            }
            if (filterStatus !== "all" && b.status !== filterStatus) return false;
            return true;
        });

        out.sort((a, b) => {
            if (sortField === "total_amount") {
                const av = Number(a.total_amount) || 0, bv = Number(b.total_amount) || 0;
                return sortDir === "asc" ? av - bv : bv - av;
            }
            if (sortField === "shifts") {
                return sortDir === "asc" ? a.shifts - b.shifts : b.shifts - a.shifts;
            }
            const da = a[sortField] ? new Date(a[sortField]).getTime() : 0;
            const db = b[sortField] ? new Date(b[sortField]).getTime() : 0;
            return sortDir === "asc" ? da - db : db - da;
        });

        return out;
    }, [bookings, search, filterStatus, sortField, sortDir]);

    const total = processed.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const paged = processed.slice((page - 1) * pageSize, page * pageSize);

    // Unique statuses for filter
    const statuses = [...new Set(bookings.map(b => b.status))].sort();

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-text-tertiary" />
            </div>
        );
    }

    return (
        <>
            {/* ── Filter bar ── */}
            <div className="flex flex-wrap items-center gap-2 mb-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                    <Input
                        placeholder="Search by ID, worker, or company…"
                        className="pl-8 h-8 text-sm"
                        value={search}
                        onChange={e => { setSearch(e.target.value); setPage(1); }}
                    />
                    {search && (
                        <button className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-gray-700" onClick={() => setSearch("")}>
                            <X size={13} />
                        </button>
                    )}
                </div>

                <Select value={filterStatus} onValueChange={v => { setFilterStatus(v); setPage(1); }}>
                    <SelectTrigger className="h-8 text-xs w-44"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        {statuses.map(s => (
                            <SelectItem key={s} value={s}>{s.replace(/_/g, " ")}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                {(search || filterStatus !== "all") && (
                    <Button variant="ghost" size="sm" className="h-8 text-xs text-text-tertiary"
                        onClick={() => { setSearch(""); setFilterStatus("all"); setPage(1); }}>
                        <X size={12} className="mr-1" /> Clear
                    </Button>
                )}
                <span className="ml-auto text-xs text-text-tertiary">{total} bookings</span>
            </div>

            {/* ── Table ── */}
            <Card className="shadow-sm border-card-border overflow-hidden bg-white">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 border-b border-card-border text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                            <tr>
                                <th className="px-5 py-3">Booking ID</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3">Worker</th>
                                <th className="px-5 py-3">Lending Co.</th>
                                <th className="px-5 py-3">Borrowing Co.</th>
                                <th className="px-5 py-3 cursor-pointer select-none text-center" onClick={() => toggleSort("shifts")}>
                                    Shifts <SortIcon field="shifts" />
                                </th>
                                <th className="px-5 py-3 text-center">Hours</th>
                                <th className="px-5 py-3 cursor-pointer select-none text-right" onClick={() => toggleSort("total_amount")}>
                                    Total <SortIcon field="total_amount" />
                                </th>
                                <th className="px-5 py-3 text-right">Fee's</th>
                                <th className="px-5 py-3 text-right">Payouts</th>
                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort("start_date")}>
                                    Dates <SortIcon field="start_date" />
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {paged.map((b: any) => (
                                <tr key={b.id} className="hover:bg-gray-50/50 transition-colors">
                                    {/* BOOKING ID */}
                                    <td className="px-5 py-3.5">
                                        <button
                                            className="font-mono text-xs font-bold text-primary hover:underline"
                                            onClick={() => setBookingDetail(b)}
                                        >
                                            #{b.id.slice(0, 8)}
                                        </button>
                                        <p className="text-[10px] text-text-tertiary mt-0.5">
                                            {fmtDate(b.created_at)?.date}
                                        </p>
                                    </td>

                                    {/* STATUS */}
                                    <td className="px-5 py-3.5">
                                        <StatusBadge status={b.status} />
                                    </td>

                                    {/* WORKER */}
                                    <td className="px-5 py-3.5">
                                        {b.worker ? (
                                            <button className="text-left group" onClick={() => setWorkerModal(b.worker)}>
                                                <p className="text-xs font-semibold text-gray-900 group-hover:text-primary transition-colors">
                                                    {b.worker.full_name || "—"}
                                                </p>
                                                <p className="text-[10px] text-text-secondary">{b.worker.email}</p>
                                            </button>
                                        ) : <span className="text-text-tertiary text-xs">—</span>}
                                    </td>

                                    {/* LENDING COMPANY */}
                                    <td className="px-5 py-3.5">
                                        {b.lender_company ? (
                                            <button
                                                className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-violet-50 text-violet-700 hover:bg-violet-100 transition-colors"
                                                onClick={() => setCompanyModal(b.lender_company)}
                                            >
                                                {b.lender_company.name}
                                            </button>
                                        ) : <span className="text-text-tertiary text-xs">—</span>}
                                    </td>

                                    {/* BORROWING COMPANY */}
                                    <td className="px-5 py-3.5">
                                        {b.borrower_company ? (
                                            <button
                                                className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                                                onClick={() => setCompanyModal(b.borrower_company)}
                                            >
                                                {b.borrower_company.name}
                                            </button>
                                        ) : <span className="text-text-tertiary text-xs">—</span>}
                                    </td>

                                    {/* SHIFTS */}
                                    <td className="px-5 py-3.5 text-center">
                                        <span className="text-xs font-semibold text-gray-800">{b.shifts}</span>
                                        <p className="text-[10px] text-text-tertiary">days</p>
                                    </td>

                                    {/* HOURS */}
                                    <td className="px-5 py-3.5 text-center">
                                        {b.hours?.totalHours > 0 ? (
                                            <>
                                                <span className="text-xs font-semibold text-gray-800">{b.hours.totalHours.toFixed(1)}</span>
                                                <p className="text-[10px] text-text-tertiary">hrs</p>
                                            </>
                                        ) : <span className="text-text-tertiary text-xs">—</span>}
                                    </td>

                                    {/* TOTAL */}
                                    <td className="px-5 py-3.5 text-right">
                                        <span className="text-xs font-semibold text-gray-900">{fmtMoney(b.total_amount)}</span>
                                    </td>

                                    {/* FEE'S */}
                                    <td className="px-5 py-3.5 text-right">
                                        <span className="text-xs font-semibold text-green-700">{fmtMoney(b.service_fee_amount)}</span>
                                    </td>

                                    {/* PAYOUTS */}
                                    <td className="px-5 py-3.5 text-right">
                                        <span className="text-xs font-semibold text-blue-700">{fmtMoney(b.worker_payout_amount)}</span>
                                    </td>

                                    {/* DATES */}
                                    <td className="px-5 py-3.5">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-text-tertiary">
                                                {b.start_date} → {b.end_date}
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {processed.length === 0 && (
                                <tr>
                                    <td colSpan={11} className="py-12 text-center text-text-secondary text-sm">
                                        No bookings match your filters.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="px-5 py-3 border-t border-card-border flex items-center justify-between text-xs text-text-secondary bg-gray-50/50">
                    <span>
                        Showing <strong className="text-gray-900">{total > 0 ? (page - 1) * pageSize + 1 : 0}</strong>–<strong className="text-gray-900">{Math.min(page * pageSize, total)}</strong> of <strong className="text-gray-900">{total}</strong> bookings
                    </span>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</Button>
                            <span className="text-gray-700 font-medium">Page {page} of {totalPages}</span>
                            <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Button>
                        </div>
                    )}
                </div>
            </Card>

            {/* ── Modals ── */}
            {bookingDetail && <BookingDetailModal booking={bookingDetail} onClose={() => setBookingDetail(null)} />}
            {workerModal && <WorkerModal worker={workerModal} onClose={() => setWorkerModal(null)} />}
            {companyModal && <CompanyModal company={companyModal} onClose={() => setCompanyModal(null)} />}
        </>
    );
}
