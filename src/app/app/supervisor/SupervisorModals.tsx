"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SupervisorAttestationModal({
    open,
    onOpenChange,
    projectName,
    reason,
    onReasonChange,
    photo,
    onPhotoChange,
    submitting,
    onSubmit,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    projectName: string;
    reason: string;
    onReasonChange: (val: string) => void;
    photo: File | null;
    onPhotoChange: (file: File | null) => void;
    submitting: boolean;
    onSubmit: (e: React.FormEvent) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[460px]">
                <DialogHeader>
                    <DialogTitle>On-Site Attestation Required</DialogTitle>
                    <DialogDescription>
                        GPS could not be verified at {projectName}. Upload a site photo and provide a reason to check in with a flag.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={onSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="attestation-photo">Site Photo (Required)</Label>
                        <Input
                            id="attestation-photo"
                            type="file"
                            accept="image/*"
                            capture="environment"
                            required
                            onChange={(e) => onPhotoChange(e.target.files?.[0] || null)}
                        />
                        {photo && <p className="text-xs text-emerald-700">Selected: {photo.name}</p>}
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="attestation-reason">Reason (Required)</Label>
                        <textarea
                            id="attestation-reason"
                            value={reason}
                            onChange={(e) => onReasonChange(e.target.value)}
                            placeholder="Explain why GPS is unavailable or outside the geofence..."
                            rows={3}
                            required
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={submitting || !photo || !reason.trim()}>
                            {submitting ? "Submitting..." : "Attest & Check In"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function SupervisorReviewModal({
    workerName,
    clockIn,
    onClose,
    onConfirm,
}: {
    workerName: string | null;
    clockIn: string | null;
    onClose: () => void;
    onConfirm: () => void;
}) {
    return (
        <Dialog open={Boolean(workerName)} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-[440px]">
                <DialogHeader>
                    <DialogTitle>Review Assisted Timesheet</DialogTitle>
                    <DialogDescription>
                        Confirm the assisted clock-out for {workerName} and send it to the worker for approval.
                    </DialogDescription>
                </DialogHeader>
                <div className="rounded-lg border bg-slate-50 p-3 text-sm space-y-1">
                    <p><span className="font-semibold">Worker:</span> {workerName}</p>
                    <p><span className="font-semibold">Clock In:</span> {clockIn ? new Date(clockIn).toLocaleTimeString() : "Recorded"}</p>
                    <p><span className="font-semibold">Clock Out:</span> {new Date().toLocaleTimeString()}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                    <Button onClick={onConfirm}>Confirm & Send to Worker</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function SupervisorMissingTimesheetModal({
    workerName,
    hasClockIn,
    onClose,
    onSubmit,
}: {
    workerName: string | null;
    hasClockIn: boolean;
    onClose: () => void;
    onSubmit: (payload: {
        action: "still_working" | "complete_timesheet" | "cannot_verify";
        expected_finish_time?: string;
        clock_in?: string;
        clock_out?: string;
    }) => Promise<void>;
}) {
    const [mode, setMode] = useState<"still_working" | "complete_timesheet" | "cannot_verify">("complete_timesheet");
    const [expectedFinish, setExpectedFinish] = useState("");
    const [clockInTime, setClockInTime] = useState("");
    const [clockOutTime, setClockOutTime] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const today = new Date().toLocaleDateString("en-CA");
            await onSubmit({
                action: mode,
                expected_finish_time: expectedFinish ? new Date(`${today}T${expectedFinish}:00`).toISOString() : undefined,
                clock_in: clockInTime ? new Date(`${today}T${clockInTime}:00`).toISOString() : undefined,
                clock_out: clockOutTime ? new Date(`${today}T${clockOutTime}:00`).toISOString() : undefined,
            });
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={Boolean(workerName)} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                    <DialogTitle>No Timesheet Received — {workerName}</DialogTitle>
                    <DialogDescription>
                        Choose how to handle this missing timesheet. Supervisor-supplied times are labeled for worker review.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleFormSubmit} className="space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                        <Button type="button" size="sm" variant={mode === "still_working" ? "default" : "outline"} onClick={() => setMode("still_working")}>
                            Still Working
                        </Button>
                        <Button type="button" size="sm" variant={mode === "complete_timesheet" ? "default" : "outline"} onClick={() => setMode("complete_timesheet")}>
                            Complete Sheet
                        </Button>
                        <Button type="button" size="sm" variant={mode === "cannot_verify" ? "default" : "outline"} onClick={() => setMode("cannot_verify")}>
                            Can&apos;t Verify
                        </Button>
                    </div>

                    {mode === "still_working" && (
                        <div className="space-y-1.5">
                            <Label htmlFor="expected-finish">Expected Finish Time</Label>
                            <Input id="expected-finish" type="time" value={expectedFinish} onChange={(e) => setExpectedFinish(e.target.value)} required />
                        </div>
                    )}

                    {mode === "complete_timesheet" && (
                        <div className="space-y-3">
                            {!hasClockIn && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="sup-clock-in">Supervisor-Supplied Clock In</Label>
                                    <Input id="sup-clock-in" type="time" value={clockInTime} onChange={(e) => setClockInTime(e.target.value)} required />
                                </div>
                            )}
                            <div className="space-y-1.5">
                                <Label htmlFor="sup-clock-out">Supervisor-Supplied Clock Out</Label>
                                <Input id="sup-clock-out" type="time" value={clockOutTime} onChange={(e) => setClockOutTime(e.target.value)} required />
                            </div>
                        </div>
                    )}

                    {mode === "cannot_verify" && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
                            The timesheet will remain open with no approval countdown running.
                        </p>
                    )}

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={submitting}>
                            {submitting ? "Saving..." : "Submit"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
