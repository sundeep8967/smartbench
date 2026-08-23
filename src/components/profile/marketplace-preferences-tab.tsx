"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { updateMarketplacePreferencesAction } from "@/app/app/settings/actions";
import { Navigation, Clock, Wrench, Info, Save, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import * as SliderPrimitive from "@radix-ui/react-slider";

interface MarketplacePreferencesTabProps {
    targetUserId?: string;
    initialData: {
        travel_radius_miles?: number | null;
        earliest_start_time?: string | null;
        latest_end_time?: string | null;
        tools_equipment?: string | null;
    };
    onDirtyChange?: (isDirty: boolean) => void;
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

export function MarketplacePreferencesTab({ targetUserId, initialData, onDirtyChange, children }: MarketplacePreferencesTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const [savedData, setSavedData] = useState({
        travelRadius: initialData.travel_radius_miles ?? null,
        earliestStartTime: initialData.earliest_start_time ?? null,
        latestEndTime: initialData.latest_end_time ?? null,
        toolsEquipment: initialData.tools_equipment || ""
    });

    const [travelRadius, setTravelRadius] = useState<number | null>(savedData.travelRadius);
    const [earliestStartTime, setEarliestStartTime] = useState<string | null>(savedData.earliestStartTime);
    const [latestEndTime, setLatestEndTime] = useState<string | null>(savedData.latestEndTime);
    const [toolsEquipment, setToolsEquipment] = useState<string>(savedData.toolsEquipment);
 
    const hasTimesSet = Boolean(earliestStartTime && latestEndTime);
    const startVal = earliestStartTime ? timeStringToNumber(earliestStartTime) : 6;
    const endVal = latestEndTime ? timeStringToNumber(latestEndTime) : 17;
 
    const handleSliderChange = (values: number[]) => {
        if (values.length === 2) {
            setEarliestStartTime(numberToTimeString(values[0]));
            setLatestEndTime(numberToTimeString(values[1]));
        }
    };

    const isDirty = 
        travelRadius !== savedData.travelRadius ||
        earliestStartTime !== savedData.earliestStartTime ||
        latestEndTime !== savedData.latestEndTime ||
        toolsEquipment !== savedData.toolsEquipment;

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
            toast({ title: "Availability Window required", description: "Please set both an earliest start time and a latest end time.", variant: "destructive" });
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        try {
            await updateMarketplacePreferencesAction({
                worker_id: targetUserId,
                travel_radius_miles: travelRadius,
                earliest_start_time: earliestStartTime,
                latest_end_time: latestEndTime,
                tools_equipment: toolsEquipment.trim(),
            });
            toast({ title: "Preferences updated", description: "Your marketplace preferences have been saved.", variant: "success" });
            setSavedData({
                travelRadius,
                earliestStartTime,
                latestEndTime,
                toolsEquipment
            });
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: false } }));
            }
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
        <form id="profile-preferences-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Travel Radius Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Navigation className="h-5 w-5 text-primary" />
                            <span>Travel Radius <span className="text-red-500">*</span></span>
                            <InfoTooltip text="Set the maximum distance you are willing to travel from your home location for job bookings." />
                        </div>
                        {travelRadius === null && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                Required
                            </span>
                        )}
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center gap-4">
                        <div className="flex-1 space-y-2">
                            <input
                                type="range"
                                min="5"
                                max="150"
                                step="5"
                                value={travelRadius ?? 0}
                                onChange={(e) => setTravelRadius(Number(e.target.value))}
                                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary"
                            />
                            <div className="flex justify-between text-xs text-text-tertiary">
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
                                placeholder="e.g. 50"
                                value={travelRadius !== null ? travelRadius : ""}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setTravelRadius(val === "" ? null : Number(val));
                                }}
                                className="text-center font-bold text-base"
                                required
                            />
                            <span className="text-xs text-text-secondary font-medium">mi</span>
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
                            <InfoTooltip text="Define your standard availability window for daily shifts and booking requests." />
                        </div>
                        {!hasTimesSet && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                Required
                            </span>
                        )}
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Time Input Selectors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="earliest_start_time" className="text-xs font-bold text-gray-700">
                                Earliest Start Time <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="earliest_start_time"
                                type="time"
                                value={earliestStartTime || ""}
                                onChange={(e) => setEarliestStartTime(e.target.value || null)}
                                required
                                className="font-semibold text-sm"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="latest_end_time" className="text-xs font-bold text-gray-700">
                                Latest End Time <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="latest_end_time"
                                type="time"
                                value={latestEndTime || ""}
                                onChange={(e) => setLatestEndTime(e.target.value || null)}
                                required
                                className="font-semibold text-sm"
                            />
                        </div>
                    </div>

                    <div className="space-y-6 pt-2">
                        {/* Time display in 12h format */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gray-50/50 p-4 rounded-xl border border-gray-100">
                            <div>
                                <Label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Availability Window</Label>
                                <div className="text-xl font-extrabold text-gray-900 tracking-tight mt-0.5">
                                    {hasTimesSet ? (
                                        `${formatTimeDisplay12h(startVal)} – ${formatTimeDisplay12h(endVal)}`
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

                        {/* Interactive Slider */}
                        <div className="relative px-2 py-4">
                            <SliderPrimitive.Root
                                min={0}
                                max={24}
                                step={0.5}
                                value={[startVal, endVal]}
                                onValueChange={handleSliderChange}
                                className="relative flex w-full touch-none select-none items-center h-5 cursor-pointer"
                            >
                                <SliderPrimitive.Track className="relative h-2.5 w-full grow overflow-hidden rounded-full bg-gray-200">
                                    <SliderPrimitive.Range className={`absolute h-full rounded-full transition-all ${hasTimesSet ? 'bg-primary' : 'bg-gray-300'}`} />
                                </SliderPrimitive.Track>
                                <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-white shadow-md ring-offset-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                                <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-white shadow-md ring-offset-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                            </SliderPrimitive.Root>

                            {/* Timeline labels in 12h format */}
                            <div className="flex justify-between text-[11px] font-bold text-gray-400 mt-3 px-1">
                                <span>12 AM</span>
                                <span>6 AM</span>
                                <span>12 PM</span>
                                <span>6 PM</span>
                                <span>12 AM</span>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Tools & Equipment Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Wrench className="h-5 w-5 text-primary" />
                        Tools &amp; Equipment
                        <InfoTooltip text="List the hand tools, power tools, safety equipment, or work vehicle you bring to job sites. Providing an accurate tool list helps contractors match you with jobs that require specific equipment." />
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="tools_equipment" className="text-xs font-bold text-gray-700">
                            Available Gear &amp; Equipment
                        </Label>
                        <Textarea
                            id="tools_equipment"
                            value={toolsEquipment}
                            onChange={(e) => setToolsEquipment(e.target.value)}
                            placeholder="e.g. Standard electrician hand tool pouch, cordless drills (DeWalt 20V), 6ft step ladder, multimeter, PPE hardhat & boots, reliable pickup truck..."
                            rows={4}
                            className="font-medium text-sm leading-relaxed"
                        />
                    </div>
                </CardContent>
            </Card>

            {children}
        </form>
    );
}
