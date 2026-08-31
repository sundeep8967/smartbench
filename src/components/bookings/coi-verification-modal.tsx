"use client";

import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, FileText, Clock, CheckCircle2, AlertTriangle, X } from "lucide-react";

interface CoiVerificationModalProps {
    booking: {
        id: string;
        start_date: string;
        worker_name?: string;
        sla_type: string;        // 'STANDARD_PLANNED' | 'SAME_DAY_EMERGENCY'
        sla_deadline_at: string; // ISO timestamp
        borrower_insurance_url?: string | null;
        borrower_company_name?: string;
        project_state?: string | null;
    };
    onVerified?: () => void;
    onClose?: () => void;
}

const COI_CHECKS = [
    {
        key: 'policyActive',
        label: 'Policy Status Active',
        description: 'The General Liability policy is active and not expired',
        hint: 'Check the "Policy Period" dates on the ACORD 25',
    },
    {
        key: 'glLimits',
        label: 'GL Limits ≥ $1M per occurrence',
        description: 'Each occurrence limit is at or above $1,000,000',
        hint: 'Section A — "Each Occurrence" line on ACORD 25',
    },
    {
        key: 'workersComp',
        label: 'Workers\' Compensation Coverage',
        description: 'Statutory Workers\' Compensation is listed with an active policy',
        hint: 'Section D — Workers\' Compensation on ACORD 25',
    },
    {
        key: 'blanketAee',
        label: 'Blanket AEE Endorsement',
        description: 'Additional Insured — Employees and Employers (Blanket) endorsement is present',
        hint: 'Check the "Description of Operations" box for AEE or Additional Insured language',
    },
] as const;

type CheckKey = typeof COI_CHECKS[number]['key'];

function useCountdown(deadlineISO: string) {
    const [remaining, setRemaining] = useState(0);

    useEffect(() => {
        const update = () => {
            const diff = new Date(deadlineISO).getTime() - Date.now();
            setRemaining(Math.max(0, diff));
        };
        update();
        const interval = setInterval(update, 1000);
        return () => clearInterval(interval);
    }, [deadlineISO]);

    const totalSecs = Math.floor(remaining / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const isExpired = remaining === 0;
    const isUrgent = remaining < 10 * 60 * 1000; // < 10 min

    return { mins, secs, isExpired, isUrgent, remaining };
}

export function CoiVerificationModal({ booking, onVerified, onClose }: CoiVerificationModalProps) {
    const { toast } = useToast();
    const [checks, setChecks] = useState<Record<CheckKey, boolean>>({
        policyActive: false,
        glLimits: false,
        workersComp: false,
        blanketAee: false,
    });
    const [confirmed, setConfirmed] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const { mins, secs, isExpired, isUrgent } = useCountdown(booking.sla_deadline_at);
    const isSameDay = booking.sla_type === 'SAME_DAY_EMERGENCY';
    const slaLabel = isSameDay ? '30-min Same-Day SLA' : '60-min Standard SLA';
    const allChecked = Object.values(checks).every(Boolean);

    const toggle = (key: CheckKey) =>
        setChecks(prev => ({ ...prev, [key]: !prev[key] }));

    const handleVerify = async () => {
        if (!allChecked || !confirmed) {
            toast({ title: "Incomplete", description: "Please check all 4 items and the final confirmation.", variant: "destructive" });
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch('/api/bookings/verify-coi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ bookingId: booking.id, coiChecks: checks }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Verification failed');
            toast({ title: "✅ Booking Confirmed!", description: "Insurance verified. Worker dispatched successfully.", variant: "success" });
            onVerified?.();
        } catch (err: any) {
            toast({ title: "Verification Failed", description: err.message, variant: "destructive" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">

                {/* Header */}
                <div className={`relative px-6 pt-6 pb-4 rounded-t-2xl ${isSameDay ? 'bg-red-50 border-b border-red-100' : 'bg-blue-50 border-b border-blue-100'}`}>
                    {onClose && (
                        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 transition-colors">
                            <X size={18} />
                        </button>
                    )}
                    <div className="flex items-start gap-3">
                        <div className={`h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isSameDay ? 'bg-red-100' : 'bg-blue-100'}`}>
                            <ShieldCheck className={`h-5 w-5 ${isSameDay ? 'text-red-600' : 'text-blue-600'}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <h2 className="font-bold text-gray-900 text-base leading-tight">
                                {isSameDay ? '🚨 Same-Day Dispatch — COI Verification Required' : 'Insurance Verification Required'}
                            </h2>
                            <p className="text-xs text-gray-600 mt-0.5">
                                Worker: <span className="font-semibold">{booking.worker_name || 'Your worker'}</span> &bull; Shift: <span className="font-semibold">{booking.start_date}</span>
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">Borrower: {booking.borrower_company_name}</p>
                        </div>
                    </div>

                    {/* SLA Countdown */}
                    <div className={`mt-4 flex items-center gap-2 px-4 py-2.5 rounded-xl border ${
                        isExpired ? 'bg-red-100 border-red-200' :
                        isUrgent  ? 'bg-orange-50 border-orange-200' :
                        'bg-white border-gray-200'
                    }`}>
                        <Clock size={14} className={isExpired ? 'text-red-600' : isUrgent ? 'text-orange-500' : 'text-gray-500'} />
                        <span className={`text-sm font-bold tabular-nums ${isExpired ? 'text-red-600' : isUrgent ? 'text-orange-600' : 'text-gray-700'}`}>
                            {isExpired ? 'SLA Expired — Booking may have been cancelled' : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} remaining`}
                        </span>
                        <span className="text-xs text-gray-400 ml-1">({slaLabel})</span>
                    </div>
                </div>

                {/* Body */}
                <div className="px-6 py-5 space-y-5">

                    {/* PDF Viewer Link */}
                    {booking.borrower_insurance_url && (
                        <a
                            href={booking.borrower_insurance_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-sm font-semibold hover:bg-blue-100 transition-colors"
                        >
                            <FileText size={16} />
                            View Borrower's Insurance Certificate (ACORD 25)
                        </a>
                    )}

                    {/* Instructions */}
                    <div className="text-xs text-gray-500 bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
                        <p className="font-semibold text-gray-700 mb-1">How to verify:</p>
                        Open the ACORD 25 PDF above and confirm each of the 4 items below by checking the box. All 4 must be checked before you can confirm dispatch.
                    </div>

                    {/* 4-Field Checklist */}
                    <div className="space-y-3">
                        {COI_CHECKS.map((item) => {
                            const isChecked = checks[item.key];
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => toggle(item.key)}
                                    className={`w-full text-left flex items-start gap-3 px-4 py-3.5 rounded-xl border transition-all ${
                                        isChecked
                                            ? 'bg-emerald-50 border-emerald-200'
                                            : 'bg-white border-gray-200 hover:border-gray-300'
                                    }`}
                                >
                                    <div className={`mt-0.5 h-5 w-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                                        isChecked ? 'bg-emerald-500 border-emerald-500' : 'border-gray-300 bg-white'
                                    }`}>
                                        {isChecked && <CheckCircle2 size={12} className="text-white" />}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className={`text-sm font-semibold ${isChecked ? 'text-emerald-800' : 'text-gray-800'}`}>
                                            {item.label}
                                        </p>
                                        <p className="text-xs text-gray-500 mt-0.5">{item.description}</p>
                                        <p className="text-[10px] text-gray-400 mt-0.5 italic">{item.hint}</p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Statutory Secondment Addendum (MN / WI Doc §8) */}
                    <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4 space-y-2">
                        <div className="flex items-center gap-2">
                            <ShieldCheck size={16} className="text-amber-800 shrink-0" />
                            <span className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                                {booking.project_state === 'WI' || booking.project_state === 'Wisconsin'
                                    ? 'Wisconsin Statutory Secondment Addendum (Wis. Stat. § 102.29(7))'
                                    : 'Minnesota Statutory Secondment Addendum (Minn. Stat. § 176.061)'}
                            </span>
                        </div>
                        <p className="text-[11.5px] leading-relaxed text-amber-900 font-serif italic bg-white/70 p-3 rounded-lg border border-amber-200/50">
                            {booking.project_state === 'WI' || booking.project_state === 'Wisconsin' ? (
                                <>
                                    &ldquo;This Secondment Addendum is executed pursuant to Wis. Stat. § 102.29(7). The parties expressly agree that: (1) the Dispatched Worker has consented to work for the Borrowing Company; (2) the Dispatched Worker has entered upon the work of the Borrowing Company; (3) the Borrowing Company possesses the exclusive right to direct and control the details of the work; and (4) the work performed is primarily for the benefit of the Borrowing Company. Continuous placements are subject to a 3-business-day recall.&rdquo;
                                </>
                            ) : (
                                <>
                                    &ldquo;This Secondment Addendum is executed pursuant to Minn. Stat. § 176.061 and the Minnesota Loaned Servant Doctrine (Danek v. Meldrum Mfg. Co.). Borrowing Company and Lending Company agree that the Dispatched Worker is in a dual-employment status. To the fullest extent permitted by law, Lending Company and Borrowing Company mutually waive any non-contractual third-party contribution or indemnity claims arising out of employee injury (expressly waiving non-contractual claims under Lambertson v. Cincinnati Corp.). Continuous placements are subject to a 3-business-day recall.&rdquo;
                                </>
                            )}
                        </p>
                    </div>

                    {/* Final Confirmation */}
                    {allChecked && (
                        <button
                            type="button"
                            onClick={() => setConfirmed(v => !v)}
                            className={`w-full flex items-start gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
                                confirmed ? 'bg-blue-50 border-blue-400' : 'bg-gray-50 border-gray-200 hover:border-blue-300'
                            }`}
                        >
                            <div className={`mt-0.5 h-5 w-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                                confirmed ? 'bg-blue-500 border-blue-500' : 'border-gray-300 bg-white'
                            }`}>
                                {confirmed && <CheckCircle2 size={12} className="text-white" />}
                            </div>
                            <p className="text-sm font-semibold text-gray-800 text-left">
                                I confirm that I have reviewed the borrower&apos;s insurance certificate against all 4 items above and execute the statutory Secondment Addendum on behalf of my company.
                            </p>
                        </button>
                    )}

                    {/* Warning if expired */}
                    {isExpired && (
                        <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200">
                            <AlertTriangle size={15} className="text-red-500 mt-0.5 flex-shrink-0" />
                            <p className="text-xs text-red-700 font-medium">
                                The SLA window has expired. This booking may have been auto-cancelled. Check your Bookings page to confirm.
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 pb-6 flex gap-3">
                    {onClose && (
                        <Button
                            variant="outline"
                            onClick={onClose}
                            disabled={submitting}
                            className="flex-1"
                        >
                            Close
                        </Button>
                    )}
                    <Button
                        onClick={handleVerify}
                        disabled={!allChecked || !confirmed || submitting || isExpired}
                        className="flex-1 gap-2"
                    >
                        {submitting
                            ? <><Loader2 size={14} className="animate-spin" /> Confirming...</>
                            : <><ShieldCheck size={14} /> Verify & Accept Dispatch</>
                        }
                    </Button>
                </div>
            </div>
        </div>
    );
}
