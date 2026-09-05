"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Save, Zap, Clock, Moon, CalendarDays, Globe, UserCheck, ShieldCheck, FileText } from "lucide-react";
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

const TIMEZONES = [
    { value: "America/New_York",     label: "Eastern Time (ET) — New York" },
    { value: "America/Chicago",      label: "Central Time (CT) — Chicago" },
    { value: "America/Denver",       label: "Mountain Time (MT) — Denver" },
    { value: "America/Phoenix",      label: "Mountain Time (no DST) — Phoenix" },
    { value: "America/Los_Angeles",  label: "Pacific Time (PT) — Los Angeles" },
    { value: "America/Anchorage",    label: "Alaska Time — Anchorage" },
    { value: "Pacific/Honolulu",     label: "Hawaii Time — Honolulu" },
];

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

export function MarketplaceSettingsTab({ company, onSaved }: MarketplaceSettingsTabProps) {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    // Form state
    const [sameDayOptIn, setSameDayOptIn]     = useState<boolean>(company?.same_day_opt_in ?? false);
    const [longTermOptIn, setLongTermOptIn]   = useState<boolean>(company?.long_term_opt_in ?? false);
    const [businessStart, setBusinessStart]   = useState<string>(company?.business_hours_start?.slice(0, 5) ?? "05:00");
    const [businessEnd, setBusinessEnd]       = useState<string>(company?.business_hours_end?.slice(0, 5) ?? "16:00");
    const [quietStart, setQuietStart]         = useState<string>(company?.quiet_hours_start?.slice(0, 5) ?? "20:00");
    const [quietEnd, setQuietEnd]             = useState<string>(company?.quiet_hours_end?.slice(0, 5) ?? "05:00");
    const [timezone, setTimezone]             = useState<string>(company?.timezone ?? "America/Chicago");

    const [minBillableHours, setMinBillableHours]   = useState<number>(Number(company?.min_billable_hours ?? 4));
    const [fallbackGracePeriod, setFallbackGracePeriod] = useState<boolean>(company?.fallback_grace_period_enabled ?? false);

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
        businessStart: company?.business_hours_start?.slice(0, 5) ?? "05:00",
        businessEnd: company?.business_hours_end?.slice(0, 5) ?? "16:00",
        quietStart: company?.quiet_hours_start?.slice(0, 5) ?? "20:00",
        quietEnd: company?.quiet_hours_end?.slice(0, 5) ?? "05:00",
        timezone: company?.timezone ?? "America/Chicago",
        minBillableHours: Number(company?.min_billable_hours ?? 4),
        fallbackGracePeriod: company?.fallback_grace_period_enabled ?? false,
        recallNoticeDays: Math.max(3, Number(company?.long_term_recall_notice_days ?? company?.recall_notice_days ?? 3)),
    }), [company]);

    const [baselineSnapshot, setBaselineSnapshot] = useState(initialSnapshot);

    const currentSnapshot = useMemo(() => JSON.stringify({
        sameDayOptIn,
        longTermOptIn,
        businessStart,
        businessEnd,
        quietStart,
        quietEnd,
        timezone,
        minBillableHours,
        fallbackGracePeriod,
        recallNoticeDays,
    }), [
        sameDayOptIn,
        longTermOptIn,
        businessStart,
        businessEnd,
        quietStart,
        quietEnd,
        timezone,
        minBillableHours,
        fallbackGracePeriod,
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
                    business_hours_start: businessStart + ":00",
                    business_hours_end: businessEnd + ":00",
                    quiet_hours_start: quietStart + ":00",
                    quiet_hours_end: quietEnd + ":00",
                    timezone,
                    min_billable_hours: minBillableHours,
                    fallback_grace_period_enabled: fallbackGracePeriod,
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
        <div className="space-y-6 max-w-2xl">

            {/* ─── Timezone ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-sky-50 flex items-center justify-center">
                            <Globe className="h-4 w-4 text-sky-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Company Timezone</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Used to calculate the 4:00 PM booking cutoff, SLA windows, and quiet hours — all relative to your job site time
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <Select value={timezone} onValueChange={setTimezone}>
                        <SelectTrigger className="h-9 text-sm bg-white">
                            <SelectValue placeholder="Select timezone" />
                        </SelectTrigger>
                        <SelectContent>
                            {TIMEZONES.map(tz => (
                                <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </CardContent>
            </Card>

            {/* ─── Same-Day Opt-In ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Zap className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Same-Day Listings</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Allow your workers to appear in urgent same-day searches (posted after your business day cutoff)
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="space-y-1">
                            <p className="text-sm font-semibold text-gray-900">Enable Same-Day Opt-In</p>
                            <p className="text-xs text-text-secondary">Workers who individually opt-in will appear in same-day marketplace searches</p>
                            {slaStatus.accepted ? (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                        Company SLA Accepted ({slaStatus.version ? `v${slaStatus.version}` : 'v1.0'})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                             setSlaModalReadOnly(true);
                                            setSlaModalOpen(true);
                                        }}
                                        className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <FileText className="h-3 w-3" />
                                        View Agreement
                                    </button>
                                </div>
                            ) : (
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
                            <a
                                href="/agreements/same-day-sla"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-emerald-700 underline hover:text-emerald-900 inline-flex items-center gap-0.5"
                            >
                                View SLA ↗
                            </a>
                        </p>
                    )}

                    {sameDayOptIn && !sameDayConfirmOff && !(slaStatus.accepted) && (
                        <p className="text-xs text-primary bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 mt-3">
                            ⚡ Same-Day is enabled company-wide. Individual workers still need to opt-in on their own profiles and set their arrival notice buffer.
                        </p>
                    )}

                </CardContent>
            </Card>

            {/* ─── Long-Term Opt-In ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <CalendarDays className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Long-Term Bookings</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Allow companies to book you for more than one week, subject to {(() => {
                                    const days = Number(recallNoticeDays) || 3;
                                    const article = [8, 11, 18, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89].includes(days) ? "an" : "a";
                                    return days === 3 ? "a three business day recall." : `${article} ${days} business day recall.`;
                                })()}
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="space-y-1">
                            <p className="text-sm font-semibold text-gray-900">Enable Long-Term Opt-In</p>
                            <p className="text-xs text-text-secondary">
                                Allow companies to book you for more than one week, subject to {(() => {
                                    const days = Number(recallNoticeDays) || 3;
                                    const article = [8, 11, 18, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89].includes(days) ? "an" : "a";
                                    return days === 3 ? "a three business day recall." : `${article} ${days} business day recall.`;
                                })()}
                            </p>
                            {ltSlaStatus.accepted ? (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                        Company SLA Accepted ({ltSlaStatus.version ? `v${ltSlaStatus.version}` : 'v1.0'})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setLtSlaModalReadOnly(true);
                                            setLtSlaModalOpen(true);
                                        }}
                                        className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <FileText className="h-3 w-3" />
                                        View Agreement
                                    </button>
                                </div>
                            ) : (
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
                    {longTermOptIn && (
                        <div className="mt-3 space-y-3">
                            <p className="text-xs text-primary bg-primary/5 border border-primary/20 rounded-lg px-3 py-2">
                                📅 Long-Term Bookings are enabled. You retain {(() => {
                                    const days = Number(recallNoticeDays) || 3;
                                    const article = [8, 11, 18, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89].includes(days) ? "an" : "a";
                                    return `${article} ${days}-business-day recall right to bring back any worker from a placement.`;
                                })()}
                            </p>
                            <div className="space-y-1.5 p-3.5 bg-gray-50/80 rounded-xl border border-gray-200">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="company_recall_notice" className="text-xs font-semibold text-gray-800 flex items-center gap-1.5">
                                        <Clock className="h-3.5 w-3.5 text-primary" />
                                        Recall Notice (days needed to withdraw)
                                    </Label>
                                    <span className="text-xs font-bold text-primary bg-primary/10 border border-primary/20 rounded px-2 py-0.5">
                                        {Number(recallNoticeDays) || 3} day{Number(recallNoticeDays) !== 1 ? "s" : ""}
                                    </span>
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
                                    {longTermOptIn && recallNoticeDays !== "" && Number(recallNoticeDays) < 3 ? (
                                        <p className="text-xs text-red-600 font-medium">
                                            ⚠️ Recall notice cannot be less than 3 days.
                                        </p>
                                    ) : (
                                        <p className="text-xs text-text-secondary">
                                            Minimum: 3 days. You can increase this number, but not make it smaller than 3 days.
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
                        <div className="h-8 w-8 rounded-lg bg-green-50 flex items-center justify-center">
                            <Clock className="h-4 w-4 text-green-600" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Business Hours (Absolute SLA Window)</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Bookings placed during these hours follow the 1-hour Standard SLA. SLA clocks pause strictly outside these hours.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Business Day Starts</Label>
                            <Input type="time" value={businessStart} onChange={e => setBusinessStart(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 5:00 AM</p>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Business Day Ends (Cutoff)</Label>
                            <Input type="time" value={businessEnd} onChange={e => setBusinessEnd(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 4:00 PM — bookings after this are Same-Day</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ─── Quiet Hours ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                            <Moon className="h-4 w-4 text-indigo-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Quiet Hours</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Automated calls, SMS, and IVR alerts are paused during these hours. SLA clocks pause and resume at Business Hours start.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Quiet Hours Start</Label>
                            <Input type="time" value={quietStart} onChange={e => setQuietStart(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 8:00 PM</p>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Quiet Hours End</Label>
                            <Input type="time" value={quietEnd} onChange={e => setQuietEnd(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 5:00 AM</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ─── Minimum Billable Hours Floor ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center">
                            <Clock className="h-4 w-4 text-emerald-600" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Minimum Billable Hours Floor</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Minimum guaranteed billable hours per shift for your dispatched workers (e.g. 4.0 hours).
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-2">
                    <div className="flex items-center gap-3">
                        <Input
                            type="number"
                            min="1"
                            max="12"
                            step="0.5"
                            value={minBillableHours}
                            onChange={e => setMinBillableHours(parseFloat(e.target.value) || 4)}
                            className="h-9 w-32 text-sm bg-white font-semibold"
                        />
                        <span className="text-xs font-medium text-gray-700">hours minimum per shift</span>
                    </div>
                    <p className="text-[11px] text-text-tertiary">
                        Short shifts below this floor will still bill for this minimum duration to protect worker wages and contractor overhead.
                    </p>
                </CardContent>
            </Card>

            {/* ─── Fallback Mode Grace Period ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-purple-50 flex items-center justify-center">
                            <ShieldCheck className="h-4 w-4 text-purple-600" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Fallback Mode Grace Period</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Allow Borrowing Companies without blanket insurance additional time to provide documents before clock-in.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <div>
                            <p className="text-sm font-semibold text-gray-900">Enable Grace Period Policy</p>
                            <p className="text-xs text-text-secondary mt-0.5">
                                If enabled, standard SLA accepts the booking terms, triggering a secondary verification prior to shift start.
                            </p>
                        </div>
                        <Toggle value={fallbackGracePeriod} onChange={setFallbackGracePeriod} activeColor="bg-purple-600" />
                    </div>
                </CardContent>
            </Card>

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
