"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import { Zap, CheckCircle2, Loader2, ExternalLink } from "lucide-react";
import { getSameDaySlaTemplateAction, acceptSameDaySlaAction } from "@/app/app/settings/agreements-actions";

interface SameDaySlaModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    role?: "WORKER" | "COMPANY";
    workerId?: string;
    companyId?: string;
    userFullName?: string;
    // When readOnly is true (or when already accepted), modal serves as viewer
    readOnly?: boolean;
    alreadyAccepted?: boolean;
    acceptedAt?: string | null;
    acceptedVersion?: string | null;
    acceptedTypedName?: string | null;
    onAccepted?: (data: { version: string; acceptedAt: string; typedName: string }) => void;
    onDeclined?: () => void;
}

export function SameDaySlaModal({
    open,
    onOpenChange,
    role = "WORKER",
    workerId,
    companyId,
    userFullName = "",
    readOnly = false,
    alreadyAccepted = false,
    acceptedAt,
    acceptedVersion,
    acceptedTypedName,
    onAccepted,
    onDeclined,
}: SameDaySlaModalProps) {
    const { toast } = useToast();
    const [agreed, setAgreed] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!open) {
            setAgreed(false);
        }
    }, [open]);

    const handleCancel = () => {
        setAgreed(false);
        onOpenChange(false);
        onDeclined?.();
    };

    const handleAccept = async () => {
        if (!agreed) {
            toast({
                title: "Agreement Required",
                description: "Please check the box to agree to the Same-Day Booking SLA.",
                variant: "destructive",
            });
            return;
        }

        setSubmitting(true);
        try {
            const result = await acceptSameDaySlaAction({
                role,
                workerId,
                companyId,
            });

            toast({
                title: "Same-Day Bookings Enabled ✓",
                description: "You have agreed to the Same-Day Booking SLA and activated same-day eligibility.",
                variant: "success",
            });

            onAccepted?.({
                version: result.version,
                acceptedAt: result.acceptedAt,
                typedName: result.typedName,
            });
            onOpenChange(false);
        } catch (err: any) {
            toast({
                title: "Activation Failed",
                description: err.message || "Failed to activate same-day bookings. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const isViewingExisting = readOnly || alreadyAccepted;

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => {
                if (!v && !isViewingExisting && !submitting) {
                    setAgreed(false);
                    onDeclined?.();
                }
                onOpenChange(v);
            }}
        >
            <DialogContent className="sm:max-w-lg bg-white p-6 flex flex-col gap-0 border border-card-border shadow-2xl rounded-2xl">
                {/* Header */}
                <DialogHeader className="pb-4 border-b border-gray-100 shrink-0">
                    <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-gray-900">
                        <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                            <Zap className="h-5 w-5 fill-primary text-primary" />
                        </div>
                        <span>Opt in to Same-Day Bookings</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-text-secondary mt-1">
                        Allow companies to book shifts on short notice. Please review the terms of the agreement.
                    </DialogDescription>
                </DialogHeader>

                {/* Body Content */}
                <div className="py-4 space-y-4">
                    {/* Existing Acceptance Notice if viewing */}
                    {isViewingExisting && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                            <div className="text-xs text-emerald-900 space-y-0.5">
                                <p className="font-bold">Formally Accepted &amp; Active</p>
                                <p className="text-emerald-700">
                                    Signed by <strong>{acceptedTypedName || userFullName || "You"}</strong> on{" "}
                                    {acceptedAt
                                        ? new Date(acceptedAt).toLocaleDateString("en-US", {
                                              month: "short",
                                              day: "numeric",
                                              year: "numeric",
                                              hour: "numeric",
                                              minute: "2-digit",
                                          })
                                        : "record"}{" "}
                                    (Version {acceptedVersion || "1.0"}).
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Key Highlights (Plain text bullets) */}
                    <div className="space-y-2">
                        <p className="text-xs font-bold text-gray-900">Key Highlights:</p>
                        <ul className="space-y-2.5 text-xs text-gray-700">
                            <li className="flex items-start gap-2">
                                <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                                <span>
                                    <strong className="font-semibold text-gray-900">30-Minute Response:</strong> Confirm or decline booking requests within 30 minutes.
                                </span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                                <span>
                                    <strong className="font-semibold text-gray-900">Notification Buffer:</strong> Shifts will respect your configured notification requirement.
                                </span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                                <span>
                                    <strong className="font-semibold text-gray-900">Reliability:</strong> Breaking these terms may pause your eligibility for Same-Day Bookings.
                                </span>
                            </li>
                        </ul>
                    </div>

                    {/* Consent Checkbox */}
                    {!isViewingExisting ? (
                        <div className="pt-3 border-t border-gray-100">
                            <div className="flex items-start gap-2.5 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                                <Checkbox
                                    id="agree-same-day-sla"
                                    checked={agreed}
                                    onCheckedChange={(v) => setAgreed(!!v)}
                                    className="mt-0.5 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                />
                                <label
                                    htmlFor="agree-same-day-sla"
                                    className="text-xs text-gray-900 font-medium cursor-pointer select-none leading-relaxed"
                                >
                                    I have read and agree to the{" "}
                                    <a
                                        href="/agreements/same-day-sla"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-primary font-semibold underline hover:text-primary/80 inline-flex items-center gap-0.5"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        Same-Day Booking SLA
                                        <ExternalLink size={11} className="inline ml-0.5 text-primary" />
                                    </a>
                                </label>
                            </div>
                        </div>
                    ) : (
                        <div className="pt-2">
                            <a
                                href="/agreements/same-day-sla"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-primary font-semibold underline hover:text-primary/80 inline-flex items-center gap-1"
                            >
                                Open Full Same-Day Booking SLA in new tab
                                <ExternalLink size={12} />
                            </a>
                        </div>
                    )}
                </div>

                {/* Action Buttons */}
                <div className="pt-4 border-t border-gray-100 shrink-0 flex items-center justify-end gap-2.5">
                    {!isViewingExisting ? (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleCancel}
                                disabled={submitting}
                                className="cursor-pointer text-xs h-9 px-4 text-gray-700"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                disabled={!agreed || submitting}
                                onClick={handleAccept}
                                className="cursor-pointer text-xs h-9 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 size={13} className="animate-spin mr-1.5" />
                                        Enabling...
                                    </>
                                ) : (
                                    "Agree & Enable"
                                )}
                            </Button>
                        </>
                    ) : (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenChange(false)}
                            className="cursor-pointer text-xs h-9 px-4 text-gray-700"
                        >
                            Close
                        </Button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
