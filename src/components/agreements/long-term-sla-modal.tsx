"use client";

import React, { useState, useEffect, useRef } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { CalendarDays, ShieldCheck, CheckCircle2, FileText, Loader2, Calendar, AlertCircle, Clock } from "lucide-react";
import { getLongTermSlaTemplateAction, acceptLongTermSlaAction } from "@/app/app/settings/agreements-actions";

interface LongTermSlaModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    role?: "WORKER" | "COMPANY";
    workerId?: string;
    companyId?: string;
    userFullName?: string;
    initialRecallDays?: number;
    // When readOnly is true (or when already accepted), modal serves as viewer
    readOnly?: boolean;
    alreadyAccepted?: boolean;
    acceptedAt?: string | null;
    acceptedVersion?: string | null;
    acceptedTypedName?: string | null;
    onAccepted?: (data: { version: string; acceptedAt: string; typedName: string; recallDays?: number }) => void;
    onDeclined?: () => void;
}

export function LongTermSlaModal({
    open,
    onOpenChange,
    role = "WORKER",
    workerId,
    companyId,
    userFullName = "",
    initialRecallDays = 7,
    readOnly = false,
    alreadyAccepted = false,
    acceptedAt,
    acceptedVersion,
    acceptedTypedName,
    onAccepted,
    onDeclined,
}: LongTermSlaModalProps) {
    const { toast } = useToast();
    const [loadingTemplate, setLoadingTemplate] = useState(true);
    const [template, setTemplate] = useState<{
        display_name: string;
        body_text: string;
        version: string;
        agreement_key: string;
        updated_at: string;
        expectedSignerName?: string;
    } | null>(null);

    const [agreed, setAgreed] = useState(false);
    const [typedName, setTypedName] = useState("");
    const [recallDays, setRecallDays] = useState<number | string>(Math.max(3, initialRecallDays));
    const [submitting, setSubmitting] = useState(false);
    const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const checkScrollPosition = () => {
        const el = scrollContainerRef.current;
        if (!el) return;
        // Check if content fits without scrolling or if scrolled to within 20px of bottom
        if (el.scrollHeight - el.scrollTop - el.clientHeight <= 20) {
            setHasScrolledToBottom(true);
        }
    };

    useEffect(() => {
        if (!open) {
            setAgreed(false);
            setHasScrolledToBottom(false);
            return;
        }
        let isMounted = true;
        setLoadingTemplate(true);
        setHasScrolledToBottom(false);
        getLongTermSlaTemplateAction()
            .then((tmpl) => {
                if (isMounted) {
                    setTemplate(tmpl);
                    if (!typedName && userFullName) {
                        setTypedName(userFullName);
                    }
                    setTimeout(() => {
                        checkScrollPosition();
                    }, 100);
                }
            })
            .catch((err) => {
                console.error("Failed to load Long-Term SLA template:", err);
                toast({
                    title: "Failed to load agreement",
                    description: "Could not fetch the latest SLA terms. Please try again.",
                    variant: "destructive",
                });
            })
            .finally(() => {
                if (isMounted) setLoadingTemplate(false);
            });

        return () => {
            isMounted = false;
        };
    }, [open, userFullName]);

    useEffect(() => {
        if (initialRecallDays !== undefined) {
            setRecallDays(Math.max(3, initialRecallDays));
        }
    }, [initialRecallDays]);

    const expectedName = (template?.expectedSignerName || userFullName || "").trim();
    const normalizedTyped = typedName.trim().toLowerCase().replace(/\s+/g, " ");
    const normalizedExpected = expectedName.toLowerCase().replace(/\s+/g, " ");
    const hasTypedSomething = typedName.trim().length > 0;
    const isNameMatch = expectedName
        ? normalizedTyped === normalizedExpected
        : hasTypedSomething;

    const handleCancel = () => {
        onOpenChange(false);
        onDeclined?.();
    };

    const handleAccept = async () => {
        if (!agreed) {
            toast({
                title: "Agreement Required",
                description: "Please check the confirmation box to indicate you agree to the Long-Term SLA terms.",
                variant: "destructive",
            });
            return;
        }
        if (!typedName.trim()) {
            toast({
                title: "Signature Required",
                description: "Please type your full legal name to execute this agreement.",
                variant: "destructive",
            });
            return;
        }
        if (!isNameMatch) {
            toast({
                title: "Signature Mismatch",
                description: `Your typed signature must match your registered legal name ("${expectedName}").`,
                variant: "destructive",
            });
            return;
        }

        const finalRecallDays = Math.max(3, Number(recallDays) || 3);

        setSubmitting(true);
        try {
            const result = await acceptLongTermSlaAction({
                typedName: typedName.trim(),
                role,
                workerId,
                companyId,
                recallNoticeDays: role === "COMPANY" ? finalRecallDays : undefined,
            });

            toast({
                title: "Agreement Formally Accepted ✓",
                description: `Signed as ${result.typedName}. Long-Term Bookings are now enabled.`,
                variant: "success",
            });

            onAccepted?.({
                version: result.version,
                acceptedAt: result.acceptedAt,
                typedName: result.typedName,
                recallDays: finalRecallDays,
            });
            onOpenChange(false);
        } catch (err: any) {
            toast({
                title: "Acceptance Failed",
                description: err.message || "Failed to record agreement acceptance. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const isViewingExisting = readOnly || alreadyAccepted;

    return (
        <Dialog open={open} onOpenChange={(v) => {
            if (!v && !isViewingExisting && !submitting) {
                onDeclined?.();
            }
            onOpenChange(v);
        }}>
            <DialogContent className="sm:max-w-2xl bg-white p-6 max-h-[90vh] flex flex-col gap-0 border border-card-border shadow-2xl rounded-2xl">
                {/* Header */}
                <DialogHeader className="pb-4 border-b border-gray-100 shrink-0">
                    <div className="flex items-center justify-between">
                        <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-gray-900">
                            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                                <CalendarDays className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <span>{template?.display_name || "Long-Term Booking SLA"}</span>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-100 text-gray-600 border-gray-200 font-mono hover:bg-gray-100">
                                        LT
                                    </Badge>
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-blue-50 text-blue-700 border-blue-200 font-mono hover:bg-blue-50">
                                        v{isViewingExisting && acceptedVersion ? acceptedVersion : template?.version || "1.0"}
                                    </Badge>
                                    <span className="text-[11px] text-text-tertiary">
                                        {role === "WORKER" ? "Worker Placement Terms" : "Employer Placement Terms"}
                                    </span>
                                </div>
                            </div>
                        </DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-text-secondary mt-2 leading-relaxed">
                        {isViewingExisting
                            ? "View the legally executed Long-Term Service Level Agreement terms governing continuous placements."
                            : "Review and formally accept the Long-Term Booking SLA terms configured in Super Admin Agreements before enabling long-term placement eligibility."}
                    </DialogDescription>
                </DialogHeader>

                {/* Body Content */}
                <div
                    ref={scrollContainerRef}
                    onScroll={checkScrollPosition}
                    className="flex-1 overflow-y-auto py-4 space-y-4 min-h-[260px] max-h-[420px] pr-1"
                >
                    {/* Existing Acceptance Banner */}
                    {isViewingExisting && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                            <div className="text-xs text-emerald-900 space-y-0.5">
                                <p className="font-bold">Formally Accepted &amp; Executed</p>
                                <p className="text-emerald-700">
                                    Signed by <strong>{acceptedTypedName || "You"}</strong> on{" "}
                                    {acceptedAt ? new Date(acceptedAt).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                        hour: "numeric",
                                        minute: "2-digit",
                                    }) : "record"}{" "}
                                    (Version {acceptedVersion || template?.version || "1.0"}).
                                </p>
                            </div>
                        </div>
                    )}

                    {loadingTemplate ? (
                        <div className="flex flex-col items-center justify-center py-16 space-y-3">
                            <Loader2 className="h-6 w-6 animate-spin text-primary" />
                            <span className="text-xs text-text-secondary">Loading latest agreement terms...</span>
                        </div>
                    ) : (
                        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 font-mono text-xs text-gray-800 leading-relaxed whitespace-pre-wrap selection:bg-blue-100">
                            {template?.body_text}
                        </div>
                    )}
                </div>

                {/* Footer / Acceptance Controls */}
                <div className="pt-4 border-t border-gray-100 shrink-0 space-y-4">
                    {!isViewingExisting ? (
                        <>
                            {!hasScrolledToBottom && !loadingTemplate && (
                                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-blue-50/70 border border-blue-200/80 text-[11px] text-blue-700 font-medium">
                                    <span className="flex items-center gap-1.5">
                                        <AlertCircle size={12} className="shrink-0 text-blue-600" />
                                        Please scroll down to the bottom of the agreement to enable acceptance.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (scrollContainerRef.current) {
                                                scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
                                                setHasScrolledToBottom(true);
                                            }
                                        }}
                                        className="text-primary font-semibold underline hover:text-primary/80 cursor-pointer text-[11px] shrink-0 ml-2"
                                    >
                                        Scroll to Bottom ↓
                                    </button>
                                </div>
                            )}
                            <div className="space-y-3 bg-blue-50/40 p-3.5 rounded-xl border border-blue-100">
                                <div className="flex items-start gap-3">
                                    <Checkbox
                                        id="agree-lt-sla-checkbox"
                                        checked={agreed}
                                        disabled={!hasScrolledToBottom}
                                        onCheckedChange={(v) => setAgreed(!!v)}
                                        className="mt-0.5 data-[state=checked]:bg-primary data-[state=checked]:border-primary disabled:opacity-40 disabled:cursor-not-allowed"
                                    />
                                    <label
                                        htmlFor="agree-lt-sla-checkbox"
                                        className={`text-xs font-semibold leading-tight select-none ${
                                            !hasScrolledToBottom
                                                ? "text-gray-400 cursor-not-allowed"
                                                : "text-gray-900 cursor-pointer"
                                        }`}
                                    >
                                        I have read, understand, and agree to adhere to the Long-Term Booking SLA terms above, including the minimum 3-business-day recall right.
                                    </label>
                                </div>

                                {role === "COMPANY" && (
                                    <div className="space-y-1.5 pt-1 border-t border-blue-100">
                                        <div className="flex items-center justify-between">
                                            <Label htmlFor="company-recall-notice" className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                                                <Clock size={13} className="text-primary" />
                                                Recall Notice (days needed to withdraw):
                                            </Label>
                                            <span className="text-[11px] text-text-secondary font-medium">Minimum: 3 days</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <Input
                                                id="company-recall-notice"
                                                type="number"
                                                min={3}
                                                max={60}
                                                value={recallDays}
                                                onChange={(e) => {
                                                    const raw = e.target.value;
                                                    if (raw === "") {
                                                        setRecallDays("");
                                                        return;
                                                    }
                                                    const val = parseInt(raw, 10);
                                                    setRecallDays(isNaN(val) ? "" : val);
                                                }}
                                                onBlur={() => {
                                                    if (recallDays === "" || Number(recallDays) < 3) {
                                                        setRecallDays(3);
                                                    }
                                                }}
                                                className="h-9 w-28 text-xs bg-white font-medium"
                                            />
                                            <p className="text-[11px] text-text-secondary">
                                                Company requires at least {Math.max(3, Number(recallDays) || 3)} days notice to recall worker from assignment.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-1.5 pt-1">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="lt-signer-name" className="text-xs font-bold text-gray-700 flex items-center gap-1">
                                            <span>Type your full legal name to sign &amp; confirm:</span>
                                            <span className="text-red-500">*</span>
                                        </Label>
                                        {expectedName && (
                                            <span className="text-[11px] text-text-secondary">
                                                Registered: <strong className="text-gray-900">{expectedName}</strong>
                                            </span>
                                        )}
                                    </div>
                                    <Input
                                        id="lt-signer-name"
                                        placeholder={expectedName ? `Type "${expectedName}"` : "e.g. Johnathan Doe"}
                                        value={typedName}
                                        onChange={(e) => setTypedName(e.target.value)}
                                        className={`h-9 text-xs bg-white font-medium transition-colors ${
                                            hasTypedSomething && !isNameMatch
                                                ? "border-red-500 focus:border-red-500 focus:ring-red-200"
                                                : hasTypedSomething && isNameMatch
                                                ? "border-emerald-500 focus:border-emerald-500 focus:ring-emerald-200"
                                                : "border-gray-300 focus:border-primary focus:ring-primary/20"
                                        }`}
                                    />
                                    {hasTypedSomething && !isNameMatch ? (
                                        <p className="text-[11px] font-medium text-red-600 flex items-center gap-1 mt-1">
                                            <AlertCircle size={12} className="shrink-0 text-red-600" />
                                            Name does not match your registered legal name (&ldquo;{expectedName}&rdquo;).
                                        </p>
                                    ) : hasTypedSomething && isNameMatch ? (
                                        <p className="text-[11px] font-medium text-emerald-600 flex items-center gap-1 mt-1">
                                            <CheckCircle2 size={12} className="shrink-0 text-emerald-600" />
                                            Signature matches your registered legal name.
                                        </p>
                                    ) : (
                                        <p className="text-[10px] text-text-tertiary">
                                            {expectedName
                                                ? `Must match your registered legal account name ("${expectedName}") exactly.`
                                                : "Creates an immutable digital signature audit record with timestamp, user ID, and IP address."}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2.5">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleCancel}
                                    disabled={submitting}
                                    className="cursor-pointer text-xs"
                                >
                                    Cancel &amp; Decline
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={!agreed || !isNameMatch || submitting || loadingTemplate}
                                    onClick={handleAccept}
                                    className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 size={13} className="animate-spin mr-1.5" />
                                            Signing &amp; Accepting...
                                        </>
                                    ) : (
                                        <>
                                            <ShieldCheck size={14} className="mr-1.5" />
                                            Accept &amp; Opt-In
                                        </>
                                    )}
                                </Button>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-text-secondary" />
                                <span className="text-xs text-text-secondary font-mono">Document: LT-{acceptedVersion || template?.version || "1.0"}</span>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => onOpenChange(false)}
                                className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm"
                            >
                                Close Agreement
                            </Button>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
