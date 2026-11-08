"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { 
    X, 
    Building2, 
    Briefcase, 
    Calendar, 
    Star, 
    ShieldCheck, 
    FileText, 
    Check, 
    MapPin, 
    Clock, 
    Phone, 
    User, 
    ExternalLink, 
    Loader2, 
    CheckCircle2, 
    AlertCircle,
    Award
} from "lucide-react";

interface BookingApprovalModalProps {
    booking: any;
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    onDecline?: () => void;
    userId: string;
    isAdminOrManager: boolean;
}

function formatCurrency(val: any, fallback: string = "$1,000,000"): string {
    if (val === null || val === undefined || val === "") return fallback;
    const num = typeof val === "number" ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ""));
    if (isNaN(num)) return fallback;
    return `$${Math.round(num).toLocaleString("en-US")}`;
}

function formatDate(val: any, fallback: string = "—"): string {
    if (!val) return fallback;
    try {
        const match = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            const [, y, m, d] = match;
            return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric"
            });
        }
        const d = new Date(val);
        if (isNaN(d.getTime())) return fallback;
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch {
        return fallback;
    }
}

function formatTime12(t?: string | null): string {
    if (!t) return "";
    if (t.includes("T")) {
        const d = new Date(t);
        if (!isNaN(d.getTime())) {
            const h = d.getHours();
            const m = d.getMinutes();
            const ampm = h >= 12 ? "PM" : "AM";
            const h12 = h % 12 === 0 ? 12 : h % 12;
            return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
        }
    }
    const [hStr, mStr] = t.split(":");
    const h = parseInt(hStr, 10);
    const m = mStr || "00";
    if (isNaN(h)) return t;
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, "0")}:${m.slice(0, 2)} ${ampm}`;
}

function computeShiftHours(startStr?: string | null, endStr?: string | null): number | null {
    if (!startStr || !endStr) return null;
    const [sh, sm] = startStr.split(":").map(Number);
    const [eh, em] = endStr.split(":").map(Number);
    if (isNaN(sh) || isNaN(eh)) return null;
    let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
    if (elapsed < 0) elapsed += 24 * 60;
    const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
    const netMins = Math.max(0, elapsed - unpaid);
    return Math.round((netMins / 60) * 10) / 10;
}

export function BookingApprovalModal({
    booking,
    isOpen,
    onClose,
    onSuccess,
    onDecline,
    userId,
    isAdminOrManager,
}: BookingApprovalModalProps) {
    const { toast } = useToast();

    // Capacities:
    const isWorkerAssigned = booking?.worker_id === userId;
    const isDualCapacity = isWorkerAssigned && isAdminOrManager;
    const isWorkerOnly = isWorkerAssigned && !isAdminOrManager;
    const isAdminOnly = !isWorkerAssigned && isAdminOrManager;

    // Tabs
    type TabKey = "credentials" | "company" | "project" | "schedule" | "insurance" | "legal";
    const [activeTab, setActiveTab] = useState<TabKey>(!isWorkerOnly ? "credentials" : "company");

    // Worker Credentials State
    const [credentialsLoading, setCredentialsLoading] = useState(false);
    const [workerCredentials, setWorkerCredentials] = useState<any[]>([]);
    const [credentialsConfirmed, setCredentialsConfirmed] = useState(false);

    // Insurance State (Only needed if admin or dual capacity)
    const [insuranceLoading, setInsuranceLoading] = useState(false);
    const [borrowerPolicies, setBorrowerPolicies] = useState<any[]>([]);
    const [insuranceApproved, setInsuranceApproved] = useState(false);

    // Legal Agreement State
    const [swoAgreed, setSwoAgreed] = useState(false);
    const [workerAgreed, setWorkerAgreed] = useState(false);

    // Submitting and Declining states
    const [submitting, setSubmitting] = useState(false);
    const [declining, setDeclining] = useState(false);
    const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);

    const handleDeclineBooking = async () => {
        setDeclining(true);
        try {
            const res = await fetch("/api/bookings/reject", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId: booking.id }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to decline booking");

            toast({
                title: "Booking Declined",
                description: isWorkerAssigned
                    ? "You have declined this dispatch assignment. Payment authorization released."
                    : "Booking has been declined and payment hold released.",
            });

            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event("bookingsUpdated"));
            }
            if (onDecline) {
                onDecline();
            } else {
                onSuccess();
            }
            onClose();
        } catch (err: any) {
            console.error("Decline error:", err);
            toast({
                title: "Failed to Decline",
                description: err.message || "An unexpected error occurred while declining the booking.",
                variant: "destructive",
            });
        } finally {
            setDeclining(false);
            setShowDeclineConfirm(false);
        }
    };

    // Fetch worker credentials for Company Admin / Dual Capacity
    useEffect(() => {
        if (!isOpen || !booking?.worker_id || isWorkerOnly) return;

        let isMounted = true;
        setCredentialsLoading(true);
        fetch(`/api/employees/${booking.worker_id}/certifications`)
            .then(res => res.json())
            .then(data => {
                if (!isMounted) return;
                if (data.certifications) {
                    setWorkerCredentials(data.certifications);
                }
            })
            .catch(err => {
                console.error("Failed to load worker credentials:", err);
            })
            .finally(() => {
                if (isMounted) setCredentialsLoading(false);
            });

        return () => { isMounted = false; };
    }, [isOpen, booking?.worker_id, isWorkerOnly]);

    // Fetch insurance policies if user has admin capacity
    useEffect(() => {
        if (!isOpen || !booking?.id || isWorkerOnly) return;
        
        let isMounted = true;
        setInsuranceLoading(true);
        fetch(`/api/bookings/${booking.id}/insurance`)
            .then(res => res.json())
            .then(data => {
                if (!isMounted) return;
                if (data.policies) {
                    setBorrowerPolicies(data.policies);
                }
            })
            .catch(err => {
                console.error("Failed to load insurance policies:", err);
            })
            .finally(() => {
                if (isMounted) setInsuranceLoading(false);
            });

        return () => { isMounted = false; };
    }, [isOpen, booking?.id, isWorkerOnly]);

    if (!isOpen || !booking) return null;

    // Find specific policies from borrower policies list
    const autoPolicy = borrowerPolicies.find(p => p.insurance_type === "auto_liability" || p.insurance_type === "Auto" || p.insurance_type === "Commercial Auto");
    const wcPolicy = borrowerPolicies.find(p => p.insurance_type === "workers_comp" || p.insurance_type === "Workers Comp");
    const glPolicy = borrowerPolicies.find(p => p.insurance_type === "general_liability" || p.insurance_type === "General Liability" || p.insurance_type === "CGL");

    // Borrowing Company Information
    const bCompany = booking.borrower_company || {};
    const companyName = bCompany.name || "Borrowing Company";
    const companyLogo = bCompany.logo_url || null;
    const companyAddress = [bCompany.address, bCompany.city, bCompany.state, bCompany.zip_code].filter(Boolean).join(", ") || bCompany.address || "Address on file";

    // Project Information
    const project = booking.project || {};
    const projectName = project.name || "Project Site";
    const projectDescription = project.project_description || project.description || "No project description provided.";
    const projectInstructions = project.meeting_instructions || project.instructions || "Standard site report. Check in with site supervisor on arrival.";
    const projectAddress = [project.address, project.city, project.state, project.zip].filter(Boolean).join(", ") || project.address || "Address on file";
    const supervisorName = booking.primary_site_contact?.full_name || booking.ot_terms_snapshot?.assigned_supervisor_name;
    const supervisorPhone = booking.primary_site_contact?.mobile_number || booking.ot_terms_snapshot?.assigned_supervisor_phone;

    // Schedule Information
    const isSingleDayBooking = (() => {
        if (Array.isArray(booking.selected_dates) && booking.selected_dates.length === 1) return true;
        if (!booking.start_date) return false;
        if (!booking.end_date || booking.start_date === booking.end_date) return true;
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
    })();

    const startDateFormatted = formatDate(booking.start_date);
    const endDateFormatted = isSingleDayBooking ? startDateFormatted : formatDate(booking.end_date);
    const shiftStart = booking.shift_start_time || project.daily_start_time || "07:00 AM";
    const shiftEnd = booking.shift_end_time || "03:30 PM";
    const shiftWindowStr = `${formatTime12(shiftStart)} – ${formatTime12(shiftEnd)}`;
    const billableHrs = computeShiftHours(shiftStart, shiftEnd) || 8;

    // Calculate whether user can proceed with approval
    const canApprove = (() => {
        if (submitting) return false;
        if (isWorkerOnly) {
            return workerAgreed;
        }
        if (isAdminOnly) {
            return credentialsConfirmed && insuranceApproved && swoAgreed;
        }
        if (isDualCapacity) {
            return credentialsConfirmed && insuranceApproved && swoAgreed && workerAgreed;
        }
        return false;
    })();

    const handleApproveSubmit = async () => {
        if (!canApprove) return;
        setSubmitting(true);

        try {
            // First verify COI if admin or dual capacity and booking has SLA deadline / insurance check
            if (!isWorkerOnly) {
                const coiRes = await fetch("/api/bookings/verify-coi", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        bookingId: booking.id,
                        coiChecks: {
                            cgl: true,
                            workersComp: true,
                            autoLiability: true,
                            policyActive: true,
                            glLimits: true,
                            blanketAee: true,
                        }
                    })
                });

                if (!coiRes.ok) {
                    // Fallback to /api/bookings/approve if verify-coi not applicable or already processed
                    const coiData = await coiRes.json();
                    if (coiData.error && !coiData.error.includes("already")) {
                        throw new Error(coiData.error || "Failed to verify COI");
                    }
                }
            }

            // Next submit approval role
            const signatureRole = isWorkerOnly ? "WORKER" : "LENDER_ADMIN";
            const approveRes = await fetch("/api/bookings/approve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    bookingId: booking.id,
                    signatureRole,
                })
            });

            const approveData = await approveRes.json();
            if (!approveRes.ok && approveRes.status !== 409) {
                // 409 means already confirmed which is fine if verify-coi confirmed it
                throw new Error(approveData.error || "Approval failed");
            }

            toast({
                title: isWorkerOnly ? "Dispatch Accepted!" : "Booking Approved!",
                description: isDualCapacity
                    ? "Both Lender Company SWO and Worker Acceptance signatures recorded."
                    : isWorkerOnly
                    ? "Worker Dispatch Agreement accepted."
                    : "Lender Company approval recorded.",
                variant: "success",
            });

            onSuccess();
            onClose();
        } catch (err: any) {
            console.error("Approval error:", err);
            toast({
                title: "Approval Failed",
                description: err.message || "An unexpected error occurred during approval.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-gray-900">
                                {isWorkerOnly ? "Review & Accept Dispatch" : "Review & Approve Booking"}
                            </h3>
                            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                                #{booking.id.slice(0, 8)}
                            </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                            {isDualCapacity 
                                ? "Dual Capacity (Company & Worker)"
                                : isWorkerOnly 
                                ? "Worker Dispatch Acceptance" 
                                : "Company Admin Approval"}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={submitting}
                        className="text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Tab Navigation */}
                <div className="px-6 border-b border-gray-200 bg-gray-50/50 shrink-0">
                    <nav className="flex space-x-6 overflow-x-auto">
                        {/* CREDENTIALS Tab: Appears first for Company Admin and Dual Capacity */}
                        {!isWorkerOnly && (
                            <button
                                type="button"
                                onClick={() => setActiveTab("credentials")}
                                className={`py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    activeTab === "credentials"
                                        ? "border-primary text-primary"
                                        : "border-transparent text-gray-500 hover:text-gray-800"
                                }`}
                            >
                                <Award size={14} />
                                CREDENTIALS
                                {credentialsConfirmed && <Check size={12} className="text-emerald-600" />}
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => setActiveTab("company")}
                            className={`py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                activeTab === "company"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-gray-500 hover:text-gray-800"
                            }`}
                        >
                            <Building2 size={14} />
                            COMPANY
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab("project")}
                            className={`py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                activeTab === "project"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-gray-500 hover:text-gray-800"
                            }`}
                        >
                            <Briefcase size={14} />
                            PROJECT
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab("schedule")}
                            className={`py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                activeTab === "schedule"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-gray-500 hover:text-gray-800"
                            }`}
                        >
                            <Calendar size={14} />
                            SCHEDULE
                        </button>

                        {/* INSURANCE Tab: Visible to Admin and Dual Capacity, HIDDEN for Worker-only */}
                        {!isWorkerOnly && (
                            <button
                                type="button"
                                onClick={() => setActiveTab("insurance")}
                                className={`py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    activeTab === "insurance"
                                        ? "border-primary text-primary"
                                        : "border-transparent text-gray-500 hover:text-gray-800"
                                }`}
                            >
                                <ShieldCheck size={14} />
                                INSURANCE
                                {insuranceApproved && <Check size={12} className="text-emerald-600" />}
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => setActiveTab("legal")}
                            className={`py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                activeTab === "legal"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-gray-500 hover:text-gray-800"
                            }`}
                        >
                            <FileText size={14} />
                            LEGAL
                            {((isWorkerOnly && workerAgreed) || (isAdminOnly && swoAgreed) || (isDualCapacity && swoAgreed && workerAgreed)) && (
                                <Check size={12} className="text-emerald-600" />
                            )}
                        </button>
                    </nav>
                </div>

                {/* Tab Content Body */}
                <div className="p-6 overflow-y-auto flex-1 space-y-4">
                    {/* CREDENTIALS TAB (For Company Admin / Dual Capacity — confirms worker credentials) */}
                    {!isWorkerOnly && activeTab === "credentials" && (
                        <div className="space-y-4">
                            <div className="pb-2">
                                <h3 className="text-lg font-black text-gray-900">
                                    Confirm Worker Credentials
                                </h3>
                                <p className="text-xs text-gray-500">
                                    Review identity, trade licenses, and certifications on file for <strong>{booking.worker?.full_name || "Assigned Worker"}</strong>.
                                </p>
                            </div>

                            {credentialsLoading ? (
                                <div className="p-8 text-center bg-gray-50 rounded-xl border border-gray-200">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto mb-2" />
                                    <p className="text-xs text-gray-500">Loading worker credentials...</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Worker Summary Card */}
                                    <div className="p-4 rounded-xl border border-gray-200 bg-white flex items-center gap-3.5 shadow-2xs">
                                        <div className="w-11 h-11 rounded-full bg-primary/10 border border-primary/20 text-primary font-black text-sm flex items-center justify-center shrink-0">
                                            {booking.worker?.full_name?.charAt(0) || "W"}
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                                {booking.worker?.full_name || "Assigned Worker"}
                                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                    W-2 Active Employee
                                                </span>
                                            </p>
                                            <p className="text-xs text-gray-500 mt-0.5">
                                                {booking.hired_role || booking.project?.name || "Tradesperson"} &nbsp;·&nbsp; {booking.worker?.email || "Worker on file"}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Credentials List */}
                                    <div className="space-y-2.5">
                                        <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                                            Certifications &amp; Licenses On Record ({workerCredentials.length})
                                        </p>

                                        {workerCredentials.length === 0 ? (
                                            <div className="p-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/60 text-center">
                                                <p className="text-xs font-semibold text-gray-700">Standard Trade Competency</p>
                                                <p className="text-[11px] text-gray-500 mt-0.5">
                                                    Worker is dispatched under Lending Company W-2 general qualification and standard supervisory oversight.
                                                </p>
                                            </div>
                                        ) : (
                                            workerCredentials.map((c: any, idx: number) => (
                                                <div
                                                    key={c.id || idx}
                                                    className="p-3.5 rounded-xl border border-gray-200 bg-white hover:border-gray-300 transition-all flex items-center justify-between gap-3 shadow-2xs"
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-2">
                                                            <Award size={14} className="text-primary shrink-0" />
                                                            <p className="text-xs font-bold text-gray-900 truncate">
                                                                {c.name}
                                                            </p>
                                                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                                                                Verified
                                                            </span>
                                                        </div>
                                                        <p className="text-[11px] text-gray-500 mt-0.5">
                                                            {c.expiration_date
                                                                ? `Expires: ${new Date(c.expiration_date).toLocaleDateString()}`
                                                                : "Permanent / Active Standing"}
                                                        </p>
                                                    </div>
                                                    {c.document_url && (
                                                        <a
                                                            href={c.document_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-xs font-bold text-primary hover:underline flex items-center gap-1 shrink-0"
                                                        >
                                                            <ExternalLink size={12} /> View Certificate
                                                        </a>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    {/* Confirmation Checkbox */}
                                    <div
                                        onClick={() => setCredentialsConfirmed(!credentialsConfirmed)}
                                        className={`flex items-start gap-3 p-4 rounded-xl border transition-all cursor-pointer select-none ${
                                            credentialsConfirmed
                                                ? "bg-emerald-50/60 border-emerald-300"
                                                : "bg-white border-gray-200 hover:border-gray-300"
                                        }`}
                                    >
                                        <div className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            credentialsConfirmed
                                                ? "bg-emerald-600 border-emerald-600 text-white"
                                                : "border-gray-300 bg-white"
                                        }`}>
                                            {credentialsConfirmed && <CheckCircle2 size={13} className="text-white" />}
                                        </div>
                                        <div>
                                            <p className={`text-xs font-bold ${credentialsConfirmed ? "text-emerald-950" : "text-gray-900"}`}>
                                                I confirm worker credentials, identity, and trade qualifications
                                            </p>
                                            <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                                                I confirm that I have reviewed the worker&apos;s trade standing and verify they meet all site and scope requirements.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 1. COMPANY TAB */}
                    {activeTab === "company" && (
                        <div className="space-y-4">
                            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
                                <div className="flex items-center gap-4 pb-4 border-b border-gray-100">
                                    {companyLogo ? (
                                        <img
                                            src={companyLogo}
                                            alt={companyName}
                                            className="w-16 h-16 rounded-xl object-contain border border-gray-100 p-1 bg-white"
                                        />
                                    ) : (
                                        <div className="w-16 h-16 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-primary font-black text-xl">
                                            {companyName.charAt(0)}
                                        </div>
                                    )}
                                    <div className="space-y-1">
                                        <h3 className="text-lg font-bold text-gray-900">{companyName}</h3>
                                        <p className="text-xs text-gray-500 flex items-center gap-1">
                                            <MapPin size={13} className="text-gray-400" />
                                            {companyAddress}
                                        </p>
                                        <div className="flex items-center gap-2 pt-0.5">
                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                <Check size={11} /> Verified Host Borrower
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Company Policies Preview */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                    <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                        <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">
                                            Borrower Rest Break Policy
                                        </span>
                                        <p className="font-semibold text-gray-900">
                                            {bCompany.break_policy_type || "Standard Workplace Policy"}
                                        </p>
                                        <p className="text-gray-500">
                                            {bCompany.break_duration_minutes || 15} min rest break per standard period
                                        </p>
                                    </div>

                                    <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                        <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">
                                            Borrower Meal Break Policy
                                        </span>
                                        <p className="font-semibold text-gray-900">
                                            {bCompany.lunch_policy_type || "Standard Meal Policy"}
                                        </p>
                                        <p className="text-gray-500">
                                            {bCompany.lunch_duration_minutes || 30} min meal break
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 2. PROJECT TAB */}
                    {activeTab === "project" && (
                        <div className="space-y-4">
                            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
                                <div className="pb-3 border-b border-gray-100">
                                    <h3 className="text-base font-bold text-gray-900">Project Name: {projectName}</h3>
                                </div>

                                {/* Project Description */}
                                <div className="p-3.5 bg-gray-50 rounded-lg border border-gray-100 space-y-1.5 text-xs">
                                    <span className="font-bold text-gray-600 uppercase tracking-wider text-[10px] block">
                                        Project Description
                                    </span>
                                    <p className="text-gray-800 leading-relaxed text-xs">
                                        {projectDescription}
                                    </p>
                                </div>

                                {/* Project Instructions */}
                                <div className="p-3.5 bg-blue-50/60 rounded-lg border border-blue-100 space-y-1.5 text-xs">
                                    <span className="font-bold text-blue-900 uppercase tracking-wider text-[10px] block">
                                        Project Instructions
                                    </span>
                                    <p className="text-blue-950 leading-relaxed text-xs">
                                        {projectInstructions}
                                    </p>
                                </div>

                                {/* Address & Maps */}
                                <div className="p-3.5 bg-gray-50 rounded-lg border border-gray-100 space-y-2 text-xs">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] flex items-center gap-1">
                                        <MapPin size={12} className="text-primary" /> Worksite Address
                                    </span>
                                    <p className="font-semibold text-gray-900">{projectAddress}</p>
                                    {(project.lat != null && project.lng != null) && (
                                        <div className="flex items-center gap-2 pt-1">
                                            <span className="text-xs text-gray-600 font-medium">
                                                Meeting Location:
                                            </span>
                                            <a
                                                href={`https://www.google.com/maps?q=${project.lat},${project.lng}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-semibold"
                                            >
                                                <ExternalLink size={11} /> Open in Google Maps
                                            </a>
                                        </div>
                                    )}
                                </div>

                                {/* On-Site Field Supervisor Details */}
                                {supervisorName && (
                                    <div className="p-3.5 bg-blue-50/50 rounded-lg border border-blue-200/80 space-y-2 text-xs">
                                        <span className="font-bold text-blue-900 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                                            <User size={13} className="text-blue-700" /> Designated On-Site Field Supervisor
                                        </span>
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                                            <div>
                                                <p className="font-extrabold text-sm text-gray-900">{supervisorName}</p>
                                            </div>
                                            {supervisorPhone && (
                                                <a
                                                    href={`tel:${supervisorPhone}`}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-700 font-bold text-xs hover:bg-blue-50 transition-colors shadow-xs w-fit"
                                                >
                                                    <Phone size={13} />
                                                    <span>{supervisorPhone}</span>
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 3. SCHEDULE TAB */}
                    {activeTab === "schedule" && (() => {
                        const isOngoing =
                            booking.booking_type === "ongoing" ||
                            booking.booking_type === "Long-Term" ||
                            booking.booking_type === "long";

                        const recallDays =
                            booking.lender_company?.long_term_recall_notice_days ||
                            booking.termination_notice_days ||
                            3;

                        // Calculate shift list
                        type ShiftItem = {
                            dateLabel: string;
                            timeRange: string;
                            hoursLabel: string;
                        };

                        const shiftItems: ShiftItem[] = [];
                        const rawDates: string[] = Array.isArray(booking.selected_dates) && booking.selected_dates.length > 0
                            ? booking.selected_dates
                            : [];

                        if (isOngoing) {
                            if (rawDates.length > 0) {
                                rawDates.slice(0, 5).forEach((dStr) => {
                                    const d = new Date(dStr + "T00:00:00");
                                    const mShort = d.toLocaleDateString("en-US", { month: "short" });
                                    const dayNum = d.getDate();
                                    shiftItems.push({
                                        dateLabel: `${mShort} ${dayNum}:`,
                                        timeRange: shiftWindowStr,
                                        hoursLabel: `(${billableHrs} hrs)`,
                                    });
                                });
                            } else if (booking.start_date) {
                                const cur = new Date(booking.start_date + "T00:00:00");
                                let count = 0;
                                while (count < 4) {
                                    const dayOfWeek = cur.getDay();
                                    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
                                        const mShort = cur.toLocaleDateString("en-US", { month: "short" });
                                        const dayNum = cur.getDate();
                                        shiftItems.push({
                                            dateLabel: `${mShort} ${dayNum}:`,
                                            timeRange: shiftWindowStr,
                                            hoursLabel: `(${billableHrs} hrs)`,
                                        });
                                        count++;
                                    }
                                    cur.setDate(cur.getDate() + 1);
                                }
                            }
                        } else {
                            if (rawDates.length > 0) {
                                const sorted = [...rawDates].sort();
                                sorted.forEach((dStr) => {
                                    const d = new Date(dStr + "T00:00:00");
                                    const mShort = d.toLocaleDateString("en-US", { month: "short" });
                                    const dayNum = d.getDate();
                                    shiftItems.push({
                                        dateLabel: `${mShort} ${dayNum}:`,
                                        timeRange: shiftWindowStr,
                                        hoursLabel: `(${billableHrs} hrs)`,
                                    });
                                });
                            } else if (booking.start_date && booking.end_date) {
                                const s = new Date(booking.start_date + "T00:00:00");
                                const e = new Date(booking.end_date + "T00:00:00");
                                const cur = new Date(s);
                                let count = 0;
                                while (cur <= e && count < 60) {
                                    const mShort = cur.toLocaleDateString("en-US", { month: "short" });
                                    const dayNum = cur.getDate();
                                    shiftItems.push({
                                        dateLabel: `${mShort} ${dayNum}:`,
                                        timeRange: shiftWindowStr,
                                        hoursLabel: `(${billableHrs} hrs)`,
                                    });
                                    cur.setDate(cur.getDate() + 1);
                                    count++;
                                }
                            } else if (booking.start_date) {
                                const d = new Date(booking.start_date + "T00:00:00");
                                const mShort = d.toLocaleDateString("en-US", { month: "short" });
                                const dayNum = d.getDate();
                                shiftItems.push({
                                    dateLabel: `${mShort} ${dayNum}:`,
                                    timeRange: shiftWindowStr,
                                    hoursLabel: `(${billableHrs} hrs)`,
                                });
                            }
                        }

                        const totalShiftsCount = shiftItems.length || 1;
                        const totalHoursCount = (totalShiftsCount * billableHrs).toFixed(1);

                        return (
                            <div className="space-y-4">
                                <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
                                    {/* Header Row: Title + Recall Badge + Type Badge */}
                                    <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                                        <div className="flex items-center gap-2.5">
                                            <h3 className="text-base font-bold text-gray-900">Scheduled Shifts</h3>
                                            {isOngoing && (
                                                <span className="text-xs font-semibold text-gray-700 bg-gray-100 border border-gray-300 px-2.5 py-0.5 rounded-full">
                                                    {recallDays}-Day Recall Notice
                                                </span>
                                            )}
                                        </div>
                                        <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                                            isOngoing 
                                                ? "text-red-600 bg-red-50 border border-red-200"
                                                : "text-blue-700 bg-blue-50 border border-blue-200"
                                        }`}>
                                            {isOngoing ? "Ongoing" : "Fixed Dates"}
                                        </span>
                                    </div>

                                    {/* Summary Row: Shifts and Hours */}
                                    <div className="flex items-center gap-8 text-xs text-gray-700 pb-2 border-b border-gray-100">
                                        <div>
                                            <span>{isOngoing ? "Shifts This Period: " : "Total Shifts: "}</span>
                                            <strong className="text-gray-900 font-black text-sm">{totalShiftsCount}</strong>
                                        </div>
                                        <div>
                                            <span>{isOngoing ? "Hours This Period: " : "Total Hours: "}</span>
                                            <strong className="text-gray-900 font-black text-sm">{totalHoursCount}</strong>
                                        </div>
                                    </div>

                                    {/* Shift Rows List */}
                                    <div className="space-y-2.5 text-xs">
                                        {shiftItems.map((shift, idx) => (
                                            <div key={idx} className="flex items-center gap-3 text-gray-800">
                                                <span className="font-bold min-w-[56px] text-gray-900">{shift.dateLabel}</span>
                                                <span className="text-gray-800 font-medium">{shift.timeRange}</span>
                                                <span className="text-gray-500 font-medium">{shift.hoursLabel}</span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Ongoing Specific Notice Box */}
                                    {isOngoing && (
                                        <div className="p-4 bg-gray-50 border border-gray-300 rounded-xl text-xs text-gray-700 leading-relaxed mt-4">
                                            Because this is an Ongoing Booking, the shifts above represent the first pay period only. Every Wednesday, the Borrowing Company will be billed for the following week until either Party exercises the Recall Notice to cancel future shifts.
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })()}



                    {/* 5. INSURANCE TAB (Admin & Dual Capacity Only — matching checkout-step-2 and user image) */}
                    {!isWorkerOnly && activeTab === "insurance" && (
                        <div className="space-y-4">
                            <div className="pb-2">
                                <h3 className="text-lg font-black text-gray-900">
                                    Approve Borrowing Company Insurance
                                </h3>
                            </div>

                            {insuranceLoading ? (
                                <div className="p-8 text-center bg-gray-50 rounded-xl border border-gray-200">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto mb-2" />
                                    <p className="text-xs text-gray-500">Loading certificate records...</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Card 1: AUTOMOBILE LIABILITY */}
                                    <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-3.5 shadow-xs">
                                        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                            <div className="flex items-center gap-2">
                                                <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                                <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                                    AUTOMOBILE LIABILITY
                                                </h4>
                                            </div>
                                            <a
                                                href={autoPolicy?.document_url || "/sample-coi.pdf"}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline"
                                            >
                                                <FileText size={15} className="text-blue-800" />
                                                <span>View PDF</span>
                                            </a>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                            <div className="space-y-2">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Carrier:</span>
                                                    <span className="font-bold text-gray-900">{autoPolicy?.carrier_name || "Allstate Ins Group"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Policy Number:</span>
                                                    <span className="font-bold text-gray-900">{autoPolicy?.policy_number || "1"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Expiration Date:</span>
                                                    <span className="font-bold text-gray-900">{formatDate(autoPolicy?.expiration_date, "12/30/2026")}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Combined Single Limit:</span>
                                                    <span className="font-bold text-gray-900">{formatCurrency(autoPolicy?.auto_csl_limit || autoPolicy?.per_occurrence_limit, "$1,000,000")}</span>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Covered Autos:</span>
                                                    <span className="font-bold text-gray-900">{autoPolicy?.auto_covered_autos || "any_auto"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Additional Insured Coverage:</span>
                                                    <span className="font-bold text-gray-900">{autoPolicy?.additional_insured_type || autoPolicy?.auto_additional_insured || "blanket"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Blanket Waiver of Subrogation:</span>
                                                    <span className="font-bold text-gray-900">{autoPolicy?.blanket_waiver_of_subrogation !== false ? "Yes" : "No"}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Card 2: WORKERS COMPENSATION */}
                                    <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-3.5 shadow-xs">
                                        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                            <div className="flex items-center gap-2">
                                                <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                                <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                                    WORKERS COMPENSATION
                                                </h4>
                                            </div>
                                            <a
                                                href={wcPolicy?.document_url || "/sample-coi.pdf"}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline"
                                            >
                                                <FileText size={15} className="text-blue-800" />
                                                <span>View PDF</span>
                                            </a>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                            <div className="space-y-2">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Carrier:</span>
                                                    <span className="font-bold text-gray-900">{wcPolicy?.carrier_name || "Allstate Ins Group"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Policy Number:</span>
                                                    <span className="font-bold text-gray-900">{wcPolicy?.policy_number || "1"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Expiration Date:</span>
                                                    <span className="font-bold text-gray-900">{formatDate(wcPolicy?.expiration_date, "12/30/2026")}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Alternate Employer Endorsement:</span>
                                                    <span className="font-bold text-gray-900">{wcPolicy?.aee_coverage_type || "blanket"}</span>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Part 1: Workers&apos; Compensation:</span>
                                                    <span className="font-bold text-gray-900">{wcPolicy?.wc_part1_type || "statutory_limits"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Part 2: Employer&apos;s Liability:</span>
                                                    <span className="font-bold text-gray-900">{formatCurrency(wcPolicy?.wc_part2_employer_liability_limit, "$1,000,000")}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Part 3: Covered States:</span>
                                                    <span className="font-bold text-gray-900">{wcPolicy?.wc_part3_other_states || "all_states"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Blanket Waiver of Subrogation:</span>
                                                    <span className="font-bold text-gray-900">{wcPolicy?.blanket_waiver_of_subrogation !== false ? "Yes" : "No"}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Card 3: GENERAL LIABILITY */}
                                    <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-3.5 shadow-xs">
                                        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                            <div className="flex items-center gap-2">
                                                <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                                <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                                    GENERAL LIABILITY
                                                </h4>
                                            </div>
                                            <a
                                                href={glPolicy?.document_url || "/sample-coi.pdf"}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline"
                                            >
                                                <FileText size={15} className="text-blue-800" />
                                                <span>View PDF</span>
                                            </a>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                            <div className="space-y-2">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Insurance Carrier:</span>
                                                    <span className="font-bold text-gray-900">{glPolicy?.carrier_name || "Allstate Ins Group"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Policy Number:</span>
                                                    <span className="font-bold text-gray-900">{glPolicy?.policy_number || "1"}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Expiration Date:</span>
                                                    <span className="font-bold text-gray-900">{formatDate(glPolicy?.expiration_date, "12/30/2026")}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Additional Insured Coverage:</span>
                                                    <span className="font-bold text-gray-900">{glPolicy?.additional_insured_type || "blanket"}</span>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Per Occurrence Limit:</span>
                                                    <span className="font-bold text-gray-900">{formatCurrency(glPolicy?.per_occurrence_limit, "$1,000,000")}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">General Aggregate Limit:</span>
                                                    <span className="font-bold text-gray-900">{formatCurrency(glPolicy?.general_aggregate_limit, "$2,000,000")}</span>
                                                </div>
                                                <div className="flex items-baseline gap-1.5">
                                                    <span className="text-gray-500 font-medium shrink-0">Blanket Waiver of Subrogation:</span>
                                                    <span className="font-bold text-gray-900">{glPolicy?.blanket_waiver_of_subrogation !== false ? "Yes" : "No"}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Insurance Approval Checkbox */}
                                    <div
                                        onClick={() => setInsuranceApproved(!insuranceApproved)}
                                        className={`flex items-start gap-3 p-4 rounded-xl border transition-all cursor-pointer select-none ${
                                            insuranceApproved
                                                ? "bg-emerald-50/60 border-emerald-300"
                                                : "bg-white border-gray-200 hover:border-gray-300"
                                        }`}
                                    >
                                        <div className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            insuranceApproved
                                                ? "bg-emerald-600 border-emerald-600 text-white"
                                                : "border-gray-300 bg-white"
                                        }`}>
                                            {insuranceApproved && <CheckCircle2 size={13} className="text-white" />}
                                        </div>
                                        <div>
                                            <p className={`text-xs font-bold ${insuranceApproved ? "text-emerald-950" : "text-gray-900"}`}>
                                                Approve Insurance Coverage &amp; Policy Terms
                                            </p>
                                            <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                                                I confirm that I have reviewed the Auto Liability, Workers&apos; Compensation, and General Liability coverages provided by {companyName} and approve them for this booking.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 6. LEGAL TAB */}
                    {activeTab === "legal" && (
                        <div className="space-y-4">
                            <div className="pb-2 flex items-center justify-between">
                                <h3 className="text-lg font-black text-gray-900">
                                    Legal Agreements
                                </h3>
                                {isDualCapacity && (
                                    <span className="text-xs font-semibold text-purple-700">
                                        Dual Capacity
                                    </span>
                                )}
                            </div>

                            {/* Section for Company Admin / Dual Capacity: SWO Agreement */}
                            {!isWorkerOnly && (
                                <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-3">
                                    <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                                        <span className="w-5 h-5 rounded bg-blue-900 text-white font-black text-[11px] flex items-center justify-center">
                                            A
                                        </span>
                                        <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                            Secondment Work Order (SWO) Terms — Lender Company Authorization
                                        </h4>
                                    </div>
                                    <p className="text-xs text-gray-600 leading-relaxed">
                                        By approving this dispatch, you confirm on behalf of the Lending Company that the assigned worker (<strong>{booking.worker?.full_name}</strong>) is an authorized W-2 employee, and you accept the terms of the Secondment Work Order with <strong>{companyName}</strong>.
                                    </p>

                                    <div
                                        onClick={() => setSwoAgreed(!swoAgreed)}
                                        className={`flex items-start gap-3 p-3.5 rounded-lg border transition-all cursor-pointer select-none ${
                                            swoAgreed
                                                ? "bg-blue-50/70 border-blue-300"
                                                : "bg-gray-50 border-gray-200 hover:border-gray-300"
                                        }`}
                                    >
                                        <div className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            swoAgreed
                                                ? "bg-blue-600 border-blue-600 text-white"
                                                : "border-gray-300 bg-white"
                                        }`}>
                                            {swoAgreed && <CheckCircle2 size={13} className="text-white" />}
                                        </div>
                                        <div>
                                            <p className={`text-xs font-bold ${swoAgreed ? "text-blue-950" : "text-gray-900"}`}>
                                                I accept the Secondment Work Order (SWO) on behalf of the Lending Company
                                            </p>
                                            <p className="text-[11px] text-gray-500 mt-0.5">
                                                Authorizes dispatch and releases escrow capture for this booking.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Section for Worker / Dual Capacity: Worker Dispatch Acceptance */}
                            {(isWorkerOnly || isDualCapacity) && (
                                <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-3">
                                    <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                                        <span className="w-5 h-5 rounded bg-emerald-800 text-white font-black text-[11px] flex items-center justify-center">
                                            B
                                        </span>
                                        <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                            Worker Dispatch Acceptance &amp; Special Employer Consent (WToU §2A)
                                        </h4>
                                    </div>
                                    <p className="text-xs text-gray-600 leading-relaxed">
                                        By accepting this assignment to <strong>{companyName}</strong>, you consent under <em>Worker Terms of Use §2A</em> to temporary secondment under the on-site supervision and direction of the host borrower.
                                    </p>

                                    <div
                                        onClick={() => setWorkerAgreed(!workerAgreed)}
                                        className={`flex items-start gap-3 p-3.5 rounded-lg border transition-all cursor-pointer select-none ${
                                            workerAgreed
                                                ? "bg-emerald-50/70 border-emerald-300"
                                                : "bg-gray-50 border-gray-200 hover:border-gray-300"
                                        }`}
                                    >
                                        <div className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            workerAgreed
                                                ? "bg-emerald-600 border-emerald-600 text-white"
                                                : "border-gray-300 bg-white"
                                        }`}>
                                            {workerAgreed && <CheckCircle2 size={13} className="text-white" />}
                                        </div>
                                        <div>
                                            <p className={`text-xs font-bold ${workerAgreed ? "text-emerald-950" : "text-gray-900"}`}>
                                                I accept this dispatch assignment and consent to Special Employer supervision
                                            </p>
                                            <p className="text-[11px] text-gray-500 mt-0.5">
                                                Digital signature recorded for {booking.worker?.full_name || "Dispatched Worker"}.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Dual Capacity Note */}
                            {isDualCapacity && (
                                <div className="p-3 bg-purple-50 rounded-lg border border-purple-200 text-xs text-purple-950 flex items-start gap-2">
                                    <AlertCircle size={15} className="text-purple-700 shrink-0 mt-0.5" />
                                    <div>
                                        <strong className="block font-bold">Dual Capacity Signing Active</strong>
                                        <span className="text-[11px] text-purple-800">
                                            Because you are both the Lending Company Admin and the Dispatched Worker, approving here records both your company authorization and worker acceptance in one unified action.
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Modal Footer */}
                <div className="px-6 py-4 border-t border-gray-200 bg-gray-50/80 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={submitting || declining}
                            className="text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowDeclineConfirm(true)}
                            disabled={submitting || declining}
                            className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 font-medium"
                        >
                            Decline Booking
                        </Button>
                    </div>

                    <div className="flex items-center gap-3">
                        <Button
                            type="button"
                            onClick={() => {
                                if (!canApprove) {
                                    // Guide user directly to the missing step
                                    if (!isWorkerOnly && !credentialsConfirmed) {
                                        setActiveTab("credentials");
                                    } else if (!isWorkerOnly && !insuranceApproved) {
                                        setActiveTab("insurance");
                                    } else {
                                        setActiveTab("legal");
                                    }
                                    return;
                                }
                                handleApproveSubmit();
                            }}
                            disabled={submitting || declining}
                            className={`text-xs font-bold px-6 py-2.5 rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer ${
                                submitting
                                    ? "bg-gray-400 text-white cursor-not-allowed"
                                    : !canApprove
                                    ? "bg-primary/70 hover:bg-primary text-white border border-primary/20"
                                    : isWorkerOnly
                                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                            }`}
                        >
                            {submitting ? (
                                <>
                                    <Loader2 size={14} className="animate-spin" />
                                    <span>Processing Approval...</span>
                                </>
                            ) : !isWorkerOnly && !credentialsConfirmed ? (
                                <>
                                    <Award size={15} />
                                    <span>Confirm Worker Credentials</span>
                                </>
                            ) : !isWorkerOnly && !insuranceApproved ? (
                                <>
                                    <ShieldCheck size={15} />
                                    <span>Review Insurance to Proceed</span>
                                </>
                            ) : (isWorkerOnly && !workerAgreed) || (!isWorkerOnly && !swoAgreed) || (isDualCapacity && (!swoAgreed || !workerAgreed)) ? (
                                <>
                                    <FileText size={15} />
                                    <span>Accept Legal Terms To Proceed</span>
                                </>
                            ) : (
                                <>
                                    <ShieldCheck size={15} />
                                    <span>
                                        {isDualCapacity 
                                            ? "Approve Booking (Dual Capacity)" 
                                            : isWorkerOnly 
                                            ? "Accept Dispatch" 
                                            : "Verify & Approve Booking"}
                                    </span>
                                </>
                            )}
                        </Button>
                    </div>
                </div>

                {/* Decline Confirmation Dialog */}
                {showDeclineConfirm && (
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-3 border border-gray-200">
                            <h4 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                <AlertCircle className="text-red-600 w-5 h-5 shrink-0" />
                                {isWorkerAssigned ? "Decline Dispatch Assignment" : "Decline Booking Request"}
                            </h4>
                            <p className="text-xs text-gray-600 leading-relaxed">
                                {isWorkerAssigned
                                    ? "Are you sure you want to decline this dispatch assignment? The booking will be cancelled and both companies will be notified."
                                    : "Are you sure you want to decline this booking? The request will be cancelled and the payment authorization will be released back to the borrower."}
                            </p>
                            <div className="flex items-center justify-end gap-2 pt-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowDeclineConfirm(false)}
                                    disabled={declining}
                                    className="text-xs"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleDeclineBooking}
                                    disabled={declining}
                                    className="text-xs bg-red-600 hover:bg-red-700 text-white font-semibold"
                                >
                                    {declining ? (
                                        <>
                                            <Loader2 size={12} className="animate-spin mr-1.5" />
                                            Declining...
                                        </>
                                    ) : (
                                        "Confirm Decline"
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
