"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Calendar, Search, MapPin, LayoutGrid,
    List, X, AlertTriangle, Loader2, Star, ChevronDown, CloudRain, Clock, UserCheck, UserX, MessageSquare
} from "lucide-react";
import useSWR, { mutate as globalMutate } from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { LeaveReviewDialog } from "@/components/bookings/leave-review-dialog";
import { EndBookingModal } from "@/components/dashboard/bookings/end-booking-modal";
import { CoiVerificationModal } from "@/components/bookings/coi-verification-modal";
import { RequestOvertimeModal } from "@/components/bookings/request-overtime-modal";
import { WorkerProfileModal } from "@/components/marketplace/worker-profile-modal";
import { BookingApprovalModal } from "@/components/bookings/booking-approval-modal";
import { WorkerData } from "@/components/marketplace/marketplace-worker-card";
import { Check } from "lucide-react";
import Papa from "papaparse";
import { TablePagination } from "@/components/ui/table-pagination";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// Canonical Reason Codes & Tiers for Pre-Shift Booking Cancellation (Spec §6.1, §9, §15)
const REASON_CODES_BORROWER = [
    { value: "project_schedule_change", label: "Project Schedule Change", description: "Internal client timeline or scope modification" },
    { value: "weather_related", label: "Weather Cancellation (Severe / Inclement)", description: "Extreme rain, wind, heat or freeze warning" },
    { value: "jobsite_conditions_or_safety", label: "Jobsite Conditions or Safety Issue", description: "Unforeseen site hazard or closure" },
    { value: "supervisor_unavailable", label: "Site Supervisor Unavailable", description: "No designated overseer present" },
    { value: "booked_in_error", label: "Booked in Error", description: "Accidental double-booking or wrong date" },
    { value: "no_longer_needed", label: "No Longer Needed", description: "Surplus headcount requirement" },
    { value: "other", label: "Other (Requires Explanation)", description: "Custom specific explanation" },
];

const REASON_CODES_LENDER = [
    { value: "worker_unavailable_or_sick", label: "Worker Unavailable or Sick", description: "Staff illness or emergency" },
    { value: "transportation_failure", label: "Transportation Failure", description: "Vehicle breakdown or transit delay" },
    { value: "employment_ended", label: "Employment Ended", description: "Worker separated from lending company" },
    { value: "booked_in_error", label: "Booked in Error", description: "Scheduling error by lender" },
    { value: "overbooked", label: "Overbooked", description: "Worker already assigned to priority commitment" },
    { value: "other", label: "Other (Requires Explanation)", description: "Custom specific explanation" },
];

function formatDateSafe(dateStr?: string | null): string {
    if (!dateStr) return "—";
    // If it's a date-only string like "2026-10-09", parse year/month/day directly to avoid UTC rollback
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
        const [, y, m, d] = match;
        // Construct local date without timezone offset
        return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString();
    }
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? String(dateStr) : parsed.toLocaleDateString();
}

function formatTime12(t?: string | null) {
    if (!t) return null;
    if (t.includes('T')) {
        const d = new Date(t);
        if (!isNaN(d.getTime())) {
            const h = d.getHours();
            const m = d.getMinutes();
            const ampm = h >= 12 ? 'PM' : 'AM';
            const h12 = h % 12 === 0 ? 12 : h % 12;
            return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
        }
    }
    const [hStr, mStr] = t.split(':');
    const h = parseInt(hStr, 10);
    const m = mStr || '00';
    if (isNaN(h)) return null;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${m.slice(0, 2)} ${ampm}`;
}

function computeShiftHours(startStr?: string | null, endStr?: string | null): number | null {
    if (!startStr || !endStr) return null;
    const [sh, sm] = startStr.split(':').map(Number);
    const [eh, em] = endStr.split(':').map(Number);
    if (isNaN(sh) || isNaN(eh)) return null;
    let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
    if (elapsed < 0) elapsed += 24 * 60;
    const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
    const netMins = Math.max(0, elapsed - unpaid);
    return Math.round((netMins / 60) * 10) / 10;
}

function checkIsSingleDayBooking(booking: any): boolean {
    if (Array.isArray(booking?.selected_dates) && booking.selected_dates.length === 1) return true;
    if (!booking?.start_date) return false;
    if (!booking?.end_date || booking.start_date === booking.end_date) return true;
    
    // Check if the formatted dates match
    if (formatDateSafe(booking.start_date) === formatDateSafe(booking.end_date)) return true;

    // Check if difference is within ~30 hours (covers up to 24h + 5h timezone offset or 23:59:59)
    const s = String(booking.start_date).trim();
    const e = String(booking.end_date).trim();
    const sNorm = /[+-]\d{2}$/.test(s) ? s + ":00" : s;
    const eNorm = /[+-]\d{2}$/.test(e) ? e + ":00" : e;
    const sDt = new Date(sNorm);
    const eDt = new Date(eNorm);
    if (!isNaN(sDt.getTime()) && !isNaN(eDt.getTime())) {
        const diffMs = Math.abs(eDt.getTime() - sDt.getTime());
        if (diffMs <= 30 * 60 * 60 * 1000) return true;
    }
    return false;
}

function formatBookingTotal(amount: any): string {
    const num = Number(amount);
    if (isNaN(num) || amount === null || amount === undefined) {
        return "$0.00";
    }
    return `$${(num / 100).toFixed(2)}`;
}

/**
 * Splits an address into [streetAddress, cityStateZip].
 * Handles cases where:
 * 1. project object has structured city, state, zip fields (or address already contains them).
 * 2. address is a comma-separated string like "17450 Gerdine Path, Lakeville, MN 55044".
 * 3. address is partially formatted or single-line.
 */
function splitProjectAddress(project?: { address?: string | null; city?: string | null; state?: string | null; zip?: string | null } | null): { street: string; cityStateZip: string } {
    if (!project) return { street: "", cityStateZip: "" };

    const rawAddress = (project.address || "").trim();
    const city = (project.city || "").trim();
    const state = (project.state || "").trim();
    const zip = (project.zip || "").trim();

    // If city or state/zip are explicitly present in the project record
    const cityStateZipFromParts = [
        city && state ? `${city}, ${state}${zip ? ` ${zip}` : ""}` : (city || state ? `${city || state}${zip ? ` ${zip}` : ""}` : zip)
    ].filter(Boolean)[0] || "";

    if (cityStateZipFromParts && rawAddress && !rawAddress.toLowerCase().includes(city.toLowerCase())) {
        return { street: rawAddress, cityStateZip: cityStateZipFromParts };
    }

    if (!rawAddress) {
        return { street: "", cityStateZip: cityStateZipFromParts };
    }

    // Parse comma-separated address string: e.g. "17450 Gerdine Path, Lakeville, MN 55044" or "17450 Gerdine Path, Lakeville, MN, 55044"
    const segments = rawAddress.split(",").map((s) => s.trim()).filter(Boolean);
    if (segments.length <= 1) {
        return { street: rawAddress, cityStateZip: cityStateZipFromParts };
    }

    const street = segments[0];
    const cityStateZip = segments.slice(1).join(", ");
    return { street, cityStateZip };
}

// Cancel Confirmation Dialog
function CancelDialog({
    booking,
    onClose,
    onConfirm,
    loading,
}: {
    booking: any;
    onClose: () => void;
    onConfirm: (fault: "borrower" | "lender", reason: string, reasonCode: string, weatherCategory?: string) => void;
    loading: boolean;
}) {
    const [fault, setFault] = useState<"borrower" | "lender">("borrower");
    const [reasonCode, setReasonCode] = useState(
        fault === "borrower" ? "project_schedule_change" : "worker_unavailable_or_sick"
    );
    const [weatherCategory, setWeatherCategory] = useState("rain_or_storm");
    const [reason, setReason] = useState("");

    const startDate = new Date(booking.start_date);
    const now = Date.now();
    const hoursUntilStart = Math.max(0, (startDate.getTime() - now) / (1000 * 60 * 60));
    const shiftStarted = now >= startDate.getTime();
    const totalCents = Number(booking.total_amount) || 0;
    const serviceFeeCents = Number(booking.service_fee_amount) || 0;

    // Trial Period Fee Waiver (CEO Policy): Strictly applies if worker does not meet expectations AFTER shift starts
    const trialPolicy = booking.trial_policy_snapshot || "None";
    const trialMinutesMap: Record<string, number> = {
        "None": 0, "30_Minutes": 30, "1_Hour": 60, "1.5_Hours": 90, "2_Hours": 120, "3_Hours": 180, "4_Hours": 240
    };
    const trialDurationMinutes = trialMinutesMap[trialPolicy] ?? 0;
    const hasTrial = trialDurationMinutes > 0;
    const isTrialCandidate = hasTrial && shiftStarted && booking.status === "Active";

    // Cancellation Tier lookup (booking snapshot or Level 2 Standard Default: 50% <12h)
    const tier = booking.cancellation_tier_snapshot || {
        tier_level: 2,
        name: "Standard",
        fee_pct_lt_12h: 50,
        fee_pct_12_24h: 0,
        fee_pct_24_48h: 0,
        fee_pct_48_72h: 0,
        fee_pct_gt_72h: 0,
    };

    // Calculate penalty percentage based on remaining hours
    let penaltyPct = 0;
    let windowLabel = ">72 hours notice";
    if (hoursUntilStart < 12) {
        penaltyPct = tier.fee_pct_lt_12h ?? 50;
        windowLabel = "< 12 hours before start";
    } else if (hoursUntilStart < 24) {
        penaltyPct = tier.fee_pct_12_24h ?? 0;
        windowLabel = "12 – 24 hours before start";
    } else if (hoursUntilStart < 48) {
        penaltyPct = tier.fee_pct_24_48h ?? 0;
        windowLabel = "24 – 48 hours before start";
    } else if (hoursUntilStart < 72) {
        penaltyPct = tier.fee_pct_48_72h ?? 0;
        windowLabel = "48 – 72 hours before start";
    } else {
        penaltyPct = tier.fee_pct_gt_72h ?? 0;
        windowLabel = "> 72 hours before start";
    }

    const isWeatherWaiver = fault === "borrower" && reasonCode === "weather_related";
    const penaltyAmountCents = Math.round((penaltyPct / 100) * totalCents);

    let expectedRefundCents = totalCents;
    if (fault === "lender") {
        expectedRefundCents = totalCents;
    } else if (isTrialCandidate) {
        expectedRefundCents = totalCents;
    } else if (isWeatherWaiver) {
        // Spec §9: 97% refund (3% Stripe payment processing absorbed)
        expectedRefundCents = Math.max(0, Math.round(totalCents * 0.97));
    } else if (penaltyPct > 0) {
        expectedRefundCents = Math.max(0, totalCents - penaltyAmountCents);
    } else if (hoursUntilStart < 24) {
        expectedRefundCents = Math.max(0, totalCents - serviceFeeCents);
    } else {
        expectedRefundCents = totalCents;
    }

    const currentReasonList = fault === "borrower" ? REASON_CODES_BORROWER : REASON_CODES_LENDER;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
                <div className="p-6 border-b border-card-border">
                    <div className="flex items-center gap-3 mb-1">
                        <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                            <AlertTriangle size={18} className="text-red-600" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">Cancel Booking</h2>
                            <p className="text-xs text-text-secondary">
                                Booking #{booking.id.slice(0, 8)} · {booking.worker?.full_name}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-5">
                    {/* Fault Selection */}
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-text-secondary">Who is at fault?</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setFault("borrower");
                                    setReasonCode("project_schedule_change");
                                }}
                                className={`border rounded-lg p-3 text-sm font-medium transition-all text-left ${fault === "borrower" ? "border-primary bg-primary/5 text-primary" : "border-card-border hover:border-table-border text-text-tertiary"}`}
                            >
                                <div className="font-semibold">Our Company (Borrower)</div>
                                <div className="text-xs opacity-70 mt-0.5">We are initiating cancel</div>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setFault("lender");
                                    setReasonCode("worker_unavailable_or_sick");
                                }}
                                className={`border rounded-lg p-3 text-sm font-medium transition-all text-left ${fault === "lender" ? "border-orange-500 bg-orange-50 text-orange-800" : "border-card-border hover:border-table-border text-text-tertiary"}`}
                            >
                                <div className="font-semibold">Lender at Fault</div>
                                <div className="text-xs opacity-70 mt-0.5">They failed to deliver</div>
                            </button>
                        </div>
                    </div>

                    {/* Reason Code Dropdown */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-text-secondary">
                            Reason Code <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={reasonCode}
                            onChange={(e) => setReasonCode(e.target.value)}
                            className="w-full border border-card-border rounded-lg px-3 py-2.5 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 font-medium"
                        >
                            {currentReasonList.map((rc) => (
                                <option key={rc.value} value={rc.value}>
                                    {rc.label}
                                </option>
                            ))}
                        </select>
                        <p className="text-xs text-text-tertiary">
                            {currentReasonList.find((rc) => rc.value === reasonCode)?.description}
                        </p>
                    </div>

                    {/* Weather Subcategory if Weather is selected */}
                    {isWeatherWaiver && (
                        <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3.5 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                                <CloudRain size={16} className="text-blue-600" />
                                <span>Weather Category (Waiver Criteria)</span>
                            </div>
                            <select
                                value={weatherCategory}
                                onChange={(e) => setWeatherCategory(e.target.value)}
                                className="w-full border border-blue-300 rounded px-2.5 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                            >
                                <option value="rain_or_storm">Heavy Rain / Thunderstorm</option>
                                <option value="excessive_heat">Excessive Heat Warning (&gt;105°F)</option>
                                <option value="freezing_snow">Severe Snow / Ice / Sub-Freezing</option>
                                <option value="high_winds">High Wind Advisory / Hurricane Warning</option>
                                <option value="air_quality">Hazardous Air Quality / Wildfire Smoke</option>
                            </select>
                            <p className="text-[11px] text-blue-700 leading-relaxed">
                                🛡️ <strong>Weather Waiver Policy:</strong> Weather-related cancellations are metric-neutral. No reliability strike is incurred, platform penalty is waived, and borrower receives a 97% refund (3% payment processing fee retained).
                            </p>
                        </div>
                    )}

                    {/* Cancellation Tier & Notice Window Penalty Matrix */}
                    <div className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-200/80">
                        <div className="flex items-center justify-between text-xs pb-2 border-b border-gray-200">
                            <span className="font-semibold text-gray-700 flex items-center gap-1.5">
                                <Clock size={14} className="text-gray-500" />
                                Notice Window: {windowLabel}
                            </span>
                            <span className="bg-blue-100 text-blue-800 font-medium px-2 py-0.5 rounded-full text-[11px]">
                                {tier.name || `Level ${tier.tier_level || 2}`} Tier
                            </span>
                        </div>

                        {/* Financial Details */}
                        <div className="space-y-1.5 text-xs text-text-secondary">
                            <div className="flex justify-between">
                                <span>Total Booking Value:</span>
                                <span className="font-medium text-gray-900">${(totalCents / 100).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Remaining Notice Hours:</span>
                                <span className="font-semibold text-gray-800">
                                    {Math.floor(hoursUntilStart)}h {Math.round((hoursUntilStart % 1) * 60)}m
                                </span>
                            </div>

                            {/* Penalty Estimate Row */}
                            {fault === "borrower" && !isWeatherWaiver && !isTrialCandidate && (
                                <div className="flex justify-between text-red-600 font-medium pt-1">
                                    <span>Cancellation Tier Penalty ({penaltyPct}%):</span>
                                    <span>-${(penaltyAmountCents / 100).toFixed(2)}</span>
                                </div>
                            )}

                            {isWeatherWaiver && (
                                <div className="flex justify-between text-blue-600 font-medium pt-1">
                                    <span>Weather Waiver (0% Penalty, 3% Processing):</span>
                                    <span>-${((totalCents - expectedRefundCents) / 100).toFixed(2)}</span>
                                </div>
                            )}

                            {isTrialCandidate && (
                                <div className="flex justify-between text-emerald-600 font-medium pt-1">
                                    <span>Trial Period Guarantee (100% Waived):</span>
                                    <span>-$0.00</span>
                                </div>
                            )}

                            {/* Final Refund */}
                            <div className="flex justify-between text-sm font-bold text-gray-900 border-t border-gray-200 pt-2 mt-2">
                                <span>Estimated Refund:</span>
                                <span className="text-emerald-700 text-base">
                                    ${(expectedRefundCents / 100).toFixed(2)}
                                </span>
                            </div>
                        </div>

                        {/* Status Footnote */}
                        {fault === "lender" && (
                            <p className="text-xs text-emerald-600 font-medium">
                                ✅ 100% Full Refund — Lender fault or statutory recall window.
                            </p>
                        )}
                        {fault === "borrower" && penaltyPct > 0 && !isWeatherWaiver && (
                            <p className="text-[11px] text-amber-700">
                                ⚠️ Late notice penalty applies under Level {tier.tier_level || 2} ({tier.name}). 50% of the penalty is distributed to the displaced lender/worker.
                            </p>
                        )}
                    </div>

                    {/* Reason Textarea */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-text-tertiary">
                            Additional Notes {reasonCode === "other" && <span className="text-red-500">*</span>}
                        </label>
                        <textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={
                                reasonCode === "other"
                                    ? "Please provide mandatory detailed reason (min 5 chars)..."
                                    : "Brief optional explanation for company records..."
                            }
                            className="w-full border border-card-border rounded-lg px-3 py-2.5 text-sm text-gray-800 resize-none focus:outline-none focus:ring-2 focus:ring-blue-400"
                            rows={2}
                        />
                    </div>
                </div>

                <div className="p-6 border-t border-gray-100 flex gap-3">
                    <Button variant="outline" className="flex-1" onClick={onClose} disabled={loading}>
                        Keep Booking
                    </Button>
                    <Button
                        className="flex-1 bg-red-600 hover:bg-red-700"
                        onClick={() => onConfirm(fault, reason, reasonCode, isWeatherWaiver ? weatherCategory : undefined)}
                        disabled={loading || (reasonCode === "other" && reason.trim().length < 5)}
                    >
                        {loading ? (
                            <>
                                <Loader2 size={15} className="mr-2 animate-spin" /> Processing...
                            </>
                        ) : (
                            "Confirm Cancellation"
                        )}
                    </Button>
                </div>
            </div>
        </div>
    );
}

export default function BookingsPage() {
    const router = useRouter();
    const { user, isWorker, isManager, isAdmin } = useAuth();
    const isWorkerOnly = isWorker && !isManager && !isAdmin;

    const [view, setView] = useState<"card" | "table">("table");
    const [activeTab, setActiveTab] = useState<"borrowing" | "lending">("borrowing");
    const userId = user?.id;
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [cancelTarget, setCancelTarget] = useState<any | null>(null);
    const [reviewTarget, setReviewTarget] = useState<any | null>(null);
    const [endBookingTarget, setEndBookingTarget] = useState<any | null>(null);
    const [weatherDelayTarget, setWeatherDelayTarget] = useState<any | null>(null);
    const [weatherDelayReason, setWeatherDelayReason] = useState("");
    const [weatherDelayLoading, setWeatherDelayLoading] = useState(false);
    const [cancelLoading, setCancelLoading] = useState(false);
    const [approveTarget, setApproveTarget] = useState<any | null>(null);
    const [coiTarget, setCoiTarget] = useState<any | null>(null);
    const [rejectTarget, setRejectTarget] = useState<any | null>(null);
    const [overtimeTarget, setOvertimeTarget] = useState<any | null>(null);
    const [profileWorker, setProfileWorker] = useState<WorkerData | null>(null);
    const [profileBooking, setProfileBooking] = useState<any | null>(null);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [profileLoadingId, setProfileLoadingId] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [contestTarget, setContestTarget] = useState<any | null>(null);
    const [contestActionLoading, setContestActionLoading] = useState(false);
    const [contestNotes, setContestNotes] = useState("");
    const [noShowTarget, setNoShowTarget] = useState<any | null>(null);
    const [noShowLoading, setNoShowLoading] = useState(false);
    const [noShowEvidenceNotes, setNoShowEvidenceNotes] = useState("");
    const { toast } = useToast();
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 12;

    const { data, isLoading: loading, mutate } = useSWR('/api/bookings', fetcher, {
        revalidateOnFocus: true,
        dedupingInterval: 0,
    });

    const bookings: any[] = data || [];

    const pendingLendingCount = useMemo(
        () => bookings.filter(b => b.is_lender && (b.status || '').toLowerCase() === 'pending').length,
        [bookings]
    );

    const pendingWorkerCount = useMemo(
        () => bookings.filter(b => b.is_worker && !b.worker_signed && ['pending', 'confirmed'].includes((b.status || '').toLowerCase())).length,
        [bookings]
    );

    const filteredBookings = useMemo(() => {
        return bookings.filter((b) => {
            const matchesTab = isWorkerOnly ? true : (activeTab === "lending" ? b.is_lender : !b.is_lender);
            const matchesSearch =
                !searchTerm ||
                (b.worker?.full_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (b.project?.name || "").toLowerCase().includes(searchTerm.toLowerCase());
            const effectiveStatus = (b.display_status || b.status || "").toLowerCase();
            const rawStatus = (b.status || "").toLowerCase();
            const filterLower = statusFilter.toLowerCase();
            const matchesStatus =
                filterLower === "all" ||
                effectiveStatus === filterLower ||
                rawStatus === filterLower ||
                (filterLower === "confirmed" && (effectiveStatus === "confirmed" || effectiveStatus === "company approved" || effectiveStatus === "employee approved")) ||
                (filterLower === "pending" && (effectiveStatus === "pending" || effectiveStatus === "company approved" || effectiveStatus === "employee approved"));
            return matchesTab && matchesSearch && matchesStatus;
        });
    }, [bookings, activeTab, searchTerm, statusFilter, isWorkerOnly]);

    useEffect(() => { setCurrentPage(1); }, [searchTerm, statusFilter, view, activeTab]);

    const totalPages = Math.ceil(filteredBookings.length / itemsPerPage);
    const currentBookings = filteredBookings.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const handleExportCSV = () => {
        const dataToExport = filteredBookings.map(b => ({
            Booking_ID: b.id.slice(0, 8),
            Worker: b.worker?.full_name || "Unknown",
            Project: b.project?.name || "N/A",
            Status: b.status,
            Start_Date: formatDateSafe(b.start_date),
            End_Date: formatDateSafe(b.end_date),
            Total_Amount: `$${(Number(b.total_amount) / 100).toFixed(2)}`,
            Role: b.is_lender ? "Lender" : "Borrower"
        }));

        const csv = Papa.unparse(dataToExport);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `bookings_export_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    useEffect(() => {
        const handleExportEvent = () => handleExportCSV();
        window.addEventListener('triggerBookingsExport', handleExportEvent);
        return () => window.removeEventListener('triggerBookingsExport', handleExportEvent);
    }, [filteredBookings]);

    const handleOpenWorkerProfile = async (booking: any) => {
        if (!booking?.worker_id) {
            toast({ title: "No worker assigned", description: "Worker profile is not available for this booking.", variant: "destructive" });
            return;
        }

        setProfileLoadingId(booking.id);
        try {
            const res = await fetch(`/api/marketplace/workers/${booking.worker_id}`);
            const data = await res.json();

            if (!res.ok || !data.worker) {
                // If detailed marketplace record not available, build a fallback WorkerData object
                const fallbackWorker: WorkerData = {
                    id: booking.worker_id,
                    user_id: booking.worker_id,
                    display_name: booking.worker?.full_name || "Worker",
                    photo_url: null,
                    home_zip_code: null,
                    lender_city: null,
                    lender_state: null,
                    primary_role: {
                        id: `role-${booking.id}`,
                        trade_name: booking.project?.name || "Tradesperson",
                        role_name: booking.project?.name || "General Laborer",
                        years_of_experience: 3,
                        average_rating: 5.0,
                        specialties: [],
                    },
                    secondary_roles: [],
                    certifications: [],
                    trade: "Tradesperson",
                    skills: [],
                    tools_equipment: null,
                    languages: null,
                    hourly_rate: Number(booking.hourly_rate || booking.total_amount ? (Number(booking.total_amount) / 800) : 45),
                    shifts_worked: 1,
                    on_time_pct: 100,
                    overall_rating: "5.0",
                    review_count: 0,
                    long_term_eligible: false,
                    same_day_opt_in: false,
                    reliability_score: 100,
                    avg_response_time_minutes: null,
                    minimum_shift_length_hours: 4,
                    start_date: booking.start_date,
                    end_date: booking.end_date,
                    available_dates: [booking.start_date].filter(Boolean),
                    blocked_dates: [],
                    conflict_dates: [],
                    distance: null,
                    lender_company_id: booking.lender_company_id || null,
                    lender_break_policy: null,
                    lender_lunch_policy: null,
                    lender_insurances: [],
                    fulfillment_score: null,
                    reliable_partner: false,
                };
                setProfileWorker(fallbackWorker);
            } else {
                setProfileWorker(data.worker);
            }
            setProfileBooking(booking);
            setIsProfileOpen(true);
        } catch (err: any) {
            toast({ title: "Error", description: err.message || "Failed to load worker profile.", variant: "destructive" });
        } finally {
            setProfileLoadingId(null);
        }
    };

    const handleCancelConfirm = async (
        fault: "borrower" | "lender",
        reason: string,
        reasonCode: string,
        weatherCategory?: string
    ) => {
        if (!cancelTarget) return;
        setCancelLoading(true);
        try {
            const res = await fetch("/api/bookings/cancel", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_id: cancelTarget.id,
                    fault,
                    reason,
                    reason_code: reasonCode,
                    evidence: weatherCategory ? { weatherCategory } : undefined,
                }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Cancel failed");
            toast({
                title: "Booking Cancelled",
                description: `Refund of $${result.refund_amount_usd} initiated. ${result.reason}`,
            });
            setCancelTarget(null);
            await mutate();
            globalMutate((key: any) => typeof key === 'string' && (key.startsWith('/api/employees') || key.startsWith('/api/marketplace')));
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
        setCancelLoading(false);
    };

    const handleApprove = async (signatureRole: 'LENDER_ADMIN' | 'WORKER') => {
        if (!approveTarget) return;
        setActionLoading(true);
        try {
            const res = await fetch("/api/bookings/approve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId: approveTarget.id, signatureRole }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Approval failed");
            toast({ title: "Booking Signed", description: `Signature recorded for ${signatureRole}.` });
            setApproveTarget(null);
            await mutate();
            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event('bookingsUpdated'));
            }
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
        setActionLoading(false);
    };

    const handleReject = async () => {
        if (!rejectTarget) return;
        setActionLoading(true);
        try {
            const res = await fetch("/api/bookings/reject", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId: rejectTarget.id }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Rejection failed");
            toast({ title: "Booking Rejected", description: "Payment hold has been cancelled." });
            setRejectTarget(null);
            await mutate();
            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event('bookingsUpdated'));
            }
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
        setActionLoading(false);
    };

    const handleWeatherDelay = async () => {
        if (!weatherDelayTarget) return;
        setWeatherDelayLoading(true);
        try {
            const res = await fetch("/api/bookings/weather-delay", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    bookingId: weatherDelayTarget.id,
                    reason: weatherDelayReason
                }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Failed to record weather delay");
            toast({ title: "Weather Delay Recorded", description: "Lending company has been notified.", variant: "success" });
            setWeatherDelayTarget(null);
            setWeatherDelayReason("");
            await mutate();
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setWeatherDelayLoading(false);
        }
    };

    const handleContestResolution = async (action: 'accept' | 'contest') => {
        if (!contestTarget) return;
        setContestActionLoading(true);
        try {
            const res = await fetch(`/api/bookings/${contestTarget.id}/contest`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action,
                    evidence_notes: contestNotes.trim() || undefined,
                }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Failed to process contest resolution");
            toast({
                title: action === 'accept' ? "Settlement Accepted" : "Contest Registered",
                description: action === 'accept'
                    ? "Financial distributions processed immediately."
                    : "Dispute submitted to admin evidence locker for investigation.",
                variant: action === 'accept' ? "default" : "destructive",
            });
            setContestTarget(null);
            setContestNotes("");
            await mutate();
        } catch (err: any) {
            toast({ title: "Contest Error", description: err.message, variant: "destructive" });
        } finally {
            setContestActionLoading(false);
        }
    };

    const handleReportNoShow = async () => {
        if (!noShowTarget) return;
        setNoShowLoading(true);
        try {
            const res = await fetch(`/api/bookings/${noShowTarget.id}/no-show`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    type: "worker_no_show",
                    evidence_notes: noShowEvidenceNotes.trim() || undefined,
                }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Failed to submit No-Show report");
            toast({
                title: "Worker No-Show Reported",
                description: "4-hour contest window activated for Lender. Full refund hold initiated.",
            });
            setNoShowTarget(null);
            setNoShowEvidenceNotes("");
            await mutate();
        } catch (err: any) {
            toast({ title: "No-Show Error", description: err.message, variant: "destructive" });
        } finally {
            setNoShowLoading(false);
        }
    };

    const statusBadgeClass = (status: string, disruptionStatus?: string) => {
        if (disruptionStatus === "Pending_Contest") {
            return "bg-amber-100 text-amber-900 border border-amber-300 animate-pulse";
        }
        if (disruptionStatus === "Disputed") {
            return "bg-purple-100 text-purple-900 border border-purple-300";
        }
        const s = status?.toLowerCase();
        switch (s) {
            case "confirmed":
            case "active":
                return "bg-green-50 text-green-600 border border-green-100";
            case "company approved":
                return "bg-blue-50 text-blue-700 border border-blue-200";
            case "employee approved":
                return "bg-amber-50 text-amber-700 border border-amber-200";
            case "pending":
                return "bg-orange-50 text-orange-500 border border-orange-100";
            case "completed":
                return "bg-blue-50 text-blue-600 border border-blue-100";
            case "cancelled":
                return "bg-red-50 text-red-500 border border-red-100";
            default:
                return "bg-gray-100 text-text-tertiary border border-card-border";
        }
    };

    const isBookingSlaExpired = (booking: any): boolean => {
        if (!booking) return false;
        if (booking.sla_timed_out) return true;
        if (['cancelled', 'completed', 'active'].includes(booking.status?.toLowerCase())) return false;
        if (booking.sla_deadline_at) {
            return new Date().getTime() >= new Date(booking.sla_deadline_at).getTime();
        }
        return false;
    };

    return (
        <div className="w-full space-y-dynamic">
            {/* Cancel Dialog */}
            {cancelTarget && (
                <CancelDialog
                    booking={cancelTarget}
                    onClose={() => setCancelTarget(null)}
                    onConfirm={handleCancelConfirm}
                    loading={cancelLoading}
                />
            )}

            {/* Leave Review Dialog */}
            {reviewTarget && (
                <LeaveReviewDialog
                    open={!!reviewTarget}
                    onOpenChange={(open) => !open && setReviewTarget(null)}
                    bookingId={reviewTarget.id}
                    workerId={reviewTarget.worker_id}
                    workerName={reviewTarget.worker?.full_name || "Unknown Worker"}
                />
            )}

            {/* End Booking / Disruption Dialog */}
            {endBookingTarget && (
                <EndBookingModal
                    open={!!endBookingTarget}
                    onOpenChange={(open) => !open && setEndBookingTarget(null)}
                    booking={endBookingTarget}
                    onSuccess={() => { mutate(); setEndBookingTarget(null); }}
                />
            )}

            {/* 4-Hour Contest Resolution Modal (§10.1 & §14) */}
            {contestTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center text-amber-700">
                                <Clock size={20} />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-900 text-base">4-Hour Contest Window Resolution</h3>
                                <p className="text-xs text-text-secondary">Booking #{contestTarget.id.slice(0, 8)}</p>
                            </div>
                        </div>

                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1.5">
                            <p className="font-semibold">
                                Reason Reported: <span className="font-bold text-amber-950">{contestTarget.contest_details?.reason_code || "Disruption / Early Departure"}</span>
                            </p>
                            <p className="text-[11px] leading-relaxed">
                                A mid-shift disruption or early departure was logged. You have 4 hours to review the settlement terms. If uncontested, the system auto-settles when the timer expires.
                            </p>
                        </div>

                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 flex items-center justify-between gap-3">
                            <div className="space-y-0.5">
                                <p className="font-semibold flex items-center gap-1.5 text-blue-950">
                                    <MessageSquare size={14} className="text-blue-700" />
                                    Encourage Direct Communication
                                </p>
                                <p className="text-[11px] text-blue-800 leading-snug">
                                    Discuss the situation directly with the {contestTarget.is_lender ? "borrower & worker" : "lender & worker"} before finalizing a dispute.
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                    const otherCoId = contestTarget.is_lender ? contestTarget.borrower_company_id : contestTarget.lender_company_id;
                                    const wId = contestTarget.worker_id;
                                    setContestTarget(null);
                                    router.push(`/app/messages?other_company_id=${otherCoId}&worker_id=${wId}&booking_id=${contestTarget.id}`);
                                }}
                                className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold shrink-0 flex items-center gap-1.5 cursor-pointer shadow-xs"
                            >
                                <MessageSquare size={13} />
                                Open Chat
                            </Button>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-700">Contest Notes / Evidence (Required if Contesting)</label>
                            <textarea
                                value={contestNotes}
                                onChange={(e) => setContestNotes(e.target.value)}
                                placeholder="State why this disruption should be contested..."
                                className="w-full border border-card-border rounded-lg p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                                rows={3}
                            />
                        </div>

                        <div className="flex gap-2.5 pt-2">
                            <Button
                                variant="outline"
                                className="flex-1 text-xs"
                                onClick={() => { setContestTarget(null); setContestNotes(""); }}
                                disabled={contestActionLoading}
                            >
                                Close
                            </Button>
                            <Button
                                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-xs text-white"
                                onClick={() => handleContestResolution('accept')}
                                disabled={contestActionLoading}
                            >
                                {contestActionLoading ? <Loader2 size={13} className="animate-spin mr-1" /> : null}
                                Accept Settlement
                            </Button>
                            <Button
                                className="flex-1 bg-red-600 hover:bg-red-700 text-xs text-white"
                                onClick={() => handleContestResolution('contest')}
                                disabled={contestActionLoading || !contestNotes.trim()}
                            >
                                {contestActionLoading ? <Loader2 size={13} className="animate-spin mr-1" /> : null}
                                Contest Disruption
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Report No-Show Modal (§12.1.2) */}
            {noShowTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center text-red-700">
                                <AlertTriangle size={20} />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-900 text-base">Report Worker No-Show</h3>
                                <p className="text-xs text-text-secondary">Booking #{noShowTarget.id.slice(0, 8)} · {noShowTarget.worker?.full_name}</p>
                            </div>
                        </div>

                        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-950 space-y-1.5">
                            <p className="font-semibold flex items-center gap-1.5">
                                <Clock size={13} className="text-red-600" />
                                30-Minute Check-In Threshold Enforced
                            </p>
                            <p className="text-[11px] text-red-900 leading-relaxed">
                                Worker has not clocked in 30+ minutes past the scheduled shift start time. Reporting a No-Show initiates a full refund to the borrower and activates a 4-hour contest window for the lender.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-700">On-Site Evidence / Notes (Optional)</label>
                            <textarea
                                value={noShowEvidenceNotes}
                                onChange={(e) => setNoShowEvidenceNotes(e.target.value)}
                                placeholder="e.g. Worker did not arrive at muster point; multiple call attempts unanswered..."
                                className="w-full border border-card-border rounded-lg p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-red-400"
                                rows={3}
                            />
                        </div>

                        <div className="flex gap-2.5 pt-2">
                            <Button
                                variant="outline"
                                className="flex-1 text-xs"
                                onClick={() => { setNoShowTarget(null); setNoShowEvidenceNotes(""); }}
                                disabled={noShowLoading}
                            >
                                Cancel
                            </Button>
                            <Button
                                className="flex-1 bg-red-600 hover:bg-red-700 text-xs text-white"
                                onClick={handleReportNoShow}
                                disabled={noShowLoading}
                            >
                                {noShowLoading ? <Loader2 size={13} className="animate-spin mr-1" /> : <AlertTriangle size={13} className="mr-1" />}
                                Submit No-Show
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* COI Verification Modal — v3.0 spec */}
            {coiTarget && (
                <CoiVerificationModal
                    booking={{
                        id: coiTarget.id,
                        start_date: coiTarget.start_date,
                        end_date: coiTarget.end_date,
                        worker_name: coiTarget.worker?.full_name,
                        sla_type: coiTarget.sla_type || 'STANDARD_PLANNED',
                        sla_deadline_at: coiTarget.sla_deadline_at || new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                        borrower_insurance_url: coiTarget.borrower_insurance_url || null,
                        borrower_company_name: coiTarget.borrower_company?.name || coiTarget.borrower_company_name,
                        booking_type: coiTarget.booking_type,
                        shift_start_time: coiTarget.shift_start_time,
                        shift_end_time: coiTarget.shift_end_time,
                        earliest_start_at: coiTarget.earliest_start_at,
                        recall_notice_days: coiTarget.lender_company?.long_term_recall_notice_days || coiTarget.termination_notice_days || 3,
                        sla_timed_out: coiTarget.sla_timed_out,
                    }}
                    onVerified={() => {
                        setCoiTarget(null);
                        mutate();
                    }}
                    onClose={() => setCoiTarget(null)}
                />
            )}

            {/* Request Overtime Modal */}
            {overtimeTarget && (
                <RequestOvertimeModal
                    open={!!overtimeTarget}
                    onOpenChange={(open) => !open && setOvertimeTarget(null)}
                    booking={overtimeTarget}
                    onSuccess={() => { mutate(); setOvertimeTarget(null); }}
                />
            )}

            {/* Worker Profile Modal (without right-side booking rail) */}
            {profileWorker && (
                <WorkerProfileModal
                    worker={profileWorker}
                    booking={profileBooking}
                    isOpen={isProfileOpen}
                    onClose={() => {
                        setIsProfileOpen(false);
                        setProfileWorker(null);
                        setProfileBooking(null);
                    }}
                    hideBookingRail={true}
                />
            )}

            {/* Unified Booking Approval Modal (Lender Admin, Worker, Dual-Capacity) */}
            {approveTarget && (
                <BookingApprovalModal
                    booking={approveTarget}
                    isOpen={!!approveTarget}
                    onClose={() => setApproveTarget(null)}
                    onSuccess={() => {
                        mutate();
                        setApproveTarget(null);
                        if (typeof window !== "undefined") {
                            window.dispatchEvent(new Event('bookingsUpdated'));
                        }
                    }}
                    userId={userId || ""}
                    isAdminOrManager={Boolean(isAdmin || isManager)}
                />
            )}

            
            {rejectTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">
                        <h3 className="text-lg font-bold text-gray-900">
                            {rejectTarget.worker_id === userId ? "Decline Dispatch Assignment" : "Reject Booking"}
                        </h3>
                        <p className="text-sm text-text-secondary">
                            {rejectTarget.worker_id === userId
                                ? "Are you sure you want to decline this dispatch assignment? The booking request will be cancelled and both companies will be notified."
                                : <>Are you sure you want to reject this booking for <strong>{rejectTarget.worker?.full_name}</strong>? The authorized payment will be cancelled.</>}
                        </p>
                        <div className="flex gap-3 pt-2">
                            <Button variant="outline" className="flex-1" onClick={() => setRejectTarget(null)} disabled={actionLoading}>Cancel</Button>
                            <Button className="flex-1 bg-red-600 hover:bg-red-700 " onClick={handleReject} disabled={actionLoading}>
                                {actionLoading ? <Loader2 className="animate-spin w-4 h-4 mr-2" /> : <X className="w-4 h-4 mr-2" />}
                                {rejectTarget.worker_id === userId ? "Decline" : "Reject"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Weather Delay Modal — Legal.md §7 */}
            {weatherDelayTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
                        <div className="flex items-center gap-2.5">
                            <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                                <CloudRain size={18} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-gray-900">Report Weather Delay</h3>
                                <p className="text-xs text-text-secondary">Booking #{weatherDelayTarget.id.slice(0, 8)}</p>
                            </div>
                        </div>
                        <p className="text-xs text-text-secondary">
                            Reporting a weather delay notifies the Lending Company that work is paused due to unsafe or inclement weather conditions.
                        </p>
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-700">Reason / Notes (optional)</label>
                            <input
                                type="text"
                                placeholder="e.g. Heavy rain, site inaccessible, lightning risk"
                                value={weatherDelayReason}
                                onChange={(e) => setWeatherDelayReason(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-card-border text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                        </div>
                        <div className="flex gap-3 pt-2">
                            <Button variant="outline" className="flex-1 text-xs" onClick={() => { setWeatherDelayTarget(null); setWeatherDelayReason(""); }} disabled={weatherDelayLoading}>
                                Cancel
                            </Button>
                            <Button className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs text-white" onClick={handleWeatherDelay} disabled={weatherDelayLoading}>
                                {weatherDelayLoading ? <Loader2 className="animate-spin w-3.5 h-3.5 mr-1.5" /> : <CloudRain className="w-3.5 h-3.5 mr-1.5" />}
                                Submit Weather Delay
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Actions removed (moved to header) */}

            {/* Tabs / Worker Banner */}
            {isWorkerOnly ? (
                <div className="p-4 bg-white rounded-xl border border-card-border shadow-xs flex items-center justify-between">
                    <div>
                        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <Calendar className="text-primary h-5 w-5" />
                            My Scheduled Bookings
                            {pendingWorkerCount > 0 && (
                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold bg-orange-500 text-white leading-none">
                                    {pendingWorkerCount}
                                </span>
                            )}
                        </h1>
                        <p className="text-xs text-text-secondary">View your upcoming and past marketplace project assignments.</p>
                    </div>
                </div>
            ) : (
                <div className="border-b border-card-border">
                    <nav className="-mb-px flex space-x-8">
                        <button
                            onClick={() => setActiveTab("borrowing")}
                            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                                activeTab === "borrowing"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-text-secondary hover:text-text-secondary hover:border-table-border"
                            }`}
                        >
                            Borrowing
                        </button>
                        <button
                            onClick={() => setActiveTab("lending")}
                            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm transition-colors flex items-center gap-2 ${
                                activeTab === "lending"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-text-secondary hover:text-text-secondary hover:border-table-border"
                            }`}
                        >
                            Lending
                            {pendingLendingCount > 0 && (
                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-orange-500 text-white leading-none">
                                    {pendingLendingCount}
                                </span>
                            )}
                        </button>
                    </nav>
                </div>
            )}

            {/* 4-Hour Disruption & No-Show Contest Window Alert Banner (§10.1 & §14) */}
            {bookings.some((b: any) => b.disruption_status === 'Pending_Contest') && (
                <div className="bg-amber-500/10 border-2 border-amber-500/30 rounded-xl p-4 flex flex-col gap-3 text-amber-950">
                    {bookings.filter((b: any) => b.disruption_status === 'Pending_Contest').map((b: any) => {
                        const deadline = b.contest_deadline_at ? new Date(b.contest_deadline_at) : null;
                        const isClaimedByMe = b.contest_details?.claimed_by === userId;
                        const isWorkerNoShow = b.contest_details?.claim_type === 'worker_no_show';
                        const isExpired = deadline ? deadline.getTime() <= Date.now() : false;

                        // Format deadline with full date + time for clarity across day boundaries
                        const deadlineFormatted = deadline ? (
                            new Date().toDateString() === deadline.toDateString()
                                ? `today at ${deadline.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                : `${deadline.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${deadline.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        ) : "4 hours";

                        return (
                            <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-300/40 last:border-b-0 pb-2 last:pb-0">
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                                        <Clock size={18} />
                                    </div>
                                    <div>
                                        <p className="font-bold text-sm text-gray-950 flex items-center gap-2">
                                            {isWorkerNoShow ? "🚨 Worker No-Show Reported — 4-Hour Contest Window" : "⏳ 4-Hour Financial Contest Window Active"}
                                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                                isExpired ? "bg-red-200 text-red-900" : "bg-amber-200 text-amber-900"
                                            }`}>
                                                {isExpired ? "Window Expired" : "Active Hold"}
                                            </span>
                                        </p>
                                        <p className="text-xs text-amber-900/90 mt-0.5">
                                            Booking #{b.id.slice(0, 8)} ({b.worker?.full_name}):{" "}
                                            {isExpired ? (
                                                <strong>
                                                    Contest window expired on {deadlineFormatted}. Settling claim...
                                                </strong>
                                            ) : (
                                                <strong>
                                                    {b.is_lender ? "Lender" : "Borrower"} has until {deadlineFormatted} to contest or accept settlement.
                                                </strong>
                                            )}{" "}
                                            Uncontested claims will auto-execute full refund and deductions at expiration.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="border-amber-600/40 text-amber-900 hover:bg-amber-100 text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                                        onClick={() => {
                                            const otherCoId = b.is_lender ? b.borrower_company_id : b.lender_company_id;
                                            const wId = b.worker_id;
                                            router.push(`/app/messages?other_company_id=${otherCoId}&worker_id=${wId}&booking_id=${b.id}`);
                                        }}
                                        title="Open 3-Party Chat (Borrower, Lender, Worker)"
                                    >
                                        <MessageSquare size={13} />
                                        Chat Thread
                                    </Button>
                                    <Button
                                        size="sm"
                                        className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs"
                                        onClick={() => setContestTarget(b)}
                                    >
                                        Review #{b.id.slice(0, 8)}
                                    </Button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Unified Filter Bar */}
            <div className="flex items-stretch bg-white rounded-lg border border-card-border shadow-sm overflow-hidden mb-dynamic overflow-x-auto">
                {/* Search */}
                <div className="flex items-center flex-1 min-w-[200px] px-3">
                    <Search className="h-4 w-4 text-text-tertiary flex-shrink-0" />
                    <input
                        type="text"
                        placeholder="Search by project name or status..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-transparent focus:outline-none"
                    />
                </div>

                {/* Divider */}
                <div className="w-px bg-gray-200 self-stretch" />

                {/* Status filter */}
                <div className="flex items-center">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className="flex items-center h-full px-4 py-2.5 gap-2 text-sm text-text-tertiary bg-transparent hover:text-text-secondary transition-colors focus:outline-none">
                                <span>{statusFilter === "All" ? "All Statuses" : statusFilter}</span>
                                <ChevronDown size={14} className="text-text-secondary" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 bg-white border border-card-border rounded-lg shadow-lg py-1">
                            {["All", "Confirmed", "Pending", "Completed", "Cancelled"].map(status => (
                                <DropdownMenuItem 
                                    key={status}
                                    onSelect={() => setStatusFilter(status)}
                                    className="flex items-center w-full px-3 py-2 text-sm text-text-secondary hover:bg-gray-100 transition-colors cursor-pointer"
                                >
                                    {status === "All" ? "All Statuses" : status}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Divider */}
                <div className="w-px bg-gray-200 self-stretch" />

                {/* View toggle */}
                <div className="flex items-center">
                    <button onClick={() => setView("card")} className={`p-2.5 transition-colors ${view === "card" ? "text-primary bg-primary/5" : "text-text-tertiary hover:text-text-tertiary"}`} title="Card view">
                        <LayoutGrid className="h-4 w-4" />
                    </button>
                    <div className="w-px bg-gray-200 self-stretch" />
                    <button onClick={() => setView("table")} className={`p-2.5 transition-colors ${view === "table" ? "text-primary bg-primary/5" : "text-text-tertiary hover:text-text-tertiary"}`} title="Table view">
                        <List className="h-4 w-4" />
                    </button>
                </div>
            </div>

            <TablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredBookings.length}
                itemsPerPage={itemsPerPage}
                itemLabel="bookings"
                onPageChange={setCurrentPage}
            />

            {/* Card View */}
            {view === "card" ? (
                <div className="grid gap-dynamic" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                    {loading ? (
                        <div className="col-span-full text-center py-12 text-text-secondary">Loading...</div>
                    ) : currentBookings.length === 0 ? (
                        <div className="col-span-full text-center py-12 bg-gray-50 rounded-lg border border-dashed">
                            <p className="text-muted-foreground">{bookings.length === 0 ? "No bookings found." : "No matches."}</p>
                        </div>
                    ) : currentBookings.map((booking) => (
                        <Card key={booking.id} noPadding={true} className="p-dynamic border border-card-border hover:shadow-md transition-all">
                            <div className="flex justify-between items-start mb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => handleOpenWorkerProfile(booking)}
                                        className="h-10 w-10 rounded-full bg-primary/10 hover:bg-primary/20 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0 transition-colors cursor-pointer"
                                        title="View Worker Profile"
                                    >
                                        {profileLoadingId === booking.id ? (
                                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                        ) : (
                                            booking.worker?.full_name?.charAt(0) || "W"
                                        )}
                                    </button>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <p className="font-bold text-gray-900 truncate">{booking.project?.name || "Marketplace Booking"}</p>
                                        </div>
                                        <div className="flex items-center gap-2 text-sm text-text-secondary">
                                            <button
                                                type="button"
                                                onClick={() => handleOpenWorkerProfile(booking)}
                                                className="font-bold text-xs text-primary hover:underline cursor-pointer"
                                                title="View Worker Profile"
                                            >
                                                #{booking.id.slice(0, 8)}
                                            </button>
                                            <span>•</span>
                                            <span className="truncate">{booking.borrower_company?.name || "Client Company"}</span>
                                        </div>
                                    </div>
                                </div>
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${statusBadgeClass(booking.display_status || booking.status, booking.disruption_status)}`}>
                                    {booking.disruption_status === 'Pending_Contest' ? '⏳ 4h Contest Hold' : booking.disruption_status === 'Disputed' ? '⚠️ Disputed' : (booking.display_status || booking.status)}
                                </span>
                            </div>
                            <div className="space-y-3 text-sm">
                                <div className="flex items-start text-text-secondary">
                                    <MapPin className="h-4 w-4 mr-2 mt-0.5 flex-shrink-0" />
                                    {(() => {
                                        const { street, cityStateZip } = splitProjectAddress(booking.project);
                                        if (!street && !cityStateZip) {
                                            return <span className="truncate">{booking.project?.name || "Project Site"}</span>;
                                        }
                                        return (
                                            <div className="min-w-0">
                                                {street && <p className="truncate">{street}</p>}
                                                {cityStateZip && <p className="text-xs text-text-tertiary truncate">{cityStateZip}</p>}
                                            </div>
                                        );
                                    })()}
                                </div>
                                <div className="flex items-start text-text-secondary">
                                    <Calendar className="h-4 w-4 mr-2 mt-0.5 flex-shrink-0" />
                                    {(() => {
                                        const isSingleDay = checkIsSingleDayBooking(booking);
                                        const hours = computeShiftHours(booking.shift_start_time, booking.shift_end_time);
                                        const hoursFormatted = hours ? `${hours} ${hours === 1 ? 'hr' : 'hrs'}` : '';

                                        if (isSingleDay) {
                                            let shiftDetails = '';
                                            if (booking.shift_start_time && booking.shift_end_time) {
                                                shiftDetails = ` • ${formatTime12(booking.shift_start_time)} – ${formatTime12(booking.shift_end_time)}`;
                                            } else if (booking.sla_type === 'SAME_DAY_EMERGENCY' && booking.earliest_start_at) {
                                                shiftDetails = ` • Earliest ${formatTime12(booking.earliest_start_at)}`;
                                            }
                                            return (
                                                <span>
                                                    {formatDateSafe(booking.start_date)}{shiftDetails}{hoursFormatted ? ` (${hoursFormatted})` : ''}
                                                </span>
                                            );
                                        }

                                        return (
                                            <span>
                                                {formatDateSafe(booking.start_date)} - {formatDateSafe(booking.end_date)}
                                                {booking.shift_start_time && booking.shift_end_time ? ` • ${formatTime12(booking.shift_start_time)} – ${formatTime12(booking.shift_end_time)}` : ''}
                                            </span>
                                        );
                                    })()}
                                </div>
                                {(booking.primary_site_contact || booking.ot_terms_snapshot?.assigned_supervisor_name) && (
                                    <div className="flex items-start text-text-secondary text-xs">
                                        <UserCheck className="h-3.5 w-3.5 mr-2 mt-0.5 flex-shrink-0 text-blue-600" />
                                        <span className="truncate">
                                            Supervisor: <strong className="text-gray-900">{booking.primary_site_contact?.full_name || booking.ot_terms_snapshot?.assigned_supervisor_name}</strong>
                                            {(booking.primary_site_contact?.mobile_number || booking.ot_terms_snapshot?.assigned_supervisor_phone) && (
                                                <span className="text-gray-500 ml-1">
                                                    ({booking.primary_site_contact?.mobile_number || booking.ot_terms_snapshot?.assigned_supervisor_phone})
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between items-center pt-3 border-t mt-3">
                                    {/* Worker Approval & Status Actions (Only when user is NOT in dual capacity pending review) */}
                                    {booking.worker_id === userId && (
                                        <div className="flex items-center gap-1.5">
                                            {booking.worker_signed ? (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                    <Check size={12} /> Accepted
                                                </span>
                                            ) : isBookingSlaExpired(booking) ? (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                                                    <X size={12} /> SLA Expired
                                                </span>
                                            ) : (['pending', 'confirmed'].includes(booking.status?.toLowerCase()) && booking.status?.toLowerCase() !== 'cancelled') ? (
                                                // When user is both Lender Admin/Manager and Worker and booking is Pending, suppress duplicate blue button so only the single review button appears
                                                !(booking.is_lender && booking.status?.toLowerCase() === "pending" && (isAdmin || isManager)) ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            onClick={() => setApproveTarget(booking)}
                                                            className="text-xs text-white bg-primary hover:bg-primary/90 font-semibold px-4 py-1.5 rounded-full shadow-xs flex items-center gap-1.5 transition-colors"
                                                            title="Review & Accept Worker Dispatch Assignment"
                                                        >
                                                            <Check size={13} /> Review &amp; Accept
                                                        </button>
                                                        <button
                                                            onClick={() => setRejectTarget(booking)}
                                                            className="text-red-600 hover:text-red-800 transition-colors p-1.5 rounded-full hover:bg-red-50"
                                                            title="Decline Dispatch Assignment"
                                                        >
                                                            <X size={16} />
                                                        </button>
                                                    </div>
                                                ) : null
                                            ) : null}
                                        </div>
                                    )}

                                    {!isWorkerOnly && (
                                        <span className="font-bold text-gray-900">{formatBookingTotal(booking.total_amount)}</span>
                                    )}
                                    {!isWorkerOnly && booking.status === "Active" && !['Pending_Contest', 'Disputed'].includes(booking.disruption_status) && (
                                        <div className="flex items-center gap-1.5">
                                            {!booking.is_lender && (
                                                <button
                                                    onClick={() => setWeatherDelayTarget(booking)}
                                                    className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 bg-blue-50 px-2 py-1 rounded"
                                                    title="Report weather delay for this booking"
                                                >
                                                    <CloudRain size={12} /> Weather Delay
                                                </button>
                                            )}
                                            {!booking.is_lender && (
                                                <button
                                                    onClick={() => setNoShowTarget(booking)}
                                                    className="text-xs text-red-600 hover:text-red-800 font-medium flex items-center gap-1 bg-red-50 px-2 py-1 rounded"
                                                    title="Report Worker No-Show (30+ minutes past shift start)"
                                                >
                                                    <UserX size={12} /> No-Show
                                                </button>
                                            )}
                                            <button
                                                onClick={() => setEndBookingTarget(booking)}
                                                className="text-xs text-orange-600 hover:text-orange-800 font-medium flex items-center gap-1 bg-orange-50 px-2 py-1 rounded"
                                                title="Report Mid-Shift Disruption / End Shift Early"
                                            >
                                                <AlertTriangle size={12} /> End Shift / Disruption
                                            </button>
                                        </div>
                                    )}

                                    {!isWorkerOnly && booking.status === "Pending" && booking.is_lender && (
                                        isBookingSlaExpired(booking) ? (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                                                <X size={12} /> SLA Expired
                                            </span>
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setApproveTarget(booking)}
                                                    className="text-xs text-white bg-primary hover:bg-primary/90 font-semibold px-4 py-1.5 rounded-full shadow-xs flex items-center gap-1.5 transition-colors"
                                                    title="Review & Accept Booking"
                                                >
                                                    <span>Review &amp; Accept</span>
                                                </button>
                                                <button
                                                    onClick={() => setRejectTarget(booking)}
                                                    className="text-xs text-red-600 hover:text-red-800 font-medium px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 transition-colors"
                                                >
                                                    Reject
                                                </button>
                                            </div>
                                        )
                                    )}

                                    {!isWorkerOnly && booking.status?.toLowerCase() === "pending" && !booking.is_lender && (
                                        <span className="text-[10px] text-text-tertiary font-medium bg-gray-100 px-2 py-1 rounded">Awaiting Approval</span>
                                    )}

                                    {!isWorkerOnly && !booking.is_lender && ['confirmed', 'active'].includes(booking.status?.toLowerCase()) && (
                                        <button
                                            onClick={() => setOvertimeTarget(booking)}
                                            className="text-xs text-primary hover:text-primary/80 font-semibold flex items-center gap-1 bg-primary/5 hover:bg-primary/10 px-2.5 py-1 rounded border border-primary/20 transition-colors"
                                            title="Request Overtime"
                                        >
                                            <Clock size={12} /> Overtime
                                        </button>
                                    )}

                                    {!isWorkerOnly && !booking.is_lender && !['cancelled', 'completed'].includes(booking.status?.toLowerCase()) && (
                                        booking.status?.toLowerCase() === 'active' ? (
                                            <button
                                                onClick={() => setCancelTarget(booking)}
                                                className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 bg-blue-50 px-2 py-1 rounded border border-blue-200"
                                                title="Send worker back during trial period"
                                            >
                                                🛡️ Send Back (Trial)
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => setCancelTarget(booking)}
                                                className="text-xs text-red-500 hover:text-red-700 font-medium flex items-center gap-1"
                                            >
                                                <X size={12} /> Cancel
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>
            ) : (
                /* Table View */
                <Card noPadding={true} className="shadow-sm border border-card-border overflow-hidden rounded-lg">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-table-header border-b border-table-border text-xs font-semibold text-text-secondary">
                                <tr>
                                    <th className="px-dynamic py-3">Booking ID</th>
                                    <th className="px-dynamic py-3">Project</th>
                                    <th className="px-dynamic py-3">{isWorkerOnly ? "Borrower" : (activeTab === "borrowing" ? "Lending Company" : "Borrowing Company")}</th>
                                    {!isWorkerOnly && <th className="px-dynamic py-3">{activeTab === "borrowing" ? "Worker" : "Employee"}</th>}
                                    <th className="px-dynamic py-3 hidden md:table-cell">Schedule</th>
                                    {!isWorkerOnly && <th className="px-dynamic py-3 hidden lg:table-cell">Total</th>}
                                    <th className="px-dynamic py-3">Status</th>
                                    <th className="px-dynamic py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-table-border bg-white">
                                {loading ? (
                                    <tr><td colSpan={isWorkerOnly ? 6 : 8} className="px-6 py-12 text-center text-text-secondary">Loading...</td></tr>
                                ) : currentBookings.length === 0 ? (
                                    <tr><td colSpan={isWorkerOnly ? 6 : 8} className="px-6 py-12 text-center text-text-secondary">{bookings.length === 0 ? "No bookings found." : "No matches."}</td></tr>
                                ) : currentBookings.map((booking) => (
                                    <tr key={booking.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-dynamic py-3">
                                            <button
                                                type="button"
                                                onClick={() => handleOpenWorkerProfile(booking)}
                                                disabled={profileLoadingId === booking.id}
                                                className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline hover:text-primary/80 focus:outline-none transition-colors cursor-pointer text-left"
                                                title="View Worker Profile"
                                            >
                                                {profileLoadingId === booking.id && (
                                                    <Loader2 className="w-3 h-3 animate-spin text-primary" />
                                                )}
                                                <span>#{booking.id.slice(0, 8)}</span>
                                            </button>
                                        </td>
                                        <td className="px-dynamic py-3">
                                            {(() => {
                                                const { street, cityStateZip } = splitProjectAddress(booking.project);
                                                return (
                                                    <div className="leading-tight">
                                                        <p className="font-medium text-gray-900 truncate max-w-[190px]">{booking.project?.name || "Marketplace Booking"}</p>
                                                        {street && <p className="text-xs text-text-secondary truncate max-w-[190px]">{street}</p>}
                                                        {cityStateZip && <p className="text-xs text-text-tertiary truncate max-w-[190px]">{cityStateZip}</p>}
                                                    </div>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-dynamic py-3">
                                            <span className="font-medium text-gray-900">
                                                {isWorkerOnly
                                                    ? booking.borrower_company?.name || booking.lender_company?.name || "Client"
                                                    : (activeTab === "borrowing" 
                                                        ? booking.lender_company?.name || "Independent" 
                                                        : booking.borrower_company?.name || "Unknown")}
                                            </span>
                                        </td>
                                        {!isWorkerOnly && (
                                            <td className="px-dynamic py-3">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenWorkerProfile(booking)}
                                                    className="flex items-center gap-3 group text-left cursor-pointer"
                                                    title="View Worker Profile"
                                                >
                                                    <div className="h-8 w-8 rounded-full bg-primary/10 group-hover:bg-primary/20 flex items-center justify-center text-primary font-bold text-xs shrink-0 transition-colors">
                                                        {booking.worker?.full_name?.charAt(0) || "W"}
                                                    </div>
                                                    <div>
                                                        <p className="font-medium text-primary group-hover:underline">{booking.worker?.full_name || "Unknown"}</p>
                                                    </div>
                                                </button>
                                            </td>
                                        )}
                                        <td className="px-6 py-3 hidden md:table-cell">
                                            {(() => {
                                                const isSingleDay = checkIsSingleDayBooking(booking);
                                                const hours = computeShiftHours(booking.shift_start_time, booking.shift_end_time);
                                                const hoursFormatted = hours ? `${hours} ${hours === 1 ? 'hr' : 'hrs'}` : '';

                                                if (isSingleDay) {
                                                    let shiftDetails = '';
                                                    if (booking.shift_start_time && booking.shift_end_time) {
                                                        shiftDetails = `${formatTime12(booking.shift_start_time)} – ${formatTime12(booking.shift_end_time)}${hoursFormatted ? ` (${hoursFormatted})` : ''}`;
                                                    } else if (booking.sla_type === 'SAME_DAY_EMERGENCY' && booking.earliest_start_at) {
                                                        shiftDetails = `Earliest ${formatTime12(booking.earliest_start_at)}${hoursFormatted ? ` • ${hoursFormatted}` : ''}`;
                                                    } else if (hoursFormatted) {
                                                        shiftDetails = `${hoursFormatted} shift`;
                                                    }

                                                    return (
                                                        <div>
                                                            <p className="font-medium text-gray-900">
                                                                {formatDateSafe(booking.start_date)}
                                                            </p>
                                                            {shiftDetails && (
                                                                <p className="text-xs text-text-tertiary">
                                                                    {shiftDetails}
                                                                </p>
                                                            )}
                                                        </div>
                                                    );
                                                }

                                                let subText = '';
                                                if (booking.shift_start_time && booking.shift_end_time) {
                                                    subText = `${formatTime12(booking.shift_start_time)} – ${formatTime12(booking.shift_end_time)}${hoursFormatted ? ` (${hoursFormatted}/day)` : ''}`;
                                                }
                                                return (
                                                    <div>
                                                        <p className="font-medium text-gray-900">
                                                            {formatDateSafe(booking.start_date)} – {formatDateSafe(booking.end_date)}
                                                        </p>
                                                        {subText && (
                                                            <p className="text-xs text-text-tertiary">
                                                                {subText}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </td>
                                        {!isWorkerOnly && (
                                            <td className="px-6 py-3 hidden lg:table-cell">
                                                <span className="font-bold text-gray-900">{formatBookingTotal(booking.total_amount)}</span>
                                            </td>
                                        )}
                                        <td className="px-dynamic py-3">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${statusBadgeClass(booking.display_status || booking.status, booking.disruption_status)}`}>
                                                {booking.disruption_status === 'Pending_Contest' ? '⏳ 4h Contest Hold' : booking.disruption_status === 'Disputed' ? '⚠️ Disputed' : (booking.display_status || booking.status)}
                                            </span>
                                        </td>
                                        <td className="px-dynamic py-3 text-right">
                                            {/* Worker Dispatch Action (Row 10) */}
                                            {booking.worker_id === userId ? (
                                                booking.worker_signed ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                        <Check size={12} /> Accepted
                                                    </span>
                                                ) : isBookingSlaExpired(booking) ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                                                        <X size={12} /> SLA Expired
                                                    </span>
                                                ) : (['pending', 'confirmed'].includes(booking.status?.toLowerCase()) && booking.status?.toLowerCase() !== 'cancelled') ? (
                                                    // When user is both Lender Admin/Manager and Worker and booking is Pending, suppress duplicate blue button so only the single review button appears
                                                    !(booking.is_lender && booking.status?.toLowerCase() === "pending" && (isAdmin || isManager)) ? (
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                onClick={() => setApproveTarget(booking)}
                                                                className="text-xs text-white bg-primary hover:bg-primary/90 font-semibold px-4 py-1.5 rounded-full shadow-xs inline-flex items-center gap-1.5 transition-colors"
                                                                title="Review & Accept Worker Dispatch Assignment"
                                                            >
                                                                <Check size={13} /> Review &amp; Accept
                                                            </button>
                                                            <button
                                                                onClick={() => setRejectTarget(booking)}
                                                                className="text-red-600 hover:text-red-800 transition-colors p-1.5 rounded-full hover:bg-red-50"
                                                                title="Decline Dispatch Assignment"
                                                            >
                                                                <X size={16} />
                                                            </button>
                                                        </div>
                                                    ) : null
                                                ) : (
                                                    <span className="text-xs text-text-tertiary">—</span>
                                                )
                                            ) : null}

                                            {!isWorkerOnly && (
                                                <>
                                                    {booking.status?.toLowerCase() === "active" && !['Pending_Contest', 'Disputed'].includes(booking.disruption_status) && (
                                                        <>
                                                             {!booking.is_lender && (
                                                                <button
                                                                    onClick={() => setNoShowTarget(booking)}
                                                                    className="text-red-600 hover:text-red-800 transition-colors p-1 rounded bg-red-50 mr-1.5"
                                                                    title="Report Worker No-Show (30+ min past start)"
                                                                >
                                                                    <UserX size={16} />
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={() => setEndBookingTarget(booking)}
                                                                className="text-orange-600 hover:text-orange-800 transition-colors p-1 rounded bg-orange-50 mr-2"
                                                                title="Report Mid-Shift Disruption / End Shift Early"
                                                            >
                                                                <AlertTriangle size={16} />
                                                            </button>
                                                        </>
                                                    )}

                                                    {booking.status?.toLowerCase() === "pending" && booking.is_lender && (
                                                        isBookingSlaExpired(booking) ? (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                                                                <X size={12} /> SLA Expired
                                                            </span>
                                                        ) : (
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <button
                                                                    onClick={() => setApproveTarget(booking)}
                                                                    className="text-xs text-white bg-primary hover:bg-primary/90 font-semibold px-4 py-1.5 rounded-full shadow-xs inline-flex items-center gap-1.5 transition-colors"
                                                                    title="Review & Accept Booking"
                                                                >
                                                                    Review &amp; Accept
                                                                </button>
                                                                <button
                                                                    onClick={() => setRejectTarget(booking)}
                                                                    className="text-red-600 hover:text-red-800 transition-colors p-1.5 rounded-full hover:bg-red-50"
                                                                    title="Reject Booking"
                                                                >
                                                                    <X size={16} />
                                                                </button>
                                                            </div>
                                                        )
                                                    )}

                                                    {!booking.is_lender && ['confirmed', 'active'].includes(booking.status?.toLowerCase()) && (
                                                        <button
                                                            onClick={() => setOvertimeTarget(booking)}
                                                            className="text-primary hover:text-primary/80 transition-colors p-1 rounded hover:bg-primary/5"
                                                            title="Request Overtime"
                                                        >
                                                            <Clock size={16} />
                                                        </button>
                                                    )}

                                                    {!booking.is_lender && !['cancelled', 'completed'].includes(booking.status?.toLowerCase()) && (
                                                        booking.status?.toLowerCase() === 'active' ? (
                                                            <button
                                                                onClick={() => setCancelTarget(booking)}
                                                                className="text-blue-600 hover:text-blue-800 transition-colors p-1 rounded bg-blue-50 ml-1"
                                                                title="Send Worker Back (Trial Period)"
                                                            >
                                                                🛡️
                                                            </button>
                                                        ) : (
                                                            <button
                                                                onClick={() => setCancelTarget(booking)}
                                                                className="text-text-tertiary hover:text-red-500 transition-colors p-1 rounded"
                                                                title="Cancel booking"
                                                            >
                                                                <X size={16} />
                                                            </button>
                                                        )
                                                    )}
                                                    {booking.status?.toLowerCase() === "completed" && (
                                                        <button
                                                            onClick={() => setReviewTarget(booking)}
                                                            className="text-text-tertiary hover:text-primary transition-colors p-1 rounded"
                                                            title="Leave Review"
                                                        >
                                                            <Star size={16} />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}
        </div>
    );
}
