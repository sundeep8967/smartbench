"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Calendar, ChevronLeft, ChevronRight, Loader2, Save, X } from "lucide-react";

// Day can be: admin toggled it available (green), worker has a booking (blue), or untouched (no color)
type DayStatus = "available" | "booked" | "unset";

function getMonthDays(year: number, month: number): (Date | null)[] {
    const firstDay = new Date(year, month - 1, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month, 0).getDate();
    const days: (Date | null)[] = Array(firstDay).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
        days.push(new Date(year, month - 1, d));
    }
    return days;
}

const MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

export default function WorkerAvailabilityCalendar({
    workerId,
    borderless = false,
    onAvailabilityChange,
}: {
    workerId?: string;
    borderless?: boolean;
    onAvailabilityChange?: (count: number) => void;
}) {
    const { toast } = useToast();
    const today = new Date();
    const [year, setYear] = useState(today.getFullYear());
    const [month, setMonth] = useState(today.getMonth() + 1);

    // availableDates: dates the admin has toggled green (admin-marked available for marketplace)
    const [availableDates, setAvailableDates] = useState<Set<string>>(new Set());
    // bookedDates: dates with Confirmed/Pending bookings — read-only, shown in blue
    const [bookedDates, setBookedDates] = useState<Set<string>>(new Set());

    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(false);

    const [savedState, setSavedState] = useState<{
        availableDates: string[];
    }>({
        availableDates: [],
    });

    const formatLocalDateKey = (d: Date): string => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    };

    const isDatePast = (dateStr: string): boolean => {
        const todayStr = formatLocalDateKey(today);
        return dateStr < todayStr;
    };

    useEffect(() => {
        const loadAvailability = async () => {
            setLoading(true);
            try {
                const url = workerId
                    ? `/api/employees/availability?worker_id=${workerId}`
                    : `/api/employees/availability`;
                const res = await fetch(url);
                const data = await res.json();

                // Load booked dates (read-only blue days)
                if (data.booked_dates) {
                    setBookedDates(new Set(data.booked_dates));
                }

                if (data.availability && data.availability.length > 0) {
                    const avail = data.availability[0];
                    const rawAvailable: string[] = avail.available_dates || [];
                    // Filter out historical past dates immediately on load so state and isDirty are clean
                    const initAvailable = rawAvailable.filter(d => !isDatePast(d));

                    setAvailableDates(new Set(initAvailable));
                    setSavedState({ availableDates: initAvailable });
                    onAvailabilityChange?.(initAvailable.length);
                } else {
                    setSavedState({ availableDates: [] });
                    onAvailabilityChange?.(0);
                }
            } catch (_) { /* silent */ }
            setLoading(false);
        };
        loadAvailability();
    }, [workerId]);

    const currentAvailableArray = Array.from(availableDates).sort();
    const savedAvailableArray = [...savedState.availableDates].sort();
    const isDirty =
        currentAvailableArray.length !== savedAvailableArray.length ||
        currentAvailableArray.some((d, idx) => d !== savedAvailableArray[idx]);

    const handleDayClick = (date: Date) => {
        const key = formatLocalDateKey(date);
        // Can't modify past days or booked days
        if (date < new Date(today.toDateString())) return;
        if (bookedDates.has(key)) return;
        setAvailableDates(prev => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });
    };

    const getDayStatus = (date: Date | null): DayStatus => {
        if (!date) return "unset";
        const key = formatLocalDateKey(date);
        if (bookedDates.has(key)) return "booked";
        if (availableDates.has(key)) return "available";
        return "unset";
    };

    // Calculate active upcoming (today or future) available days count
    const activeAvailableDates = Array.from(availableDates).filter(d => !isDatePast(d));
    const activeAvailableCount = activeAvailableDates.length;

    const handleSave = async () => {
        setSaving(true);
        try {
            // Prune past dates so we only persist and count active current/future available dates
            const datesToSave = Array.from(availableDates).filter(d => !isDatePast(d));
            const res = await fetch("/api/employees/availability", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    available_dates: datesToSave,
                    ...(workerId ? { worker_id: workerId } : {}),
                }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to save");
            }
            setAvailableDates(new Set(datesToSave));
            setSavedState({
                availableDates: datesToSave,
            });
            onAvailabilityChange?.(datesToSave.length);
            toast({
                title: "Availability saved!",
                description: `${datesToSave.length} day${datesToSave.length !== 1 ? "s" : ""} marked available for marketplace listing.`,
                variant: "success",
            });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
        setSaving(false);
    };

    const handleClear = async () => {
        setSaving(true);
        try {
            const res = await fetch("/api/employees/availability", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    available_dates: [],
                    ...(workerId ? { worker_id: workerId } : {}),
                }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to clear");
            }
            setAvailableDates(new Set());
            setSavedState({ availableDates: [] });
            onAvailabilityChange?.(0);
            toast({ title: "Availability cleared", description: "All available dates have been removed from marketplace listing.", variant: "success" });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
        setSaving(false);
    };

    const prevMonth = () => {
        if (month === 1) { setYear(y => y - 1); setMonth(12); }
        else setMonth(m => m - 1);
    };
    const nextMonth = () => {
        if (month === 12) { setYear(y => y + 1); setMonth(1); }
        else setMonth(m => m + 1);
    };

    const days = getMonthDays(year, month);
    const availableCount = activeAvailableCount;

    return (
        <Card className={`w-full ${borderless ? "shadow-none border-0 rounded-none bg-transparent" : "shadow-sm border-card-border"}`}>
            <CardHeader className={`pb-4 ${borderless ? "border-b border-gray-100 bg-white px-5 pt-4" : "border-b border-card-border bg-gray-50/50"}`}>
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center">
                        <Calendar size={18} className="mr-2 text-primary" />
                        Availability Calendar
                    </CardTitle>
                    <div className="flex gap-2">
                        {availableCount > 0 && (
                            <Button type="button" variant="outline" size="sm" onClick={handleClear} disabled={saving} className="text-xs h-8 cursor-pointer">
                                <X size={13} className="mr-1" /> Clear All
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            className={`h-8 px-4 font-semibold transition-all duration-200 ${
                                isDirty
                                    ? "bg-primary text-white hover:bg-primary/90 shadow-sm cursor-pointer"
                                    : "bg-gray-200 text-gray-500 border-gray-200 cursor-not-allowed hover:bg-gray-200"
                            }`}
                            onClick={handleSave}
                            disabled={saving || !isDirty}
                        >
                            {saving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Save size={13} className="mr-1.5" />}
                            Save Availability
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-5 space-y-5">
                {loading ? (
                    <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-text-tertiary" /></div>
                ) : (
                    <>
                        {/* Calendar Navigation & Grid */}
                        <div className="bg-gray-50/50 p-4 rounded-xl border border-gray-200">
                            <div className="flex items-center justify-between mb-4">
                                <button type="button" onClick={prevMonth} className="p-2 rounded-lg hover:bg-gray-200/70 transition-colors cursor-pointer" title="Previous Month">
                                    <ChevronLeft size={18} className="text-gray-700" />
                                </button>
                                <h3 className="font-bold text-gray-900 text-base">{MONTHS[month - 1]} {year}</h3>
                                <button type="button" onClick={nextMonth} className="p-2 rounded-lg hover:bg-gray-200/70 transition-colors cursor-pointer" title="Next Month">
                                    <ChevronRight size={18} className="text-gray-700" />
                                </button>
                            </div>

                            {/* Day-of-week headers */}
                            <div className="grid grid-cols-7 gap-1.5 mb-2">
                                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => (
                                    <div key={d} className="text-center text-xs font-bold text-gray-600 py-1">{d}</div>
                                ))}
                            </div>

                            {/* Calendar Grid */}
                            <div className="grid grid-cols-7 gap-1.5">
                                {days.map((date, i) => {
                                    if (!date) return <div key={`empty-${i}`} className="h-10 sm:h-12" />;
                                    const status = getDayStatus(date);
                                    const isPast = date < new Date(today.toDateString());
                                    const isToday = date.toDateString() === today.toDateString();
                                    const isBooked = status === "booked";
                                    const isAvailable = status === "available";

                                    return (
                                        <button
                                            key={formatLocalDateKey(date)}
                                            onClick={() => !isPast && !isBooked && handleDayClick(date)}
                                            disabled={isPast || isBooked}
                                            type="button"
                                            title={
                                                isBooked
                                                    ? "Worker has a booking on this day"
                                                    : isAvailable
                                                        ? "Available — click to remove"
                                                        : isPast
                                                            ? ""
                                                            : "Click to mark available"
                                            }
                                            className={`
                                                h-10 sm:h-12 w-full flex items-center justify-center rounded-lg text-sm font-bold transition-all border
                                                ${isPast ? "bg-transparent text-gray-300 border-transparent cursor-not-allowed" : ""}
                                                ${isBooked ? "bg-blue-100 text-blue-800 border-blue-300 cursor-default font-extrabold" : ""}
                                                ${isAvailable && !isPast ? "bg-green-100 text-green-800 border-green-300 hover:bg-green-200 font-extrabold cursor-pointer active:scale-95" : ""}
                                                ${!isAvailable && !isBooked && !isPast ? "bg-transparent text-gray-700 border-transparent hover:bg-gray-100 hover:border-gray-200 cursor-pointer active:scale-95" : ""}
                                                ${isToday ? "ring-2 ring-primary ring-offset-1" : ""}
                                            `}
                                        >
                                            {date.getDate()}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Legend */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                            <div className="flex items-center gap-4 text-xs font-medium text-gray-700">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-3.5 h-3.5 rounded border border-gray-200 bg-transparent" />
                                    Not available
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-3.5 h-3.5 rounded bg-green-100 border border-green-300" />
                                    Available
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-3.5 h-3.5 rounded bg-blue-100 border border-blue-300" />
                                    Booked
                                </span>
                            </div>
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
