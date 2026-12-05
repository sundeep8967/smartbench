"use client";

import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";

function timeStringToNumber(timeStr: string | null | undefined): number {
    if (!timeStr) return 6;
    const parts = timeStr.split(":");
    const hours = parseInt(parts[0], 10) || 0;
    const minutes = parseInt(parts[1], 10) || 0;
    return hours + minutes / 60;
}

function formatTimeDisplay12h(num: number): string {
    const totalMinutes = Math.round(num * 60);
    const hours24 = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    const period = hours24 < 12 ? "AM" : "PM";
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return `${hours12}:${minutes.toString().padStart(2, "0")} ${period}`;
}

export function ProjectWorkingHoursView({
    dailyStartTime,
}: {
    dailyStartTime: string | null | undefined;
}) {
    if (!dailyStartTime) {
        return (
            <div className="flex items-center text-sm font-medium text-text-tertiary">
                <Clock className="w-4 h-4 mr-2 text-primary flex-shrink-0" />
                <span>Not specified</span>
            </div>
        );
    }

    const startHour = timeStringToNumber(dailyStartTime);
    const is24h = startHour === 0;
    const endHour = is24h ? 24 : Math.min(36, startHour + 11);
    const totalHours = Math.round((endHour - startHour) * 10) / 10;

    // Track width percentage calculations for 36-hour scale (0 to 36)
    const leftPercent = Math.max(0, Math.min(100, (startHour / 36) * 100));
    const widthPercent = Math.max(0, Math.min(100 - leftPercent, (totalHours / 36) * 100));

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-gray-900 tracking-tight flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-primary flex-shrink-0" />
                    <span>{formatTimeDisplay12h(startHour)} - {formatTimeDisplay12h(endHour)}</span>
                    {endHour > 24 && (
                        <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded-full">
                            Overnight (+1 Day)
                        </span>
                    )}
                </span>
                {is24h ? (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                        24/7 Enabled
                    </span>
                ) : (
                    <span className="text-xs font-bold text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-full">
                        {totalHours} hours total
                    </span>
                )}
            </div>

            {/* Visual 36-Hour Slider Bar (Read-only, matching create/edit dialog) */}
            <div className="px-1 py-1 space-y-1.5">
                <div className="relative flex items-center h-4 w-full">
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-gray-200">
                        <div
                            className="absolute h-full rounded-full bg-primary"
                            style={{
                                left: `${leftPercent}%`,
                                width: `${widthPercent}%`,
                            }}
                        />
                    </div>
                    {/* Thumb markers */}
                    <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-primary bg-white shadow-md pointer-events-none"
                        style={{ left: `calc(${leftPercent}% + ${8 - (leftPercent / 100) * 16}px)` }}
                    />
                    <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-primary bg-white shadow-md pointer-events-none"
                        style={{ left: `calc(${leftPercent + widthPercent}% + ${8 - ((leftPercent + widthPercent) / 100) * 16}px)` }}
                    />
                </div>

                {/* 36-Hour Timeline labels */}
                <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-gray-400 px-0.5">
                    <span>12 AM</span>
                    <span>6 AM</span>
                    <span>12 PM</span>
                    <span>6 PM</span>
                    <span className="text-gray-600 font-extrabold">12 AM</span>
                    <span>6 AM</span>
                    <span>12 PM</span>
                </div>
            </div>

            {is24h && (
                <div className="pt-1 flex items-center gap-1.5 text-xs text-emerald-800">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
                    <span>24-Hour Site Access (Round-the-Clock &amp; Overnight)</span>
                </div>
            )}
        </div>
    );
}
