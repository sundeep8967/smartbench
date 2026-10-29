"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    FastForward, Clock, Play, AlertTriangle, CheckCircle2,
    RotateCcw, ShieldAlert, DollarSign, Loader2, Sparkles, UserCheck, Calendar,
    Search, ChevronDown, Check, X
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import {
    Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";

export function TimeTravelControl() {
    const { toast } = useToast();
    const { data: bookingsData, mutate: refreshBookings } = useSWR("/api/admin/bookings-list", fetcher);
    const bookings = bookingsData?.bookings || [];

    const [selectedBookingId, setSelectedBookingId] = useState<string>("");
    const [customMinutes, setCustomMinutes] = useState<string>("30");
    const [loadingAction, setLoadingAction] = useState<string | null>(null);
    const [actionLog, setActionLog] = useState<string[]>([]);
    const [activeSearch, setActiveSearch] = useState<string>("");
    const [pastSearch, setPastSearch] = useState<string>("");
    const [activeOpen, setActiveOpen] = useState<boolean>(false);
    const [pastOpen, setPastOpen] = useState<boolean>(false);

    // Categorize bookings: Active (ongoing/in-progress/upcoming/disputed) vs Past (completed/cancelled)
    const activeBookings = useMemo(() => {
        return bookings.filter((b: any) => {
            const st = (b.status || "").toLowerCase();
            return !["completed", "cancelled"].includes(st);
        });
    }, [bookings]);

    const pastBookings = useMemo(() => {
        return bookings.filter((b: any) => {
            const st = (b.status || "").toLowerCase();
            return ["completed", "cancelled"].includes(st);
        });
    }, [bookings]);

    const filteredActiveBookings = useMemo(() => {
        if (!activeSearch.trim()) return activeBookings;
        const q = activeSearch.toLowerCase();
        return activeBookings.filter((b: any) =>
            b.id.toLowerCase().includes(q) ||
            (b.worker?.full_name || "").toLowerCase().includes(q) ||
            (b.worker?.email || "").toLowerCase().includes(q) ||
            (b.status || "").toLowerCase().includes(q) ||
            (b.start_date || "").includes(q) ||
            (b.end_date || "").includes(q) ||
            (b.lender_company?.name || "").toLowerCase().includes(q) ||
            (b.borrower_company?.name || "").toLowerCase().includes(q)
        );
    }, [activeBookings, activeSearch]);

    const filteredPastBookings = useMemo(() => {
        if (!pastSearch.trim()) return pastBookings;
        const q = pastSearch.toLowerCase();
        return pastBookings.filter((b: any) =>
            b.id.toLowerCase().includes(q) ||
            (b.worker?.full_name || "").toLowerCase().includes(q) ||
            (b.worker?.email || "").toLowerCase().includes(q) ||
            (b.status || "").toLowerCase().includes(q) ||
            (b.start_date || "").includes(q) ||
            (b.end_date || "").includes(q) ||
            (b.lender_company?.name || "").toLowerCase().includes(q) ||
            (b.borrower_company?.name || "").toLowerCase().includes(q)
        );
    }, [pastBookings, pastSearch]);

    const isCurrentBookingActive = activeBookings.some((b: any) => b.id === selectedBookingId);
    const isCurrentBookingPast = pastBookings.some((b: any) => b.id === selectedBookingId);

    const selectedBooking = bookings.find((b: any) => b.id === selectedBookingId);

    const executeTimeAction = async (payload: any, actionKey: string) => {
        setLoadingAction(actionKey);
        try {
            const res = await fetch("/api/admin/time-travel", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Action failed");

            toast({
                title: "Success",
                description: data.message,
            });

            if (data.logs) {
                setActionLog(prev => [data.message, ...data.logs, ...prev].slice(0, 15));
            } else {
                setActionLog(prev => [data.message, ...prev].slice(0, 15));
            }

            refreshBookings();
        } catch (err: any) {
            toast({
                title: "Error",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setLoadingAction(null);
        }
    };

    const handleAdvanceMinutes = (mins: number) => {
        if (!selectedBookingId) {
            toast({ title: "Select a booking first", variant: "destructive" });
            return;
        }
        executeTimeAction(
            { action: "advance_time", booking_id: selectedBookingId, minutes: mins },
            `advance_${mins}`
        );
    };

    const handleCustomAdvance = (e: React.FormEvent) => {
        e.preventDefault();
        const mins = parseInt(customMinutes, 10);
        if (isNaN(mins) || mins <= 0) {
            toast({ title: "Please enter a valid positive number of minutes", variant: "destructive" });
            return;
        }
        handleAdvanceMinutes(mins);
    };

    const handleTriggerEvent = (eventType: string) => {
        if (!selectedBookingId) {
            toast({ title: "Select a booking first", variant: "destructive" });
            return;
        }
        executeTimeAction(
            { action: "trigger_event", booking_id: selectedBookingId, event_type: eventType },
            `event_${eventType}`
        );
    };

    const handleTriggerCron = (cronName: string) => {
        executeTimeAction(
            { action: "trigger_cron", cron_name: cronName },
            `cron_${cronName}`
        );
    };

    return (
        <div className="space-y-6">
            {/* Header info banner */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <FastForward className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                    <p className="font-semibold text-amber-900">PO & Dev QA Simulator: Time-Travel & State Triggers</p>
                    <p className="text-amber-700 text-xs mt-1">
                        Advance chronological timestamps on any booking or fire state triggers directly without waiting for real-world hours or cron schedules.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left 2 Cols: Target Selector & Time Steppers */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Booking Picker */}
                    <Card className="border-gray-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-primary" />
                                1. Select Booking
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {/* -- Select Active Booking -- */}
                                <div>
                                    <Popover open={activeOpen} onOpenChange={setActiveOpen}>
                                        <PopoverTrigger asChild>
                                            <button
                                                type="button"
                                                className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg border bg-white shadow-xs transition-colors cursor-pointer ${
                                                    isCurrentBookingActive
                                                        ? "border-primary ring-1 ring-primary/20 text-gray-900 font-medium"
                                                        : "border-gray-200 text-gray-700 hover:border-gray-300"
                                                }`}
                                            >
                                                <span className="truncate">
                                                    {isCurrentBookingActive && selectedBooking ? (
                                                        <span>
                                                            <strong className="text-gray-700 font-semibold">Active: </strong>
                                                            #{selectedBooking.id.slice(0, 8)} · {selectedBooking.worker?.full_name || "Worker"} ({selectedBooking.status})
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-500">
                                                            -- Select Active Booking --
                                                        </span>
                                                    )}
                                                </span>
                                                <ChevronDown className="h-3.5 w-3.5 text-gray-400 shrink-0 ml-1.5" />
                                            </button>
                                        </PopoverTrigger>
                                        <PopoverContent align="start" className="w-[340px] sm:w-[380px] p-2 space-y-2 bg-white shadow-xl border border-gray-200 z-50 rounded-xl">
                                            {/* Search input like Marketplace */}
                                            <div className="relative">
                                                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                                                <Input
                                                    placeholder="Search active bookings..."
                                                    value={activeSearch}
                                                    onChange={(e) => setActiveSearch(e.target.value)}
                                                    className="pl-8 h-8 text-xs bg-gray-50/70 border-gray-200 focus:bg-white"
                                                    autoFocus
                                                />
                                                {activeSearch && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setActiveSearch("")}
                                                        className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 p-0.5"
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>

                                            {/* Scrollable List */}
                                            <div className="max-h-60 overflow-y-auto space-y-1">
                                                {filteredActiveBookings.length === 0 ? (
                                                    <div className="py-6 text-center text-xs text-gray-400">
                                                        No active bookings found
                                                    </div>
                                                ) : (
                                                    filteredActiveBookings.map((b: any) => {
                                                        const isSelected = b.id === selectedBookingId;
                                                        return (
                                                            <button
                                                                key={b.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedBookingId(b.id);
                                                                    setActiveOpen(false);
                                                                }}
                                                                className={`w-full text-left p-2 rounded-lg text-xs transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                                                                    isSelected
                                                                        ? "bg-primary/10 text-primary font-semibold"
                                                                        : "hover:bg-gray-100 text-gray-800"
                                                                }`}
                                                            >
                                                                <div className="min-w-0">
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span className="font-mono font-bold text-gray-900">#{b.id.slice(0, 8)}</span>
                                                                        <span className="text-gray-600 truncate">· {b.worker?.full_name || "Worker"}</span>
                                                                        <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-emerald-100 text-emerald-800 shrink-0">
                                                                            {b.status}
                                                                        </span>
                                                                    </div>
                                                                    <div className="text-[10px] text-gray-500 mt-0.5 truncate">
                                                                        {b.start_date} to {b.end_date} · {b.borrower_company?.name || "Borrower"}
                                                                    </div>
                                                                </div>
                                                                {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </PopoverContent>
                                    </Popover>
                                </div>

                                {/* -- Select Past Booking -- */}
                                <div>
                                    <Popover open={pastOpen} onOpenChange={setPastOpen}>
                                        <PopoverTrigger asChild>
                                            <button
                                                type="button"
                                                className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg border bg-white shadow-xs transition-colors cursor-pointer ${
                                                    isCurrentBookingPast
                                                        ? "border-primary ring-1 ring-primary/20 text-gray-900 font-medium"
                                                        : "border-gray-200 text-gray-700 hover:border-gray-300"
                                                }`}
                                            >
                                                <span className="truncate">
                                                    {isCurrentBookingPast && selectedBooking ? (
                                                        <span>
                                                            <strong className="text-gray-700 font-semibold">Past: </strong>
                                                            #{selectedBooking.id.slice(0, 8)} · {selectedBooking.worker?.full_name || "Worker"} ({selectedBooking.status})
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-500">
                                                            -- Select Past Booking --
                                                        </span>
                                                    )}
                                                </span>
                                                <ChevronDown className="h-3.5 w-3.5 text-gray-400 shrink-0 ml-1.5" />
                                            </button>
                                        </PopoverTrigger>
                                        <PopoverContent align="start" className="w-[340px] sm:w-[380px] p-2 space-y-2 bg-white shadow-xl border border-gray-200 z-50 rounded-xl">
                                            {/* Search input like Marketplace */}
                                            <div className="relative">
                                                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                                                <Input
                                                    placeholder="Search past/completed bookings..."
                                                    value={pastSearch}
                                                    onChange={(e) => setPastSearch(e.target.value)}
                                                    className="pl-8 h-8 text-xs bg-gray-50/70 border-gray-200 focus:bg-white"
                                                    autoFocus
                                                />
                                                {pastSearch && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPastSearch("")}
                                                        className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 p-0.5"
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>

                                            {/* Scrollable List */}
                                            <div className="max-h-60 overflow-y-auto space-y-1">
                                                {filteredPastBookings.length === 0 ? (
                                                    <div className="py-6 text-center text-xs text-gray-400">
                                                        No past bookings found
                                                    </div>
                                                ) : (
                                                    filteredPastBookings.map((b: any) => {
                                                        const isSelected = b.id === selectedBookingId;
                                                        return (
                                                            <button
                                                                key={b.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedBookingId(b.id);
                                                                    setPastOpen(false);
                                                                }}
                                                                className={`w-full text-left p-2 rounded-lg text-xs transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                                                                    isSelected
                                                                        ? "bg-primary/10 text-primary font-semibold"
                                                                        : "hover:bg-gray-100 text-gray-800"
                                                                }`}
                                                            >
                                                                <div className="min-w-0">
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span className="font-mono font-bold text-gray-900">#{b.id.slice(0, 8)}</span>
                                                                        <span className="text-gray-600 truncate">· {b.worker?.full_name || "Worker"}</span>
                                                                        <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-gray-200 text-gray-800 shrink-0">
                                                                            {b.status}
                                                                        </span>
                                                                    </div>
                                                                    <div className="text-[10px] text-gray-500 mt-0.5 truncate">
                                                                        {b.start_date} to {b.end_date} · {b.borrower_company?.name || "Borrower"}
                                                                    </div>
                                                                </div>
                                                                {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />}
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            </div>

                            {selectedBooking && (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-gray-50 rounded-lg border text-xs">
                                    <div>
                                        <span className="text-text-tertiary block font-semibold text-[10px] uppercase">Status</span>
                                        <span className="font-bold text-gray-900">{selectedBooking.status}</span>
                                    </div>
                                    <div>
                                        <span className="text-text-tertiary block font-semibold text-[10px] uppercase">Dates</span>
                                        <span className="font-medium text-gray-800">{selectedBooking.start_date} to {selectedBooking.end_date}</span>
                                    </div>
                                    <div>
                                        <span className="text-text-tertiary block font-semibold text-[10px] uppercase">Scheduled Shift</span>
                                        <span className="font-mono text-gray-800">
                                            {selectedBooking.shift_start_time
                                                ? (selectedBooking.shift_end_time
                                                    ? `${selectedBooking.shift_start_time.slice(0, 5)} - ${selectedBooking.shift_end_time.slice(0, 5)}`
                                                    : selectedBooking.shift_start_time.slice(0, 5))
                                                : "—"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-text-tertiary block font-semibold text-[10px] uppercase">Logged Hours</span>
                                        <span className="font-bold text-primary">
                                            {selectedBooking.hours?.totalHours > 0
                                                ? selectedBooking.hours.totalHours < 1
                                                    ? `${Math.round(selectedBooking.hours.totalHours * 60)} mins (${selectedBooking.hours.totalHours.toFixed(1)} hrs)`
                                                    : `${selectedBooking.hours.totalHours.toFixed(1)} hrs`
                                                : "0 hrs"}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Section 2: Sequential Stepper (+Mins) */}
                    <Card className="border-gray-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Clock className="h-4 w-4 text-primary" />
                                2. Sequential Time Stepper (Advance Time)
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Shifts the booking and time-entries backward relative to now(), making the system treat them as N minutes older.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex flex-wrap gap-2">
                                {[15, 30, 60, 120, 240, 1440].map((mins) => {
                                    const label = mins >= 1440 ? "+24 hrs" : mins >= 60 ? `+${mins / 60} hrs` : `+${mins} min`;
                                    return (
                                        <Button
                                            key={mins}
                                            variant="outline"
                                            size="sm"
                                            disabled={!selectedBookingId || loadingAction !== null}
                                            onClick={() => handleAdvanceMinutes(mins)}
                                            className="text-xs font-semibold h-8"
                                        >
                                            {loadingAction === `advance_${mins}` ? (
                                                <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                            ) : (
                                                <FastForward className="h-3 w-3 mr-1 text-primary" />
                                            )}
                                            {label}
                                        </Button>
                                    );
                                })}
                            </div>

                            <form onSubmit={handleCustomAdvance} className="flex gap-2 max-w-sm pt-2">
                                <div className="relative flex-1">
                                    <Input
                                        type="number"
                                        placeholder="Custom minutes..."
                                        value={customMinutes}
                                        onChange={(e) => setCustomMinutes(e.target.value)}
                                        className="h-9 text-xs pr-12"
                                        min="1"
                                    />
                                    <span className="absolute right-3 top-2.5 text-[10px] text-text-tertiary uppercase font-bold">min</span>
                                </div>
                                <Button
                                    type="submit"
                                    size="sm"
                                    className="h-9 text-xs"
                                    disabled={!selectedBookingId || loadingAction !== null}
                                >
                                    {loadingAction?.startsWith("advance_") ? (
                                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                    ) : (
                                        <Play className="h-3 w-3 mr-1" />
                                    )}
                                    Advance
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Section 3: State Triggers (Instant Shortcuts) */}
                    <Card className="border-gray-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-amber-500" />
                                3. One-Click State Triggers
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Instantly transition this booking into specific testable phases.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Unlock Clock In */}
                            <div className="p-3 border rounded-lg bg-white space-y-2 hover:border-gray-300 transition-colors">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-xs text-gray-900 flex items-center gap-1.5">
                                        <UserCheck className="h-3.5 w-3.5 text-green-600" />
                                        Unlock Clock-In
                                    </span>
                                </div>
                                <p className="text-[11px] text-text-secondary">
                                    Sets start date to today and shift start time to current minute so the worker button unlocks immediately.
                                </p>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="w-full text-xs h-7 text-green-700 hover:bg-green-50 hover:text-green-800"
                                    disabled={!selectedBookingId || loadingAction !== null}
                                    onClick={() => handleTriggerEvent("unlock_clock_in")}
                                >
                                    {loadingAction === "event_unlock_clock_in" ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                                    Unlock Clock-In Now
                                </Button>
                            </div>

                            {/* 30-Min No-Show Threshold */}
                            <div className="p-3 border rounded-lg bg-white space-y-2 hover:border-gray-300 transition-colors">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-xs text-gray-900 flex items-center gap-1.5">
                                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                        30-Min No-Show Gate
                                    </span>
                                </div>
                                <p className="text-[11px] text-text-secondary">
                                    Shifts scheduled start to 35m ago today, unlocking the supervisor/worker No-Show claim and penalty flow.
                                </p>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="w-full text-xs h-7 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                                    disabled={!selectedBookingId || loadingAction !== null}
                                    onClick={() => handleTriggerEvent("no_show_30m")}
                                >
                                    {loadingAction === "event_no_show_30m" ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                                    Fast-Forward Past 30m No-Show
                                </Button>
                            </div>

                            {/* Complete Shift (8 hrs) */}
                            <div className="p-3 border rounded-lg bg-white space-y-2 hover:border-gray-300 transition-colors">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-xs text-gray-900 flex items-center gap-1.5">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                                        Complete Shift
                                    </span>
                                </div>
                                <p className="text-[11px] text-text-secondary">
                                    Clocks out with 8 recorded hours and puts timesheet into Pending Verification for supervisor approval testing.
                                </p>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="w-full text-xs h-7 text-blue-700 hover:bg-blue-50 hover:text-blue-800"
                                    disabled={!selectedBookingId || loadingAction !== null}
                                    onClick={() => handleTriggerEvent("shift_completed")}
                                >
                                    {loadingAction === "event_shift_completed" ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                                    Simulate Shift Completed
                                </Button>
                            </div>

                            {/* Expire SLA Now */}
                            <div className="p-3 border rounded-lg bg-white space-y-2 hover:border-gray-300 transition-colors">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-xs text-gray-900 flex items-center gap-1.5">
                                        <RotateCcw className="h-3.5 w-3.5 text-red-600" />
                                        Expire SLA Window
                                    </span>
                                </div>
                                <p className="text-[11px] text-text-secondary">
                                    Sets SLA deadline to past, allowing you to test lender timeout, auto-cancellation, and strike penalty.
                                </p>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="w-full text-xs h-7 text-red-700 hover:bg-red-50 hover:text-red-800"
                                    disabled={!selectedBookingId || loadingAction !== null}
                                    onClick={() => handleTriggerEvent("expire_sla")}
                                >
                                    {loadingAction === "event_expire_sla" ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                                    Expire SLA Window Now
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Right 1 Col: On-Demand Cron Runners & Activity Log */}
                <div className="space-y-6">
                    {/* On-Demand Cron Jobs */}
                    <Card className="border-gray-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <DollarSign className="h-4 w-4 text-emerald-600" />
                                Run System Crons
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Trigger background automation pipelines instantly.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2.5">
                            <Button
                                size="sm"
                                variant="outline"
                                className="w-full justify-start text-xs h-9"
                                disabled={loadingAction !== null}
                                onClick={() => handleTriggerCron("auto_approve")}
                            >
                                <Clock className="h-3.5 w-3.5 mr-2 text-primary" />
                                Auto-Approve Timesheets Cron
                            </Button>

                            <Button
                                size="sm"
                                variant="outline"
                                className="w-full justify-start text-xs h-9"
                                disabled={loadingAction !== null}
                                onClick={() => handleTriggerCron("sla_enforcement")}
                            >
                                <ShieldAlert className="h-3.5 w-3.5 mr-2 text-amber-600" />
                                SLA Timeout & Enforcement Cron
                            </Button>

                            <Button
                                size="sm"
                                variant="outline"
                                className="w-full justify-start text-xs h-9"
                                disabled={loadingAction !== null}
                                onClick={() => handleTriggerCron("wednesday_payments")}
                            >
                                <DollarSign className="h-3.5 w-3.5 mr-2 text-emerald-600" />
                                Wednesday Payout Cron
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Simulation Activity Log */}
                    <Card className="border-gray-200 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-xs uppercase font-bold text-text-tertiary">
                                Simulation Activity Log
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {actionLog.length === 0 ? (
                                <p className="text-xs text-text-tertiary italic py-4 text-center">
                                    No simulation events run in this session.
                                </p>
                            ) : (
                                <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs font-mono">
                                    {actionLog.map((log, i) => (
                                        <div key={i} className="p-1.5 bg-gray-50 rounded border text-[11px] text-gray-800">
                                            {log}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
