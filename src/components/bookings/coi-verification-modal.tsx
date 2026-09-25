"use client";

import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, FileText, CheckCircle2, X, Clock } from "lucide-react";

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
        key: 'cgl',
        label: '1. CGL: ACTIVE | $2M Agg / $1M Occur | Blanket AI Included',
    },
    {
        key: 'workersComp',
        label: "2. Workers' Comp: ACTIVE | Statutory Limits | Blanket AEE",
    },
    {
        key: 'autoLiability',
        label: '3. Auto Liability: ACTIVE | $1M CSL | Blanket AI Included',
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

    return { mins, secs, isExpired, remaining };
}

export function CoiVerificationModal({ booking, onVerified, onClose }: CoiVerificationModalProps) {
    const { toast } = useToast();
    const [checks, setChecks] = useState<Record<CheckKey, boolean>>({
        cgl: false,
        workersComp: false,
        autoLiability: false,
    });
    const [confirmed, setConfirmed] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const { mins, secs, isExpired } = useCountdown(booking.sla_deadline_at);
    const allChecked = Object.values(checks).every(Boolean);

    const toggle = (key: CheckKey) =>
        setChecks(prev => ({ ...prev, [key]: !prev[key] }));

    const handleVerify = async () => {
        if (!allChecked || !confirmed) {
            toast({ title: "Incomplete", description: "Please check all items and the final confirmation.", variant: "destructive" });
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl border border-card-border shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto text-gray-900 flex flex-col">

                {/* Header Section */}
                <div className="relative p-6 border-b border-gray-100 flex items-start justify-between">
                    <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                            <ShieldCheck className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-gray-900">
                                    Insurance & COI Verification
                                </h3>
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                    <Clock className="w-3 h-3" />
                                    T-{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                                </span>
                            </div>
                            <p className="text-xs text-text-tertiary mt-0.5">
                                Verify certificates of insurance prior to confirming dispatch assignment.
                            </p>
                        </div>
                    </div>

                    {onClose && (
                        <button
                            onClick={onClose}
                            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* Booking Context Banner */}
                <div className="px-6 pt-5 pb-2">
                    <div className="bg-gray-50/80 border border-card-border rounded-xl p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-text-tertiary">Host Borrower:</span>
                            <span className="font-semibold text-gray-900">{booking.borrower_company_name || 'Borrowing Company'}</span>
                        </div>
                        {booking.worker_name && (
                            <div className="flex items-center justify-between">
                                <span className="text-text-tertiary">Assigned Employee:</span>
                                <span className="font-medium text-gray-900">{booking.worker_name}</span>
                            </div>
                        )}
                        <div className="flex items-center justify-between">
                            <span className="text-text-tertiary">Day 1 Schedule:</span>
                            <span className="font-medium text-gray-900">Earliest 10:00 AM (Commute Buffer Applied)</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-text-tertiary">Recall Protection:</span>
                            <span className="font-medium text-gray-900">3-Business-Day Owner Recall Active</span>
                        </div>
                    </div>
                </div>

                {/* Body: Checklist Section */}
                <div className="px-6 py-4 space-y-5">
                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-text-tertiary block mb-2.5">
                            Administrative Insurance Checklist
                        </label>
                        
                        <div className="space-y-2.5">
                            {COI_CHECKS.map((item) => {
                                const isChecked = checks[item.key];
                                return (
                                    <div
                                        key={item.key}
                                        onClick={() => toggle(item.key)}
                                        className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                                            isChecked
                                                ? 'bg-primary/5 border-primary/30'
                                                : 'bg-white border-card-border hover:border-gray-300'
                                        }`}
                                    >
                                        <div className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            isChecked
                                                ? 'bg-primary border-primary text-white'
                                                : 'border-gray-300 bg-white'
                                        }`}>
                                            {isChecked && <CheckCircle2 size={13} className="text-white" />}
                                        </div>
                                        <span className={`text-xs leading-relaxed ${
                                            isChecked ? 'font-medium text-gray-900' : 'text-gray-600'
                                        }`}>
                                            {item.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* PDF Document Link & Confirmation */}
                    <div className="space-y-3 pt-1">
                        {booking.borrower_insurance_url ? (
                            <a
                                href={booking.borrower_insurance_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 text-xs font-medium text-primary hover:underline bg-primary/5 px-3 py-2 rounded-lg border border-primary/20 transition-colors"
                            >
                                <FileText size={15} />
                                View Uploaded ACORD 25 & Policy PDFs
                            </a>
                        ) : (
                            <div className="inline-flex items-center gap-2 text-xs text-text-tertiary bg-gray-50 px-3 py-2 rounded-lg border border-card-border">
                                <FileText size={15} />
                                ACORD 25 & Policies On File in Company Vault
                            </div>
                        )}

                        <div
                            onClick={() => setConfirmed(v => !v)}
                            className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                                confirmed
                                    ? 'bg-primary/5 border-primary/30'
                                    : 'bg-white border-card-border hover:border-gray-300'
                            }`}
                        >
                            <div className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                confirmed
                                    ? 'bg-primary border-primary text-white'
                                    : 'border-gray-300 bg-white'
                            }`}>
                                {confirmed && <CheckCircle2 size={13} className="text-white" />}
                            </div>
                            <p className={`text-xs leading-relaxed text-left ${
                                confirmed ? 'font-medium text-gray-900' : 'text-text-secondary'
                            }`}>
                                I confirm that I have reviewed the insurance fields above against the certificate/policy documents and accept this booking's secondment terms.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Footer Section */}
                <div className="p-6 pt-3 border-t border-gray-100 flex items-center gap-3">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={submitting}
                        className="w-1/3"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleVerify}
                        disabled={!allChecked || !confirmed || submitting || isExpired}
                        className="w-2/3 bg-primary hover:bg-primary/90 text-white font-medium"
                    >
                        {submitting ? (
                            <>
                                <Loader2 size={15} className="animate-spin mr-2" />
                                Verifying...
                            </>
                        ) : (
                            <>
                                <ShieldCheck size={16} className="mr-2" />
                                Verify & Accept Dispatch
                            </>
                        )}
                    </Button>
                </div>

            </div>
        </div>
    );
}

