"use client";

import { useState, useMemo, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertTriangle, Clock, ShieldCheck, CloudRain, UserX, Info, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface Props {
    booking: any;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: (actualHoursWorked?: number) => void;
    userRole?: "supervisor" | "worker";
    scheduledHours?: number;
    actualHoursWorked?: number;
    initialReasonCode?: string;
}

// Canonical Mid-Shift Disruption Reason Codes for Supervisor / Borrower (§12.3 & §15)
const SUPERVISOR_DISRUPTION_REASONS = [
    {
        value: "convenience_job_finished",
        label: "Borrower Convenience / Job Finished Early",
        description: "Work completed early or no longer needed. Borrower pays 100% worked + tier penalty on unworked hours.",
        type: "convenience",
    },
    {
        value: "dismissed_for_cause",
        label: "Dismissed for Cause / Performance / Misconduct",
        description: "Unacceptable conduct, safety breach or no-show. Lender is penalized; triggers 4-hour financial contest hold.",
        type: "cause",
    },
    {
        value: "trial_period_rejection",
        label: "Trial Period Guarantee Rejection",
        description: "Sent back during trial window. 100% full shift refund; SmartBench waives platform fee.",
        type: "trial",
    },
    {
        value: "weather_conditions",
        label: "Severe Weather / Worksite Suspension",
        description: "Inclement rain, extreme heat or wind. Pay actual worked hours; 97% refund on unworked hours.",
        type: "weather",
    },
    {
        value: "worker_walked_off",
        label: "Worker Walked Off / Left Site Without Authorization",
        description: "Worker departed early unexcused. Lender penalized for unworked; triggers 4-hour financial contest hold.",
        type: "walkoff",
    },
    {
        value: "jobsite_hazard_or_equipment_failure",
        label: "Jobsite Hazard / Equipment Breakdown",
        description: "Power failure, structural hazard or tool breakdown. Strict pay-for-hours-worked.",
        type: "hazard",
    },
];

// Canonical Mid-Shift Disruption Reason Codes for Dispatched Worker (§12.3, §15 & VALID_REASONS.worker_disruption)
const WORKER_DISRUPTION_REASONS = [
    {
        value: "convenience_leaving_early",
        label: "Voluntary Early Departure / Need to Leave Early",
        description: "Personal need or appointment to depart early. Pay actual worked hours; triggers 4-hour contest hold.",
        type: "walkoff",
    },
    {
        value: "supervisor_no_show",
        label: "Supervisor No-Show / Site Unattended",
        description: "Supervisor failed to arrive or check into jobsite. Worker paid for time on site (§12.1.1).",
        type: "convenience",
    },
    {
        value: "injury_safety_incident",
        label: "Illness / Injury / Medical Emergency on Site",
        description: "Worker sustained injury or medical distress on-site. Strict pay for hours worked.",
        type: "hazard",
    },
    {
        value: "unsafe_working_conditions",
        label: "Unsafe Worksite Conditions / Immediate Hazard",
        description: "Hazardous site condition, lack of required PPE, or structural danger. Strict pay for hours worked.",
        type: "hazard",
    },
    {
        value: "supervisor_dismissed_me_without_app",
        label: "Supervisor Sent Me Home Early (Verbally)",
        description: "Supervisor directed you to leave without clocking out through app. Borrower pays worked + unworked tier penalty.",
        type: "convenience",
    },
    {
        value: "weather_conditions",
        label: "Severe Weather / Worksite Suspension",
        description: "Inclement rain, extreme lightning, heat, or freeze shut down the site. Pay actual worked hours.",
        type: "weather",
    },
    {
        value: "other",
        label: "Other Personal Emergency / Reason",
        description: "Unforeseen urgent situation requiring immediate departure.",
        type: "walkoff",
    },
];

function parseMinutesFromTimeStr(t?: string | null): number | null {
    if (!t) return null;
    const s = String(t).trim();
    const match = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!match) return null;
    let [_, h, m, meridiem] = match;
    let hour = parseInt(h, 10);
    const minute = parseInt(m, 10);
    if (meridiem) {
        const mer = meridiem.toUpperCase();
        if (mer === "PM" && hour < 12) hour += 12;
        if (mer === "AM" && hour === 12) hour = 0;
    }
    return hour * 60 + minute;
}

function parseDurationFromTimes(start?: string | null, end?: string | null): number | null {
    const sMin = parseMinutesFromTimeStr(start);
    const eMin = parseMinutesFromTimeStr(end);
    if (sMin === null || eMin === null) return null;
    let diff = eMin - sMin;
    if (diff < 0) diff += 24 * 60; // Crosses midnight
    return diff > 0 ? diff / 60 : null;
}

export function EndBookingModal({
    booking,
    open,
    onOpenChange,
    onSuccess,
    userRole = "supervisor",
    scheduledHours: propScheduledHours,
    actualHoursWorked: propActualHoursWorked,
    initialReasonCode,
}: Props) {
    const isWorker = userRole === "worker";
    const availableReasons = isWorker ? WORKER_DISRUPTION_REASONS : SUPERVISOR_DISRUPTION_REASONS;
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    // Dynamic scheduled hours from shift times or prop (default 8)
    const scheduledHours = useMemo(() => {
        if (propScheduledHours && propScheduledHours > 0) return propScheduledHours;
        const dur = parseDurationFromTimes(booking?.shift_start_time, booking?.shift_end_time);
        if (dur !== null && dur > 0) return dur;
        return 8;
    }, [propScheduledHours, booking?.shift_start_time, booking?.shift_end_time]);

    const initialActual = propActualHoursWorked !== undefined
        ? Math.min(scheduledHours, Math.max(0, Math.round(propActualHoursWorked * 10) / 10))
        : Math.min(scheduledHours, 5);

    const [actualHours, setActualHours] = useState<number>(initialActual);
    const [reasonCode, setReasonCode] = useState<string>(
        initialReasonCode || (isWorker ? "convenience_leaving_early" : "convenience_job_finished")
    );
    const [workerAgreed, setWorkerAgreed] = useState<boolean>(true);
    const [notes, setNotes] = useState<string>("");
    const [causeSubReason, setCauseSubReason] = useState<string>("poor_workmanship");

    // Sync state whenever modal opens or initialReasonCode / propActualHoursWorked changes
    useEffect(() => {
        if (open) {
            if (initialReasonCode) {
                setReasonCode(initialReasonCode);
            } else {
                setReasonCode(isWorker ? "convenience_leaving_early" : "convenience_job_finished");
            }
            if (propActualHoursWorked !== undefined) {
                setActualHours(Math.min(scheduledHours, Math.max(0, Math.round(propActualHoursWorked * 10) / 10)));
            }
        }
    }, [open, initialReasonCode, propActualHoursWorked, scheduledHours, isWorker]);

    // Tier lookup (snapshot or Level 2 default: 50% <12h)
    const tier = booking.cancellation_tier_snapshot || {
        tier_level: 2,
        name: "Level 2 (Standard)",
        fee_pct_lt_12h: 50,
    };
    const lt12hPct = Number(tier.fee_pct_lt_12h ?? 50);

    // Hourly rates estimation
    const totalAmountCents = Number(booking.total_amount) || 0;
    const hourlyBorrowerRate = totalAmountCents > 0
        ? (totalAmountCents / 100) / scheduledHours
        : 45; // sensible construction default

    const unworkedHours = Math.max(0, scheduledHours - actualHours);

    // Dynamic Financial Preview based on Spec §12.3
    const calculation = useMemo(() => {
        let billedHours = actualHours;
        let borrowerOwed = 0;
        let borrowerRefund = 0;
        let requiresHold = false;
        let holdReason = "";

        const fullCost = scheduledHours * hourlyBorrowerRate;

        if (reasonCode === "trial_period_rejection") {
            billedHours = 0;
            borrowerOwed = 0;
            borrowerRefund = fullCost;
            requiresHold = false;
        } else if (reasonCode === "convenience_job_finished" || reasonCode === "supervisor_dismissed_me_without_app" || reasonCode === "supervisor_no_show") {
            // §12.3.1: Actual + (<12h% of unworked)
            const unworkedPenaltyHours = (lt12hPct / 100) * unworkedHours;
            billedHours = actualHours + unworkedPenaltyHours;
            borrowerOwed = billedHours * hourlyBorrowerRate;
            borrowerRefund = Math.max(0, fullCost - borrowerOwed);
            requiresHold = reasonCode === "convenience_job_finished" ? !workerAgreed : true;
            if (requiresHold) {
                holdReason = reasonCode === "supervisor_dismissed_me_without_app"
                    ? "Mandatory 4-hour contest window allows supervisor to confirm early verbal dismissal."
                    : reasonCode === "supervisor_no_show"
                    ? "Mandatory 4-hour contest window allows supervisor/borrower to confirm jobsite attendance."
                    : "Worker did not sign mutual early release on-site.";
            }
        } else if (reasonCode === "dismissed_for_cause" || reasonCode === "worker_walked_off" || reasonCode === "convenience_leaving_early" || reasonCode === "other") {
            // §12.3.2 / §12.3.3: Actual minus Lender penalty (<12h% of unworked)
            const actualCost = actualHours * hourlyBorrowerRate;
            const lenderPenalty = (lt12hPct / 100) * unworkedHours * hourlyBorrowerRate;
            borrowerOwed = Math.max(0, actualCost - lenderPenalty);
            borrowerRefund = Math.max(0, fullCost - borrowerOwed);
            requiresHold = true;
            holdReason = "Mandatory 4-hour contest window allows displaced party to verify incident report.";
        } else {
            // Weather / Hazard / Injury / Unsafe Conditions: Pay strictly for actual worked, 97% refund on unworked (absorbing PPF)
            const actualCost = actualHours * hourlyBorrowerRate;
            const unworkedValue = unworkedHours * hourlyBorrowerRate;
            const unworkedRefund = Math.max(0, unworkedValue * 0.97);
            borrowerOwed = actualCost + (unworkedValue - unworkedRefund);
            borrowerRefund = unworkedRefund;
            requiresHold = reasonCode === "weather_conditions" ? !workerAgreed : false;
        }

        return {
            billedHours: Math.round(billedHours * 10) / 10,
            borrowerOwed: Math.round(borrowerOwed * 100) / 100,
            borrowerRefund: Math.round(borrowerRefund * 100) / 100,
            requiresHold,
            holdReason,
        };
    }, [actualHours, reasonCode, workerAgreed, scheduledHours, hourlyBorrowerRate, lt12hPct, unworkedHours]);

    const handleClose = () => {
        setActualHours(initialActual);
        setReasonCode(initialReasonCode || (isWorker ? "convenience_leaving_early" : "convenience_job_finished"));
        setWorkerAgreed(true);
        setNotes("");
        onOpenChange(false);
    };

    const handleSubmit = async () => {
        setLoading(true);
        try {
            const payload = {
                reason_code: reasonCode,
                actual_hours_worked: Number(actualHours),
                scheduled_hours: scheduledHours,
                notes: notes.trim() || undefined,
                cause_sub_reason: reasonCode === "dismissed_for_cause" ? causeSubReason : undefined,
                worker_agreed: workerAgreed,
            };

            const res = await fetch(`/api/bookings/${booking.id}/disruptions/end-shift`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to record disruption");

            toast({
                title: data.requires_four_hour_hold ? "Disruption Submitted — 4-Hour Contest Hold" : "Shift Ended & Settled",
                description: data.requires_four_hour_hold
                    ? "Financial settlement is paused for 4 hours. Displaced party may accept or contest."
                    : `Settlement completed. Refund of $${data.settlement?.borrowerRefundAmount?.toFixed(2) ?? '0.00'} processed.`,
            });

            onSuccess(Number(actualHours));
            handleClose();
        } catch (err: any) {
            toast({ title: "Submission Error", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const selectedReasonObj = availableReasons.find(r => r.value === reasonCode);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-lg font-bold text-gray-900">
                        <AlertTriangle className="text-orange-500" size={20} />
                        {isWorker ? "Worker Early Departure / End Shift" : "Report Mid-Shift Disruption / End Shift Early"}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-text-secondary">
                        Booking #{booking?.id?.slice(0, 8)} {booking?.worker?.full_name ? `· Worker: ${booking.worker.full_name}` : ""}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {/* Reason Code Selection */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Disruption Reason</Label>
                        <select
                            value={reasonCode}
                            onChange={(e) => setReasonCode(e.target.value)}
                            className="w-full border border-card-border rounded-lg px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                        >
                            {availableReasons.map((r) => (
                                <option key={r.value} value={r.value}>
                                    {r.label}
                                </option>
                            ))}
                        </select>
                        <p className="text-[11px] text-text-tertiary">
                            {selectedReasonObj?.description}
                        </p>
                    </div>

                    {/* Cause sub-reason if Dismissed for Cause */}
                    {reasonCode === "dismissed_for_cause" && (
                        <div className="space-y-1.5 bg-red-50 p-3 rounded-lg border border-red-200">
                            <Label className="text-xs font-semibold text-red-900">Cause Sub-Classification</Label>
                            <select
                                value={causeSubReason}
                                onChange={(e) => setCauseSubReason(e.target.value)}
                                className="w-full border border-red-300 rounded px-2.5 py-1.5 text-xs bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-red-400"
                            >
                                <option value="poor_workmanship">Poor Workmanship / Skill Mismatch</option>
                                <option value="safety_violation">Jobsite Safety Violation</option>
                                <option value="misconduct_harassment">Misconduct / Harassment / Insubordination</option>
                                <option value="unauthorized_substance">Intoxication / Controlled Substance</option>
                            </select>
                        </div>
                    )}

                    {/* Hours Worked Numeric Input */}
                    <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-card-border">
                        <div>
                            <Label className="text-xs font-semibold text-gray-700">Scheduled Hours</Label>
                            <div className="mt-1 h-9 flex items-center px-3 bg-white border border-card-border rounded text-xs font-medium text-gray-500">
                                {scheduledHours} hrs (Shift Total)
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                                <Clock size={12} className="text-blue-600" /> Actual Worked Hours
                            </Label>
                            {isWorker ? (
                                <div className="mt-1 h-9 flex items-center px-3 bg-white border border-card-border rounded text-xs font-bold text-gray-900">
                                    {actualHours.toFixed(1)} hrs (Logged on Shift)
                                </div>
                            ) : (
                                <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max={scheduledHours}
                                    value={actualHours}
                                    onChange={(e) => setActualHours(Math.max(0, Math.min(scheduledHours, parseFloat(e.target.value) || 0)))}
                                    className="mt-1 w-full h-9 px-3 border border-card-border rounded text-xs font-bold text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                                />
                            )}
                        </div>
                    </div>

                    {/* Mutual Agreement Checkbox */}
                    {(reasonCode === "convenience_job_finished" || reasonCode === "weather_conditions") && (
                        <div className="flex items-start gap-2 p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg">
                            <input
                                type="checkbox"
                                id="worker_agreed"
                                checked={workerAgreed}
                                onChange={(e) => setWorkerAgreed(e.target.checked)}
                                className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                            <label htmlFor="worker_agreed" className="text-xs text-blue-900 cursor-pointer leading-tight">
                                <strong>Mutual On-Site Release:</strong> Worker verbally acknowledged and consented to early departure. (Enables immediate financial settlement without 4-hour hold).
                            </label>
                        </div>
                    )}

                    {/* Dynamic Financial Settlement Matrix */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                            <span className="font-bold text-slate-800 flex items-center gap-1.5">
                                <ShieldCheck size={14} className="text-blue-600" /> Settlement Breakdown
                            </span>
                            <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded">
                                Tier &lt;12h: {lt12hPct}%
                            </span>
                        </div>

                        <div className="space-y-1.5 text-slate-600">
                            <div className="flex justify-between">
                                <span>Actual Worked Hours:</span>
                                <span className="font-semibold text-slate-900">{actualHours.toFixed(1)} hrs</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Unworked Hours:</span>
                                <span className="text-slate-700">{unworkedHours.toFixed(1)} hrs</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Effective Billed Hours to Borrower:</span>
                                <span className="font-bold text-slate-900">{calculation.billedHours} hrs</span>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                                <span>Final Amount Billed:</span>
                                <span className="text-slate-900">${calculation.borrowerOwed.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-emerald-700">
                                <span>Borrower Refund Credit:</span>
                                <span>${calculation.borrowerRefund.toFixed(2)}</span>
                            </div>
                        </div>

                        {/* 4-Hour Contest Hold Notice */}
                        {calculation.requiresHold ? (
                            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded p-2 text-[11px] leading-relaxed">
                                ⏳ <strong>4-Hour Financial Hold Triggered:</strong> {calculation.holdReason} Funds and penalties are held in escrow for 4 hours to allow either party to accept or contest.
                            </div>
                        ) : (
                            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded p-2 text-[11px]">
                                ✅ <strong>Immediate Settlement:</strong> Mutual agreement verified. Stripe refund and wage distributions execute instantly.
                            </div>
                        )}
                    </div>

                    {/* Notes Field */}
                    <div className="space-y-1">
                        <Label className="text-xs font-semibold text-gray-700">
                            {isWorker ? "Worker Explanation / Reason Notes" : "Supervisor Notes / Explanation"}
                        </Label>
                        <Textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Provide details on reasons for early departure..."
                            className="text-xs h-20"
                        />
                    </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button variant="outline" onClick={handleClose} disabled={loading} className="text-xs">
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={loading}
                        className="bg-orange-600 hover:bg-orange-700 text-xs text-white"
                    >
                        {loading ? <><Loader2 size={13} className="mr-1.5 animate-spin" /> Submitting...</> : (isWorker ? "End Shift Early" : "Submit Mid-Shift Disruption")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
