"use client";

import { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Clock, AlertTriangle, CheckCircle, CheckCircle2, Loader2, Info, CreditCard, Calendar } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface RequestOvertimeModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    booking: {
        id: string;
        worker?: { full_name?: string };
        worker_id: string;
        start_date: string;
        end_date: string;
        lender_company?: { name?: string };
    };
    onSuccess?: () => void;
}

export function RequestOvertimeModal({
    open,
    onOpenChange,
    booking,
    onSuccess,
}: RequestOvertimeModalProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [overtimeDetails, setOvertimeDetails] = useState<{
        allows_overtime: boolean;
        hourly_rate: number;
        overtime_rate: number;
        is_last_or_only_day: boolean;
        payment_method_type: string;
        lender_company_name?: string;
        today_timesheet?: {
            id: string;
            clock_in: string;
            clock_out: string | null;
            total_break_minutes: number;
            status: string;
            project_photo_url?: string | null;
        } | null;
    } | null>(null);

    const [requestedHours, setRequestedHours] = useState<number>(2.0);
    const [notes, setNotes] = useState("");

    useEffect(() => {
        if (!open || !booking?.id) return;
        setLoading(true);
        fetch(`/api/bookings/${booking.id}/overtime`)
            .then(res => res.json())
            .then(data => {
                setOvertimeDetails({
                    allows_overtime: !!data.allows_overtime,
                    hourly_rate: Number(data.hourly_rate) || 0,
                    overtime_rate: Number(data.overtime_rate) || 0,
                    is_last_or_only_day: !!data.is_last_or_only_day,
                    payment_method_type: data.payment_method_type || 'Card_Full_Charge',
                    lender_company_name: data.lender_company_name,
                    today_timesheet: data.today_timesheet || null,
                });
            })
            .catch(err => {
                console.error("Failed to fetch overtime info:", err);
                toast({
                    title: "Error",
                    description: "Failed to load overtime rate information.",
                    variant: "destructive",
                });
            })
            .finally(() => setLoading(false));
    }, [open, booking?.id, toast]);

    const otRate = overtimeDetails?.overtime_rate || 0;
    const allowsOt = overtimeDetails?.allows_overtime ?? true;
    const isLastOrOnlyDay = overtimeDetails?.is_last_or_only_day ?? false;

    const totalCost = useMemo(() => {
        return Math.round(requestedHours * otRate * 100) / 100;
    }, [requestedHours, otRate]);

    const handleSubmit = async () => {
        if (!allowsOt || requestedHours <= 0) return;
        setSubmitting(true);
        try {
            const res = await fetch(`/api/bookings/${booking.id}/overtime`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    requested_hours: requestedHours,
                    notes: notes.trim() || undefined,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to submit overtime request.");
            }

            toast({
                title: "Overtime Request Sent! ⏱️",
                description: `${booking.worker?.full_name || "The worker"} has received the request. Once approved, ${isLastOrOnlyDay ? "your card will be charged" : "payment will be authorized in escrow"}.`,
            });

            onOpenChange(false);
            if (onSuccess) onSuccess();
        } catch (err: any) {
            toast({
                title: "Overtime Request Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-lg font-bold text-gray-900">
                        <Clock className="h-5 w-5 text-primary" />
                        Request Overtime
                    </DialogTitle>
                    <DialogDescription className="text-xs text-text-secondary">
                        Booking #{booking.id.slice(0, 8)} · {booking.worker?.full_name || "Assigned Worker"}
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="flex flex-col items-center justify-center py-10">
                        <Loader2 className="h-8 w-8 animate-spin text-primary mb-2" />
                        <p className="text-xs text-text-secondary">Loading rate and overtime policies...</p>
                    </div>
                ) : !allowsOt ? (
                    /* Lender has disabled overtime */
                    <div className="py-4 space-y-4">
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 text-sm space-y-2">
                            <div className="flex items-center gap-2 font-semibold">
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                                Overtime Not Activated
                            </div>
                            <p className="text-xs text-amber-800 leading-relaxed">
                                The lending company (<strong>{overtimeDetails?.lender_company_name || "Lender"}</strong>) has not enabled Overtime for their workers. Under platform rules, overtime shifts cannot be authorized without lender activation.
                            </p>
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                                Close
                            </Button>
                        </DialogFooter>
                    </div>
                ) : (
                    /* Overtime Form */
                    <div className="space-y-4 py-2">
                        {/* Current Shift Timesheet Preview & Auto-Approval Notice */}
                        {overtimeDetails?.today_timesheet && (
                            <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5 space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                        Today&apos;s Regular Shift Timesheet
                                    </span>
                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                        {overtimeDetails.today_timesheet.clock_out ? "Clocked Out" : "Shift In Progress"}
                                    </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 bg-white/80 p-2.5 rounded-lg border border-emerald-200/80 text-[11px]">
                                    <div>
                                        <span className="text-text-tertiary block">Clock In:</span>
                                        <span className="font-semibold text-gray-800">
                                            {overtimeDetails.today_timesheet.clock_in
                                                ? new Date(overtimeDetails.today_timesheet.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                                : "N/A"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-text-tertiary block">Clock Out:</span>
                                        <span className="font-semibold text-gray-800">
                                            {overtimeDetails.today_timesheet.clock_out
                                                ? new Date(overtimeDetails.today_timesheet.clock_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                                : "In Progress"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-text-tertiary block">Breaks:</span>
                                        <span className="font-semibold text-gray-800">
                                            {overtimeDetails.today_timesheet.total_break_minutes || 0} mins
                                        </span>
                                    </div>
                                </div>
                                <p className="text-[11px] text-emerald-900 leading-relaxed font-medium">
                                    ⚡ <strong>Auto-Approval Rule:</strong> Offering overtime certifies today&apos;s shift, automatically approves the timesheet, and <strong>immediately releases regular payment</strong>. A new 4-hour review window will begin once the overtime finishes.
                                </p>
                            </div>
                        )}

                        {/* Rate Summary Card */}
                        <div className="rounded-xl border border-card-border bg-slate-50 p-3 text-xs grid grid-cols-2 gap-2">
                            <div>
                                <span className="text-text-tertiary">Standard Rate:</span>
                                <span className="font-semibold text-gray-800 ml-1.5">${overtimeDetails?.hourly_rate.toFixed(2)}/hr</span>
                            </div>
                            <div>
                                <span className="text-text-tertiary">Overtime Rate:</span>
                                <span className="font-bold text-primary ml-1.5">${otRate.toFixed(2)}/hr</span>
                            </div>
                        </div>

                        {/* Hours selection */}
                        <div className="space-y-2">
                            <Label className="text-xs font-semibold text-gray-700">Requested Overtime Hours</Label>
                            <div className="flex items-center gap-2">
                                {[1, 1.5, 2, 3, 4].map(h => (
                                    <button
                                        key={h}
                                        type="button"
                                        onClick={() => setRequestedHours(h)}
                                        className={`px-3 py-1.5 text-xs rounded-lg font-medium border transition-colors ${
                                            requestedHours === h
                                                ? "bg-primary text-white border-primary shadow-sm"
                                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                                        }`}
                                    >
                                        +{h}h
                                    </button>
                                ))}
                            </div>
                            <div className="pt-1 flex items-center gap-2">
                                <span className="text-xs text-text-tertiary">Custom hours:</span>
                                <Input
                                    type="number"
                                    min="0.5"
                                    max="12"
                                    step="0.5"
                                    value={requestedHours}
                                    onChange={e => setRequestedHours(Math.max(0.5, Number(e.target.value) || 0.5))}
                                    className="h-8 w-24 text-xs font-medium"
                                />
                            </div>
                        </div>

                        {/* Estimated Cost Breakdown */}
                        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-1.5 text-xs">
                            <div className="flex justify-between font-medium">
                                <span className="text-text-secondary">Estimated Total Cost:</span>
                                <span className="font-bold text-gray-900 text-sm">${totalCost.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-text-tertiary text-[11px]">
                                <span>Platform Service Fee (30%):</span>
                                <span>${(totalCost * 0.30).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-text-tertiary text-[11px]">
                                <span>Worker Payout (70%):</span>
                                <span>${(totalCost * 0.70).toFixed(2)}</span>
                            </div>
                        </div>

                        {/* Payment Notice */}
                        <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-[11px] text-blue-900 flex items-start gap-2">
                            <CreditCard className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                            <div>
                                <span className="font-semibold">Payment Terms: </span>
                                {isLastOrOnlyDay ? (
                                    <span>
                                        Because today is the last/only day of the booking, the borrowing company card on file will be <strong>charged in full (${totalCost.toFixed(2)})</strong> immediately upon worker approval.
                                    </span>
                                ) : (
                                    <span>
                                        Because future dates are already scheduled and held in escrow, payment of <strong>${totalCost.toFixed(2)}</strong> will be <strong>authorized on hold</strong> upon worker approval, and captured when the timesheet is confirmed.
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Notes */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Optional Supervisor Note</Label>
                            <Textarea
                                placeholder="Reason or tasks for overtime extension..."
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                                className="text-xs min-h-[60px]"
                            />
                        </div>

                        <DialogFooter className="pt-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                disabled={submitting || requestedHours <= 0}
                                onClick={handleSubmit}
                                className="bg-primary hover:bg-primary/90 text-white font-medium gap-1.5"
                            >
                                {submitting ? (
                                    <><Loader2 className="h-4 w-4 animate-spin mr-1" /> Approving &amp; Requesting...</>
                                ) : (
                                    <><CheckCircle2 className="h-4 w-4 mr-0.5" /> Approve Shift &amp; Request Overtime</>
                                )}
                            </Button>
                        </DialogFooter>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
