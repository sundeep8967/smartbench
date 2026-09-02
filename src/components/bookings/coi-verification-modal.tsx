"use client";

import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, FileText, CheckCircle2, X } from "lucide-react";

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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F3EFE0]/50 backdrop-blur-sm p-4 font-serif">
            <div className="bg-[#EFEADB] rounded border border-[#D5CDBD] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto text-[#4A4438]">

                {/* Header Section */}
                <div className="relative px-8 pt-8 pb-4">
                    {onClose && (
                        <button onClick={onClose} className="absolute top-4 right-4 text-[#8A8170] hover:text-[#4A4438] transition-colors">
                            <X size={18} />
                        </button>
                    )}
                    
                    <div className="flex items-center gap-2 text-xs font-bold text-[#A83232] tracking-wider mb-6 border-b border-[#D5CDBD] pb-2">
                        <ShieldCheck className="h-4 w-4" />
                        URGENT SAME-DAY START: LONG-TERM PLACEMENT
                    </div>

                    <div className="space-y-1 text-[13px] border-b border-[#D5CDBD] pb-6">
                        <div className="flex">
                            <span className="w-40 text-[#6B6354]">Host Employer:</span>
                            <span className="font-medium">{booking.borrower_company_name || 'Benchmark Builders LLC'}</span>
                        </div>
                        <div className="flex">
                            <span className="w-40 text-[#6B6354]">Day 1 Start:</span>
                            <span className="font-medium">Today (Commute Buffer Applied: Earliest 10:00 AM)</span>
                        </div>
                        <div className="flex">
                            <span className="w-40 text-[#6B6354]">Recall Protection:</span>
                            <span className="font-medium">3-Business-Day Owner Recall Active</span>
                        </div>
                    </div>
                </div>

                {/* Body Section */}
                <div className="px-8 py-2 space-y-6">

                    <div>
                        <div className="text-[13px] font-bold tracking-widest text-[#4A4438] mb-4">
                            ADMINISTRATIVE INSURANCE VERIFICATION:
                        </div>
                        
                        <div className="space-y-2 border-b border-[#D5CDBD] pb-6">
                            {COI_CHECKS.map((item) => {
                                const isChecked = checks[item.key];
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => toggle(item.key)}
                                        className="w-full text-left flex items-center gap-3 py-1 group"
                                    >
                                        <div className={`h-4 w-4 rounded-sm border flex items-center justify-center flex-shrink-0 transition-colors ${
                                            isChecked ? 'bg-[#4A4438] border-[#4A4438]' : 'border-[#A39B8B] bg-transparent group-hover:border-[#4A4438]'
                                        }`}>
                                            {isChecked && <CheckCircle2 size={12} className="text-[#EFEADB]" />}
                                        </div>
                                        <span className={`text-[13px] ${isChecked ? 'font-medium text-[#4A4438]' : 'text-[#6B6354]'}`}>
                                            {item.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <a
                            href={booking.borrower_insurance_url || "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 text-[13px] font-medium text-[#4A4438] hover:text-[#A83232] transition-colors"
                        >
                            <FileText size={14} />
                            [ View Uploaded ACORD 25 & Policy PDFs ]
                        </a>

                        <button
                            type="button"
                            onClick={() => setConfirmed(v => !v)}
                            className="w-full flex items-start gap-3 py-2 group"
                        >
                            <div className={`mt-0.5 h-4 w-4 rounded-sm border flex items-center justify-center flex-shrink-0 transition-colors ${
                                confirmed ? 'bg-[#4A4438] border-[#4A4438]' : 'border-[#A39B8B] bg-transparent group-hover:border-[#4A4438]'
                            }`}>
                                {confirmed && <CheckCircle2 size={12} className="text-[#EFEADB]" />}
                            </div>
                            <p className={`text-[13px] text-left ${confirmed ? 'font-medium text-[#4A4438]' : 'text-[#6B6354]'}`}>
                                I confirm that I have reviewed the insurance fields above against the attached PDFs and accept this booking's terms.
                            </p>
                        </button>
                    </div>

                </div>

                {/* Footer Section */}
                <div className="px-8 pb-8 pt-4">
                    <button
                        onClick={handleVerify}
                        disabled={!allChecked || !confirmed || submitting || isExpired}
                        className="w-full bg-[#EFEADB] border border-[#A39B8B] text-[#4A4438] hover:bg-[#D5CDBD] hover:text-[#4A4438] disabled:opacity-50 disabled:cursor-not-allowed font-medium text-[13px] py-3 rounded-none transition-colors uppercase tracking-widest flex items-center justify-center gap-2"
                    >
                        {submitting
                            ? <><Loader2 size={14} className="animate-spin" /> CONFIRMING...</>
                            : <>[ VERIFY & ACCEPT DISPATCH (T-{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')} Remaining) ]</>
                        }
                    </button>
                </div>

            </div>
        </div>
    );
}

