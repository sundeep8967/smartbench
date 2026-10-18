"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Save, Zap, Clock, CalendarDays, UserCheck, ShieldCheck, FileText, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { SameDaySlaModal } from "@/components/agreements/same-day-sla-modal";
import { LongTermSlaModal } from "@/components/agreements/long-term-sla-modal";
import { getSameDaySlaStatusAction, getLongTermSlaStatusAction } from "./agreements-actions";

function InfoTooltip({ content, side = "top" }: { content: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
    const [open, setOpen] = useState(false);

    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip open={open} onOpenChange={setOpen}>
                <TooltipTrigger asChild>
                    <button
                        type="button"
                        onClick={() => setOpen(prev => !prev)}
                        onMouseEnter={() => setOpen(true)}
                        onMouseLeave={() => setOpen(false)}
                        onFocus={() => setOpen(true)}
                        onBlur={() => setOpen(false)}
                        className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 hover:bg-blue-200 hover:text-blue-700 cursor-pointer shrink-0 transition-colors ml-1.5 focus:outline-none"
                        aria-label="More information"
                    >
                        <Info size={10} strokeWidth={2.5} />
                    </button>
                </TooltipTrigger>
                <TooltipContent
                    side={side}
                    onPointerDownOutside={() => setOpen(false)}
                    className="max-w-sm text-xs leading-relaxed bg-slate-900 text-slate-100 p-2.5 rounded-lg shadow-xl border border-slate-700 font-normal z-50 pointer-events-none select-none"
                >
                    {content}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

interface Manager {
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    roles: string[];
}

interface MarketplaceSettingsTabProps {
    company: any;
    onSaved?: () => void;
}

function Toggle({ value, onChange, activeColor = "bg-primary" }: { value: boolean; onChange: (v: boolean) => void; activeColor?: string }) {
    return (
        <button
            type="button"
            onClick={() => onChange(!value)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${value ? activeColor : "bg-gray-300"}`}
        >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${value ? "translate-x-6" : "translate-x-1"}`} />
        </button>
    );
}

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
    const hours = Math.floor(i / 2);
    const minutes = i % 2 === 0 ? "00" : "30";
    const value = `${String(hours).padStart(2, "0")}:${minutes}`;
    const period = hours >= 12 ? "PM" : "AM";
    const displayHour = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
    const label = `${displayHour}:${minutes} ${period}`;
    return { value, label };
});

export function MarketplaceSettingsTab({ company, onSaved }: MarketplaceSettingsTabProps) {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    // Form state
    const [sameDayOptIn, setSameDayOptIn]               = useState<boolean>(company?.same_day_opt_in ?? false);
    const [longTermOptIn, setLongTermOptIn]             = useState<boolean>(company?.long_term_opt_in ?? false);
    const [businessStart, setBusinessStart]             = useState<string>(company?.business_hours_start?.slice(0, 5) ?? "");
    const [businessEnd, setBusinessEnd]                 = useState<string>(company?.business_hours_end?.slice(0, 5) ?? "");
    const [notificationStart, setNotificationStart]     = useState<string>(company?.notification_hours_start?.slice(0, 5) ?? company?.business_hours_start?.slice(0, 5) ?? "");
    const [notificationEnd, setNotificationEnd]         = useState<string>(company?.notification_hours_end?.slice(0, 5) ?? company?.business_hours_end?.slice(0, 5) ?? "");
    const timezone                                      = company?.timezone ?? "America/Chicago";

    // Synchronize form state whenever company prop updates
    useEffect(() => {
        if (company) {
            setSameDayOptIn(company.same_day_opt_in ?? false);
            setLongTermOptIn(company.long_term_opt_in ?? false);
            setBusinessStart(company.business_hours_start?.slice(0, 5) ?? "");
            setBusinessEnd(company.business_hours_end?.slice(0, 5) ?? "");
            setNotificationStart(company.notification_hours_start?.slice(0, 5) ?? company.business_hours_start?.slice(0, 5) ?? "");
            setNotificationEnd(company.notification_hours_end?.slice(0, 5) ?? company.business_hours_end?.slice(0, 5) ?? "");
            setRecallNoticeDays(Math.max(3, Number(company.long_term_recall_notice_days ?? company.recall_notice_days ?? 3)));
            setBaselineSnapshot(JSON.stringify({
                sameDayOptIn: company.same_day_opt_in ?? false,
                longTermOptIn: company.long_term_opt_in ?? false,
                businessStart: company.business_hours_start?.slice(0, 5) ?? "",
                businessEnd: company.business_hours_end?.slice(0, 5) ?? "",
                notificationStart: company.notification_hours_start?.slice(0, 5) ?? company.business_hours_start?.slice(0, 5) ?? "",
                notificationEnd: company.notification_hours_end?.slice(0, 5) ?? company.business_hours_end?.slice(0, 5) ?? "",
                timezone: company.timezone ?? "America/Chicago",
                recallNoticeDays: Math.max(3, Number(company.long_term_recall_notice_days ?? company.recall_notice_days ?? 3)),
            }));
        }
    }, [company?.id, company?.business_hours_start, company?.business_hours_end, company?.notification_hours_start, company?.notification_hours_end]);

    // SLA Agreement Modal & Status State (Same-Day)
    const [slaStatus, setSlaStatus] = useState<{
        accepted: boolean;
        acceptedAt: string | null;
        version: string | null;
        typedName: string | null;
    }>({
        accepted: false,
        acceptedAt: null,
        version: null,
        typedName: null,
    });
    const [slaModalOpen, setSlaModalOpen] = useState(false);
    const [slaModalReadOnly, setSlaModalReadOnly] = useState(false);
    const [sameDayConfirmOff, setSameDayConfirmOff] = useState(false);

    // SLA Agreement Modal & Status State (Long-Term)
    const [ltSlaStatus, setLtSlaStatus] = useState<{
        accepted: boolean;
        acceptedAt: string | null;
        version: string | null;
        typedName: string | null;
    }>({
        accepted: false,
        acceptedAt: null,
        version: null,
        typedName: null,
    });
    const [ltSlaModalOpen, setLtSlaModalOpen] = useState(false);
    const [ltSlaModalReadOnly, setLtSlaModalReadOnly] = useState(false);
    const [recallNoticeDays, setRecallNoticeDays] = useState<number | string>(
        Math.max(3, Number(company?.long_term_recall_notice_days ?? company?.recall_notice_days ?? 3))
    );

    // Baseline snapshot for tracking dirty status
    const initialSnapshot = useMemo(() => JSON.stringify({
        sameDayOptIn: company?.same_day_opt_in ?? false,
        longTermOptIn: company?.long_term_opt_in ?? false,
        businessStart: company?.business_hours_start?.slice(0, 5) ?? "",
        businessEnd: company?.business_hours_end?.slice(0, 5) ?? "",
        notificationStart: company?.notification_hours_start?.slice(0, 5) ?? company?.business_hours_start?.slice(0, 5) ?? "",
        notificationEnd: company?.notification_hours_end?.slice(0, 5) ?? company?.business_hours_end?.slice(0, 5) ?? "",
        timezone: company?.timezone ?? "America/Chicago",
        recallNoticeDays: Math.max(3, Number(company?.long_term_recall_notice_days ?? company?.recall_notice_days ?? 3)),
    }), [company]);

    const [baselineSnapshot, setBaselineSnapshot] = useState(initialSnapshot);

    const currentSnapshot = useMemo(() => JSON.stringify({
        sameDayOptIn,
        longTermOptIn,
        businessStart,
        businessEnd,
        notificationStart,
        notificationEnd,
        timezone,
        recallNoticeDays,
    }), [
        sameDayOptIn,
        longTermOptIn,
        businessStart,
        businessEnd,
        notificationStart,
        notificationEnd,
        timezone,
        recallNoticeDays,
    ]);

    const isDirty = useMemo(() => currentSnapshot !== baselineSnapshot, [currentSnapshot, baselineSnapshot]);

    // Dispatch dirty state to global header Save button
    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    // Clean up on unmount
    useEffect(() => {
        return () => {
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        };
    }, []);

    useEffect(() => {
        if (!company?.id) return;
        getSameDaySlaStatusAction(undefined, company.id).then((res) => {
            if (res.companyAccepted) {
                setSlaStatus({
                    accepted: true,
                    acceptedAt: res.companyAcceptedAt,
                    version: res.companyVersion,
                    typedName: res.companyTypedName,
                });
            }
        }).catch((err) => console.error("Error loading company SLA status:", err));

        getLongTermSlaStatusAction(undefined, company.id).then((res) => {
            if (res.companyAccepted) {
                setLtSlaStatus({
                    accepted: true,
                    acceptedAt: res.companyAcceptedAt,
                    version: res.companyVersion,
                    typedName: res.companyTypedName,
                });
            }
        }).catch((err) => console.error("Error loading company LT SLA status:", err));
    }, [company?.id]);

    const handleToggleSameDay = (checked: boolean) => {
        if (checked) {
            if (slaStatus.accepted) {
                setSameDayOptIn(true);
            } else {
                setSlaModalReadOnly(false);
                setSlaModalOpen(true);
            }
        } else {
            // Show inline confirm — don't turn off immediately
            setSameDayConfirmOff(true);
        }
    };

    const handleSlaAccepted = (data: { version: string; acceptedAt: string; typedName: string }) => {
        setSlaStatus({
            accepted: true,
            acceptedAt: data.acceptedAt,
            version: data.version,
            typedName: data.typedName,
        });
        setSameDayOptIn(true);
    };

    const handleToggleLongTerm = (checked: boolean) => {
        if (checked) {
            if (ltSlaStatus.accepted) {
                setLongTermOptIn(true);
            } else {
                setLtSlaModalReadOnly(false);
                setLtSlaModalOpen(true);
            }
        } else {
            setLongTermOptIn(false);
        }
    };

    const handleLtSlaAccepted = (data: { version: string; acceptedAt: string; typedName: string; recallDays?: number }) => {
        setLtSlaStatus({
            accepted: true,
            acceptedAt: data.acceptedAt,
            version: data.version,
            typedName: data.typedName,
        });
        if (data.recallDays !== undefined) {
            setRecallNoticeDays(Math.max(3, data.recallDays));
        }
        setLongTermOptIn(true);
    };

    const handleSave = async () => {
        if (!company?.id) return;
        if (longTermOptIn && (recallNoticeDays === "" || Number(recallNoticeDays) < 3)) {
            toast({
                title: "Invalid Recall Notice",
                description: "Recall notice cannot be less than 3 days. Minimum allowed is 3 days.",
                variant: "destructive",
            });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }
        setSaving(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            const finalNotice = Number(recallNoticeDays) || 3;
            setRecallNoticeDays(finalNotice);
            const res = await fetch("/api/company/marketplace-settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    companyId: company.id,
                    same_day_opt_in: sameDayOptIn,
                    long_term_opt_in: longTermOptIn,
                    recall_notice_days: finalNotice,
                    long_term_recall_notice_days: finalNotice,
                    business_hours_start: (businessStart || "08:00") + ":00",
                    business_hours_end: (businessEnd || "17:00") + ":00",
                    notification_hours_start: (notificationStart || "05:30") + ":00",
                    notification_hours_end: (notificationEnd || "21:00") + ":00",
                    quiet_hours_start: (notificationEnd || "21:00") + ":00",
                    quiet_hours_end: (notificationStart || "05:30") + ":00",
                    timezone,
                }),
            });
            if (!res.ok) {
                const d = await res.json();
                throw new Error(d.error || "Failed to save");
            }
            setSaving(false);
            setBaselineSnapshot(currentSnapshot);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
            toast({ title: "Marketplace Settings Saved ✓", description: "Your marketplace preferences have been updated.", variant: "success" });
            onSaved?.();
        } catch (err: any) {
            toast({ title: "Save Failed", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    const handleSaveRef = useRef(handleSave);
    handleSaveRef.current = handleSave;

    // Listen to global header Save button click
    useEffect(() => {
        const handleTrigger = () => {
            handleSaveRef.current();
        };
        window.addEventListener("triggerProfileSave", handleTrigger);
        return () => window.removeEventListener("triggerProfileSave", handleTrigger);
    }, []);

    return (
        <div className="w-full max-w-5xl mx-auto space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {/* ─── Same-Day Opt-In ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Zap className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex items-center">
                            <CardTitle className="text-sm font-bold text-gray-900">Same-Day Bookings</CardTitle>
                            <InfoTooltip content="Allow your workers to appear in urgent same-day searches (posted after your business day cutoff)." />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="space-y-1">
                            <div className="flex items-center">
                                <p className="text-sm font-semibold text-gray-900">Enable Same-Day Opt-In</p>
                                <InfoTooltip content="Workers who individually opt-in will appear in same-day marketplace searches." />
                            </div>
                            {!slaStatus.accepted && (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                        Company SLA Acceptance Required
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSlaModalReadOnly(false);
                                            setSlaModalOpen(true);
                                        }}
                                        className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <FileText className="h-3 w-3" />
                                        View &amp; Accept SLA
                                    </button>
                                </div>
                            )}
                        </div>
                        <Toggle value={sameDayOptIn} onChange={handleToggleSameDay} activeColor="bg-primary" />
                    </div>

                    {/* ── Inline disable-confirm prompt ── */}
                    {sameDayConfirmOff && (
                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 mt-3">
                            <span className="font-medium">Disabling will hide you from same-day search results. Confirm?</span>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSameDayConfirmOff(false);
                                        setSameDayOptIn(false);
                                    }}
                                    className="px-3 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors cursor-pointer text-xs"
                                >
                                    Yes
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSameDayConfirmOff(false)}
                                    className="px-3 py-1 rounded-md bg-white border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition-colors cursor-pointer text-xs"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ── SLA Active confirmation banner ── */}
                    {sameDayOptIn && slaStatus.accepted && !sameDayConfirmOff && (
                        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-3 flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold">✓ Same-Day SLA Active</span>
                            <span className="text-emerald-600">·</span>
                            <span>Accepted on {slaStatus.acceptedAt ? new Date(slaStatus.acceptedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "–"}</span>
                            <span className="text-emerald-600">·</span>
                            <button
                                type="button"
                                onClick={() => {
                                    setSlaModalReadOnly(true);
                                    setSlaModalOpen(true);
                                }}
                                className="font-semibold text-emerald-700 underline hover:text-emerald-900 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                                View Agreement
                            </button>
                        </p>
                    )}

                    {sameDayOptIn && !sameDayConfirmOff && !(slaStatus.accepted) && (
                        <p className="text-xs text-primary bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 mt-3">
                            ⚡ Same-Day is enabled company-wide. Individual workers still need to opt-in on their own profiles and set their arrival notice buffer.
                        </p>
                    )}

                </CardContent>
            </Card>

            {/* ─── Long-Term (Ongoing) Opt-In ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <CalendarDays className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex items-center">
                            <CardTitle className="text-sm font-bold text-gray-900">Ongoing Bookings</CardTitle>
                            <InfoTooltip content={`Allow companies to book your workers for more than one week, subject to ${(() => {
                                const days = Number(recallNoticeDays) || 3;
                                const article = [8, 11, 18, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89].includes(days) ? "an" : "a";
                                return days === 3 ? "a three business day recall." : `${article} ${days} business day recall.`;
                            })()}`} />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="space-y-1">
                            <div className="flex items-center">
                                <p className="text-sm font-semibold text-gray-900">Enable Ongoing Opt-In</p>
                                <InfoTooltip content="Allow companies to book your workers for extended engagements beyond standard single-week shifts." />
                            </div>
                            {!ltSlaStatus.accepted && (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                        Company SLA Acceptance Required
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setLtSlaModalReadOnly(false);
                                            setLtSlaModalOpen(true);
                                        }}
                                        className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <FileText className="h-3 w-3" />
                                        View &amp; Accept SLA
                                    </button>
                                </div>
                            )}
                        </div>
                        <Toggle value={longTermOptIn} onChange={handleToggleLongTerm} activeColor="bg-primary" />
                    </div>

                    {/* ── SLA Active confirmation banner ── */}
                    {longTermOptIn && ltSlaStatus.accepted && (
                        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-3 flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold">✓ Ongoing SLA Active</span>
                            <span className="text-emerald-600">·</span>
                            <span>Accepted on {ltSlaStatus.acceptedAt ? new Date(ltSlaStatus.acceptedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "–"}</span>
                            <span className="text-emerald-600">·</span>
                            <button
                                type="button"
                                onClick={() => {
                                    setLtSlaModalReadOnly(true);
                                    setLtSlaModalOpen(true);
                                }}
                                className="font-semibold text-emerald-700 underline hover:text-emerald-900 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                                View Agreement
                            </button>
                        </p>
                    )}

                    {longTermOptIn && (
                        <div className="mt-3 space-y-3">
                            <div className="space-y-1.5 p-3.5 bg-gray-50/80 rounded-xl border border-gray-200">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center">
                                        <Label htmlFor="company_recall_notice" className="text-xs font-semibold text-gray-800 flex items-center gap-1.5">
                                            <Clock className="h-3.5 w-3.5 text-primary" />
                                            Recall Notice (days needed to withdraw)
                                        </Label>
                                        <InfoTooltip content="Minimum: 3 days. You can increase this number, but not make it smaller than 3 days." />
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Input
                                        id="company_recall_notice"
                                        type="number"
                                        min={3}
                                        max={60}
                                        value={recallNoticeDays}
                                        onChange={e => {
                                            const raw = e.target.value;
                                            if (raw === "") {
                                                setRecallNoticeDays("");
                                                return;
                                            }
                                            const val = parseInt(raw, 10);
                                            setRecallNoticeDays(isNaN(val) ? "" : val);
                                        }}
                                        className={`h-9 w-28 text-sm bg-white font-medium ${longTermOptIn && recallNoticeDays !== "" && Number(recallNoticeDays) < 3 ? "border-red-500 focus-visible:ring-red-500 text-red-600" : ""}`}
                                    />
                                    {longTermOptIn && recallNoticeDays !== "" && Number(recallNoticeDays) < 3 && (
                                        <p className="text-xs text-red-600 font-medium">
                                            ⚠️ Recall notice cannot be less than 3 days.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ─── Business Hours ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center">
                            <Clock className="h-4 w-4 text-blue-600" />
                        </div>
                        <div className="flex items-center">
                            <CardTitle className="text-sm font-bold text-gray-900">Business Hours</CardTitle>
                            <InfoTooltip side="bottom" content="Your standard operating hours. A Standard Booking for the next Business Day can be made as long as the request occurs during these hours. Requests made after your Business Hours end for a shift starting the next day trigger a Short-Notice / Same-Day Booking." />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <p className="text-xs text-gray-600 mb-3">
                        Operating hours that govern whether next-day booking requests trigger standard vs. short-notice approval SLAs.
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Business Start</Label>
                            <Select
                                value={businessStart}
                                onValueChange={val => setBusinessStart(val)}
                            >
                                <SelectTrigger className={`h-9 text-sm bg-white ${!businessStart ? "[&>span]:!text-gray-400 [&>span]:!font-normal text-gray-400 font-normal" : "[&>span]:!text-gray-900 text-gray-900 font-medium"}`}>
                                    <SelectValue placeholder="8:00 AM" />
                                </SelectTrigger>
                                <SelectContent className="max-h-60 bg-white z-50">
                                    {TIME_OPTIONS.map(opt => (
                                        <SelectItem key={`biz-start-${opt.value}`} value={opt.value}>
                                            {opt.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-semibold text-gray-700">Business End</Label>
                                {businessStart && businessEnd && businessEnd <= businessStart && (
                                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                                        Overnight (Next Day)
                                    </span>
                                )}
                            </div>
                            <Select
                                value={businessEnd}
                                onValueChange={val => setBusinessEnd(val)}
                            >
                                <SelectTrigger className={`h-9 text-sm bg-white ${!businessEnd ? "[&>span]:!text-gray-400 [&>span]:!font-normal text-gray-400 font-normal" : "[&>span]:!text-gray-900 text-gray-900 font-medium"}`}>
                                    <SelectValue placeholder="5:00 PM" />
                                </SelectTrigger>
                                <SelectContent className="max-h-60 bg-white z-50">
                                    {TIME_OPTIONS.map(opt => (
                                        <SelectItem key={`biz-end-${opt.value}`} value={opt.value}>
                                            {opt.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ─── Notification Hours ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-green-50 flex items-center justify-center">
                            <Clock className="h-4 w-4 text-green-600" />
                        </div>
                        <div className="flex items-center">
                            <CardTitle className="text-sm font-bold text-gray-900">Notification Hours</CardTitle>
                            <InfoTooltip side="bottom" content="The extended daily window during which your company actively monitors SmartBench. SLA timers only advance during Notification Hours. Requests arriving outside Notification Hours pause until this window opens the next morning." />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <p className="text-xs text-gray-600 mb-3">
                        Active response window during which booking request SLA timers countdown. SLA timers pause during Quiet Hours.
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Notifications Start</Label>
                            <Select
                                value={notificationStart}
                                onValueChange={val => setNotificationStart(val)}
                            >
                                <SelectTrigger className={`h-9 text-sm bg-white ${!notificationStart ? "[&>span]:!text-gray-400 [&>span]:!font-normal text-gray-400 font-normal" : "[&>span]:!text-gray-900 text-gray-900 font-medium"}`}>
                                    <SelectValue placeholder="5:30 AM" />
                                </SelectTrigger>
                                <SelectContent className="max-h-60 bg-white z-50">
                                    {TIME_OPTIONS.map(opt => (
                                        <SelectItem key={`notif-start-${opt.value}`} value={opt.value}>
                                            {opt.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-semibold text-gray-700">Notifications End</Label>
                                {notificationStart && notificationEnd && notificationEnd <= notificationStart && (
                                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                                        Overnight (Next Day)
                                    </span>
                                )}
                            </div>
                            <Select
                                value={notificationEnd}
                                onValueChange={val => setNotificationEnd(val)}
                            >
                                <SelectTrigger className={`h-9 text-sm bg-white ${!notificationEnd ? "[&>span]:!text-gray-400 [&>span]:!font-normal text-gray-400 font-normal" : "[&>span]:!text-gray-900 text-gray-900 font-medium"}`}>
                                    <SelectValue placeholder="9:00 PM" />
                                </SelectTrigger>
                                <SelectContent className="max-h-60 bg-white z-50">
                                    {TIME_OPTIONS.map(opt => (
                                        <SelectItem key={`notif-end-${opt.value}`} value={opt.value}>
                                            {opt.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardContent>
            </Card>
            </div>

            {/* Same-Day SLA Agreement Modal */}
            <SameDaySlaModal
                open={slaModalOpen}
                onOpenChange={setSlaModalOpen}
                role="COMPANY"
                companyId={company?.id}
                readOnly={slaModalReadOnly}
                alreadyAccepted={slaStatus.accepted}
                acceptedAt={slaStatus.acceptedAt}
                acceptedVersion={slaStatus.version}
                acceptedTypedName={slaStatus.typedName}
                onAccepted={handleSlaAccepted}
                onDeclined={() => {
                    if (!slaStatus.accepted) {
                        setSameDayOptIn(false);
                    }
                }}
            />

            {/* Long-Term SLA Agreement Modal */}
            <LongTermSlaModal
                open={ltSlaModalOpen}
                onOpenChange={setLtSlaModalOpen}
                role="COMPANY"
                companyId={company?.id}
                initialRecallDays={Number(recallNoticeDays) || 3}
                readOnly={ltSlaModalReadOnly}
                alreadyAccepted={ltSlaStatus.accepted}
                acceptedAt={ltSlaStatus.acceptedAt}
                acceptedVersion={ltSlaStatus.version}
                acceptedTypedName={ltSlaStatus.typedName}
                onAccepted={handleLtSlaAccepted}
                onDeclined={() => {
                    if (!ltSlaStatus.accepted) {
                        setLongTermOptIn(false);
                    }
                }}
            />

        </div>
    );
}
