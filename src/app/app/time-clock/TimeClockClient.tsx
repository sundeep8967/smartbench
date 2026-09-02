"use client";

import { useState, useOptimistic, useEffect, startTransition, useRef } from "react";
import { createPortal } from "react-dom";
import { timeClockAction } from "./actions";
import { savePendingAction, getPendingActions, removePendingAction } from "@/lib/offline-sync";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Coffee, LogOut, Clock, Play, Loader2, MapPin, MapPinOff,
    Building2, Calendar, ChevronRight, AlertCircle, Thermometer
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import TimesheetPanel, { type TodayTimeEntry, type ActiveBooking } from "./TimesheetPanel";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GpsCoords {
    lat: number;
    lng: number;
    accuracy: number;
}

async function captureGps(): Promise<GpsCoords | null> {
    if (!navigator.geolocation) return null;
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
            () => resolve(null),
            { timeout: 8000, enableHighAccuracy: true }
        );
    });
}

interface TimeEntry {
    id: string;
    clock_in: string;
    clock_out: string | null;
    break_start: string | null;
    break_end: string | null;
    total_break_minutes: number;
    travel_start: string | null;
    travel_duration_minutes: number;
    status: string;
    project?: { name: string } | null;
}

interface BreakPolicy {
    break_required_after_hours: number;
    break_duration_minutes: number;
    break_is_paid: boolean;
    lunch_required_after_hours: number;
    lunch_duration_minutes: number;
    lunch_is_paid: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TimeClockClient({
    initialActiveShift,
    recentShifts,
    activeBooking,
    todayTimeEntry,
    breakPolicy,
}: {
    initialActiveShift: TimeEntry | null;
    recentShifts: TimeEntry[];
    activeBooking: ActiveBooking | null;
    todayTimeEntry: TodayTimeEntry | null;
    breakPolicy: BreakPolicy | null;
}) {
    const { toast } = useToast();
    const router = useRouter();
    const [portalTarget, setPortalTarget] = useState<Element | null>(null);

    useEffect(() => {
        setPortalTarget(document.getElementById("header-actions-portal"));
    }, []);

    // Project ID comes from the booking (no more manual project selector)
    const effectiveProjectId = activeBooking?.project?.id ?? "";

    const [elapsed, setElapsed] = useState(0);
    const [gpsStatus, setGpsStatus] = useState<"idle" | "capturing" | "captured" | "denied">("idle");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);

    // Draft Mode (Clock Out review)
    const [isDraftModeOpen, setIsDraftModeOpen] = useState(false);
    const [draftClockIn, setDraftClockIn] = useState("");
    const [draftClockOut, setDraftClockOut] = useState("");
    const [draftBreakMins, setDraftBreakMins] = useState<number>(0);
    const [draftTravelMins, setDraftTravelMins] = useState<number>(0);
    const [draftSubmitting, setDraftSubmitting] = useState(false);

    // Sick Report Modal (Legal.md §7)
    const [isSickModalOpen, setIsSickModalOpen] = useState(false);
    const [sickReason, setSickReason] = useState("");
    const [reportingSick, setReportingSick] = useState(false);

    // Safety Orientation Modal (Legal.md §1 Matrix: Row 11)
    const [isOrientationModalOpen, setIsOrientationModalOpen] = useState(
        !!(initialActiveShift && activeBooking && !activeBooking.safety_orientation_confirmed)
    );
    const [confirmingOrientation, setConfirmingOrientation] = useState(false);

    const handleConfirmOrientation = async () => {
        if (!activeBooking?.id) return;
        setConfirmingOrientation(true);
        try {
            const res = await fetch("/api/bookings/safety-orientation", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId: activeBooking.id }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || "Failed to confirm safety orientation");
            }
            toast({
                title: "Orientation Confirmed",
                description: "Safety orientation has been logged.",
                variant: "success",
            });
            setIsOrientationModalOpen(false);
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Error",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setConfirmingOrientation(false);
        }
    };

    const handleReportSick = async () => {
        if (!activeBooking?.id) return;
        setReportingSick(true);
        try {
            const supabase = createClient();
            const todayDateStr = new Date().toISOString().split("T")[0];
            const { error } = await supabase.from("time_entries").insert({
                booking_id: activeBooking.id,
                project_id: activeBooking.project?.id || null,
                clock_in: new Date().toISOString(),
                clock_out: new Date().toISOString(),
                status: "Reported_Sick",
                notes: `[Reported Sick - ${todayDateStr}] ${sickReason || "Worker reported unavailable due to illness."}`,
            } as any);

            if (error) throw error;

            toast({
                title: "Absence Reported",
                description: "Your lending company and supervisor have been notified.",
                variant: "success"
            });
            setIsSickModalOpen(false);
            setSickReason("");
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Failed to report",
                description: err.message,
                variant: "destructive"
            });
        } finally {
            setReportingSick(false);
        }
    };

    // Offline Sync
    const [isOnline, setIsOnline] = useState(true);
    const isSyncingRef = useRef(false);

    useEffect(() => {
        setIsOnline(navigator.onLine);

        const syncQueue = async () => {
            if (isSyncingRef.current) return;
            isSyncingRef.current = true;
            try {
                const actions = await getPendingActions();
                if (actions.length === 0) return;
                toast({ title: "Syncing", description: `Syncing ${actions.length} offline punches...` });
                let currentShiftId = initialActiveShift?.id;
                for (const item of actions) {
                    try {
                        const res = await timeClockAction(
                            item.action as any,
                            item.projectId,
                            currentShiftId,
                            undefined,
                            item.photoUrl,
                            item.draftData
                        );
                        if (res && res.id) currentShiftId = res.id;
                        await removePendingAction(item.id!);
                    } catch (e: any) {
                        console.error("Sync error", item, e);
                        toast({ title: "Sync Error", description: `Failed to sync ${item.action}: ${e.message}`, variant: "destructive" });
                    }
                }
                if (actions.length > 0) toast({ title: "Sync Complete", description: "Offline punches synced." });
            } finally {
                isSyncingRef.current = false;
            }
        };

        const handleOnline = () => { setIsOnline(true); syncQueue(); };
        const handleOffline = () => setIsOnline(false);
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        if (navigator.onLine) syncQueue();
        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, [initialActiveShift, toast]);

    // Optimistic UI
    const [optimisticActiveShift, addOptimisticAction] = useOptimistic<
        TimeEntry | null,
        { action: string; projectId?: string }
    >(
        initialActiveShift,
        (state, { action }) => {
            if (action === "clock_in") {
                return {
                    id: "temp_optimistic_id",
                    clock_in: new Date().toISOString(),
                    clock_out: null,
                    break_start: null,
                    break_end: null,
                    travel_start: null,
                    total_break_minutes: 0,
                    travel_duration_minutes: 0,
                    status: "Active",
                    project: { name: activeBooking?.project?.name ?? "Active Shift" },
                };
            }
            if (action === "clock_out") return null;
            if (action === "start_break" && state) return { ...state, break_start: new Date().toISOString() };
            if (action === "end_break" && state) return { ...state, break_start: null };
            if (action === "start_travel" && state) return { ...state, travel_start: new Date().toISOString() };
            if (action === "end_travel" && state) return { ...state, travel_start: null };
            return state;
        }
    );

    const isOptimistic = optimisticActiveShift?.id === "temp_optimistic_id";

    const clockInTime = optimisticActiveShift?.clock_in;

    // Live elapsed timer
    useEffect(() => {
        if (!clockInTime) { setElapsed(0); return; }
        const calc = () => Math.floor((Date.now() - new Date(clockInTime).getTime()) / 1000);
        
        // If draft mode is open, freeze the timer so it doesn't keep ticking while they review.
        if (isDraftModeOpen) return;

        setElapsed(calc());
        const id = setInterval(() => setElapsed(calc()), 1000);
        return () => clearInterval(id);
    }, [clockInTime, isDraftModeOpen]);

    // ─── Action Handler ───────────────────────────────────────────────────────

    const handleAction = async (
        action: "clock_in" | "clock_out" | "start_break" | "end_break" | "start_travel" | "end_travel",
        photoUrl?: string,
        draftData?: { clock_in?: string; clock_out?: string; total_break_minutes?: number; travel_duration_minutes?: number }
    ) => {
        if (action !== "clock_in" && isOptimistic) {
            toast({ title: "Wait", description: "Please wait a moment while your shift is registered.", variant: "default" });
            return;
        }

        let gps: GpsCoords | null = null;
        if (action === "clock_in" || action === "clock_out") {
            setGpsStatus("capturing");
            gps = await captureGps();
            setGpsStatus(gps ? "captured" : "denied");
        }

        startTransition(async () => {
            addOptimisticAction({ action, projectId: effectiveProjectId });

            if (!isOnline) {
                await savePendingAction({ action, projectId: effectiveProjectId, photoUrl: photoUrl || undefined, draftData });
                toast({ title: "Saved Offline", description: "Will sync when you come back online." });
                setGpsStatus("idle");
                return;
            }

            try {
                await timeClockAction(action, effectiveProjectId, optimisticActiveShift?.id, gps, photoUrl, draftData);
                const messages: Record<string, string> = {
                    clock_in: `Clocked in!${gps ? " 📍 Location captured." : " (no GPS)"}`,
                    clock_out: `Clocked out!${gps ? " 📍 Location captured." : " (no GPS)"}`,
                    start_break: "Break started.",
                    end_break: "Break ended.",
                    start_travel: "Travel time started.",
                    end_travel: "Travel time ended.",
                };
                toast({ title: "Success", description: messages[action] });
                
                if (action === "clock_in" && activeBooking && !activeBooking.safety_orientation_confirmed) {
                    setIsOrientationModalOpen(true);
                }
            } catch (error: any) {
                toast({ title: "Error", description: error.message, variant: "destructive" });
            } finally {
                setGpsStatus("idle");
                router.refresh();
            }
        });
    };

    // ─── Draft Mode (Clock Out review) ───────────────────────────────────────

    const openDraftMode = () => {
        if (isOptimistic) {
            toast({ title: "Wait", description: "Please wait a moment while your shift is registered.", variant: "default" });
            return;
        }
        if (!optimisticActiveShift) return;
        const now = new Date();
        setDraftClockOut(now.toTimeString().substring(0, 5));
        setDraftClockIn(new Date(optimisticActiveShift.clock_in).toTimeString().substring(0, 5));

        let breakMins = optimisticActiveShift.total_break_minutes || 0;
        if (optimisticActiveShift.break_start) {
            breakMins += Math.round((Date.now() - new Date(optimisticActiveShift.break_start).getTime()) / 60000);
        }
        setDraftBreakMins(breakMins);

        let travelMins = optimisticActiveShift.travel_duration_minutes || 0;
        if (optimisticActiveShift.travel_start) {
            travelMins += Math.round((Date.now() - new Date(optimisticActiveShift.travel_start).getTime()) / 60000);
        }
        setDraftTravelMins(travelMins);
        setIsDraftModeOpen(true);
    };

    const handleDraftModeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!optimisticActiveShift) return;
        setDraftSubmitting(true);
        try {
            const baseDate = new Date(optimisticActiveShift.clock_in).toISOString().split("T")[0];
            const clockInISO = new Date(`${baseDate}T${draftClockIn}:00`).toISOString();
            let coDate = new Date(`${baseDate}T${draftClockOut}:00`);
            if (coDate < new Date(clockInISO)) coDate = new Date(coDate.getTime() + 86400000);
            await handleAction("clock_out", undefined, {
                clock_in: clockInISO,
                clock_out: coDate.toISOString(),
                total_break_minutes: draftBreakMins,
                travel_duration_minutes: draftTravelMins,
            });
            setIsDraftModeOpen(false);
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setDraftSubmitting(false);
        }
    };

    // ─── Clock In handler ─────────────────────────────────────────────────────

    const handleClockInClick = () => {
        if (!effectiveProjectId) {
            toast({
                title: "No Active Booking",
                description: "You need a confirmed booking for today to clock in.",
                variant: "destructive",
            });
            return;
        }
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        try {
            const supabase = createClient();
            const filename = `clockin_${Date.now()}_${Math.random().toString(36).substring(7)}.jpg`;
            const { data, error } = await supabase.storage.from("project_photos").upload(filename, file);
            if (error) throw error;
            const { data: urlData } = supabase.storage.from("project_photos").getPublicUrl(data.path);
            await handleAction("clock_in", urlData.publicUrl);
        } catch (err: any) {
            toast({ title: "Photo Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setUploadingPhoto(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    // ─── Formatting Helpers ───────────────────────────────────────────────────

    const formatTime = (s: number) =>
        `${Math.floor(s / 3600).toString().padStart(2, "0")}:${Math.floor((s % 3600) / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

    const formatDuration = (ci: string, co: string, breakMin: number) => {
        const totalMin = Math.round((new Date(co).getTime() - new Date(ci).getTime()) / 60000) - (breakMin || 0);
        return `${Math.floor(totalMin / 60)}h ${(totalMin % 60).toString().padStart(2, "0")}m`;
    };

    const today = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

    const weeklyTotalMin = recentShifts.reduce((sum, s) => {
        if (!s.clock_out) return sum;
        return sum + Math.round((new Date(s.clock_out).getTime() - new Date(s.clock_in).getTime()) / 60000) - (s.total_break_minutes || 0);
    }, 0);
    const weeklyH = Math.floor(weeklyTotalMin / 60);
    const weeklyM = weeklyTotalMin % 60;

    // ─── Render ───────────────────────────────────────────────────────────────

    const isTotallyEmpty = !optimisticActiveShift && !activeBooking && recentShifts.length === 0;

    return (
        <div className="w-full space-y-dynamic">

            {/* ── Status Bar (GPS, offline, date) Portaled to Header ── */}
            {portalTarget && createPortal(
                <div className="flex items-center justify-end gap-2 sm:gap-3 flex-wrap">
                    {gpsStatus === "capturing" && (
                        <span className="flex items-center text-xs text-primary font-medium bg-primary/5 px-3 py-1.5 rounded-full border border-primary/20">
                            <Loader2 size={12} className="mr-1.5 animate-spin" /> Getting location...
                        </span>
                    )}
                    {gpsStatus === "captured" && (
                        <span className="flex items-center text-xs text-green-600 font-medium bg-green-50 px-3 py-1.5 rounded-full border border-green-100">
                            <MapPin size={12} className="mr-1.5" /> GPS Captured
                        </span>
                    )}
                    {gpsStatus === "denied" && (
                        <span className="flex items-center text-xs text-yellow-600 font-medium bg-yellow-50 px-3 py-1.5 rounded-full border border-yellow-100">
                            <MapPinOff size={12} className="mr-1.5" /> No GPS
                        </span>
                    )}
                    {!isOnline && (
                        <span className="flex items-center text-xs text-red-600 font-bold bg-red-50 px-3 py-1.5 rounded-full border border-red-200 shadow-sm animate-pulse">
                            Offline Mode
                        </span>
                    )}
                    <div className="flex items-center text-sm font-medium text-text-tertiary bg-white px-3 py-1.5 rounded-md border border-card-border shadow-sm">
                        <Clock size={16} className="mr-2 text-text-tertiary" />
                        {today}
                    </div>
                </div>,
                portalTarget
            )}

            {isTotallyEmpty ? (
                <div className="w-full flex items-center justify-center py-12 px-4">
                    <Card className="w-full max-w-lg shadow-sm border-card-border">
                        <CardContent className="pt-dynamic py-12">
                            <div className="flex flex-col items-center justify-center text-center">
                                <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                                    <Calendar size={36} className="text-text-tertiary" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-2">No Active Shift Today</h2>
                                <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                    You don&apos;t have a confirmed booking scheduled for today. Check your upcoming bookings.
                                </p>
                                <Link href="/app/bookings">
                                    <Button variant="outline" className="gap-2">
                                        View My Bookings
                                        <ChevronRight size={15} />
                                    </Button>
                                </Link>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            ) : (
                <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    
                    {/* ── LEFT COLUMN: Clock controls ── */}
                    <div className="lg:col-span-7 space-y-4">

                    {/* ── Booking Header Card ── */}
                    {activeBooking && (
                        <div className="rounded-xl border border-primary/20 bg-gradient-to-r from-primary/5 via-primary/8 to-primary/5 p-dynamic">
                            <div className="flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="h-10 w-10 rounded-xl bg-white border border-primary/20 flex items-center justify-center flex-shrink-0 shadow-sm">
                                        <Building2 size={18} className="text-primary" />
                                    </div>
                                <div className="min-w-0">
                                    <p className="font-bold text-gray-900 truncate text-sm">
                                        {activeBooking.project?.name ?? "Active Booking"}
                                    </p>
                                    <p className="text-xs text-text-secondary truncate mt-0.5">
                                        {activeBooking.lender_company_name ?? "Lender Company"} &nbsp;·&nbsp;
                                        {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                                <span className="text-xs font-semibold text-primary bg-white border border-primary/20 px-2.5 py-1 rounded-full shadow-sm">
                                    Active Booking
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Main Clock Card ── */}
                <Card className="shadow-sm border-card-border">
                    <CardContent className="pt-dynamic">

                        {/* ── ACTIVE SHIFT VIEW ── */}
                        {optimisticActiveShift ? (
                            <>
                                <div className="flex items-center justify-between mb-8">
                                    <div>
                                        <p className="text-xs font-bold text-text-tertiary tracking-wider mb-1">
                                            {activeBooking ? "Current Booking" : "Current Project"}
                                        </p>
                                        <h2 className="text-xl font-bold text-gray-900">
                                            {(optimisticActiveShift.project as any)?.name ?? activeBooking?.project?.name ?? "Active Shift"}
                                        </h2>
                                    </div>
                                    <div className="px-3 py-1 bg-green-50 text-green-700 text-sm font-medium rounded-full flex items-center border border-green-100">
                                        <span className="h-2 w-2 bg-green-500 rounded-full mr-2 animate-pulse" />
                                        {optimisticActiveShift.break_start ? "On Break" : optimisticActiveShift.travel_start ? "Traveling" : "Clocked In"}
                                    </div>
                                </div>

                                <div className="flex flex-col items-center justify-center py-10">
                                    <div className="text-7xl font-mono font-bold text-gray-900 tracking-wider">
                                        {formatTime(elapsed)}
                                    </div>
                                    <p className="text-text-secondary mt-4 font-medium">
                                        Shift Started:{" "}
                                        {new Date(optimisticActiveShift.clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                    </p>
                                </div>

                                <div className="grid grid-cols-3 gap-4 mt-8">
                                    {/* Travel button */}
                                    {optimisticActiveShift.travel_start ? (
                                        <Button
                                            variant="outline"
                                            className="h-14 text-base font-medium border-table-border flex flex-col justify-center items-center py-2 relative"
                                            onClick={() => handleAction("end_travel")}
                                            disabled={!!optimisticActiveShift.break_start || isOptimistic}
                                        >
                                            <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-primary/50 animate-pulse" />
                                            <div className="flex items-center"><MapPin className="h-4 w-4 mr-1 text-primary" /> End Travel</div>
                                        </Button>
                                    ) : (
                                        <Button
                                            variant="outline"
                                            className="h-14 text-base font-medium border-table-border"
                                            onClick={() => handleAction("start_travel")}
                                            disabled={!!optimisticActiveShift.break_start || isOptimistic}
                                        >
                                            <MapPin className="h-4 w-4 mr-2 text-text-secondary" /> Start Travel
                                        </Button>
                                    )}

                                    {/* Break button */}
                                    {optimisticActiveShift.break_start ? (
                                        <Button
                                            variant="outline"
                                            className="h-14 text-base font-medium border-table-border flex flex-col justify-center items-center py-2 relative"
                                            onClick={() => handleAction("end_break")}
                                            disabled={!!optimisticActiveShift.travel_start || isOptimistic}
                                        >
                                            <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                                            <div className="flex items-center"><Coffee className="h-4 w-4 mr-1 text-orange-500" /> End Break</div>
                                        </Button>
                                    ) : (
                                        <Button
                                            variant="outline"
                                            className="h-14 text-base font-medium border-table-border"
                                            onClick={() => handleAction("start_break")}
                                            disabled={!!optimisticActiveShift.travel_start || isOptimistic}
                                        >
                                            <Coffee className="h-4 w-4 mr-2 text-text-secondary" /> Start Break
                                        </Button>
                                    )}

                                    {/* Clock Out */}
                                    <Button variant="destructive" className="h-14 text-base font-medium shadow-sm" onClick={openDraftMode} disabled={isOptimistic}>
                                        <LogOut className="h-4 w-4 mr-2" /> Clock Out
                                    </Button>
                                </div>

                                {/* Draft Mode Dialog */}
                                <Dialog open={isDraftModeOpen} onOpenChange={setIsDraftModeOpen}>
                                    <DialogContent className="sm:max-w-[425px] lg:left-[calc(50%+128px)]">
                                        <DialogHeader>
                                            <DialogTitle>Review Timesheet (Draft Mode)</DialogTitle>
                                        </DialogHeader>
                                        <form onSubmit={handleDraftModeSubmit} className="space-y-4 py-4">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label>Clock In</Label>
                                                    <Input type="time" required value={draftClockIn} onChange={e => setDraftClockIn(e.target.value)} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Clock Out</Label>
                                                    <Input type="time" required value={draftClockOut} onChange={e => setDraftClockOut(e.target.value)} />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label>Total Break Time (min)</Label>
                                                    <Input type="number" min="0" value={draftBreakMins} onChange={e => setDraftBreakMins(parseInt(e.target.value) || 0)} required />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Total Travel Time (min)</Label>
                                                    <Input type="number" min="0" value={draftTravelMins} onChange={e => setDraftTravelMins(parseInt(e.target.value) || 0)} required />
                                                </div>
                                            </div>
                                            <DialogFooter className="pt-4">
                                                <Button type="button" variant="outline" onClick={() => setIsDraftModeOpen(false)}>Cancel</Button>
                                                <Button type="submit" disabled={draftSubmitting} variant="destructive">
                                                    {draftSubmitting ? <Loader2 size={16} className="animate-spin mr-2" /> : <LogOut size={16} className="mr-2" />}
                                                    Confirm & Clock Out
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </>
                        ) : activeBooking ? (
                            /* ── BOOKING EXISTS, NOT CLOCKED IN ── */
                            <div className="flex flex-col items-center justify-center pb-0 text-center">
                                <div className="h-16 w-16 rounded-full bg-primary/8 border border-primary/15 flex items-center justify-center mb-4">
                                    <Clock size={36} className="text-primary" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-2">Ready to Start?</h2>
                                <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                    <span className="font-semibold">{activeBooking.project?.name}</span> shift is active today.
                                </p>

                                {activeBooking.insurance_status === 'Pending_Verification' && (
                                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 max-w-md text-center">
                                        <p className="text-sm font-semibold text-amber-900">
                                            Waiting on {(activeBooking as any).lender_company?.name || "Lending Company"} Admin to verify counterparty insurance
                                        </p>
                                        <p className="text-xs text-amber-700 mt-1">
                                            The counterparty uploaded their COI during quiet hours. Clock-in will unlock immediately once approved.
                                        </p>
                                    </div>
                                )}

                                <div className="flex flex-col sm:flex-row items-center gap-3">
                                    <Button
                                        className="h-14 px-8 text-base font-medium shadow-sm transition-all active:scale-95"
                                        onClick={handleClockInClick}
                                        disabled={uploadingPhoto || activeBooking.insurance_status === 'Pending_Verification'}
                                    >
                                        {uploadingPhoto ? (
                                            <><Loader2 size={20} className="mr-2 animate-spin" /> Uploading...</>
                                        ) : (
                                            <><Play size={20} className="mr-2" /> Take Photo &amp; Clock In</>
                                        )}
                                    </Button>

                                    <Button
                                        variant="outline"
                                        className="h-14 px-6 text-sm font-medium border-amber-200 text-amber-800 bg-amber-50 hover:bg-amber-100 shadow-sm"
                                        onClick={() => setIsSickModalOpen(true)}
                                    >
                                        <Thermometer size={18} className="mr-2 text-amber-600" />
                                        Report As Sick
                                    </Button>
                                </div>
                                <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    ref={fileInputRef}
                                    onChange={handleFileChange}
                                    className="hidden"
                                />

                                {/* Safety Orientation Modal — Legal.md §1 Matrix: Row 11 */}
                                <Dialog open={isOrientationModalOpen} onOpenChange={() => {}}>
                                    <DialogContent className="sm:max-w-[425px]" onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
                                        <DialogHeader>
                                            <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                                                <AlertCircle className="h-5 w-5 text-red-600" />
                                                Safety Orientation Required
                                            </DialogTitle>
                                        </DialogHeader>
                                        <div className="space-y-4 py-3">
                                            <p className="text-sm text-gray-700">
                                                Before commencing work, you must confirm that you have received a site-specific safety orientation for this project.
                                            </p>
                                        </div>
                                        <DialogFooter>
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={confirmingOrientation}
                                                onClick={handleConfirmOrientation}
                                                className="bg-primary hover:bg-primary/90 text-white w-full"
                                            >
                                                {confirmingOrientation ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
                                                I Confirm I Received Safety Orientation
                                            </Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>

                                {/* Sick Report Modal Dialog — Legal.md §7 */}
                                <Dialog open={isSickModalOpen} onOpenChange={setIsSickModalOpen}>
                                    <DialogContent className="sm:max-w-[425px]">
                                        <DialogHeader>
                                            <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                                                <Thermometer className="h-5 w-5 text-amber-600" />
                                                Report Absence / Illness
                                            </DialogTitle>
                                        </DialogHeader>
                                        <div className="space-y-4 py-3">
                                            <p className="text-xs text-text-secondary">
                                                Reporting sick logs your absence for today's shift. Your lending employer and project supervisor will receive immediate notice.
                                            </p>
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-semibold text-gray-700">Optional Notes / Reason</Label>
                                                <Input
                                                    placeholder="e.g., Flu / Medical appointment"
                                                    value={sickReason}
                                                    onChange={(e) => setSickReason(e.target.value)}
                                                    className="h-9 text-xs"
                                                />
                                            </div>
                                        </div>
                                        <DialogFooter>
                                            <Button type="button" variant="outline" size="sm" onClick={() => setIsSickModalOpen(false)}>
                                                Cancel
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={reportingSick}
                                                onClick={handleReportSick}
                                                className="bg-amber-600 hover:bg-amber-700 text-white"
                                            >
                                                {reportingSick ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
                                                Confirm &amp; Report Sick
                                            </Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </div>
                        ) : (
                            /* ── NO ACTIVE BOOKING ── */
                            <div className="flex flex-col items-center justify-center pb-0 text-center">
                                <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                                    <Calendar size={36} className="text-text-tertiary" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-2">No Active Shift Today</h2>
                                <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                    You don&apos;t have a confirmed booking scheduled for today. Check your upcoming bookings.
                                </p>
                                <Link href="/app/bookings">
                                    <Button variant="outline" className="gap-2">
                                        View My Bookings
                                        <ChevronRight size={15} />
                                    </Button>
                                </Link>
                            </div>
                        )}
                    </CardContent>
                </Card>

                </div>

                {/* ── RIGHT COLUMN: Timesheet & History ── */}
                <div className="lg:col-span-5 space-y-4">

                {/* ── Timesheet Panel (shown when booking exists) ── */}
                {activeBooking && (
                    <TimesheetPanel
                        timeEntry={todayTimeEntry}
                        booking={activeBooking}
                        breakPolicy={breakPolicy}
                        isActiveShift={!!optimisticActiveShift}
                    />
                )}

                {/* ── Recent Shifts ── */}
                {recentShifts.length > 0 && (
                    <Card noPadding={true} className="shadow-sm border-card-border">
                        <div className="px-dynamic pt-dynamic pb-3 flex items-center justify-between border-b border-gray-100">
                            <div>
                                <h3 className="font-bold text-gray-900">Recent Shifts</h3>
                                <p className="text-xs text-text-tertiary mt-0.5">Last 7 days</p>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-text-tertiary">Weekly total</p>
                                <p className="font-bold text-gray-900">{weeklyH}h {weeklyM.toString().padStart(2, "0")}m</p>
                            </div>
                        </div>
                        <div className="divide-y divide-gray-50">
                            {recentShifts.map((shift) => (
                                <div key={shift.id} className="px-dynamic py-3.5 flex items-center justify-between">
                                    <div>
                                        <p className="font-medium text-sm text-gray-900">
                                            {(shift.project as any)?.name ?? "No Project"}
                                        </p>
                                        <p className="text-xs text-text-tertiary mt-0.5">
                                            {new Date(shift.clock_in).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                                            &nbsp;·&nbsp;
                                            {new Date(shift.clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                            {" – "}
                                            {shift.clock_out
                                                ? new Date(shift.clock_out).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
                                                : "In Progress"}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        {shift.clock_out && (
                                            <p className="font-semibold text-sm text-gray-900">
                                                {formatDuration(shift.clock_in, shift.clock_out, shift.total_break_minutes)}
                                            </p>
                                        )}
                                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                                            shift.status === "Verified"
                                                ? "bg-green-50 text-green-700 border-green-100"
                                                : shift.status === "Pending_Verification"
                                                    ? "bg-orange-50 text-orange-700 border-orange-100"
                                                    : "bg-gray-50 text-gray-600 border-gray-100"
                                        }`}>
                                            {shift.status === "Pending_Verification" ? "Pending" : shift.status}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>
                )}
                </div>
            </div>
            )}
        </div>
    );
}
