"use client";

import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface QuickCalendarPopoverProps {
    workerName: string;
    blockedDates?: string[] | null;
    conflictDates?: string[];
    availableDates?: string[];
    startDate?: string | null;
    endDate?: string | null;
    variant?: "button" | "icon";
    sameDayOptIn?: boolean;
}

export function QuickCalendarPopover({
    workerName,
    blockedDates = [],
    conflictDates = [],
    availableDates = [],
    startDate,
    endDate,
    variant = "button",
    sameDayOptIn = false,
}: QuickCalendarPopoverProps) {
    const [open, setOpen] = useState(false);
    const [viewDate, setViewDate] = useState(() => new Date());

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const monthName = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    // Days in current month
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // First day of month (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
    // Convert so Monday = 0, Sunday = 6
    const firstDayRaw = new Date(year, month, 1).getDay();
    const firstDayOffset = (firstDayRaw + 6) % 7; // Monday = 0

    const prevMonth = (e: React.MouseEvent) => {
        e.stopPropagation();
        setViewDate(new Date(year, month - 1, 1));
    };

    const nextMonth = (e: React.MouseEvent) => {
        e.stopPropagation();
        setViewDate(new Date(year, month + 1, 1));
    };

    // Timezone-safe today string YYYY-MM-DD
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    // Formatted date string for lookup: YYYY-MM-DD
    const getDateStatus = (day: number): "past" | "blocked" | "available" => {
        const dStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        
        // All dates strictly in the past are disabled/neutral, never green
        if (dStr < todayStr) {
            return "past";
        }

        // Today: if worker is not opted into same-day bookings, today is not eligible to be booked
        // Treat it as past/neutral, never green
        if (dStr === todayStr && !sameDayOptIn) {
            return "past";
        }

        // If worker has no available dates marked, or date is not in available_dates, mark blocked
        if (!availableDates || availableDates.length === 0 || !availableDates.includes(dStr)) {
            return "blocked";
        }
        if (startDate && dStr < startDate.slice(0, 10)) return "blocked";
        if (endDate && dStr > endDate.slice(0, 10)) return "blocked";
        if (blockedDates && blockedDates.includes(dStr)) return "blocked";
        if (conflictDates && conflictDates.includes(dStr)) return "blocked";
        return "available";
    };

    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const blanks = Array.from({ length: firstDayOffset }, (_, i) => i);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                {variant === "icon" ? (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setOpen(true);
                        }}
                        className="inline-flex items-center justify-center h-6 w-6 rounded border border-blue-200 bg-blue-50/50 hover:bg-blue-100/70 text-blue-600 transition-colors cursor-pointer"
                        aria-label="View worker availability calendar"
                        title="View availability calendar"
                    >
                        <Calendar size={13} className="text-blue-600" />
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover bg-primary/5 hover:bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                    >
                        <Calendar size={12} className="text-primary" />
                        <span>View Calendar</span>
                    </button>
                )}
            </PopoverTrigger>
            <PopoverContent
                className="w-72 p-3 bg-white shadow-xl border border-gray-200 rounded-xl z-50"
                align="end"
                side="bottom"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-2">
                    <button
                        type="button"
                        onClick={prevMonth}
                        className="p-1 rounded-md text-gray-500 hover:bg-gray-100 transition-colors cursor-pointer"
                        aria-label="Previous month"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <span className="text-xs font-bold text-gray-900">{monthName}</span>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={nextMonth}
                            className="p-1 rounded-md text-gray-500 hover:bg-gray-100 transition-colors cursor-pointer"
                            aria-label="Next month"
                        >
                            <ChevronRight size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors ml-1 cursor-pointer"
                            aria-label="Close"
                        >
                            <X size={14} />
                        </button>
                    </div>
                </div>

                {/* Weekday headers (Mo Tu We Th Fr Sa Su) */}
                <div className="grid grid-cols-7 gap-1 text-center mb-1">
                    {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((wd) => (
                        <span key={wd} className="text-[10px] font-bold text-gray-400">
                            {wd}
                        </span>
                    ))}
                </div>

                {/* Days grid */}
                <div className="grid grid-cols-7 gap-1 text-center">
                    {blanks.map((b) => (
                        <div key={`blank-${b}`} className="h-6 w-6" />
                    ))}
                    {days.map((day) => {
                        const status = getDateStatus(day);
                        let cellStyle = "bg-emerald-50 text-emerald-800 border border-emerald-200/60 font-semibold hover:bg-emerald-100";
                        let titleText = `${monthName} ${day}: Available`;

                        if (status === "past") {
                            cellStyle = "bg-transparent text-gray-300 border-transparent cursor-not-allowed";
                            titleText = `${monthName} ${day}: Past Date`;
                        } else if (status === "blocked") {
                            cellStyle = "bg-red-50 text-red-600 border border-red-200 line-through";
                            titleText = `${monthName} ${day}: Booked / Unavailable`;
                        }

                        return (
                            <div
                                key={day}
                                className={`h-6 w-6 mx-auto flex items-center justify-center rounded-md text-[11px] font-medium transition-colors ${cellStyle}`}
                                title={titleText}
                            >
                                {day}
                            </div>
                        );
                    })}
                </div>

                {/* Legend */}
                <div className="flex items-center justify-between border-t border-gray-100 pt-2.5 mt-2.5 text-[10px] text-gray-500 font-medium">
                    <span className="flex items-center gap-1">
                        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                        Available
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
                        Booked / Off
                    </span>
                </div>
            </PopoverContent>
        </Popover>
    );
}
