"use client";

import { useState, useOptimistic, useEffect, useMemo, startTransition, useRef } from "react";
import { createPortal } from "react-dom";
import { timeClockAction } from "./actions";
import { savePendingAction, getPendingActions, removePendingAction } from "@/lib/offline-sync";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Coffee, LogOut, Clock, Play, Loader2, MapPin, MapPinOff,
    Building2, Calendar, ChevronRight, AlertCircle, Thermometer,
    CheckCircle2, Check, X, UserX, HardHat, MessageSquare
} from "lucide-react";
import { useToast, toast } from "@/components/ui/use-toast";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import TimesheetPanel, {
    type TodayTimeEntry,
    type ActiveBooking,
    getBreakSections,
    parseBreaksFromEntry
} from "./TimesheetPanel";
import { EndBookingModal } from "@/components/dashboard/bookings/end-booking-modal";
import { BookingApprovalModal } from "@/components/bookings/booking-approval-modal";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GpsCoords {
    lat: number;
    lng: number;
    accuracy: number;
}

interface GpsResult {
    coords: GpsCoords | null;
    error?: string;
}

async function captureGps(): Promise<GpsResult> {
    if (!navigator.geolocation) {
        return { coords: null, error: "Geolocation is not supported by your browser." };
    }
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({
                coords: { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }
            }),
            (err) => {
                let msg = "Could not retrieve your location. Please check browser permissions.";
                if (err.code === err.PERMISSION_DENIED) {
                    msg = "Location permission denied. Please enable location permissions in your browser settings to verify jobsite presence.";
                } else if (err.code === err.TIMEOUT) {
                    msg = "Location request timed out. Please ensure GPS/Location services are enabled on your device.";
                }
                resolve({ coords: null, error: msg });
            },
            { timeout: 15000, enableHighAccuracy: true }
        );
    });
}

function formatScheduledTime(t?: string | null): string {
    if (!t) return "";
    try {
        if (t.includes("AM") || t.includes("PM")) return t;
        const [h, m] = t.split(":");
        const hour = parseInt(h, 10);
        const ampm = hour >= 12 ? "PM" : "AM";
        const h12 = hour % 12 || 12;
        return `${h12}:${m} ${ampm}`;
    } catch {
        return t;
    }
}

export function parseMinutesFromTimeStr(t?: string | null): number | null {
    if (!t) return null;
    const s = String(t).trim();
    const match = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!match) return null;
    let [_, h, m, meridiem] = match;
    let hour = parseInt(h, 10);
    const minute = parseInt(m, 10);
    if (meridiem) {
        const mer = meridiem.toUpperCase();
        if (mer === "PM" && hour < 12) hour += 12;
        if (mer === "AM" && hour === 12) hour = 0;
    }
    return hour * 60 + minute;
}

export function parseDurationFromTimes(start?: string | null, end?: string | null): number | null {
    const sMin = parseMinutesFromTimeStr(start);
    const eMin = parseMinutesFromTimeStr(end);
    if (sMin === null || eMin === null) return null;
    let diff = eMin - sMin;
    if (diff < 0) diff += 24 * 60;
    return diff > 0 ? diff / 60 : null;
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
    notes?: string | null;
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

// ─── Isolated Elapsed Timer Component ─────────────────────────────────────────
// Encapsulates the 1-second interval inside its own component so timer ticks
// never trigger re-renders of TimeClockClient or its parent tree.
function ElapsedShiftTimer({ clockInTime }: { clockInTime?: string | null }) {
    const calc = () => {
        if (!clockInTime) return 0;
        return Math.max(0, Math.floor((Date.now() - new Date(clockInTime).getTime()) / 1000));
    };

    const [seconds, setSeconds] = useState(calc);

    useEffect(() => {
        if (!clockInTime) return;

        const id = setInterval(() => {
            setSeconds(Math.max(0, Math.floor((Date.now() - new Date(clockInTime).getTime()) / 1000)));
        }, 1000);

        return () => clearInterval(id);
    }, [clockInTime]);

    const format = (s: number) =>
        `${Math.floor(s / 3600).toString().padStart(2, "0")}:${Math.floor((s % 3600) / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

    return <>{format(seconds)}</>;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TimeClockClient({
    initialActiveShift,
    recentShifts,
    activeBooking,
    todayTimeEntry,
    breakPolicy,
    todayOvertimeRequests = [],
    totalHoursWorkedToday = 0,
    scheduledShiftHours = 8,
    isSupervisorOrAdmin = false,
}: {
    initialActiveShift: TimeEntry | null;
    recentShifts: TimeEntry[];
    activeBooking: ActiveBooking | null;
    todayTimeEntry: TodayTimeEntry | null;
    breakPolicy: BreakPolicy | null;
    todayOvertimeRequests?: any[];
    totalHoursWorkedToday?: number;
    scheduledShiftHours?: number;
    isSupervisorOrAdmin?: boolean;
}) {
    const { toast } = useToast();
    const router = useRouter();
    const [portalTarget, setPortalTarget] = useState<Element | null>(null);
    const [isAcceptDispatchModalOpen, setIsAcceptDispatchModalOpen] = useState(false);

    // Overtime Request State
    const [overtimeRequests, setOvertimeRequests] = useState<any[]>(todayOvertimeRequests || []);
    const [respondingOtId, setRespondingOtId] = useState<string | null>(null);

    const handleRespondOvertime = async (requestId: string, action: 'approve' | 'reject') => {
        if (!activeBooking?.id) return;
        setRespondingOtId(requestId);
        try {
            const res = await fetch(`/api/bookings/${activeBooking.id}/overtime/${requestId}/respond`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action })
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Failed to respond to overtime request');
            }
            toast({
                title: action === 'approve' ? 'Overtime Approved! ✅' : 'Overtime Declined',
                description: action === 'approve'
                    ? `You are authorized for ${data.overtime_request?.requested_hours || ''} hours of overtime. You can now clock into your shift.`
                    : 'The supervisor has been notified.',
                variant: action === 'approve' ? 'default' : 'destructive',
            });
            setOvertimeRequests(prev => prev.map(r => r.id === requestId ? data.overtime_request : r));
            router.refresh();
        } catch (err: any) {
            toast({
                title: 'Error',
                description: err.message,
                variant: 'destructive',
            });
        } finally {
            setRespondingOtId(null);
        }
    };

    const pendingOtRequest = useMemo(
        () => overtimeRequests.find(r => r.status === 'Pending_Worker_Approval'),
        [overtimeRequests]
    );
    const hasApprovedOt = useMemo(
        () => overtimeRequests.some(r => r.status === 'Approved'),
        [overtimeRequests]
    );
    const approvedOtHours = useMemo(
        () => overtimeRequests.filter(r => r.status === 'Approved').reduce((acc, r) => acc + Number(r.requested_hours || 0), 0),
        [overtimeRequests]
    );
    const [justClockedOut, setJustClockedOut] = useState(false);

    // Dynamic scheduled hours for active shift
    const effectiveScheduledShiftHours = useMemo(() => {
        if (scheduledShiftHours === 0) return 0;
        if (activeBooking?.shift_start_time && activeBooking?.shift_end_time) {
            const dur = parseDurationFromTimes(activeBooking.shift_start_time, activeBooking.shift_end_time);
            if (dur !== null && dur > 0) return dur;
        }
        if (scheduledShiftHours !== undefined && scheduledShiftHours > 0) return scheduledShiftHours;
        return 8;
    }, [activeBooking?.shift_start_time, activeBooking?.shift_end_time, scheduledShiftHours]);



    useEffect(() => {
        setPortalTarget(document.getElementById("header-actions-portal"));
    }, []);

    // Project ID comes from the booking (no more manual project selector)
    const effectiveProjectId = activeBooking?.project?.id ?? "";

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

    // End Shift Early / Disruption Modal for Worker
    const [isEndShiftOpen, setIsEndShiftOpen] = useState(false);
    const [endShiftReasonCode, setEndShiftReasonCode] = useState<string>("convenience_leaving_early");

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
    }, [initialActiveShift]);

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
            if (action === "end_break" && state) {
                const breakStartISO = state.break_start || todayTimeEntry?.break_start || new Date().toISOString();
                const breakEndISO = new Date().toISOString();
                const breakMinutes = Math.max(1, Math.round((new Date(breakEndISO).getTime() - new Date(breakStartISO).getTime()) / 60000));
                
                // Parse existing breaks from notes
                let existingBreaks: Array<{ start: string; end: string; duration_minutes: number }> = [];
                const notesStr = state.notes || todayTimeEntry?.notes || "";
                const match = notesStr.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
                if (match && match[1]) {
                    try {
                        existingBreaks = JSON.parse(match[1]);
                    } catch {
                        existingBreaks = [];
                    }
                }
                existingBreaks.push({
                    start: breakStartISO,
                    end: breakEndISO,
                    duration_minutes: breakMinutes,
                });
                const cleanedNotes = notesStr.replace(/\[BREAKS_JSON:\[[\s\S]*?\]\]/g, "").trim();
                const updatedNotes = `${cleanedNotes ? cleanedNotes + " " : ""}[BREAKS_JSON:${JSON.stringify(existingBreaks)}]`;

                return {
                    ...state,
                    break_start: null,
                    break_end: breakEndISO,
                    total_break_minutes: (state.total_break_minutes || todayTimeEntry?.total_break_minutes || 0) + breakMinutes,
                    notes: updatedNotes,
                };
            }
            if (action === "start_travel" && state) return { ...state, travel_start: new Date().toISOString() };
            if (action === "end_travel" && state) return { ...state, travel_start: null };
            return state;
        }
    );

    const isOptimistic = optimisticActiveShift?.id === "temp_optimistic_id";

    // Supervisor No Show criteria (§12.1.1):
    // 1. Worker is currently clocked in
    // 2. Supervisor is off site (supervisor_on_site === false or activeBooking.supervisor_on_site !== true)
    // 3. Shift elapsed time >= 30 minutes (or scheduled shift start time was >= 30 minutes ago)
    const [currentTimeMs, setCurrentTimeMs] = useState<number>(() => Date.now());

    useEffect(() => {
        if (!optimisticActiveShift?.clock_in && !activeBooking) return;
        const intervalId = setInterval(() => {
            setCurrentTimeMs(Date.now());
        }, 15000); // Check periodic eligibility/access window every 15s without 1s render thrashing
        return () => clearInterval(intervalId);
    }, [optimisticActiveShift?.clock_in, activeBooking]);

    const isSupervisorNoShowEligible = useMemo(() => {
        if (!optimisticActiveShift || !activeBooking) return false;
        // Off site if explicitly false, or if supervisor_on_site is not true
        if (activeBooking.supervisor_on_site === true) return false;

        // Check if >= 30 minutes (1800000ms) have elapsed since worker clocked in
        if (optimisticActiveShift.clock_in) {
            const shiftElapsedMs = currentTimeMs - new Date(optimisticActiveShift.clock_in).getTime();
            if (shiftElapsedMs >= 30 * 60 * 1000) return true;
        }

        // Or check if >= 30 minutes past scheduled start time
        if (activeBooking.shift_start_time) {
            const [shH, shM] = activeBooking.shift_start_time.split(":").map(Number);
            const now = new Date(currentTimeMs);
            const schedStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), shH, shM || 0, 0);
            const minsPastStart = (currentTimeMs - schedStart.getTime()) / (1000 * 60);
            if (minsPastStart >= 30) return true;
        }

        return false;
    }, [optimisticActiveShift, activeBooking, currentTimeMs]);

    // Worker actual worked hours calculated live (read-only for worker modal)
    const currentActualHoursWorked = useMemo(() => {
        if (!optimisticActiveShift?.clock_in) return 0;
        const shiftElapsedSeconds = Math.max(0, Math.floor((currentTimeMs - new Date(optimisticActiveShift.clock_in).getTime()) / 1000));
        const totalMins = Math.max(0, Math.round((shiftElapsedSeconds / 60) - (optimisticActiveShift.total_break_minutes || 0)));
        return Math.max(0, Math.round((totalMins / 60) * 10) / 10);
    }, [optimisticActiveShift, currentTimeMs]);

    // Check whether the shift is already past its scheduled end time
    const isPastScheduledEnd = useMemo(() => {
        if (!optimisticActiveShift?.clock_in) return false;

        const clockInDate = new Date(optimisticActiveShift.clock_in);

        // 1. If active booking has a configured shift_start_time and shift_end_time
        if (activeBooking?.shift_end_time) {
            const endMins = parseMinutesFromTimeStr(activeBooking.shift_end_time);
            const startMins = parseMinutesFromTimeStr(activeBooking.shift_start_time);
            if (endMins !== null) {
                // Determine scheduled end timestamp anchored to the clock-in date
                const schedEnd = new Date(clockInDate.getFullYear(), clockInDate.getMonth(), clockInDate.getDate(), Math.floor(endMins / 60), endMins % 60, 0);
                
                // If overnight shift (end time is smaller than start time, e.g. 23:00 -> 07:00), end is on the following day
                if (startMins !== null && endMins <= startMins) {
                    schedEnd.setDate(schedEnd.getDate() + 1);
                } else if (clockInDate.getTime() > schedEnd.getTime()) {
                    // If worker clocked in after endMins on the same calendar day (unlikely unless late overnight clock-in), advance
                    // Keep schedEnd as anchored
                }

                if (currentTimeMs >= schedEnd.getTime()) {
                    return true;
                }
            }
        }

        // 2. If shift worked hours already reached or exceeded effective scheduled hours (e.g. 8h)
        if (effectiveScheduledShiftHours > 0 && currentActualHoursWorked >= effectiveScheduledShiftHours) {
            return true;
        }

        return false;
    }, [optimisticActiveShift, activeBooking, currentTimeMs, effectiveScheduledShiftHours, currentActualHoursWorked]);

    const [completedShiftFallback, setCompletedShiftFallback] = useState<any | null>(null);

    // Compute effective completed hours worked today so it doesn't show 0.0h if page has not reloaded
    const displayWorkedHours = useMemo(() => {
        if (completedShiftFallback?.worked_hours !== undefined && completedShiftFallback.worked_hours > 0) {
            return Math.round(completedShiftFallback.worked_hours * 10) / 10;
        }
        if (totalHoursWorkedToday > 0) return totalHoursWorkedToday;
        const entry = completedShiftFallback || (todayTimeEntry?.clock_out ? todayTimeEntry : null) || (recentShifts && recentShifts[0]?.clock_out ? recentShifts[0] : null);
        if (entry?.clock_in && entry?.clock_out) {
            const diffMs = new Date(entry.clock_out).getTime() - new Date(entry.clock_in).getTime();
            const rawMins = Math.max(0, Math.round(diffMs / 60000) - (entry.total_break_minutes || 0));
            // Corner-case: If worker clocked in and out within < 6 minutes (e.g. testing or quick early exit),
            // diffMs > 0 should show at least 0.1h rather than 0.0h
            const mins = (diffMs > 0 && rawMins === 0) ? 6 : rawMins;
            return Math.max(0.1, Math.round((mins / 60) * 10) / 10);
        }
        return 0;
    }, [totalHoursWorkedToday, completedShiftFallback, todayTimeEntry, recentShifts]);

    const isShiftCompletedToday = useMemo(() => {
        // If currently in an active shift, shift is in progress (not completed)
        if (optimisticActiveShift) return false;
        if (justClockedOut || completedShiftFallback) return true;
        if (todayTimeEntry && todayTimeEntry.clock_out) return true;
        if (totalHoursWorkedToday > 0) return true;

        // Check recent shifts: if any completed shift occurred today (local calendar date matching today)
        const localTodayDateString = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
        const hasRecentShiftCompletedToday = (recentShifts || []).some(s => {
            if (!s.clock_out) return false;
            const shiftDateStr = new Date(s.clock_in).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
            return shiftDateStr === localTodayDateString;
        });
        if (hasRecentShiftCompletedToday) return true;

        return false;
    }, [todayTimeEntry, totalHoursWorkedToday, optimisticActiveShift, justClockedOut, completedShiftFallback, recentShifts]);

    const effectiveTodayEntry = useMemo(() => {
        // Priority 1: If worker just clocked out or ended shift early in this session, completedShiftFallback is the ground truth
        if (!optimisticActiveShift && completedShiftFallback) {
            return completedShiftFallback;
        }

        // Priority 2: Active shift in progress
        if (optimisticActiveShift) {
            return {
                id: optimisticActiveShift.id,
                clock_in: optimisticActiveShift.clock_in,
                clock_out: optimisticActiveShift.clock_out,
                break_start: optimisticActiveShift.break_start,
                break_end: optimisticActiveShift.break_end,
                total_break_minutes: optimisticActiveShift.total_break_minutes || 0,
                status: optimisticActiveShift.status || 'Active',
                notes: optimisticActiveShift.notes ?? (todayTimeEntry?.notes || null),
            };
        }

        // Priority 3: Completed todayTimeEntry from SSR
        if (todayTimeEntry && todayTimeEntry.clock_out) {
            return todayTimeEntry;
        }

        // Priority 4: If todayTimeEntry is still open or missing, search recentShifts for any completed shift from today or matching this booking
        if (recentShifts && recentShifts.length > 0) {
            const todayDateStr = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
            const todayIsoDate = new Date().toISOString().split("T")[0];
            const matchingShift = recentShifts.find(s => {
                if (!s.clock_out) return false;
                const sDate = new Date(s.clock_in).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
                const sIso = new Date(s.clock_in).toISOString().split("T")[0];
                return sDate === todayDateStr || sIso === todayIsoDate || (activeBooking?.id && (s as any).booking_id === activeBooking.id);
            });
            if (matchingShift) {
                return {
                    id: matchingShift.id,
                    clock_in: matchingShift.clock_in,
                    clock_out: matchingShift.clock_out,
                    break_start: matchingShift.break_start || null,
                    break_end: matchingShift.break_end || null,
                    total_break_minutes: matchingShift.total_break_minutes || 0,
                    status: matchingShift.status || 'Pending_Verification',
                    notes: matchingShift.notes ?? null,
                    auto_approval_at: (matchingShift as any).auto_approval_at ?? null,
                };
            }
        }

        // Priority 5: Fall back to todayTimeEntry if it exists, else null
        return todayTimeEntry || null;
    }, [todayTimeEntry, optimisticActiveShift, completedShiftFallback, recentShifts, justClockedOut]);

    // State B: Worker has a scheduled shift today, but shift start is > 1 hour away.
    // In this state, timesheet is hidden and the Time Clock countdown / notice is shown.
    const isShiftMoreThanOneHourAway = useMemo(() => {
        // If worker is already clocked in or has completed a shift today, not State B
        if (optimisticActiveShift || isShiftCompletedToday) return false;
        if (!activeBooking) return false;

        // 1. Prioritize shift_start_time (local wall clock time at worker's location)
        // Avoids server-side UTC ISO serialization mismatches where 11:00 PM local becomes tomorrow UTC.
        if (activeBooking.shift_start_time) {
            const startMins = parseMinutesFromTimeStr(activeBooking.shift_start_time);
            if (startMins !== null) {
                const now = new Date(currentTimeMs);
                // Anchor to today
                const schedStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(startMins / 60), startMins % 60, 0);

                // Handle overnight / early morning shift crossing midnight:
                // If it's late evening (e.g. 11:00 PM) and shift starts early morning (e.g. 00:30 AM),
                // schedStart today was in the past, but the intended shift is tomorrow morning (+1 day).
                if (now.getHours() >= 20 && Math.floor(startMins / 60) <= 4) {
                    schedStart.setDate(schedStart.getDate() + 1);
                }

                const oneHourBeforeStart = schedStart.getTime() - 60 * 60 * 1000;

                // If now is already past shift start or within 1 hour before start, it is unlocked (return false)
                if (currentTimeMs >= oneHourBeforeStart) {
                    return false;
                }

                return true;
            }
        }

        // 2. Fall back to access_window.open if shift_start_time is unavailable
        if (activeBooking.access_window?.open) {
            return currentTimeMs < new Date(activeBooking.access_window.open).getTime();
        }

        return false;
    }, [optimisticActiveShift, isShiftCompletedToday, activeBooking, currentTimeMs]);

    // State C: Shift has already ended (or exceeded close cutoff) without worker clocking in.
    // In this state, clock-in is locked and a clear notice is shown.
    const isShiftExpired = useMemo(() => {
        if (optimisticActiveShift || isShiftCompletedToday) return false;
        if (!activeBooking?.shift_end_time) return false;

        const endMins = parseMinutesFromTimeStr(activeBooking.shift_end_time);
        if (endMins === null) return false;

        const now = new Date(currentTimeMs);
        let schedEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(endMins / 60), endMins % 60, 0);

        // If shift crosses midnight (start time > end time):
        if (activeBooking.shift_start_time) {
            const startMins = parseMinutesFromTimeStr(activeBooking.shift_start_time);
            if (startMins !== null && startMins > endMins) {
                // If now is after start, end time is tomorrow
                if (now.getHours() * 60 + now.getMinutes() >= startMins) {
                    schedEnd.setDate(schedEnd.getDate() + 1);
                }
            }
        }

        return currentTimeMs > schedEnd.getTime();
    }, [optimisticActiveShift, isShiftCompletedToday, activeBooking, currentTimeMs]);

    const clockInTime = optimisticActiveShift?.clock_in;

    // Determine if user can clock out (after taking a break, or after all required breaks, or if shift has no breaks required)
    const allRequiredBreaksCompleted = useMemo(() => {
        const requiredSections = getBreakSections(effectiveScheduledShiftHours, breakPolicy);
        // If the shift has no breaks required by policy, Clock Out is available immediately
        if (requiredSections.length === 0) return true;

        const parsed = parseBreaksFromEntry(effectiveTodayEntry);

        // Option A: Strictly require ALL breaks dictated by the break policy for this shift length
        const hasCompletedAllRequired = requiredSections.every((section) => {
            if (section.id === "break1") return Boolean(parsed.break1.end);
            if (section.id === "lunch") return Boolean(parsed.lunch.end);
            if (section.id === "break2") return Boolean(parsed.break2.end);
            return false;
        });

        return hasCompletedAllRequired;
    }, [effectiveScheduledShiftHours, breakPolicy, effectiveTodayEntry]);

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
            const gpsResult = await captureGps();
            gps = gpsResult.coords;
            setGpsStatus(gps ? "captured" : "denied");

            if (!gps && gpsResult.error) {
                toast({
                    title: "Location Notice",
                    description: gpsResult.error,
                    variant: "destructive",
                });
            }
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
                if (action === "clock_out") {
                    setJustClockedOut(true);
                    setCompletedShiftFallback({
                        id: optimisticActiveShift?.id || todayTimeEntry?.id || 'completed-shift',
                        clock_in: draftData?.clock_in || optimisticActiveShift?.clock_in || todayTimeEntry?.clock_in || new Date().toISOString(),
                        clock_out: draftData?.clock_out || new Date().toISOString(),
                        break_start: null,
                        break_end: null,
                        total_break_minutes: draftData?.total_break_minutes ?? (optimisticActiveShift?.total_break_minutes || todayTimeEntry?.total_break_minutes || 0),
                        status: 'Pending_Verification',
                        notes: optimisticActiveShift?.notes || todayTimeEntry?.notes || null,
                    });
                }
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
            // Parse draft clock-in and clock-out using local calendar components from original clock_in
            const baseClockIn = new Date(optimisticActiveShift.clock_in);
            const [inH, inM] = draftClockIn.split(":").map(Number);
            const [outH, outM] = draftClockOut.split(":").map(Number);

            const inDate = new Date(
                baseClockIn.getFullYear(),
                baseClockIn.getMonth(),
                baseClockIn.getDate(),
                inH,
                inM,
                0,
                0
            );

            let outDate = new Date(
                baseClockIn.getFullYear(),
                baseClockIn.getMonth(),
                baseClockIn.getDate(),
                outH,
                outM,
                0,
                0
            );

            // If outDate is earlier than inDate (e.g. shift crossed midnight from 11pm to 3am), advance outDate by 1 day
            if (outDate.getTime() < inDate.getTime()) {
                outDate = new Date(outDate.getTime() + 24 * 60 * 60 * 1000);
            }

            await handleAction("clock_out", undefined, {
                clock_in: inDate.toISOString(),
                clock_out: outDate.toISOString(),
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
            {/* Hidden file input for clock-in photo verification */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileChange}
            />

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
                    {isSupervisorOrAdmin && (
                        <Link href="/app/supervisor">
                            <Button
                                size="sm"
                                variant="outline"
                                className="bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 font-bold text-xs gap-1.5 shadow-xs"
                            >
                                <HardHat size={14} className="text-amber-600" />
                                Supervisor Portal
                            </Button>
                        </Link>
                    )}
                    {activeBooking ? (
                        <Button
                            size="sm"
                            onClick={() => {
                                const otherCoId = activeBooking.borrower_company_id || activeBooking.lender_company_id || "";
                                const wId = activeBooking.worker_id || "";
                                router.push(`/app/messages?other_company_id=${otherCoId}&worker_id=${wId}&booking_id=${activeBooking.id}`);
                            }}
                            className="h-8 sm:h-8.5 px-2.5 sm:px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
                            title="Open Message Thread"
                        >
                            <MessageSquare size={13} className="shrink-0" />
                            <span>Message Thread</span>
                        </Button>
                    ) : null}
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
                                <h2 className="text-xl font-bold text-gray-900 mb-2">No Scheduled Shifts</h2>
                                <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                    The Time Clock will appear prior to a scheduled shift.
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
                                            {(() => {
                                                const todayYMD = new Date().toISOString().split("T")[0];
                                                const startStr = activeBooking.start_date;
                                                const endStr = activeBooking.end_date || activeBooking.start_date;
                                                
                                                const formatBookingDate = (dStr: string) => {
                                                    const [y, m, d] = dStr.split("-").map(Number);
                                                    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                                                };

                                                if (startStr && endStr) {
                                                    if (startStr === endStr) {
                                                        const formatted = formatBookingDate(startStr);
                                                        return startStr === todayYMD ? `Today, ${formatted}` : formatted;
                                                    }
                                                    if (startStr <= todayYMD && endStr >= todayYMD) {
                                                        const todayFormatted = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                                                        return `Today, ${todayFormatted}`;
                                                    }
                                                    return `${formatBookingDate(startStr)} – ${formatBookingDate(endStr)}`;
                                                }
                                                return new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                                            })()}
                                            {activeBooking.shift_start_time && activeBooking.shift_end_time && (
                                                <span className="ml-1 text-text-tertiary">
                                                    ({formatScheduledTime(activeBooking.shift_start_time)} – {formatScheduledTime(activeBooking.shift_end_time)})
                                                </span>
                                            )}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <span className="text-xs font-semibold text-primary bg-white border border-primary/20 px-2.5 py-1 rounded-full shadow-sm">
                                        Active Booking
                                    </span>
                                    {activeBooking.supervisor_on_site !== undefined && (
                                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1 ${
                                            activeBooking.supervisor_on_site 
                                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                                                : "bg-amber-50 text-amber-700 border border-amber-200"
                                        }`}>
                                            <span className={`h-1.5 w-1.5 rounded-full ${
                                                activeBooking.supervisor_on_site ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
                                            }`} />
                                            {activeBooking.supervisor_on_site ? "Supervisor On Site" : "Supervisor Off Site"}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                {/* ── Pending Overtime Request Banner ── */}
                {pendingOtRequest && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-sm space-y-3">
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="h-9 w-9 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700">
                                    <Clock size={20} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900">Overtime Request</h3>
                                    <p className="text-xs text-amber-800">
                                        {pendingOtRequest.requester?.full_name || "Supervisor"} requested <span className="font-bold">{pendingOtRequest.requested_hours} hours</span> of overtime.
                                    </p>
                                </div>
                            </div>
                            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                                Response Required
                            </span>
                        </div>

                        <div className="bg-white/90 rounded-lg p-2.5 border border-amber-200 text-xs grid grid-cols-2 gap-2">
                            <div>
                                <span className="text-text-tertiary">OT Rate:</span>
                                <span className="font-semibold text-gray-900 ml-1">${Number(pendingOtRequest.overtime_rate).toFixed(2)}/hr</span>
                            </div>
                            <div>
                                <span className="text-text-tertiary">Est. Worker Payout:</span>
                                <span className="font-semibold text-emerald-700 ml-1">${(Number(pendingOtRequest.worker_payout_amount_cents) / 100).toFixed(2)}</span>
                            </div>
                            {pendingOtRequest.notes && (
                                <div className="col-span-2 text-text-secondary italic">
                                    &ldquo;{pendingOtRequest.notes}&rdquo;
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                            <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5 flex-1 shadow-sm"
                                disabled={respondingOtId === pendingOtRequest.id}
                                onClick={() => handleRespondOvertime(pendingOtRequest.id, 'approve')}
                            >
                                {respondingOtId === pendingOtRequest.id ? <Loader2 size={14} className="animate-spin mr-1" /> : <Check size={14} />}
                                Accept Overtime
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                className="border-red-200 text-red-700 hover:bg-red-50 flex-1"
                                disabled={respondingOtId === pendingOtRequest.id}
                                onClick={() => handleRespondOvertime(pendingOtRequest.id, 'reject')}
                            >
                                <X size={14} className="mr-1" />
                                Decline
                            </Button>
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

                                {/* Supervisor No Show Warning & One-Click Report Banner */}
                                {isSupervisorNoShowEligible && (
                                    <div className="mb-6 rounded-xl border border-red-200 bg-red-50/90 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                                        <div className="flex items-center gap-2.5">
                                            <div className="h-8 w-8 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0 text-red-700">
                                                <UserX size={18} />
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-red-900">Supervisor Off-Site (30+ Minutes)</p>
                                                <p className="text-[11px] text-red-700">No supervisor has checked into this project. You may report this shift as a Supervisor No Show.</p>
                                            </div>
                                        </div>
                                        <Button
                                            size="sm"
                                            className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-xs px-3.5 py-1.5 h-8 flex-shrink-0 gap-1.5 active:scale-95 transition-all"
                                            onClick={() => {
                                                setEndShiftReasonCode("supervisor_no_show");
                                                setIsEndShiftOpen(true);
                                            }}
                                        >
                                            <UserX size={14} /> Report Supervisor No Show
                                        </Button>
                                    </div>
                                )}

                                <div className="flex flex-col items-center justify-center py-10">
                                    <div className="text-7xl font-mono font-bold text-gray-900 tracking-wider">
                                        <ElapsedShiftTimer clockInTime={optimisticActiveShift.clock_in} />
                                    </div>
                                    <div className="mt-4 text-center space-y-1">
                                        <p className="text-gray-900 font-semibold text-sm">
                                            Clocked In:{" "}
                                            {new Date(optimisticActiveShift.clock_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                        </p>
                                        {(activeBooking?.shift_start_time || activeBooking?.shift_end_time) && (
                                            <p className="text-xs text-text-tertiary">
                                                Scheduled Shift: {formatScheduledTime(activeBooking.shift_start_time) || "—"} – {formatScheduledTime(activeBooking.shift_end_time) || "—"}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Controls */}
                                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 mt-6 w-full max-w-full">
                                    {/* 1. Take Break / End Break OR Clock Out (when breaks completed or shift is past scheduled end) */}
                                    {optimisticActiveShift.break_start ? (
                                        <Button
                                            size="lg"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs sm:text-sm shadow-sm transition-all active:scale-95"
                                            onClick={() => handleAction("end_break")}
                                        >
                                            <Coffee size={16} className="mr-1.5 shrink-0" /> End Break
                                        </Button>
                                    ) : (allRequiredBreaksCompleted || isPastScheduledEnd) ? (
                                        <Button
                                            size="lg"
                                            variant="destructive"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 shadow-sm font-medium text-xs sm:text-sm transition-all active:scale-95"
                                            onClick={openDraftMode}
                                        >
                                            <LogOut size={16} className="mr-1.5 shrink-0" /> Clock Out
                                        </Button>
                                    ) : (
                                        <Button
                                            size="lg"
                                            variant="outline"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 font-medium text-xs sm:text-sm shadow-sm transition-all active:scale-95"
                                            onClick={() => handleAction("start_break")}
                                            disabled={!!optimisticActiveShift.travel_start}
                                        >
                                            <Coffee size={16} className="mr-1.5 shrink-0" /> Take Break
                                        </Button>
                                    )}

                                    {/* 2. Start Travel / End Travel */}
                                    {optimisticActiveShift.travel_start ? (
                                        <Button
                                            size="lg"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs sm:text-sm shadow-sm transition-all active:scale-95"
                                            onClick={() => handleAction("end_travel")}
                                        >
                                            <MapPin size={16} className="mr-1.5 shrink-0" /> End Travel
                                        </Button>
                                    ) : (
                                        <Button
                                            size="lg"
                                            variant="outline"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100 font-medium text-xs sm:text-sm shadow-sm transition-all active:scale-95"
                                            onClick={() => handleAction("start_travel")}
                                            disabled={!!optimisticActiveShift.break_start}
                                        >
                                            <MapPin size={16} className="mr-1.5 shrink-0" /> Start Travel
                                        </Button>
                                    )}

                                    {/* 3. End Shift Early (only displayed while shift is still ongoing before scheduled end) */}
                                    {!isPastScheduledEnd && (
                                        <Button
                                            size="lg"
                                            variant="outline"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 font-medium text-xs sm:text-sm shadow-sm transition-all active:scale-95 gap-1.5"
                                            onClick={() => {
                                                setEndShiftReasonCode("convenience_leaving_early");
                                                setIsEndShiftOpen(true);
                                            }}
                                        >
                                            <AlertCircle size={16} className="text-amber-600 shrink-0" /> End Shift Early
                                        </Button>
                                    )}
                                </div>

                                {/* End Shift Early Modal for Worker (§12.3 & §15) */}
                                {activeBooking && isEndShiftOpen && (
                                    <EndBookingModal
                                        booking={activeBooking}
                                        open={isEndShiftOpen}
                                        onOpenChange={setIsEndShiftOpen}
                                        userRole="worker"
                                        scheduledHours={effectiveScheduledShiftHours}
                                        actualHoursWorked={currentActualHoursWorked}
                                        initialReasonCode={endShiftReasonCode}
                                        onSuccess={(submittedActualHours?: number) => {
                                            startTransition(() => {
                                                addOptimisticAction({ action: "clock_out" });
                                            });
                                            setJustClockedOut(true);
                                            const resolvedWorkedHours = (submittedActualHours !== undefined && submittedActualHours > 0)
                                                ? submittedActualHours
                                                : currentActualHoursWorked > 0
                                                ? currentActualHoursWorked
                                                : 0.1;
                                            setCompletedShiftFallback({
                                                id: optimisticActiveShift?.id || todayTimeEntry?.id || 'completed-shift',
                                                clock_in: optimisticActiveShift?.clock_in || todayTimeEntry?.clock_in || new Date().toISOString(),
                                                clock_out: new Date().toISOString(),
                                                break_start: null,
                                                break_end: null,
                                                total_break_minutes: optimisticActiveShift?.total_break_minutes || todayTimeEntry?.total_break_minutes || 0,
                                                status: 'Pending_Verification',
                                                notes: optimisticActiveShift?.notes || todayTimeEntry?.notes || null,
                                                worked_hours: resolvedWorkedHours,
                                            });
                                            router.refresh();
                                        }}
                                    />
                                )}

                                {/* Review Timesheet (Draft Mode) Dialog */}
                                <Dialog open={isDraftModeOpen} onOpenChange={setIsDraftModeOpen}>
                                    <DialogContent className="sm:max-w-[425px]">
                                        <DialogHeader>
                                            <DialogTitle>Review Timesheet (Clock Out)</DialogTitle>
                                            <p className="text-xs text-text-tertiary mt-1">
                                                You can clock out at any time. Early clock-outs are permitted and recorded accurately.
                                            </p>
                                        </DialogHeader>
                                        <form onSubmit={handleDraftModeSubmit} className="space-y-4 py-4">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label>Clock In</Label>
                                                    <Input type="time" required value={draftClockIn} onChange={(e) => setDraftClockIn(e.target.value)} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Clock Out</Label>
                                                    <Input type="time" required value={draftClockOut} onChange={(e) => setDraftClockOut(e.target.value)} />
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Total Break Time (Minutes)</Label>
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    value={draftBreakMins}
                                                    onChange={(e) => setDraftBreakMins(parseInt(e.target.value) || 0)}
                                                    required
                                                />
                                            </div>
                                            <DialogFooter className="pt-4 flex gap-2 sm:justify-end">
                                                <Button type="button" variant="outline" onClick={() => setIsDraftModeOpen(false)}>
                                                    Cancel
                                                </Button>
                                                <Button type="submit" disabled={draftSubmitting} className="bg-red-600 text-white hover:bg-red-700">
                                                    {draftSubmitting ? (
                                                        <>
                                                            <Loader2 size={16} className="animate-spin mr-2" />
                                                            {gpsStatus === "capturing" ? "Acquiring GPS..." : "Clocking Out..."}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <LogOut size={16} className="mr-2" />
                                                            Confirm & Clock Out
                                                        </>
                                                    )}
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </>
                        ) : activeBooking ? (
                            /* ── BOOKING EXISTS, NOT CLOCKED IN ── */
                            isShiftCompletedToday && !hasApprovedOt ? (
                                /* Regular shift already completed & clocked out */
                                <div className="flex flex-col items-center justify-center pb-0 text-center py-6">
                                    <div className="h-14 w-14 rounded-full bg-blue-50 flex items-center justify-center mb-3">
                                        <CheckCircle2 size={30} className="text-blue-600" />
                                    </div>
                                    <h2 className="text-xl font-bold text-gray-900 mb-2">
                                        Shift Completed for Today ({displayWorkedHours.toFixed(1)}h worked)
                                    </h2>
                                    <p className="text-text-secondary mb-4 max-w-sm text-sm">
                                        You have clocked out of your shift for today. If your supervisor asks you to return or work overtime, they will request it through the app. Once approved, you can clock back in.
                                    </p>
                                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 max-w-xs text-center">
                                        Clock-in will unlock automatically if additional hours or overtime are authorized.
                                    </div>
                                </div>
                            ) : isShiftCompletedToday && hasApprovedOt ? (
                                /* Overtime approved -> worker can clock back in! */
                                <div className="flex flex-col items-center justify-center pb-0 text-center py-4">
                                    <div className="h-16 w-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-4">
                                        <Clock size={36} className="text-emerald-600" />
                                    </div>
                                    <h2 className="text-xl font-bold text-gray-900 mb-1">Overtime Shift Authorized</h2>
                                    <span className="text-xs font-semibold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full mb-3">
                                        +{approvedOtHours}h Approved Overtime
                                    </span>
                                    <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                        You are authorized to clock back into your shift for overtime work.
                                    </p>

                                    <div className="flex flex-col sm:flex-row items-center gap-3">
                                        <Button
                                            className="h-14 px-8 text-base font-medium shadow-sm transition-all active:scale-95 bg-emerald-600 hover:bg-emerald-700 text-white"
                                            onClick={handleClockInClick}
                                            disabled={uploadingPhoto || activeBooking.insurance_status === 'Pending_Verification'}
                                        >
                                            {uploadingPhoto ? (
                                                <><Loader2 size={20} className="mr-2 animate-spin" /> Uploading...</>
                                            ) : (
                                                <><Play size={20} className="mr-2" /> Take Photo &amp; Clock In (Overtime)</>
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                /* Regular clock-in (morning start or mid-day resume) */
                                <div className="flex flex-col items-center justify-center pb-0 text-center">
                                    <div className="h-16 w-16 rounded-full bg-primary/8 border border-primary/15 flex items-center justify-center mb-4">
                                        <Clock size={36} className="text-primary" />
                                    </div>
                                    <h2 className="text-xl font-bold text-gray-900 mb-2">
                                        Ready to Start?
                                    </h2>
                                    <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                        <span className="font-semibold">{activeBooking.project?.name}</span> shift is active today.
                                    </p>

                                    {/* Awaiting Full Acceptance (Company or Employee) */}
                                    {((activeBooking as any).company_signed === false || activeBooking.worker_signed === false) && (
                                        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 mb-6 max-w-md text-center">
                                            <p className="text-sm font-bold text-amber-950 flex items-center justify-center gap-1.5">
                                                <AlertCircle size={16} className="text-amber-700" />
                                                {(activeBooking as any).company_signed === false && activeBooking.worker_signed === false
                                                    ? "Full Acceptance Required"
                                                    : (activeBooking as any).company_signed === false
                                                    ? "Awaiting Company Approval"
                                                    : "Dispatch Acceptance Required"}
                                            </p>
                                            <p className="text-xs text-amber-800 mt-1 mb-3">
                                                {(activeBooking as any).company_signed === false && activeBooking.worker_signed === false
                                                    ? "This booking requires approval from both your company and you before the time clock activates."
                                                    : (activeBooking as any).company_signed === false
                                                    ? "Your lending company admin must review and approve this booking before clock-in activates."
                                                    : "You must review and accept this dispatch assignment before clocking in."}
                                            </p>
                                            {activeBooking.worker_signed === false && (
                                                <div className="flex items-center justify-center gap-2">
                                                    <Button
                                                        size="sm"
                                                        className="bg-primary hover:bg-primary/90 text-white font-semibold rounded-full shadow-xs text-xs px-4 py-2"
                                                        onClick={() => setIsAcceptDispatchModalOpen(true)}
                                                    >
                                                        <Check size={14} className="mr-1.5" /> Review &amp; Accept
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 font-semibold rounded-full text-xs px-4 py-2"
                                                        onClick={() => setIsAcceptDispatchModalOpen(true)}
                                                    >
                                                        Decline
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {activeBooking.worker_signed !== false && activeBooking.insurance_status === 'Pending_Verification' && (
                                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 max-w-md text-center">
                                            <p className="text-sm font-semibold text-amber-900">
                                                Waiting on {(activeBooking as any).lender_company?.name || "Lending Company"} Admin to verify counterparty insurance
                                            </p>
                                            <p className="text-xs text-amber-700 mt-1">
                                                The counterparty uploaded their COI during quiet hours. Clock-in will unlock immediately once approved.
                                            </p>
                                        </div>
                                    )}

                                    {activeBooking.worker_signed !== false && isShiftMoreThanOneHourAway && (
                                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 max-w-md text-center">
                                            <p className="text-sm font-semibold text-blue-900">
                                                Shift Starts at {formatScheduledTime(activeBooking.shift_start_time) || "Scheduled Time"}
                                            </p>
                                            <p className="text-xs text-blue-700 mt-1">
                                                The Time Clock will unlock 1 hour prior to your scheduled shift start time.
                                            </p>
                                        </div>
                                    )}

                                    {activeBooking.worker_signed !== false && isShiftExpired && (
                                        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 mb-6 max-w-md text-center">
                                            <p className="text-sm font-bold text-amber-950 flex items-center justify-center gap-1.5">
                                                <Clock size={16} className="text-amber-700" />
                                                Shift Ended at {formatScheduledTime(activeBooking.shift_end_time) || "Scheduled Time"}
                                            </p>
                                            <p className="text-xs text-amber-800 mt-1">
                                                This shift has ended. Clock-in is closed for unstarted past shifts.
                                            </p>
                                        </div>
                                    )}

                                    <div className="flex flex-col sm:flex-row items-center gap-3">
                                        <Button
                                            className="h-14 px-8 text-base font-medium shadow-sm transition-all active:scale-95"
                                            onClick={handleClockInClick}
                                            disabled={uploadingPhoto || (activeBooking as any).company_signed === false || activeBooking.worker_signed === false || activeBooking.insurance_status === 'Pending_Verification' || isShiftMoreThanOneHourAway || isShiftExpired}
                                        >
                                            {uploadingPhoto ? (
                                                <><Loader2 size={20} className="mr-2 animate-spin" /> Uploading...</>
                                            ) : (
                                                <><Play size={20} className="mr-2" /> Take Photo &amp; Clock In</>
                                            )}
                                        </Button>

                                        {!isShiftExpired && (
                                            <Button
                                                variant="outline"
                                                className="h-14 px-6 text-sm font-medium border-amber-200 text-amber-800 bg-amber-50 hover:bg-amber-100 shadow-sm"
                                                onClick={() => setIsSickModalOpen(true)}
                                            >
                                                <Thermometer size={18} className="mr-2 text-amber-600" />
                                                Report As Sick
                                            </Button>
                                        )}
                                    </div>

                                    {/* Sick Report Modal Dialog — Legal.md §7 */}
                                    <Dialog open={isSickModalOpen} onOpenChange={setIsSickModalOpen}>
                                        <DialogContent className="sm:max-w-[425px]">
                                            <DialogHeader>
                                                <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                                                    <Thermometer className="h-5 w-5 text-amber-600" />
                                                    Report Absence / Illness
                                                </DialogTitle>
                                                <DialogDescription className="text-xs text-text-secondary leading-relaxed text-left pt-1">
                                                    Reporting sick logs your absence for today&apos;s shift. Your lending employer and project supervisor will receive immediate notification.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <div className="space-y-4 py-3">
                                                <div className="space-y-1.5 text-left">
                                                    <Label className="text-xs font-semibold text-gray-700">Optional Notes / Reason</Label>
                                                    <Input
                                                        placeholder="e.g., Flu / Medical appointment"
                                                        value={sickReason}
                                                        onChange={(e) => setSickReason(e.target.value)}
                                                        className="h-9 text-xs"
                                                    />
                                                </div>
                                            </div>
                                            <DialogFooter className="flex gap-2 sm:justify-end pt-2">
                                                <Button type="button" variant="outline" size="sm" onClick={() => setIsSickModalOpen(false)}>
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={reportingSick}
                                                    onClick={handleReportSick}
                                                    className="bg-amber-600 hover:bg-amber-700 text-white font-medium"
                                                >
                                                    {reportingSick ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
                                                    Confirm &amp; Report Sick
                                                </Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            )
                        ) : (
                            /* ── NO ACTIVE BOOKING ── */
                            <div className="flex flex-col items-center justify-center pb-0 text-center">
                                <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                                    <Calendar size={36} className="text-text-tertiary" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-2">No Scheduled Shifts</h2>
                                <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                    The Time Clock will appear prior to a scheduled shift.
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

                {/* ── Timesheet Panel (shown when booking exists and shift is not > 1 hour away) ── */}
                {activeBooking && !isShiftMoreThanOneHourAway && (
                    <TimesheetPanel
                        timeEntry={effectiveTodayEntry}
                        booking={activeBooking}
                        breakPolicy={breakPolicy}
                        isActiveShift={!!optimisticActiveShift}
                        scheduledShiftHours={effectiveScheduledShiftHours}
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

            {/* Worker Acceptance Modal for Active Booking */}
            {isAcceptDispatchModalOpen && activeBooking && (
                <BookingApprovalModal
                    booking={{
                        ...activeBooking,
                        is_worker: true,
                        worker_signed: false,
                    }}
                    isOpen={isAcceptDispatchModalOpen}
                    onClose={() => setIsAcceptDispatchModalOpen(false)}
                    onSuccess={() => {
                        setIsAcceptDispatchModalOpen(false);
                        toast({
                            title: "Dispatch Accepted! ✅",
                            description: "Your dispatch agreement is confirmed. Time Clock is now unlocked.",
                        });
                        router.refresh();
                    }}
                    onDecline={() => {
                        setIsAcceptDispatchModalOpen(false);
                        toast({
                            title: "Dispatch Declined",
                            description: "You have declined this dispatch assignment.",
                        });
                        router.refresh();
                    }}
                    userId={activeBooking.worker_id || ""}
                    isAdminOrManager={false}
                />
            )}
        </div>
    );
}
