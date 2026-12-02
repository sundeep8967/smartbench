"use client";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { updateMarketplacePreferencesAction } from "@/app/app/settings/actions";
import { Navigation, Clock, Wrench, Info, Save, Loader2, Zap, CalendarDays, ShieldCheck, FileText, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SameDaySlaModal } from "@/components/agreements/same-day-sla-modal";
import { LongTermSlaModal } from "@/components/agreements/long-term-sla-modal";
import { getSameDaySlaStatusAction, getLongTermSlaStatusAction } from "@/app/app/settings/agreements-actions";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

interface MarketplacePreferencesTabProps {
    targetUserId?: string;
    initialData: {
        travel_radius_miles?: number | null;
        earliest_start_time?: string | null;
        latest_end_time?: string | null;
        tools_equipment?: string | null;
        about_me?: string | null;
        same_day_opt_in?: boolean | null;
        same_day_notice_hours?: number | null;
        long_term_eligible?: boolean | null;
    };
    onDirtyChange?: (isDirty: boolean) => void;
    onSaveSuccess?: () => void;
    children?: React.ReactNode;
}

function InfoTooltip({ text, side = "top" }: { text: string; side?: "top" | "bottom" | "left" | "right" }) {
    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 cursor-default shrink-0" aria-label="More info">
                        <Info size={10} strokeWidth={2.5} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side={side} className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0">
                    {text}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

// Time helper functions
function timeStringToNumber(timeStr: string | null | undefined): number {
    if (!timeStr) return 0;
    const parts = timeStr.split(":");
    const hours = parseInt(parts[0], 10) || 0;
    const minutes = parseInt(parts[1], 10) || 0;
    return hours + minutes / 60;
}

function numberToTimeString(num: number): string {
    const hours = Math.floor(num);
    const minutes = Math.round((num - hours) * 60);
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

function formatTimeDisplay12h(num: number): string {
    const totalMinutes = Math.round(num * 60);
    const hours24 = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    const period = hours24 < 12 ? "AM" : "PM";
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return `${hours12}:${minutes.toString().padStart(2, "0")} ${period}`;
}

const clampNoticeHours = (hours: number | null | undefined): number => {
    const val = typeof hours === 'number' && !isNaN(hours) ? hours : 1.5;
    return Math.min(Math.max(val, 0.5), 6.0);
};

export function MarketplacePreferencesTab({ targetUserId, initialData, onDirtyChange, onSaveSuccess, children }: MarketplacePreferencesTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const [savedData, setSavedData] = useState({
        travelRadius: initialData.travel_radius_miles ?? null,
        earliestStartTime: initialData.earliest_start_time ?? null,
        latestEndTime: initialData.latest_end_time ?? null,
        toolsEquipment: initialData.tools_equipment || "",
        aboutMe: initialData.about_me || "",
        sameDayOptIn: initialData.same_day_opt_in ?? false,
        sameDayNoticeHours: clampNoticeHours(initialData.same_day_notice_hours),
        longTermEligible: initialData.long_term_eligible ?? false,
    });

    const [travelRadius, setTravelRadius] = useState<number | null>(savedData.travelRadius);
    const [earliestStartTime, setEarliestStartTime] = useState<string | null>(savedData.earliestStartTime);
    const [latestEndTime, setLatestEndTime] = useState<string | null>(savedData.latestEndTime);
    const [toolsEquipment, setToolsEquipment] = useState<string>(savedData.toolsEquipment);
    const [aboutMe, setAboutMe] = useState<string>(savedData.aboutMe);
    const [sameDayOptIn, setSameDayOptIn] = useState<boolean>(savedData.sameDayOptIn);
    const [sameDayNoticeHours, setSameDayNoticeHours] = useState<number>(savedData.sameDayNoticeHours);
    const [longTermEligible, setLongTermEligible] = useState<boolean>(savedData.longTermEligible);

    // Advanced Same-Day Settings State
    const [showAdvancedNotice, setShowAdvancedNotice] = useState<boolean>(false);
    const [prepMinutes, setPrepMinutes] = useState<number>(20);
    const [travelMinutesPer5, setTravelMinutesPer5] = useState<number>(7);

    // When advanced settings is enabled or prep/travel options change, update sameDayNoticeHours based on travelRadius
    useEffect(() => {
        if (showAdvancedNotice) {
            const miles = travelRadius && travelRadius > 0 ? travelRadius : 50;
            const calculatedMins = prepMinutes + (miles / 5) * travelMinutesPer5;
            const calculatedHours = Math.round((calculatedMins / 60) * 100) / 100;
            setSameDayNoticeHours(calculatedHours);
        }
    }, [showAdvancedNotice, prepMinutes, travelMinutesPer5, travelRadius]);

    // Track initialData serialization to only sync when incoming server props genuinely change
    const initialDataSyncKey = `${initialData.travel_radius_miles ?? ""}_${initialData.earliest_start_time || ""}_${initialData.latest_end_time || ""}_${initialData.tools_equipment || ""}_${initialData.about_me || ""}_${initialData.same_day_opt_in ?? ""}_${initialData.same_day_notice_hours ?? ""}_${initialData.long_term_eligible ?? ""}`;
    const lastSyncedKey = useRef(initialDataSyncKey);

    useEffect(() => {
        if (lastSyncedKey.current === initialDataSyncKey) return;
        lastSyncedKey.current = initialDataSyncKey;

        const nextSaved = {
            travelRadius: initialData.travel_radius_miles ?? null,
            earliestStartTime: initialData.earliest_start_time ?? null,
            latestEndTime: initialData.latest_end_time ?? null,
            toolsEquipment: initialData.tools_equipment || "",
            aboutMe: initialData.about_me || "",
            sameDayOptIn: initialData.same_day_opt_in ?? false,
            sameDayNoticeHours: clampNoticeHours(initialData.same_day_notice_hours),
            longTermEligible: initialData.long_term_eligible ?? false,
        };
        setSavedData(nextSaved);
        setTravelRadius(nextSaved.travelRadius);
        setEarliestStartTime(nextSaved.earliestStartTime);
        setLatestEndTime(nextSaved.latestEndTime);
        // Only overwrite toolsEquipment and aboutMe if user is not actively typing or if current state is empty
        setToolsEquipment(prev => prev.trim() ? prev : nextSaved.toolsEquipment);
        setAboutMe(prev => prev.trim() ? prev : nextSaved.aboutMe);
        setSameDayOptIn(nextSaved.sameDayOptIn);
        setSameDayNoticeHours(nextSaved.sameDayNoticeHours);
        setLongTermEligible(nextSaved.longTermEligible);
    }, [
        initialDataSyncKey,
        initialData.travel_radius_miles,
        initialData.earliest_start_time,
        initialData.latest_end_time,
        initialData.tools_equipment,
        initialData.about_me,
        initialData.same_day_opt_in,
        initialData.same_day_notice_hours,
        initialData.long_term_eligible,
    ]);

    // SLA Agreement Modal & Status State
    const [slaStatus, setSlaStatus] = useState<{
        accepted: boolean;
        acceptedAt: string | null;
        version: string | null;
        typedName: string | null;
        companyAccepted?: boolean;
    }>({
        accepted: false,
        acceptedAt: null,
        version: null,
        typedName: null,
        companyAccepted: false,
    });
    const [slaModalOpen, setSlaModalOpen] = useState(false);
    const [slaModalReadOnly, setSlaModalReadOnly] = useState(false);
    const [sameDayConfirmOff, setSameDayConfirmOff] = useState(false);

    // Long-Term SLA Agreement Modal & Status State
    const [ltSlaStatus, setLtSlaStatus] = useState<{
        accepted: boolean;
        acceptedAt: string | null;
        version: string | null;
        typedName: string | null;
        companyAccepted?: boolean;
        companyRecallDays?: number;
    }>({
        accepted: false,
        acceptedAt: null,
        version: null,
        typedName: null,
        companyAccepted: false,
        companyRecallDays: 3,
    });
    const [ltSlaModalOpen, setLtSlaModalOpen] = useState(false);
    const [ltSlaModalReadOnly, setLtSlaModalReadOnly] = useState(false);
    const [longTermConfirmOff, setLongTermConfirmOff] = useState(false);

    useEffect(() => {
        getSameDaySlaStatusAction(targetUserId).then((res) => {
            setSlaStatus({
                accepted: Boolean(res.workerAccepted),
                acceptedAt: res.workerAcceptedAt,
                version: res.workerVersion,
                typedName: res.workerTypedName,
                companyAccepted: Boolean(res.companyAccepted),
            });
        }).catch((err) => console.error("Error loading worker SLA status:", err));

        getLongTermSlaStatusAction(targetUserId).then((res) => {
            setLtSlaStatus({
                accepted: Boolean(res.workerAccepted),
                acceptedAt: res.workerAcceptedAt,
                version: res.workerVersion,
                typedName: res.workerTypedName,
                companyAccepted: Boolean(res.companyAccepted),
                companyRecallDays: res.companyRecallDays ?? 3,
            });
        }).catch((err) => console.error("Error loading worker LT SLA status:", err));
    }, [targetUserId]);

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
        setSlaStatus(prev => ({
            ...prev,
            accepted: true,
            acceptedAt: data.acceptedAt,
            version: data.version,
            typedName: data.typedName,
        }));
        setSameDayOptIn(true);
        setSavedData(prev => ({ ...prev, sameDayOptIn: true }));
        onSaveSuccess?.();
    };

    const handleToggleLongTerm = (checked: boolean) => {
        if (checked) {
            if (ltSlaStatus.accepted) {
                setLongTermEligible(true);
            } else {
                setLtSlaModalReadOnly(false);
                setLtSlaModalOpen(true);
            }
        } else {
            // Show inline confirm — don't turn off immediately
            setLongTermConfirmOff(true);
        }
    };

    const handleLtSlaAccepted = (data: { version: string; acceptedAt: string; typedName: string }) => {
        setLtSlaStatus(prev => ({
            ...prev,
            accepted: true,
            acceptedAt: data.acceptedAt,
            version: data.version,
            typedName: data.typedName,
        }));
        setLongTermEligible(true);
        setSavedData(prev => ({ ...prev, longTermEligible: true }));
        onSaveSuccess?.();
    };
 
    const hasTimesSet = Boolean(earliestStartTime && latestEndTime);
    const startVal = earliestStartTime ? timeStringToNumber(earliestStartTime) : 6;
    const endVal = (() => {
        if (!latestEndTime) return 17;
        if (latestEndTime.startsWith("24") || (latestEndTime.startsWith("00:00") && earliestStartTime === "00:00")) return 24;
        const num = timeStringToNumber(latestEndTime);
        // If end time is earlier than start time (or equal with non-zero start), it wrapped into next day on 36h track
        if (earliestStartTime && num <= startVal) {
            return num + 24;
        }
        return num;
    })();
    const is24Hours = (startVal === 0 && endVal === 24) || (earliestStartTime === "00:00:00" && (latestEndTime === "24:00:00" || latestEndTime === "00:00:00"));

    const handleSliderChange = (values: number[]) => {
        if (values.length === 2) {
            const startH = values[0] % 24;
            const endH = values[1] === 24 && values[0] === 0 ? 24 : (values[1] % 24);
            setEarliestStartTime(numberToTimeString(startH));
            setLatestEndTime(numberToTimeString(endH));
        }
    };

    const isDirty = 
        travelRadius !== savedData.travelRadius ||
        earliestStartTime !== savedData.earliestStartTime ||
        latestEndTime !== savedData.latestEndTime ||
        toolsEquipment !== savedData.toolsEquipment ||
        aboutMe !== savedData.aboutMe ||
        sameDayOptIn !== savedData.sameDayOptIn ||
        sameDayNoticeHours !== savedData.sameDayNoticeHours ||
        longTermEligible !== savedData.longTermEligible;

    useEffect(() => {
        onDirtyChange?.(isDirty);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty, onDirtyChange]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }

        if (travelRadius === null || travelRadius === undefined || travelRadius <= 0) {
            toast({ title: "Travel Radius required", description: "Please enter a valid travel radius in miles.", variant: "destructive" });
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        if (!earliestStartTime || !latestEndTime) {
            toast({ title: "Start and End Times required", description: "Please adjust the slider to set both your start and end times.", variant: "destructive" });
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        const missingTools = !toolsEquipment || !toolsEquipment.trim();
        const missingAbout = !aboutMe || !aboutMe.trim();

        if (missingTools && missingAbout) {
            toast({ title: "Required fields missing", description: "Please complete About Me and Tools & Equipment.", variant: "destructive" });
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        if (missingTools) {
            toast({ title: "Tools & Equipment required", description: "Please list the tools and equipment you bring to job sites.", variant: "destructive" });
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        if (missingAbout) {
            toast({ title: "About Me required", description: "Please provide a brief description of your background and experience.", variant: "destructive" });
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        try {
            const res = await updateMarketplacePreferencesAction({
                worker_id: targetUserId,
                travel_radius_miles: travelRadius,
                earliest_start_time: earliestStartTime,
                latest_end_time: latestEndTime,
                tools_equipment: toolsEquipment.trim(),
                about_me: aboutMe.trim(),
                same_day_opt_in: sameDayOptIn,
                same_day_notice_hours: sameDayNoticeHours,
                long_term_eligible: longTermEligible,
            });
            if (res && 'error' in res && res.error) {
                toast({ title: "Save failed", description: res.error, variant: "destructive" });
                return;
            }
            toast({ title: "Preferences updated", description: "Your marketplace preferences have been saved.", variant: "success" });
            setSavedData({
                travelRadius,
                earliestStartTime,
                latestEndTime,
                toolsEquipment,
                aboutMe,
                sameDayOptIn,
                sameDayNoticeHours,
                longTermEligible,
            });
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: false } }));
            }
            onSaveSuccess?.();
        } catch (err: any) {
            toast({ title: "Save failed", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    return (
        <form id="profile-preferences-form" noValidate onSubmit={handleSubmit} className="space-y-6">
            {/* Travel Radius Card */}
            <Card className={`border transition-all shadow-sm ${
                travelRadius === null 
                    ? "border-gray-200 bg-gray-50/70" 
                    : "border-card-border bg-white"
            }`}>
                <CardHeader>
                    <CardTitle className="text-lg font-bold flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Navigation className={`h-5 w-5 ${travelRadius !== null ? 'text-primary' : 'text-gray-400'}`} />
                            <span className={travelRadius !== null ? 'text-gray-900' : 'text-gray-500'}>
                                Travel Radius <span className="text-red-500">*</span>
                            </span>
                            <InfoTooltip text="Set the maximum distance you are willing to travel from your home location for job bookings." />
                        </div>
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center gap-4">
                        <div className="flex-1 space-y-2">
                            <div className="relative py-2">
                                <SliderPrimitive.Root
                                    min={5}
                                    max={150}
                                    step={5}
                                    value={[travelRadius ?? 5]}
                                    onValueChange={(vals) => setTravelRadius(vals[0])}
                                    className="relative flex w-full touch-none select-none items-center h-5 cursor-pointer"
                                >
                                    <SliderPrimitive.Track className="relative h-2.5 w-full grow overflow-hidden rounded-full bg-gray-200">
                                        <SliderPrimitive.Range className={`absolute h-full rounded-full transition-all ${travelRadius !== null ? 'bg-primary' : 'bg-transparent'}`} />
                                    </SliderPrimitive.Track>
                                    <SliderPrimitive.Thumb className={`block h-5 w-5 rounded-full border-2 bg-white shadow-md ring-offset-white transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                                        travelRadius !== null ? 'border-primary ring-1 ring-primary/30' : 'border-gray-300 shadow-none'
                                    }`} />
                                </SliderPrimitive.Root>
                            </div>
                            <div className={`flex justify-between text-xs ${travelRadius !== null ? 'text-text-tertiary' : 'text-gray-400'}`}>
                                <span>5 miles</span>
                                <span>50 miles</span>
                                <span>100 miles</span>
                                <span>150 miles</span>
                            </div>
                        </div>

                        <div className="w-28 shrink-0 flex items-center gap-1.5">
                            <Input
                                type="number"
                                min="1"
                                max="250"
                                placeholder=""
                                value={travelRadius !== null ? travelRadius : ""}
                                onChange={(e) => {
                                    const val = e.target.value.trim();
                                    setTravelRadius(val === "" ? null : Number(val));
                                }}
                                className={`text-center font-bold text-base ${travelRadius === null ? 'bg-white border-gray-300 text-gray-700' : ''}`}
                                required
                            />
                            <span className={`text-xs font-medium ${travelRadius !== null ? 'text-text-secondary' : 'text-gray-400'}`}>mi</span>
                        </div>
                    </div>
                    {travelRadius === null && (
                        <p className="text-xs text-amber-600 font-medium">Please enter or slide to set your travel radius.</p>
                    )}
                </CardContent>
            </Card>

            {/* Shift & Work Hours Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Clock className="h-5 w-5 text-primary" />
                            <span>Start &amp; End Times <span className="text-red-500">*</span></span>
                            <InfoTooltip text="Define your standard start and end times for daily shifts and booking requests." />
                        </div>
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Time display in 12h format */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gray-50/50 p-4 rounded-xl border border-gray-100">
                        <div>
                            <div className="text-xl font-extrabold text-gray-900 tracking-tight flex items-center gap-2">
                                {hasTimesSet ? (
                                    <>
                                        <span>{formatTimeDisplay12h(startVal)} – {formatTimeDisplay12h(endVal)}</span>
                                        {endVal > 24 && (
                                            <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                                                Overnight (+1 Day)
                                            </span>
                                        )}
                                    </>
                                ) : (
                                    <span className="text-gray-400 text-base font-medium">Not configured</span>
                                )}
                            </div>
                        </div>
                        {hasTimesSet && (
                            <div>
                                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                                    {Math.round((endVal - startVal) * 10) / 10} hours total
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Interactive 36-Hour Slider */}
                    <div className="relative px-2 py-4">
                        <SliderPrimitive.Root
                            min={0}
                            max={36}
                            step={0.5}
                            value={[startVal, endVal]}
                            onValueChange={handleSliderChange}
                            className="relative flex w-full touch-none select-none items-center h-5 cursor-pointer"
                        >
                            <SliderPrimitive.Track className="relative h-2.5 w-full grow overflow-hidden rounded-full bg-gray-200">
                                <SliderPrimitive.Range className={`absolute h-full rounded-full transition-all ${hasTimesSet ? 'bg-primary' : 'bg-gray-300'}`} />
                            </SliderPrimitive.Track>
                            <SliderPrimitive.Thumb className={`block h-5 w-5 rounded-full border-2 bg-white shadow-md ring-offset-white transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                                hasTimesSet ? 'border-primary ring-1 ring-primary/30' : 'border-gray-300'
                            }`} />
                            <SliderPrimitive.Thumb className={`block h-5 w-5 rounded-full border-2 bg-white shadow-md ring-offset-white transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                                hasTimesSet ? 'border-primary ring-1 ring-primary/30' : 'border-gray-300'
                            }`} />
                        </SliderPrimitive.Root>

                        {/* 36-Hour Timeline labels */}
                        <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-gray-400 mt-3 px-1">
                            <span>12 AM</span>
                            <span>6 AM</span>
                            <span>12 PM</span>
                            <span>6 PM</span>
                            <span className="text-gray-600 font-extrabold">12 AM</span>
                            <span>6 AM</span>
                            <span>12 PM</span>
                        </div>
                    </div>

                    {/* 24-Hours Availability Checkbox (For Testing / Flexible Work) */}
                    <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                        <div className="flex items-center space-x-2.5">
                            <Checkbox
                                id="available-24h"
                                checked={is24Hours}
                                onCheckedChange={(checked) => {
                                    if (checked) {
                                        setEarliestStartTime("00:00");
                                        setLatestEndTime("24:00");
                                    } else {
                                        setEarliestStartTime("06:00");
                                        setLatestEndTime("17:00");
                                    }
                                }}
                            />
                            <Label
                                htmlFor="available-24h"
                                className="text-sm font-semibold text-gray-800 cursor-pointer select-none"
                            >
                                I am available 24 hours a day
                            </Label>
                        </div>
                        {is24Hours && (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                24/7 Enabled
                            </span>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Tools & Equipment Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Wrench className="h-5 w-5 text-primary" />
                        <span>Tools &amp; Equipment <span className="text-red-500">*</span></span>
                        <InfoTooltip text="List the hand tools, power tools, safety equipment, or work vehicle you bring to job sites. Providing an accurate tool list helps contractors match you with jobs that require specific equipment." />
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <Textarea
                        id="tools_equipment"
                        aria-label="Tools & Equipment"
                        value={toolsEquipment}
                        onChange={(e) => setToolsEquipment(e.target.value)}
                        placeholder="e.g. Standard electrician hand tool pouch, cordless drills (DeWalt 20V), 6ft step ladder, multimeter, PPE hardhat & boots, reliable pickup truck..."
                        rows={4}
                        className="font-medium text-sm leading-relaxed"
                        required
                    />
                </CardContent>
            </Card>

            {/* About Me Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <User className="h-5 w-5 text-primary" />
                        <span>About Me <span className="text-red-500">*</span></span>
                        <InfoTooltip text="Provide information about your overall construction experience, daily work in your current job, and your core skills." />
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <Textarea
                        id="about_me"
                        aria-label="About Me"
                        value={aboutMe}
                        onChange={(e) => setAboutMe(e.target.value)}
                        placeholder="Provide a little information about your overall construction experience. What do you do daily in your current job? What are your core skills?"
                        rows={4}
                        className="font-medium text-sm leading-relaxed"
                        required
                    />
                </CardContent>
            </Card>

            {/* Same-Day Opt-In Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Zap className="h-5 w-5 text-primary" />
                        Same-Day Bookings
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="space-y-1">
                            <p className="text-sm font-semibold text-gray-900">Opt in to Same-Day Bookings</p>
                            <p className="text-xs text-text-secondary">
                                Allow companies to book you with a shorter notice.
                            </p>
                            {slaStatus.accepted ? (
                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                        SLA Accepted ({slaStatus.version ? `v${slaStatus.version}` : 'v1.0'})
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
                                    {slaStatus.companyAccepted ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
                                            ✓ Company Enabled
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                            Pending Company Opt-In
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                        Formal SLA Acceptance Required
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
                        <button
                            type="button"
                            onClick={() => handleToggleSameDay(!sameDayOptIn)}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ml-4 ${
                                sameDayOptIn ? "bg-primary" : "bg-gray-300"
                            }`}
                        >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                sameDayOptIn ? "translate-x-6" : "translate-x-1"
                            }`} />
                        </button>
                    </div>

                    {/* ── Inline disable-confirm prompt ── */}
                    {sameDayConfirmOff && (
                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                            <span className="font-medium">Disabling will hide you from same-day search results. Confirm?</span>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSameDayConfirmOff(false);
                                        setSameDayOptIn(false);
                                    }}
                                    className="px-3 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors cursor-pointer"
                                >
                                    Yes
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSameDayConfirmOff(false)}
                                    className="px-3 py-1 rounded-md bg-white border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ── SLA Active confirmation banner ── */}
                    {sameDayOptIn && slaStatus.accepted && !sameDayConfirmOff && (
                        <p className="text-[11.5px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 leading-relaxed flex items-center gap-1.5 flex-wrap">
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

                    {sameDayOptIn && !slaStatus.companyAccepted && (
                        <p className="text-[11.5px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                            ⏳ <strong>Awaiting Company Activation:</strong> You have opted in, but your company administrator must also enable Same-Day Bookings in Company Settings before your profile will appear in live same-day searches.
                        </p>
                    )}

                    {sameDayOptIn && (
                        <div className="space-y-4 pt-2 border-t border-gray-100">
                            {/* Notice Requirement Slider */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                        <Label htmlFor="same_day_notice" className={`text-xs font-bold ${showAdvancedNotice ? "text-gray-400" : "text-gray-800"}`}>
                                            Notice Requirement
                                        </Label>
                                        <InfoTooltip text="Notice Window: You will only appear in searches where Marketplace Search Time + 30m SLA + notice buffer ≤ Requested Shift Start Time." />
                                    </div>
                                    <span className={`text-xs font-bold border rounded px-2 py-0.5 ${
                                        showAdvancedNotice 
                                            ? "text-gray-400 bg-gray-100 border-gray-200" 
                                            : "text-primary bg-primary/10 border-primary/20"
                                    }`}>
                                        {(() => {
                                            const totalMins = Math.round(sameDayNoticeHours * 60);
                                            const hrs = Math.floor(totalMins / 60);
                                            const mins = totalMins % 60;
                                            const hrLabel = hrs > 1 ? "hrs" : "hr";
                                            const timeStr = hrs > 0 ? (mins > 0 ? `${hrs} ${hrLabel} ${mins} min` : `${hrs} ${hrLabel}`) : `${mins} min`;
                                            const decStr = (Math.round((totalMins / 60) * 100) / 100).toString();
                                            return `${timeStr} (${decStr}h)`;
                                        })()}
                                    </span>
                                </div>
                                <div className={`space-y-1.5 ${showAdvancedNotice ? "opacity-40 pointer-events-none" : ""}`}>
                                    <div className="relative py-2">
                                        <SliderPrimitive.Root
                                            min={30}
                                            max={120}
                                            step={5}
                                            disabled={showAdvancedNotice}
                                            value={[Math.min(Math.max(Math.round(sameDayNoticeHours * 60), 30), 120)]}
                                            onValueChange={(vals) => {
                                                const mins = vals[0];
                                                setSameDayNoticeHours(Math.round((mins / 60) * 1000) / 1000);
                                            }}
                                            className="relative flex w-full touch-none select-none items-center h-5 cursor-pointer disabled:cursor-not-allowed"
                                        >
                                            <SliderPrimitive.Track className="relative h-2.5 w-full grow overflow-hidden rounded-full bg-gray-200">
                                                <SliderPrimitive.Range className="absolute h-full rounded-full transition-all bg-primary" />
                                            </SliderPrimitive.Track>
                                            <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 bg-white shadow-md ring-offset-white transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 border-primary ring-1 ring-primary/30" />
                                        </SliderPrimitive.Root>
                                    </div>
                                    <div className="flex justify-between text-[10px] font-semibold text-gray-400 px-0.5">
                                        <span>30m</span>
                                        <span>45m</span>
                                        <span>1h</span>
                                        <span>1h 15m</span>
                                        <span>1h 30m</span>
                                        <span>1h 45m</span>
                                        <span>2h</span>
                                    </div>
                                </div>
                            </div>

                            {/* Show Advanced Settings Toggle */}
                            <div className="flex items-center justify-end gap-3 pt-1">
                                <span className="text-xs font-semibold text-gray-700">Show Advanced Settings</span>
                                <button
                                    type="button"
                                    onClick={() => setShowAdvancedNotice(!showAdvancedNotice)}
                                    className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ${
                                        showAdvancedNotice ? "bg-primary" : "bg-gray-300"
                                    }`}
                                >
                                    <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                        showAdvancedNotice ? "translate-x-5" : "translate-x-1"
                                    }`} />
                                </button>
                            </div>

                            {/* Advanced Settings Content */}
                            {showAdvancedNotice && (
                                <div className="space-y-3 pt-2 text-sm text-gray-800">
                                    {/* Sentence 1 */}
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span>After a Booking is confirmed, I will need</span>
                                        <div className="w-24">
                                            <Select
                                                value={String(prepMinutes)}
                                                onValueChange={(val) => setPrepMinutes(Number(val))}
                                            >
                                                <SelectTrigger className="h-9 bg-white border border-gray-200 rounded-lg px-3 py-1 font-medium text-gray-800">
                                                    <SelectValue placeholder="Select" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {[10, 15, 20, 25, 30, 35, 40, 45].map((mins) => (
                                                        <SelectItem key={mins} value={String(mins)}>
                                                            {mins}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <span>minutes to get ready.</span>
                                    </div>

                                    {/* Sentence 2 */}
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span>And, and an additional</span>
                                        <div className="w-24">
                                            <Select
                                                value={String(travelMinutesPer5)}
                                                onValueChange={(val) => setTravelMinutesPer5(Number(val))}
                                            >
                                                <SelectTrigger className="h-9 bg-white border border-gray-200 rounded-lg px-3 py-1 font-medium text-gray-800">
                                                    <SelectValue placeholder="Select" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {[5, 6, 7, 8, 9, 10].map((mins) => (
                                                        <SelectItem key={mins} value={String(mins)}>
                                                            {mins}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <span>minutes for each 5 miles of travel.</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Ongoing Bookings Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <CalendarDays className="h-5 w-5 text-primary" />
                        Ongoing Bookings
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <div>
                            <p className="text-sm font-semibold text-gray-900">Opt in to Ongoing Bookings</p>
                            <p className="text-xs text-text-secondary mt-0.5">
                                Allow companies to book you for ongoing placement, subject to {(() => {
                                    const days = ltSlaStatus.companyRecallDays || 3;
                                    const article = [8, 11, 18, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89].includes(days) ? "an" : "a";
                                    return days === 3 ? "a three business day recall." : `${article} ${days} business day recall.`;
                                })()}
                            </p>
                            {ltSlaStatus.accepted ? (
                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                        SLA Accepted ({ltSlaStatus.version ? `v${ltSlaStatus.version}` : 'v1.0'})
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
                                    {ltSlaStatus.companyAccepted ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
                                            ✓ Company Enabled
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                            Pending Company Opt-In
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                        Formal SLA Acceptance Required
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
                        <button
                            type="button"
                            onClick={() => handleToggleLongTerm(!longTermEligible)}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ml-4 ${
                                longTermEligible ? "bg-primary" : "bg-gray-300"
                            }`}
                        >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                longTermEligible ? "translate-x-6" : "translate-x-1"
                            }`} />
                        </button>
                    </div>

                    {/* ── Inline disable-confirm prompt ── */}
                    {longTermConfirmOff && (
                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 mt-3">
                            <span className="font-medium">Disabling will hide you from ongoing search results. Confirm?</span>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLongTermConfirmOff(false);
                                        setLongTermEligible(false);
                                    }}
                                    className="px-3 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors cursor-pointer"
                                >
                                    Yes
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLongTermConfirmOff(false)}
                                    className="px-3 py-1 rounded-md bg-white border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                    {longTermEligible && !ltSlaStatus.companyAccepted && !longTermConfirmOff && (
                        <p className="text-[11.5px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-lg px-3 py-2 mt-3 leading-relaxed">
                            ⏳ <strong>Awaiting Company Activation:</strong> You have opted in, but your company administrator must also enable Ongoing Bookings in Company Settings before your profile will appear in live ongoing searches.
                        </p>
                    )}
                    {longTermEligible && !longTermConfirmOff && (
                        <p className="text-xs text-primary bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 mt-3">
                            📅 Your company retains {(() => {
                                const days = ltSlaStatus.companyRecallDays || 3;
                                const article = [8, 11, 18, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89].includes(days) ? "an" : "a";
                                return `${article} ${days}-business-day recall right. You can be brought back from any placement with ${days} business days notice.`;
                            })()}
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* Same-Day SLA Agreement Modal */}
            <SameDaySlaModal
                open={slaModalOpen}
                onOpenChange={setSlaModalOpen}
                role="WORKER"
                workerId={targetUserId}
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
                role="WORKER"
                workerId={targetUserId}
                readOnly={ltSlaModalReadOnly}
                alreadyAccepted={ltSlaStatus.accepted}
                acceptedAt={ltSlaStatus.acceptedAt}
                acceptedVersion={ltSlaStatus.version}
                acceptedTypedName={ltSlaStatus.typedName}
                onAccepted={handleLtSlaAccepted}
                onDeclined={() => {
                    if (!ltSlaStatus.accepted) {
                        setLongTermEligible(false);
                    }
                }}
            />

            {children}
        </form>
    );
}
