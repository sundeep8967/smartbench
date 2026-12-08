"use client";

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
