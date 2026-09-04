"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export default function WorkerAvailabilityCalendar({ workerId }: { workerId?: string }) {
    const { toast } = useToast();
    const today = new Date();
    const [year, setYear] = useState(today.getFullYear());
    const [month, setMonth] = useState(today.getMonth() + 1);

    // availableDates: dates the admin has toggled green (admin-marked available for marketplace)
    const [availableDates, setAvailableDates] = useState<Set<string>>(new Set());
    // bookedDates: dates with Confirmed/Pending bookings — read-only, shown in blue
    const [bookedDates, setBookedDates] = useState<Set<string>>(new Set());

    const [recallDays, setRecallDays] = useState<number | string>(3);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(false);

    const [companyDefaultDays, setCompanyDefaultDays] = useState(3);
    const [savedState, setSavedState] = useState<{
        availableDates: string[];
        recallDays: number | string;
    }>({
        availableDates: [],
        recallDays: 3,
    });

    useEffect(() => {
        const loadAvailability = async () => {
            setLoading(true);
            try {
                const url = workerId
                    ? `/api/employees/availability?worker_id=${workerId}`
                    : `/api/employees/availability`;
                const res = await fetch(url);
                const data = await res.json();
                const defaultRecall = data.default_recall_notice_days
                    ? Math.max(3, Number(data.default_recall_notice_days))
                    : 3;
                setCompanyDefaultDays(defaultRecall);

                // Load booked dates (read-only blue days)
                if (data.booked_dates) {
                    setBookedDates(new Set(data.booked_dates));
                }

                if (data.availability && data.availability.length > 0) {
                    const avail = data.availability[0];
                    const initAvailable: string[] = avail.available_dates || [];
                    const initRecall = (avail.recall_notice_days !== undefined && avail.recall_notice_days !== null)
                        ? Math.max(3, avail.recall_notice_days)
                        : defaultRecall;

                    setAvailableDates(new Set(initAvailable));
                    setRecallDays(initRecall);
                    setSavedState({ availableDates: initAvailable, recallDays: initRecall });
                } else {
                    setRecallDays(defaultRecall);
                    setSavedState({ availableDates: [], recallDays: defaultRecall });
                }
            } catch (_) { /* silent */ }
            setLoading(false);
        };
        loadAvailability();
    }, [workerId]);

    const currentAvailableArray = Array.from(availableDates).sort();
    const savedAvailableArray = [...savedState.availableDates].sort();
    const isAvailableDirty =
        currentAvailableArray.length !== savedAvailableArray.length ||
        currentAvailableArray.some((d, idx) => d !== savedAvailableArray[idx]);

    const isDirty = recallDays !== savedState.recallDays || isAvailableDirty;

    const handleDayClick = (date: Date) => {
        const key = date.toISOString().split("T")[0];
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
        const key = date.toISOString().split("T")[0];
        if (bookedDates.has(key)) return "booked";
        if (availableDates.has(key)) return "available";
        return "unset";
    };

    const handleSave = async () => {
        if (recallDays === "" || Number(recallDays) < 3) {
            toast({
                title: "Invalid Recall Notice",
                description: "Recall notice cannot be less than 3 days. Minimum allowed is 3 days.",
                variant: "destructive",
            });
            return;
        }
        setSaving(true);
        try {
            const res = await fetch("/api/employees/availability", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    available_dates: Array.from(availableDates),
                    recall_notice_days: Number(recallDays),
                }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to save");
            }
            const finalRecall = Number(recallDays);
            setRecallDays(finalRecall);
            setSavedState({
                availableDates: Array.from(availableDates),
                recallDays: finalRecall,
            });
            toast({
                title: "Availability saved!",
                description: `${availableDates.size} day${availableDates.size !== 1 ? "s" : ""} marked available for marketplace listing.`,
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
                    recall_notice_days: Number(recallDays) || companyDefaultDays,
                }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to clear");
            }
            setAvailableDates(new Set());
            setSavedState(prev => ({ ...prev, availableDates: [] }));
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
    const availableCount = availableDates.size;
    const bookedCount = bookedDates.size;

    return (
        <Card className="shadow-sm border-card-border w-full">
            <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center">
                        <Calendar size={18} className="mr-2 text-primary" />
                        Availability Calendar
                    </CardTitle>
                    <div className="flex gap-2">
                        {availableCount > 0 && (
                            <Button variant="outline" size="sm" onClick={handleClear} disabled={saving} className="text-xs h-8 cursor-pointer">
                                <X size={13} className="mr-1" /> Clear All
                            </Button>
                        )}
                        <Button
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
                                <button onClick={prevMonth} className="p-2 rounded-lg hover:bg-gray-200/70 transition-colors cursor-pointer" title="Previous Month">
                                    <ChevronLeft size={18} className="text-gray-700" />
                                </button>
                                <h3 className="font-bold text-gray-900 text-base">{MONTHS[month - 1]} {year}</h3>
                                <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-gray-200/70 transition-colors cursor-pointer" title="Next Month">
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
                                            key={date.toISOString()}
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

                        {/* Legend + Stats */}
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
                            <div className="flex items-center gap-2">
                                {availableCount > 0 && (
                                    <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
                                        {availableCount} day{availableCount > 1 ? "s" : ""} available
                                    </span>
                                )}
                                {bookedCount > 0 && (
                                    <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                                        {bookedCount} day{bookedCount > 1 ? "s" : ""} booked
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Recall Notice */}
                        <div className="space-y-1.5 pt-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs text-gray-700 font-semibold">Recall Notice (days needed to withdraw)</Label>
                                <span className="text-[11px] text-text-tertiary">
                                    Company Policy Default: <strong>{companyDefaultDays} days</strong>
                                </span>
                            </div>
                            <Input
                                type="number"
                                min={3}
                                max={30}
                                value={recallDays}
                                onChange={e => {
                                    const raw = e.target.value;
                                    if (raw === "") { setRecallDays(""); return; }
                                    const val = parseInt(raw, 10);
                                    setRecallDays(isNaN(val) ? "" : val);
                                }}
                                className={`h-9 text-sm w-32 ${recallDays !== "" && Number(recallDays) < 3 ? "border-red-500 focus-visible:ring-red-500 text-red-600" : ""}`}
                            />
                            {recallDays !== "" && Number(recallDays) < 3 ? (
                                <p className="text-xs text-red-600 font-medium">
                                    ⚠️ Recall notice cannot be less than 3 days.
                                </p>
                            ) : (
                                <p className="text-xs text-gray-500">
                                    Worker requires at least {Math.max(3, Number(recallDays) || 3)} day{Number(recallDays) !== 1 ? "s" : ""} notice to cancel availability (min. 3 days). Automatically inherits company policy if not customized.
                                </p>
                            )}
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
