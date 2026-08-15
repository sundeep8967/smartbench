"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { updateMarketplacePreferencesAction } from "@/app/app/settings/actions";
import { Navigation, Clock, Wrench, Save, Loader2 } from "lucide-react";

import * as SliderPrimitive from "@radix-ui/react-slider";

interface MarketplacePreferencesTabProps {
    initialData: {
        travel_radius_miles?: number | null;
        earliest_start_time?: string | null;
        latest_end_time?: string | null;
        tools_equipment?: string | null;
    };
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

function formatTimeDisplay(num: number): string {
    const hours24 = Math.floor(num);
    const minutes = Math.round((num - hours24) * 60);
    return `${hours24.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

export function MarketplacePreferencesTab({ initialData }: MarketplacePreferencesTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const [travelRadius, setTravelRadius] = useState<number>(initialData.travel_radius_miles || 50);
    const [earliestStartTime, setEarliestStartTime] = useState<string>(initialData.earliest_start_time || "06:00");
    const [latestEndTime, setLatestEndTime] = useState<string>(initialData.latest_end_time || "17:00");
    const [toolsEquipment, setToolsEquipment] = useState<string>(initialData.tools_equipment || "");
 
    const startVal = timeStringToNumber(earliestStartTime);
    const endVal = timeStringToNumber(latestEndTime);
 
    const handleSliderChange = (values: number[]) => {
        if (values.length === 2) {
            setEarliestStartTime(numberToTimeString(values[0]));
            setLatestEndTime(numberToTimeString(values[1]));
        }
    };

    const isDirty = 
        travelRadius !== (initialData.travel_radius_miles || 50) ||
        earliestStartTime !== (initialData.earliest_start_time || "06:00") ||
        latestEndTime !== (initialData.latest_end_time || "17:00") ||
        toolsEquipment !== (initialData.tools_equipment || "");

    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            await updateMarketplacePreferencesAction({
                travel_radius_miles: travelRadius,
                earliest_start_time: earliestStartTime,
                latest_end_time: latestEndTime,
                tools_equipment: toolsEquipment.trim(),
            });
            toast({ title: "Preferences updated", description: "Your marketplace preferences have been saved.", variant: "success" });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        } catch (err: any) {
            toast({ title: "Save failed", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    return (
        <form id="profile-marketplace-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Travel Radius Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Navigation className="h-5 w-5 text-primary" />
                        Travel Radius
                    </CardTitle>
                    <CardDescription>
                        Set the maximum distance you are willing to travel from your home location for job bookings.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center gap-4">
                        <div className="flex-1 space-y-2">
                            <input
                                type="range"
                                min="5"
                                max="150"
                                step="5"
                                value={travelRadius}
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

                        <div className="w-24 shrink-0 flex items-center gap-1.5">
                            <Input
                                type="number"
                                min="1"
                                max="250"
                                value={travelRadius}
                                onChange={(e) => setTravelRadius(Number(e.target.value))}
                                className="text-center font-bold text-base"
                            />
                            <span className="text-xs text-text-secondary font-medium">mi</span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Shift & Work Hours Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Clock className="h-5 w-5 text-primary" />
                        Start & End Times
                    </CardTitle>
                    <CardDescription>
                        Define your standard availability window for daily shifts and booking requests.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="space-y-6 pt-2">
                        {/* Time range header badge / values */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gray-50/50 p-4 rounded-xl border border-gray-100">
                            <div>
                                <Label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Availability Window</Label>
                                <div className="text-xl font-extrabold text-gray-900 tracking-tight mt-0.5">
                                    {formatTimeDisplay(startVal)} – {formatTimeDisplay(endVal)}
                                </div>
                            </div>
                            <div>
                                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                                    {Math.round((endVal - startVal) * 10) / 10} hours total
                                </span>
                            </div>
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
                                    <SliderPrimitive.Range className="absolute h-full bg-primary rounded-full transition-all" />
                                </SliderPrimitive.Track>
                                <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-white shadow-md ring-offset-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                                <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-white shadow-md ring-offset-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                            </SliderPrimitive.Root>

                            {/* Timeline labels */}
                            <div className="flex justify-between text-[11px] font-bold text-gray-400 mt-3 px-1">
                                <span>00:00</span>
                                <span>06:00</span>
                                <span>12:00</span>
                                <span>18:00</span>
                                <span>24:00</span>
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
                        Tools & Equipment
                    </CardTitle>
                    <CardDescription>
                        List the hand tools, power tools, safety equipment, or work vehicle you bring to job sites.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="tools_equipment" className="text-xs font-bold text-gray-700">
                            Available Gear & Equipment
                        </Label>
                        <Textarea
                            id="tools_equipment"
                            value={toolsEquipment}
                            onChange={(e) => setToolsEquipment(e.target.value)}
                            placeholder="e.g. Standard electrician hand tool pouch, cordless drills (DeWalt 20V), 6ft step ladder, multimeter, PPE hardhat & boots, reliable pickup truck..."
                            rows={4}
                            className="font-medium text-sm leading-relaxed"
                        />
                        <p className="text-[11px] text-text-tertiary">
                            Providing an accurate tool list helps contractors match you with jobs that require specific equipment.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </form>
    );
}
