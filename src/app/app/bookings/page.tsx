"use client";

import { useState, useMemo, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Calendar, Search, MapPin, LayoutGrid,
    List, X, AlertTriangle, Loader2, Star, ChevronDown, CloudRain, Clock, UserCheck
} from "lucide-react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { LeaveReviewDialog } from "@/components/bookings/leave-review-dialog";
import { EndBookingModal } from "@/components/dashboard/bookings/end-booking-modal";
import { CoiVerificationModal } from "@/components/bookings/coi-verification-modal";
import { RequestOvertimeModal } from "@/components/bookings/request-overtime-modal";
import { WorkerProfileModal } from "@/components/marketplace/worker-profile-modal";
import { WorkerData } from "@/components/marketplace/marketplace-worker-card";
import { Check } from "lucide-react";
import Papa from "papaparse";
import { TablePagination } from "@/components/ui/table-pagination";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// Cancel Confirmation Dialog
function CancelDialog({
    booking,
    onClose,
    onConfirm,
    loading,
}: {
    booking: any;
    onClose: () => void;
    onConfirm: (fault: "borrower" | "lender", reason: string) => void;
    loading: boolean;
}) {
    const [fault, setFault] = useState<"borrower" | "lender">("borrower");
    const [reason, setReason] = useState("");
    const startDate = new Date(booking.start_date);
    const now = Date.now();
    const hoursUntilStart = (startDate.getTime() - now) / (1000 * 60 * 60);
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

    // Must be Active booking and shift must have already started
    const isTrialCandidate = hasTrial && shiftStarted && booking.status === "Active";

    const expectedRefundCents = fault === "lender"
        ? totalCents
        : isTrialCandidate
            ? totalCents
            : hoursUntilStart >= 24 ? totalCents : Math.max(0, totalCents - serviceFeeCents);

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
                <div className="p-6 border-b border-card-border">
                    <div className="flex items-center gap-3 mb-1">
                        <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                            <AlertTriangle size={18} className="text-red-600" />
                        </div>
                        <h2 className="text-lg font-bold text-gray-900">Cancel Booking</h2>
                    </div>
                    <p className="text-sm text-text-secondary mt-1">
                        Booking #{booking.id.slice(0, 8)} · {booking.worker?.full_name}
                    </p>
                </div>

                <div className="p-6 space-y-5">
                    {/* Fault Selection */}
                    <div className="space-y-2">
                        <label className="text-sm font-semibold text-text-secondary">Who is at fault?</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={() => setFault("borrower")}
                                className={`border rounded-lg p-3 text-sm font-medium transition-all ${fault === "borrower" ? "border-primary bg-primary/5 text-primary" : "border-card-border hover:border-table-border text-text-tertiary"}`}
                            >
                                <div className="font-semibold">Our Company</div>
                                <div className="text-xs opacity-70 mt-0.5">We are cancelling</div>
                            </button>
                            <button
                                onClick={() => setFault("lender")}
                                className={`border rounded-lg p-3 text-sm font-medium transition-all ${fault === "lender" ? "border-orange-500 bg-orange-50 text-orange-800" : "border-card-border hover:border-table-border text-text-tertiary"}`}
                            >
                                <div className="font-semibold">Lender at Fault</div>
                                <div className="text-xs opacity-70 mt-0.5">They failed to deliver</div>
                            </button>
                        </div>
                    </div>

                    {/* Refund Summary */}
                    <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                        <p className="font-semibold text-text-secondary">Refund Summary</p>
                        <div className="flex justify-between text-text-tertiary">
                            <span>Total Paid</span>
                            <span className="font-medium">${(totalCents / 100).toFixed(2)}</span>
                        </div>
                        {fault === "borrower" && isTrialCandidate ? (
                            <div className="flex justify-between text-blue-700 bg-blue-50 border border-blue-200 rounded px-2 py-1 text-xs mt-1">
                                <span>Platform Fee Waived (Trial Period):</span>
                                <span className="font-bold">-${(serviceFeeCents / 100).toFixed(2)} (Waived 100%)</span>
                            </div>
                        ) : fault === "borrower" && hoursUntilStart < 24 ? (
                            <div className="flex justify-between text-text-tertiary">
                                <span>Service Fee Retained (late cancel)</span>
                                <span className="font-medium text-red-600">-${(serviceFeeCents / 100).toFixed(2)}</span>
                            </div>
                        ) : null}
                        <div className="flex justify-between font-bold text-gray-900 border-t pt-2 mt-2">
                            <span>You Will Receive</span>
                            <span className="text-green-700">${(expectedRefundCents / 100).toFixed(2)}</span>
                        </div>
                        {fault === "lender" && (
                            <p className="text-xs text-green-600 font-medium">✅ Full refund — lender at fault</p>
                        )}
                        {fault === "borrower" && isTrialCandidate && (
                            <p className="text-xs text-blue-600 font-medium">
                                🛡️ Trial Period Waiver Applied: SmartBench waives the 30% platform fee. You get all your money back, less the Stripe processing fee.
                            </p>
                        )}
                        {fault === "borrower" && !isTrialCandidate && hoursUntilStart < 24 && (
                            <p className="text-xs text-orange-600 font-medium">⚠️ {Math.round(hoursUntilStart)}h until start — service fee retained</p>
                        )}
                    </div>

                    {/* Reason */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium text-text-tertiary">Reason (optional)</label>
                        <textarea
                            value={reason}
                            onChange={e => setReason(e.target.value)}
                            placeholder="Brief explanation for cancellation..."
                            className="w-full border border-card-border rounded-lg px-3 py-2.5 text-sm text-gray-800 resize-none focus:outline-none focus:ring-2 focus:ring-blue-400"
                            rows={2}
                        />
                    </div>
                </div>

                <div className="p-6 border-t border-gray-100 flex gap-3">
                    <Button variant="outline" className="flex-1" onClick={onClose} disabled={loading}>
                        Keep Booking
                    </Button>
                    <Button className="flex-1 bg-red-600 hover:bg-red-700 " onClick={() => onConfirm(fault, reason)}
                        disabled={loading}
                    >
                        {loading ? <><Loader2 size={15} className="mr-2 animate-spin" /> Processing...</> : "Confirm Cancel"}
                    </Button>
                </div>
            </div>
        </div>
    );
}

export default function BookingsPage() {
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
    const { toast } = useToast();

    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 12;

    const { data, isLoading: loading, mutate } = useSWR('/api/bookings', fetcher, {
        revalidateOnFocus: false,
        dedupingInterval: 30000,
    });

    const bookings: any[] = data || [];

    const pendingLendingCount = useMemo(
        () => bookings.filter(b => b.is_lender && b.status === 'Pending').length,
        [bookings]
    );

    const filteredBookings = useMemo(() => {
        return bookings.filter((b) => {
            const matchesTab = isWorkerOnly ? true : (activeTab === "lending" ? b.is_lender : !b.is_lender);
            const matchesSearch =
                !searchTerm ||
                (b.worker?.full_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                (b.project?.name || "").toLowerCase().includes(searchTerm.toLowerCase());
            const matchesStatus = statusFilter.toLowerCase() === "all" || b.status?.toLowerCase() === statusFilter.toLowerCase();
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
            Start_Date: new Date(b.start_date).toLocaleDateString(),
            End_Date: new Date(b.end_date).toLocaleDateString(),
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

    const handleCancelConfirm = async (fault: "borrower" | "lender", reason: string) => {
        if (!cancelTarget) return;
        setCancelLoading(true);
        try {
            const res = await fetch("/api/bookings/cancel", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ booking_id: cancelTarget.id, fault, reason }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Cancel failed");
            toast({
                title: "Booking Cancelled",
                description: `Refund of $${result.refund_amount_usd} initiated. ${result.reason}`,
            });
            setCancelTarget(null);
            await mutate();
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

    const statusBadgeClass = (status: string) => {
        switch (status?.toLowerCase()) {
            case "confirmed":
            case "active":
                return "bg-green-50 text-green-600 border border-green-100";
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

            {/* End Booking Dialog */}
            {endBookingTarget && (
                <EndBookingModal
                    open={!!endBookingTarget}
                    onOpenChange={(open) => !open && setEndBookingTarget(null)}
                    booking={endBookingTarget}
                    onSuccess={() => { mutate(); setEndBookingTarget(null); }}
                />
            )}

            {/* COI Verification Modal — v3.0 spec */}
            {coiTarget && (
                <CoiVerificationModal
                    booking={{
                        id: coiTarget.id,
                        start_date: coiTarget.start_date,
                        worker_name: coiTarget.worker?.full_name,
                        sla_type: coiTarget.sla_type || 'STANDARD_PLANNED',
                        sla_deadline_at: coiTarget.sla_deadline_at || new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                        borrower_insurance_url: coiTarget.borrower_insurance_url || null,
                        borrower_company_name: coiTarget.borrower_company?.name || coiTarget.borrower_company_name,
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

            {/* Approve Confirm Dialog (Rows 9 & 10, plus Row 3 Reaffirmation) */}
            {approveTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
                        <h3 className="text-lg font-bold text-gray-900">
                            {userId === approveTarget.worker_id ? "Accept Dispatch Order" : "Sign & Approve Booking"}
                        </h3>
                        
                        {userId === approveTarget.worker_id ? (
                            <div className="space-y-3">
                                <div className="bg-gray-50 border border-card-border rounded-lg p-3 space-y-1.5 text-xs text-gray-800">
                                    <div className="flex justify-between">
                                        <span className="text-text-tertiary">Host Borrower:</span>
                                        <span className="font-semibold text-gray-900">{approveTarget.borrower_company?.name || "Client Company"}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-text-tertiary">Dates:</span>
                                        <span className="font-medium text-gray-900">
                                            {new Date(approveTarget.start_date).toLocaleDateString()} – {new Date(approveTarget.end_date).toLocaleDateString()}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-text-tertiary">Worksite:</span>
                                        <span className="font-medium text-gray-900">{approveTarget.project?.address || "Designated Project Site"}</span>
                                    </div>
                                    {(approveTarget.primary_site_contact || approveTarget.ot_terms_snapshot?.assigned_supervisor_name) && (
                                        <div className="flex justify-between pt-1 border-t border-gray-200/60">
                                            <span className="text-text-tertiary">Field Supervisor:</span>
                                            <span className="font-semibold text-blue-900">
                                                {approveTarget.primary_site_contact?.full_name || approveTarget.ot_terms_snapshot?.assigned_supervisor_name}
                                                {(approveTarget.primary_site_contact?.mobile_number || approveTarget.ot_terms_snapshot?.assigned_supervisor_phone) && (
                                                    <span className="text-gray-500 font-normal ml-1">
                                                        ({approveTarget.primary_site_contact?.mobile_number || approveTarget.ot_terms_snapshot?.assigned_supervisor_phone})
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* Row 3: Worker First Dispatch to New Borrower Reaffirmation */}
                                <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 space-y-1 text-xs text-blue-900">
                                    <p className="font-bold flex items-center gap-1.5">
                                        <span>📜</span> Special Employer Consent (WToU §2A)
                                    </p>
                                    <p className="text-blue-800 text-[11px] leading-relaxed">
                                        By accepting this dispatch to <strong>{approveTarget.borrower_company?.name || "the Borrowing Company"}</strong>, you reaffirm under <em>Worker Terms of Use §2A</em> that you consent to temporary secondment under the on-site supervision and direction of the host borrower.
                                    </p>
                                </div>
                                <p className="text-[11px] text-text-tertiary italic">
                                    Note: Your wages are paid directly by your primary W-2 employer pursuant to standard payroll.
                                </p>
                            </div>
                        ) : (
                            <p className="text-sm text-text-secondary">
                                By approving this request for <strong>{approveTarget.worker?.full_name}</strong>, you accept the Secondment Work Order on behalf of the company.
                            </p>
                        )}
                        
                        <div className="flex flex-col gap-3 pt-2">
                            {/* Row 9: Lender Admin signature — only shown to admins/managers */}
                            {(isAdmin || isManager) && (
                                <Button className="w-full bg-green-600 hover:bg-green-700 " onClick={() => handleApprove('LENDER_ADMIN')} disabled={actionLoading}>
                                    {actionLoading ? <Loader2 className="animate-spin w-4 h-4 mr-2" /> : <Check className="w-4 h-4 mr-2" />}
                                    Sign as Lender Admin
                                </Button>
                            )}
                            
                            {/* Row 10: Worker dispatch acceptance — only shown to the dispatched worker */}
                            {userId === approveTarget.worker_id && (
                                <Button className="w-full bg-blue-600 hover:bg-blue-700" onClick={() => handleApprove('WORKER')} disabled={actionLoading}>
                                    {actionLoading ? <Loader2 className="animate-spin w-4 h-4 mr-2" /> : <Check className="w-4 h-4 mr-2" />}
                                    Accept Dispatch as Worker
                                </Button>
                            )}
                            
                            <Button variant="outline" className="w-full" onClick={() => setApproveTarget(null)} disabled={actionLoading}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}

            
            {rejectTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">
                        <h3 className="text-lg font-bold text-gray-900">Reject Booking</h3>
                        <p className="text-sm text-text-secondary">
                            Are you sure you want to reject this booking for <strong>{rejectTarget.worker?.full_name}</strong>? The authorized payment will be cancelled.
                        </p>
                        <div className="flex gap-3 pt-2">
                            <Button variant="outline" className="flex-1" onClick={() => setRejectTarget(null)} disabled={actionLoading}>Cancel</Button>
                            <Button className="flex-1 bg-red-600 hover:bg-red-700 " onClick={handleReject} disabled={actionLoading}>
                                {actionLoading ? <Loader2 className="animate-spin w-4 h-4 mr-2" /> : <X className="w-4 h-4 mr-2" />}
                                Reject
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
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${statusBadgeClass(booking.status)}`}>
                                    {booking.status}
                                </span>
                            </div>
                            <div className="space-y-3 text-sm">
                                <div className="flex items-start text-text-secondary">
                                    <MapPin className="h-4 w-4 mr-2 mt-0.5 flex-shrink-0" />
                                    <span className="truncate">{booking.project?.address || booking.project?.name || "Project Site"}</span>
                                </div>
                                <div className="flex items-start text-text-secondary">
                                    <Calendar className="h-4 w-4 mr-2 mt-0.5 flex-shrink-0" />
                                    <span>{new Date(booking.start_date).toLocaleDateString()} - {new Date(booking.end_date).toLocaleDateString()}</span>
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
                                    {/* Worker Approval & Status Actions */}
                                    {booking.worker_id === userId && (
                                        <div className="flex items-center gap-1.5">
                                            {booking.worker_signed ? (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                    <Check size={12} /> Accepted
                                                </span>
                                            ) : (['pending', 'confirmed'].includes(booking.status?.toLowerCase())) ? (
                                                <button
                                                    onClick={() => setApproveTarget(booking)}
                                                    className="text-xs text-white bg-blue-600 hover:bg-blue-700 font-semibold px-2.5 py-1 rounded shadow-xs flex items-center gap-1 transition-colors"
                                                >
                                                    <Check size={12} /> Review & Accept
                                                </button>
                                            ) : null}
                                        </div>
                                    )}

                                    {!isWorkerOnly && booking.total_amount && (
                                        <span className="font-bold text-gray-900">${(booking.total_amount / 100).toFixed(2)}</span>
                                    )}
                                    {!isWorkerOnly && booking.status === "Active" && (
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
                                            <button
                                                onClick={() => setEndBookingTarget(booking)}
                                                className="text-xs text-orange-600 hover:text-orange-800 font-medium flex items-center gap-1 bg-orange-50 px-2 py-1 rounded"
                                            >
                                                <AlertTriangle size={12} /> End Booking
                                            </button>
                                        </div>
                                    )}

                                    {!isWorkerOnly && booking.status === "Pending" && booking.is_lender && (
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => setRejectTarget(booking)}
                                                className="text-xs text-red-600 hover:text-red-800 font-medium px-2 py-1 rounded bg-red-50"
                                            >
                                                Reject
                                            </button>
                                            <button
                                                onClick={() => booking.sla_deadline_at ? setCoiTarget(booking) : setApproveTarget(booking)}
                                                className="text-xs text-green-600 hover:text-green-800 font-medium px-2 py-1 rounded bg-green-50 flex items-center gap-1"
                                            >
                                                {booking.sla_deadline_at ? '🛡️ Verify & Approve' : 'Approve'}
                                            </button>
                                        </div>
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
                                            <p className="font-medium text-gray-900">{booking.project?.name || "Marketplace Booking"}</p>
                                            <p className="text-xs text-text-tertiary truncate max-w-[200px]">{booking.project?.address || ""}</p>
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
                                            <p className="font-medium text-gray-900">{new Date(booking.start_date).toLocaleDateString()} - {new Date(booking.end_date).toLocaleDateString()}</p>
                                        </td>
                                        {!isWorkerOnly && (
                                            <td className="px-6 py-3 hidden lg:table-cell">
                                                <span className="font-bold text-gray-900">${(booking.total_amount / 100).toFixed(2)}</span>
                                            </td>
                                        )}
                                        <td className="px-dynamic py-3">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${statusBadgeClass(booking.status)}`}>
                                                {booking.status}
                                            </span>
                                        </td>
                                        <td className="px-dynamic py-3 text-right">
                                            {/* Worker Dispatch Action (Row 10) */}
                                            {booking.worker_id === userId ? (
                                                booking.worker_signed ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                        <Check size={12} /> Accepted
                                                    </span>
                                                ) : (['pending', 'confirmed'].includes(booking.status?.toLowerCase())) ? (
                                                    <button
                                                        onClick={() => setApproveTarget(booking)}
                                                        className="text-xs text-white bg-blue-600 hover:bg-blue-700 font-semibold px-2.5 py-1 rounded shadow-xs inline-flex items-center gap-1 transition-colors"
                                                    >
                                                        <Check size={12} /> Review & Accept
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-text-tertiary">—</span>
                                                )
                                            ) : null}

                                            {!isWorkerOnly && (
                                                <>
                                                    {booking.status?.toLowerCase() === "active" && (
                                                        <button
                                                            onClick={() => setEndBookingTarget(booking)}
                                                            className="text-orange-500 hover:text-orange-700 transition-colors p-1 rounded bg-orange-50 mr-2"
                                                            title="End Active Booking"
                                                        >
                                                            <AlertTriangle size={16} />
                                                        </button>
                                                    )}

                                                    {booking.status?.toLowerCase() === "pending" && booking.is_lender && (
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                onClick={() => booking.sla_deadline_at ? setCoiTarget(booking) : setApproveTarget(booking)}
                                                                className="text-green-600 hover:text-green-800 transition-colors p-1 rounded bg-green-50"
                                                                title={booking.sla_deadline_at ? 'Verify COI & Approve' : 'Approve Booking'}
                                                            >
                                                                {booking.sla_deadline_at ? <span className="text-xs px-1">🛡️</span> : <Check size={16} />}
                                                            </button>
                                                            <button
                                                                onClick={() => setRejectTarget(booking)}
                                                                className="text-red-600 hover:text-red-800 transition-colors p-1 rounded bg-red-50"
                                                                title="Reject Booking"
                                                            >
                                                                <X size={16} />
                                                            </button>
                                                        </div>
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
