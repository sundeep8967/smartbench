"use client";

import { useState, useOptimistic, useEffect, useMemo, startTransition, useRef } from "react";
import { createPortal } from "react-dom";
import { timeClockAction, reportSickAction } from "./actions";
import { savePendingAction, getPendingActions, removePendingAction } from "@/lib/offline-sync";
import { SwRegister } from "@/components/pwa/sw-register";
import { captureFreshGps, evaluateGeofence, type GeofenceVerdict } from "@/lib/utils/geofence";
import {
    cacheTimeClockContext,
    savePendingPunchEvent,
    listPendingPunchEvents,
    removePendingPunchEvent,
    compressImageToBlob,
} from "@/lib/offline/time-clock-db";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Coffee, LogOut, Clock, Play, Loader2, MapPin, MapPinOff,
    Building2, Calendar, ChevronRight, AlertCircle, Thermometer,
    CheckCircle2, Check, X, UserX, MessageSquare, ExternalLink, Pencil
} from "lucide-react";
import { PixelatedImage } from "@/components/ui/pixelated-image";
import { splitProjectAddress, buildProjectMapsUrl } from "@/lib/utils/format-location";
import { useToast, toast } from "@/components/ui/use-toast";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import TimesheetPanel, {
    type TodayTimeEntry,
    type ActiveBooking,
    DEFAULT_POLICY,
    getBreakSections,
    parseBreaksFromEntry,
    isoTo12h,
    TimeFieldDisplay,
    EditTimeDialog
} from "./TimesheetPanel";
import { EndBookingModal } from "@/components/dashboard/bookings/end-booking-modal";
import { BookingApprovalModal } from "@/components/bookings/booking-approval-modal";
import { calcScheduledBreakBreakdown, calcNonBillableBreakMinutes, calcBillableAndNonBillableFromElapsed } from "@/lib/utils/break-policy";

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

export function formatTime12(t?: string | null): string | null {
    if (!t) return null;
    const clean = String(t).trim();
    if (clean.includes("AM") || clean.includes("PM")) {
        const parts = clean.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (parts) {
            return `${parts[1].padStart(2, '0')}:${parts[2]} ${parts[3].toUpperCase()}`;
        }
        return clean;
    }
    const [hStr, mStr] = clean.split(':');
    const h = parseInt(hStr, 10);
    const m = mStr || '00';
    if (isNaN(h)) return null;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${m.slice(0, 2)} ${ampm}`;
}

export function computeShiftHours(startStr?: string | null, endStr?: string | null): number | null {
    if (!startStr || !endStr) return null;
    const [sh, sm] = startStr.split(':').map(Number);
    const [eh, em] = endStr.split(':').map(Number);
    if (isNaN(sh) || isNaN(eh)) return null;
    let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
    if (elapsed < 0) elapsed += 24 * 60;
    const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
    const netMins = Math.max(0, elapsed - unpaid);
    return Math.round((netMins / 60) * 10) / 10;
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

// ─── Isolated Live Wall Clock Component ───────────────────────────────────────────
// Updates once per second to display accurate live digital wall clock time (HH:MM:SS AM/PM)
// without re-rendering the whole TimeClockClient page.
function LiveDigitalClock({ showDate = true }: { showDate?: boolean }) {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const id = setInterval(() => {
            setNow(new Date());
        }, 1000);
        return () => clearInterval(id);
    }, []);

    const dateFormatted = now.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
    });

    let hours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    const hoursStr = String(hours).padStart(2, "0");

    return (
        <div className="flex flex-col items-center justify-center text-center">
            {showDate && (
                <p className="text-xs sm:text-sm font-medium text-gray-500 mb-2">
                    {dateFormatted}
                </p>
            )}
            <div className="flex items-baseline justify-center gap-1 sm:gap-2">
                <span className="text-4xl sm:text-5xl font-black tracking-tight text-gray-950 font-mono">
                    {hoursStr}:{minutes}
                </span>
                <span className="text-xl sm:text-2xl font-black text-gray-950 font-mono">
                    :{seconds}
                </span>
                <span className="text-2xl sm:text-3xl font-black text-gray-950 ml-1">
                    {ampm}
                </span>
            </div>
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mt-1.5">
                Current Time
            </p>
        </div>
    );
}

// ─── Isolated Shift / Break Timer Component ─────────────────────────────────────
// Encapsulates the 1-second interval inside its own component so timer ticks
// never trigger re-renders of TimeClockClient or its parent tree.
function ElapsedShiftTimer({ clockInTime, label = "Hours This Shift" }: { clockInTime?: string | null; label?: string }) {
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

    const hrsStr = Math.floor(seconds / 3600).toString().padStart(2, "0");
    const minsStr = Math.floor((seconds % 3600) / 60).toString().padStart(2, "0");
    const secsStr = (seconds % 60).toString().padStart(2, "0");

    return (
        <div className="flex flex-col items-center justify-center text-center">
            <div className="flex items-baseline justify-center gap-0.5 sm:gap-1">
                <span className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-gray-950">
                    {hrsStr}:{minsStr}
                </span>
                <span className="text-2xl sm:text-3xl font-black font-mono text-gray-950">
                    :{secsStr}
                </span>
            </div>
            <span className="text-xs font-semibold text-gray-600 mt-2 tracking-wide">
                {label}
            </span>
        </div>
    );
}

// ─── Component ────────────────────────────────────────────────────────────────

const EMPTY_ARRAY: any[] = [];

export default function TimeClockClient({
    initialActiveShift,
    recentShifts,
    activeBooking,
    todayTimeEntry,
    breakPolicy,
    todayOvertimeRequests = EMPTY_ARRAY,
    totalHoursWorkedToday = 0,
    scheduledShiftHours = 8,
    isSupervisorOrAdmin = false,
    companyTimezone,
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
    companyTimezone?: string;
}) {
    const { toast } = useToast();
    const router = useRouter();
    const [portalTarget, setPortalTarget] = useState<Element | null>(null);
    const [isAcceptDispatchModalOpen, setIsAcceptDispatchModalOpen] = useState(false);

    const effectiveTimezone = useMemo(() => {
        if (companyTimezone) return companyTimezone;
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago";
        } catch {
            return "America/Chicago";
        }
    }, [companyTimezone]);

    const formatDateInTz = (dateInput: number | Date, tz: string): string => {
        try {
            return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
                typeof dateInput === "number" ? new Date(dateInput) : dateInput
            );
        } catch {
            const d = typeof dateInput === "number" ? new Date(dateInput) : dateInput;
            const p = (n: number) => String(n).padStart(2, "0");
            return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
        }
    };

    // Overtime Request State
    const [overtimeRequests, setOvertimeRequests] = useState<any[]>(todayOvertimeRequests || []);
    useEffect(() => {
        setOvertimeRequests(todayOvertimeRequests || []);
    }, [todayOvertimeRequests]);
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
    const clockOutFileInputRef = useRef<HTMLInputElement>(null);
    const autoClockInTriggeredRef = useRef<boolean>(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [photoCaptureMode, setPhotoCaptureMode] = useState<"clock_in" | "im_here" | "clock_out">("clock_in");

    // Worker On-Site Check-in ("I'm Here") and Early Start states
    const [isCheckedInOnSite, setIsCheckedInOnSite] = useState<boolean>(Boolean(activeBooking?.worker_checked_in));
    const [checkedInOnSiteAt, setCheckedInOnSiteAt] = useState<string | null>(activeBooking?.worker_checked_in_at || null);
    const [checkedInOnSitePhotoUrl, setCheckedInOnSitePhotoUrl] = useState<string | null>(activeBooking?.worker_checked_in_photo_url || null);
    const [checkedInOnSiteGps, setCheckedInOnSiteGps] = useState<GpsCoords | null>(activeBooking?.worker_checked_in_gps || null);
    const [earlyStartRequested, setEarlyStartRequested] = useState<boolean>(Boolean(activeBooking?.early_start_requested));
    const [earlyStartRequester, setEarlyStartRequester] = useState<string>(activeBooking?.early_start_requested_by || "Supervisor");
    const [acceptingEarlyStart, setAcceptingEarlyStart] = useState<boolean>(false);

    useEffect(() => {
        setIsCheckedInOnSite(Boolean(activeBooking?.worker_checked_in));
        setCheckedInOnSiteAt(activeBooking?.worker_checked_in_at || null);
        setCheckedInOnSitePhotoUrl(activeBooking?.worker_checked_in_photo_url || null);
        setCheckedInOnSiteGps(activeBooking?.worker_checked_in_gps || null);
        setEarlyStartRequested(Boolean(activeBooking?.early_start_requested));
        setEarlyStartRequester(activeBooking?.early_start_requested_by || "Supervisor");
    }, [
        activeBooking?.id,
        activeBooking?.worker_checked_in,
        activeBooking?.worker_checked_in_at,
        activeBooking?.worker_checked_in_photo_url,
        activeBooking?.worker_checked_in_gps,
        activeBooking?.early_start_requested,
        activeBooking?.early_start_requested_by,
    ]);

    // Draft Mode (Clock Out review)
    const [isDraftModeOpen, setIsDraftModeOpen] = useState(false);
    const [isDraftEditing, setIsDraftEditing] = useState(false);
    const [draftClockIn, setDraftClockIn] = useState("");
    const [draftClockOut, setDraftClockOut] = useState("");
    const [draftBreakSlots, setDraftBreakSlots] = useState<Record<"break1" | "lunch" | "break2", { start: string; end: string }>>({
        break1: { start: "", end: "" },
        lunch: { start: "", end: "" },
        break2: { start: "", end: "" },
    });
    const [draftBreakMins, setDraftBreakMins] = useState<number>(0);
    const [draftTravelMins, setDraftTravelMins] = useState<number>(0);
    const [draftSubmitting, setDraftSubmitting] = useState(false);
    const hasDraftBreaksEditedRef = useRef(false);
    const clockOutInitiatedAtRef = useRef<string | null>(null);
    const initialDraftClockInRef = useRef<string>("");
    const initialDraftClockOutRef = useRef<string>("");
    const pendingClockOutDraftRef = useRef<{
        clock_in?: string;
        clock_out?: string;
        system_clock_out?: string;
        total_break_minutes?: number;
        travel_duration_minutes?: number;
        notes?: string;
    } | null>(null);

    // Sick Report Modal (Legal.md §7)
    const [isSickModalOpen, setIsSickModalOpen] = useState(false);
    const [sickReason, setSickReason] = useState("");
    const [reportingSick, setReportingSick] = useState(false);
    const [justReportedSick, setJustReportedSick] = useState(false);

    // End Shift Early / Disruption Modal for Worker
    const [isEndShiftOpen, setIsEndShiftOpen] = useState(false);
    const [endShiftReasonCode, setEndShiftReasonCode] = useState<string>("convenience_leaving_early");

    // Helper renderer for "Today's Shift" card
    const renderTodayShiftCard = (title: string, showSupBadge: boolean, customDateStr?: string) => {
        if (!activeBooking) return null;
        const bProject = (activeBooking.project || {}) as any;
        const bCompany = ((activeBooking as any).borrower_company || {}) as any;
        const companyName = bCompany.name || (activeBooking as any).borrower_company_name || "Borrowing Company";
        const projectName = bProject.name || "Project Site";

        const { street, cityStateZip } = splitProjectAddress(bProject);

        const formatShiftDate = (dStr: string) => {
            if (!dStr) return "";
            const [y, m, d] = dStr.split("-").map(Number);
            return new Date(y, m - 1, d).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric"
            });
        };
        const shiftDateFormatted = formatShiftDate(customDateStr || activeBooking.start_date);

        const startFormatted = formatTime12(activeBooking.shift_start_time) || "07:00 AM";
        const endFormatted = formatTime12(activeBooking.shift_end_time) || "03:30 PM";
        const calculatedHours = computeShiftHours(activeBooking.shift_start_time, activeBooking.shift_end_time) || effectiveScheduledShiftHours || 8;
        const hoursStr = `${startFormatted} - ${endFormatted} (${calculatedHours.toFixed(1)} hrs)`;

        const supName = (activeBooking as any).primary_site_contact?.full_name || (activeBooking as any).ot_terms_snapshot?.assigned_supervisor_name || "Site Supervisor";
        const supPhone = (activeBooking as any).primary_site_contact?.mobile_number || (activeBooking as any).ot_terms_snapshot?.assigned_supervisor_phone || "(555) 234-5678";
        const supPhoto = (activeBooking as any).primary_site_contact?.avatar_url || null;

        const mapsUrl = buildProjectMapsUrl(bProject);

        return (
            <Card className="shadow-xs rounded-2xl p-6 sm:p-7 bg-slate-50/70 border-slate-200/90">
                <CardContent className="p-0 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="text-base font-bold text-gray-900 tracking-tight">
                            {title}
                        </h3>

                        {showSupBadge && activeBooking.supervisor_on_site !== undefined && (
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold shadow-2xs ${
                                activeBooking.supervisor_on_site
                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    : "bg-amber-50/90 text-amber-800 border border-amber-300"
                            }`}>
                                <span className={`h-2 w-2 rounded-full ${
                                    activeBooking.supervisor_on_site ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
                                }`} />
                                {activeBooking.supervisor_on_site ? "Supervisor On Site" : "Supervisor Off Site"}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-sm">
                        {/* Left Side: Shift Specifications */}
                        <div className="md:col-span-7 space-y-2 text-xs sm:text-sm">
                            <div className="grid grid-cols-[80px_1fr] sm:grid-cols-[90px_1fr] gap-2 items-baseline">
                                <span className="text-gray-500 font-medium">Date:</span>
                                <span className="font-semibold text-gray-900">{shiftDateFormatted}</span>
                            </div>

                            <div className="grid grid-cols-[80px_1fr] sm:grid-cols-[90px_1fr] gap-2 items-baseline">
                                <span className="text-gray-500 font-medium">Hours:</span>
                                <span className="font-semibold text-gray-900">{hoursStr}</span>
                            </div>

                            <div className="grid grid-cols-[80px_1fr] sm:grid-cols-[90px_1fr] gap-2 items-baseline">
                                <span className="text-gray-500 font-medium">Company:</span>
                                <span className="font-semibold text-gray-900">{companyName}</span>
                            </div>

                            <div className="grid grid-cols-[80px_1fr] sm:grid-cols-[90px_1fr] gap-2 items-baseline">
                                <span className="text-gray-500 font-medium">Project:</span>
                                <span className="font-semibold text-gray-900">{projectName}</span>
                            </div>

                            <div className="grid grid-cols-[80px_1fr] sm:grid-cols-[90px_1fr] gap-2 items-start">
                                <span className="text-gray-500 font-medium pt-0.5">Address:</span>
                                <div className="space-y-1.5">
                                    <p className="font-semibold text-gray-900 leading-snug">
                                        <span>{street}</span>
                                        {cityStateZip && (
                                            <span className="block">
                                                {cityStateZip}
                                            </span>
                                        )}
                                    </p>
                                    <div>
                                        <a
                                            href={mapsUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline bg-blue-50/60 border border-blue-200/80 px-2.5 py-1 rounded-md"
                                        >
                                            <ExternalLink size={12} />
                                            <span>Open in Maps</span>
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Side: Site Supervisor */}
                        <div className="md:col-span-5 md:border-l md:border-gray-100 md:pl-6 space-y-2">
                            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">
                                Site Supervisor:
                            </span>
                            <div className="flex items-center gap-3 pt-1">
                                <div className="w-12 h-12 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                                    {supPhoto ? (
                                        <PixelatedImage src={supPhoto} alt={supName} sampleSize={10} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center text-slate-700 font-bold text-sm">
                                            {supName.charAt(0)}
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-0.5">
                                    <p className="font-bold text-sm text-gray-900 leading-snug">
                                        {supName}
                                    </p>
                                    <a
                                        href={`tel:${supPhone.replace(/[^\d+]/g, '')}`}
                                        className="text-xs text-gray-600 hover:text-primary transition-colors block font-medium"
                                    >
                                        {supPhone}
                                    </a>
                                </div>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        );
    };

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
            const res = await reportSickAction({
                bookingId: activeBooking.id,
                projectId: activeBooking.project?.id || null,
                reason: sickReason,
            });

            if (res && "error" in res && res.error) {
                throw new Error(res.error);
            }

            toast({
                title: "Absence Reported",
                description: "Your lending company and supervisor have been notified.",
                variant: "success"
            });
            setIsSickModalOpen(false);
            setSickReason("");
            setJustReportedSick(true);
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

    // Offline Sync & Geofence / Exception State
    const [isOnline, setIsOnline] = useState(true);
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [geofenceBlockedInfo, setGeofenceBlockedInfo] = useState<{
        status: GeofenceVerdict;
        message: string;
        distanceFeet: number | null;
        radiusFeet: number;
    } | null>(null);
    const [clockOutExceptionOpen, setClockOutExceptionOpen] = useState(false);
    const [clockOutExceptionType, setClockOutExceptionType] = useState<"forgot_to_clock_out" | "other">("forgot_to_clock_out");
    const [clockOutExceptionEndTime, setClockOutExceptionEndTime] = useState("");
    const [clockOutExceptionReason, setClockOutExceptionReason] = useState("");
    const [clockOutExceptionSubmitting, setClockOutExceptionSubmitting] = useState(false);
    const preCapturedGpsRef = useRef<GpsCoords | null>(null);
    const tapCapturedAtRef = useRef<string | null>(null);
    const isSyncingRef = useRef(false);

    useEffect(() => {
        if (!effectiveProjectId || !navigator.onLine) return;
        cacheTimeClockContext({
            key: `worker:${activeBooking?.worker_id || "current"}`,
            booking: activeBooking ?? null,
            breakPolicy: DEFAULT_POLICY,
            activeShift: initialActiveShift ?? null,
            todayTimeEntry: todayTimeEntry ?? null,
            cachedAt: new Date().toISOString(),
        }).catch(() => {});
    }, [effectiveProjectId, activeBooking, initialActiveShift, todayTimeEntry]);

    useEffect(() => {
        setIsOnline(navigator.onLine);

        const refreshPendingCount = async () => {
            try {
                const evs = await listPendingPunchEvents();
                setPendingSyncCount(evs.length);
            } catch {
                // ignore
            }
        };
        refreshPendingCount();

        const syncQueue = async () => {
            if (isSyncingRef.current) return;
            isSyncingRef.current = true;
            try {
                // 1. Sync new offline punch events (with compressed photo blobs)
                const punchEvents = await listPendingPunchEvents();
                for (const ev of punchEvents) {
                    try {
                        const fd = new FormData();
                        fd.append("payload", JSON.stringify({
                            client_event_id: ev.client_event_id,
                            event_type: ev.event_type,
                            booking_id: ev.booking_id,
                            project_id: ev.project_id,
                            time_entry_id: ev.time_entry_id,
                            worker_id: ev.worker_id,
                            actor_user_id: ev.actor_user_id,
                            actor_role: ev.actor_role,
                            device_source: ev.device_source,
                            tap_time: ev.tap_time,
                            edited_time: ev.edited_time,
                            gps_coords: ev.gps_coords,
                            gps_accuracy_m: ev.gps_accuracy_m,
                            gps_status: ev.gps_status,
                            exception_type: ev.exception_type,
                            exception_reason: ev.exception_reason,
                        }));
                        if (ev.photo_blob) {
                            fd.append("photo", ev.photo_blob, `${ev.client_event_id}.jpg`);
                        }
                        const res = await fetch("/api/time-clock/events/sync", { method: "POST", body: fd });
                        if (res.ok) {
                            await removePendingPunchEvent(ev.client_event_id);
                        }
                    } catch (e) {
                        console.error("Offline punch sync error", e);
                    }
                }
                await refreshPendingCount();

                // 2. Legacy pending actions queue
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
                        if (res && typeof res === 'object' && 'error' in res && res.error) {
                            throw new Error(res.error);
                        }
                        if (res && 'id' in res && res.id) currentShiftId = res.id;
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
        const nonBillableMins = calcNonBillableBreakMinutes({
            totalBreakMinutes: optimisticActiveShift.total_break_minutes || 0,
            scheduledHours: effectiveScheduledShiftHours,
            policy: breakPolicy,
            notes: optimisticActiveShift.notes,
        });
        const totalMins = Math.max(0, Math.round((shiftElapsedSeconds / 60) - nonBillableMins));
        return Math.max(0, Math.round((totalMins / 60) * 10) / 10);
    }, [optimisticActiveShift, currentTimeMs, effectiveScheduledShiftHours, breakPolicy]);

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

    const NON_WORKED_STATUSES = ['Reported_Sick', 'Cancelled', 'No_Show'];

    const cancelledEntryToday = useMemo(() => {
        if (optimisticActiveShift) return null;
        const todayYmd = formatDateInTz(currentTimeMs, effectiveTimezone);
        if (todayTimeEntry && (todayTimeEntry.status === 'Reported_Sick' || todayTimeEntry.status === 'Cancelled')) {
            if (!todayTimeEntry.clock_in || formatDateInTz(new Date(todayTimeEntry.clock_in), effectiveTimezone) === todayYmd) {
                return todayTimeEntry;
            }
        }
        return (recentShifts || []).find((s) => {
            if (s.status !== 'Reported_Sick' && s.status !== 'Cancelled') return false;
            return formatDateInTz(new Date(s.clock_in), effectiveTimezone) === todayYmd;
        }) || null;
    }, [optimisticActiveShift, todayTimeEntry, recentShifts, currentTimeMs, effectiveTimezone]);

    // Shared helper: computes 4 hours after the end of a shift (used to expire both Shift Cancelled and Shift Completed views)
    const getPostShiftWindowEndMs = (
        entry?: { clock_in?: string | null; clock_out?: string | null } | null,
        preferEntryEnd = false
    ): number | null => {
        if (activeBooking?.access_window?.close && !preferEntryEnd) {
            const closeMs = new Date(activeBooking.access_window.close).getTime();
            if (!isNaN(closeMs)) return closeMs;
        }
        if (activeBooking?.shift_end_time) {
            const endMins = parseMinutesFromTimeStr(activeBooking.shift_end_time);
            if (endMins !== null) {
                const startMins = parseMinutesFromTimeStr(activeBooking.shift_start_time);
                const anchor = entry?.clock_in ? new Date(entry.clock_in) : new Date(currentTimeMs);
                const schedEnd = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), Math.floor(endMins / 60), endMins % 60, 0, 0);
                if (startMins !== null && endMins <= startMins) {
                    schedEnd.setDate(schedEnd.getDate() + 1);
                }
                const clockOutMs = entry?.clock_out ? new Date(entry.clock_out).getTime() : NaN;
                const endRefMs = preferEntryEnd && !isNaN(clockOutMs)
                    ? Math.max(schedEnd.getTime(), clockOutMs)
                    : schedEnd.getTime();
                return endRefMs + 4 * 60 * 60 * 1000;
            }
        }
        if (preferEntryEnd && entry?.clock_out) {
            const clockOutMs = new Date(entry.clock_out).getTime();
            if (!isNaN(clockOutMs)) return clockOutMs + 4 * 60 * 60 * 1000;
        }
        if (activeBooking?.access_window?.close) {
            const closeMs = new Date(activeBooking.access_window.close).getTime();
            if (!isNaN(closeMs)) return closeMs;
        }
        return null;
    };

    const isPostShiftRecordExpiredForBooking = (hasRecord: boolean, isWithinWindow: boolean): boolean => {
        if (!hasRecord || isWithinWindow) return false;
        if (!activeBooking) return true;
        const now = new Date(currentTimeMs);
        const pad = (n: number) => String(n).padStart(2, "0");
        const todayDateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const bookingEndDate = activeBooking.end_date || activeBooking.start_date;
        return !bookingEndDate || todayDateStr >= bookingEndDate;
    };

    // Cancelled Shift state stays visible during the shift and up to 4 hours after scheduled shift end (§ report-sick window)
    const cancelledWindowEndMs = useMemo(
        () => getPostShiftWindowEndMs(cancelledEntryToday, false),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [activeBooking, cancelledEntryToday, currentTimeMs]
    );

    const hasCancelledShiftRecord = Boolean(!optimisticActiveShift && (justReportedSick || cancelledEntryToday));
    const isWithinCancelledWindow = cancelledWindowEndMs === null ? true : currentTimeMs <= cancelledWindowEndMs;

    const isShiftCancelledToday = hasCancelledShiftRecord && isWithinCancelledWindow;

    const isCancelledShiftExpired = useMemo(
        () => isPostShiftRecordExpiredForBooking(hasCancelledShiftRecord, isWithinCancelledWindow),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [hasCancelledShiftRecord, isWithinCancelledWindow, activeBooking, currentTimeMs]
    );

    // Compute effective completed hours worked today so it doesn't show 0.0h if page has not reloaded
    const displayWorkedHours = useMemo(() => {
        if (isShiftCancelledToday) return 0;
        if (completedShiftFallback?.worked_hours !== undefined && completedShiftFallback.worked_hours > 0) {
            return Math.round(completedShiftFallback.worked_hours * 10) / 10;
        }
        const entry = completedShiftFallback || (todayTimeEntry?.clock_out ? todayTimeEntry : null) || (recentShifts && recentShifts[0]?.clock_out ? recentShifts[0] : null);
        if (entry && NON_WORKED_STATUSES.includes(entry.status)) return 0;
        if (entry?.clock_in && entry?.clock_out) {
            const diffMs = new Date(entry.clock_out).getTime() - new Date(entry.clock_in).getTime();
            if (diffMs <= 0) return 0;
            const nonBillableMins = calcNonBillableBreakMinutes({
                totalBreakMinutes: entry.total_break_minutes || 0,
                scheduledHours: effectiveScheduledShiftHours,
                policy: breakPolicy,
                notes: entry.notes,
            });
            const rawMins = Math.max(0, Math.round(diffMs / 60000) - nonBillableMins);
            // Corner-case: If worker clocked in and out within < 6 minutes (e.g. testing or quick early exit),
            // diffMs > 0 should show at least 0.1h rather than 0.0h
            const mins = (diffMs > 0 && rawMins === 0) ? 6 : rawMins;
            return Math.max(0.1, Math.round((mins / 60) * 10) / 10);
        }
        if (totalHoursWorkedToday > 0) return totalHoursWorkedToday;
        return 0;
    }, [isShiftCancelledToday, totalHoursWorkedToday, completedShiftFallback, todayTimeEntry, recentShifts, effectiveScheduledShiftHours, breakPolicy]);

    // Compute non-billable break hours (ONLY unpaid break/lunch minutes converted to hours)
    const displayNonBillableHours = useMemo(() => {
        const entry = completedShiftFallback || (todayTimeEntry?.clock_out ? todayTimeEntry : null) || (recentShifts && recentShifts[0]?.clock_out ? recentShifts[0] : null);
        const nonBillableMins = calcNonBillableBreakMinutes({
            totalBreakMinutes: entry?.total_break_minutes || 0,
            scheduledHours: effectiveScheduledShiftHours,
            policy: breakPolicy,
            notes: entry?.notes,
        });
        return Math.round((nonBillableMins / 60) * 10) / 10;
    }, [completedShiftFallback, todayTimeEntry, recentShifts, effectiveScheduledShiftHours, breakPolicy]);

    const completedEntryForWindow = useMemo(() => {
        if (optimisticActiveShift || isShiftCancelledToday) return null;
        if (completedShiftFallback) return completedShiftFallback;
        if (todayTimeEntry && todayTimeEntry.clock_out && !NON_WORKED_STATUSES.includes(todayTimeEntry.status)) {
            return todayTimeEntry;
        }
        const todayYmd = formatDateInTz(currentTimeMs, effectiveTimezone);
        return (recentShifts || []).find(s => {
            if (!s.clock_out || NON_WORKED_STATUSES.includes(s.status)) return false;
            return formatDateInTz(new Date(s.clock_in), effectiveTimezone) === todayYmd;
        }) || null;
    }, [optimisticActiveShift, isShiftCancelledToday, completedShiftFallback, todayTimeEntry, recentShifts, currentTimeMs, effectiveTimezone]);

    const hasCompletedShiftRecord = useMemo(() => {
        if (optimisticActiveShift || isShiftCancelledToday) return false;
        if (justClockedOut || completedShiftFallback) return true;
        if (todayTimeEntry && todayTimeEntry.clock_out && !NON_WORKED_STATUSES.includes(todayTimeEntry.status)) return true;
        if (totalHoursWorkedToday > 0) return true;
        const localTodayDateString = new Date(currentTimeMs).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
        return (recentShifts || []).some(s => {
            if (!s.clock_out || NON_WORKED_STATUSES.includes(s.status)) return false;
            const shiftDateStr = new Date(s.clock_in).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
            return shiftDateStr === localTodayDateString;
        });
    }, [optimisticActiveShift, isShiftCancelledToday, justClockedOut, completedShiftFallback, todayTimeEntry, totalHoursWorkedToday, recentShifts, currentTimeMs]);

    const completedWindowEndMs = useMemo(
        () => getPostShiftWindowEndMs(completedEntryForWindow, true),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [activeBooking, completedEntryForWindow, currentTimeMs]
    );

    const isWithinCompletedWindow = completedWindowEndMs === null ? true : currentTimeMs <= completedWindowEndMs;

    const isShiftCompletedToday = hasCompletedShiftRecord && isWithinCompletedWindow;

    const isCompletedShiftExpired = useMemo(
        () => isPostShiftRecordExpiredForBooking(hasCompletedShiftRecord, isWithinCompletedWindow),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [hasCompletedShiftRecord, isWithinCompletedWindow, activeBooking, currentTimeMs]
    );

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

    // ─── Shift Timing & Access Window Evaluation (States B, C, & Clock In Access) ───
    const shiftTiming = useMemo(() => {
        if (optimisticActiveShift || isShiftCompletedToday || isShiftCancelledToday || !activeBooking) {
            return {
                isShiftTooFarAway: false,
                isShiftMoreThanOneHourAway: false,
                isShiftWithinOneHour: false,
                isShiftExpired: false,
                nextShiftDateStr: activeBooking?.start_date || "",
            };
        }

        const now = new Date(currentTimeMs);
        const startMins = parseMinutesFromTimeStr(activeBooking.shift_start_time);
        const endMins = parseMinutesFromTimeStr(activeBooking.shift_end_time);

        // Fall back to access_window if shift_start_time is not set
        if (startMins === null) {
            if (activeBooking.access_window?.open) {
                const openMs = new Date(activeBooking.access_window.open).getTime();
                const isTooFar = currentTimeMs < openMs - 15 * 60 * 60 * 1000;
                const isMore = !isTooFar && currentTimeMs < openMs;
                return {
                    isShiftTooFarAway: isTooFar,
                    isShiftMoreThanOneHourAway: isMore,
                    isShiftWithinOneHour: false,
                    isShiftExpired: false,
                    nextShiftDateStr: activeBooking.start_date || "",
                };
            }
            return {
                isShiftTooFarAway: false,
                isShiftMoreThanOneHourAway: false,
                isShiftWithinOneHour: false,
                isShiftExpired: false,
                nextShiftDateStr: activeBooking.start_date || "",
            };
        }

        const pad = (n: number) => String(n).padStart(2, "0");
        const todayDateStr = formatDateInTz(now, effectiveTimezone);
        const bookingStartDateStr = activeBooking.start_date || todayDateStr;
        const bookingEndDateStr = activeBooking.end_date || bookingStartDateStr;

        const targetDateStr = todayDateStr < bookingStartDateStr ? bookingStartDateStr : todayDateStr;
        const [ty, tm, td] = targetDateStr.split("-").map(Number);

        const makeTzDateMs = (y: number, m: number, d: number, hh: number, mm: number) => {
            const approxUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
            try {
                const utcDate = new Date(approxUtc.toLocaleString("en-US", { timeZone: "UTC" }));
                const tzDate = new Date(approxUtc.toLocaleString("en-US", { timeZone: effectiveTimezone }));
                return approxUtc.getTime() - (tzDate.getTime() - utcDate.getTime());
            } catch {
                return new Date(y, m - 1, d, hh, mm, 0).getTime();
            }
        };

        let schedDateY = ty;
        let schedDateM = tm;
        let schedDateD = td;

        let schedStartMs = makeTzDateMs(schedDateY, schedDateM, schedDateD, Math.floor(startMins / 60), startMins % 60);
        let schedEndMs = endMins !== null
            ? makeTzDateMs(schedDateY, schedDateM, schedDateD, Math.floor(endMins / 60), endMins % 60)
            : schedStartMs + 8 * 60 * 60 * 1000;

        // Overnight shift crossing midnight
        if (endMins !== null && endMins <= startMins) {
            schedEndMs += 24 * 60 * 60 * 1000;
        }

        // For multi-day bookings where today's shift has already ended,
        // advance next shift to tomorrow if within the booking date range
        if (todayDateStr >= bookingStartDateStr && todayDateStr <= bookingEndDateStr) {
            if (currentTimeMs > schedEndMs) {
                if (todayDateStr < bookingEndDateStr) {
                    const nextUtc = new Date(Date.UTC(schedDateY, schedDateM - 1, schedDateD + 1));
                    schedDateY = nextUtc.getUTCFullYear();
                    schedDateM = nextUtc.getUTCMonth() + 1;
                    schedDateD = nextUtc.getUTCDate();
                    schedStartMs = makeTzDateMs(schedDateY, schedDateM, schedDateD, Math.floor(startMins / 60), startMins % 60);
                    schedEndMs = endMins !== null
                        ? makeTzDateMs(schedDateY, schedDateM, schedDateD, Math.floor(endMins / 60), endMins % 60)
                        : schedStartMs + 8 * 60 * 60 * 1000;
                    if (endMins !== null && endMins <= startMins) {
                        schedEndMs += 24 * 60 * 60 * 1000;
                    }
                }
            }
        }

        const sixteenHoursBeforeStart = schedStartMs - 16 * 60 * 60 * 1000;
        const oneHourBeforeStart = schedStartMs - 60 * 60 * 1000;
        const isShiftTooFarAway = currentTimeMs < sixteenHoursBeforeStart;
        const isShiftMoreThanOneHourAway = currentTimeMs >= sixteenHoursBeforeStart && currentTimeMs < oneHourBeforeStart;
        const isShiftWithinOneHour = currentTimeMs >= oneHourBeforeStart && currentTimeMs < schedStartMs;
        const isShiftExpired = !isShiftTooFarAway && !isShiftMoreThanOneHourAway && !isShiftWithinOneHour && currentTimeMs > schedEndMs;
        const nextShiftDateStr = `${schedDateY}-${pad(schedDateM)}-${pad(schedDateD)}`;

        return {
            isShiftTooFarAway,
            isShiftMoreThanOneHourAway,
            isShiftWithinOneHour,
            isShiftExpired,
            nextShiftDateStr,
        };
    }, [optimisticActiveShift, isShiftCompletedToday, isShiftCancelledToday, activeBooking, currentTimeMs]);

    const isShiftTooFarAway = shiftTiming.isShiftTooFarAway;
    const isShiftMoreThanOneHourAway = shiftTiming.isShiftMoreThanOneHourAway;
    const isShiftWithinOneHour = shiftTiming.isShiftWithinOneHour;
    const isShiftExpired = shiftTiming.isShiftExpired;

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

    const currentBreakDurationMins = useMemo(() => {
        if (!optimisticActiveShift?.break_start) return null;
        const policy = breakPolicy || DEFAULT_POLICY;
        const requiredSections = getBreakSections(effectiveScheduledShiftHours, policy);
        const parsed = parseBreaksFromEntry(optimisticActiveShift as TodayTimeEntry);

        const activeSlotId =
            parsed.break1.start && !parsed.break1.end
                ? "break1"
                : parsed.lunch.start && !parsed.lunch.end
                ? "lunch"
                : parsed.break2.start && !parsed.break2.end
                ? "break2"
                : null;

        if (activeSlotId) {
            const matchedSection = requiredSections.find((s) => s.id === activeSlotId);
            if (matchedSection?.durationMins) {
                return matchedSection.durationMins;
            }
            return activeSlotId === "lunch"
                ? policy.lunch_duration_minutes
                : policy.break_duration_minutes;
        }
        return policy.break_duration_minutes;
    }, [optimisticActiveShift, effectiveScheduledShiftHours, breakPolicy]);

    // ─── Action Handler ───────────────────────────────────────────────────────

    const handleAction = async (
        action: "clock_in" | "clock_out" | "start_break" | "end_break" | "start_travel" | "end_travel",
        photoUrl?: string,
        draftData?: { clock_in?: string; clock_out?: string; system_clock_out?: string; total_break_minutes?: number; travel_duration_minutes?: number; notes?: string },
        gpsOptions?: { skipGpsCapture?: boolean; preCapturedGps?: GpsCoords | null }
    ) => {
        if (action !== "clock_in" && isOptimistic) {
            toast({ title: "Wait", description: "Please wait a moment while your shift is registered.", variant: "default" });
            return;
        }
        if (action === "clock_out") {
            autoClockInTriggeredRef.current = true;
        }

        let gps: GpsCoords | null = gpsOptions?.preCapturedGps ?? null;
        const shouldCaptureGps = (action === "clock_in" || action === "clock_out") && !gpsOptions?.skipGpsCapture;
        if (shouldCaptureGps) {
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
                const res = await timeClockAction(action, effectiveProjectId, optimisticActiveShift?.id, gps, photoUrl, draftData);
                if (res && typeof res === 'object' && 'error' in res && res.error) {
                    toast({ title: "Error", description: res.error, variant: "destructive" });
                    return;
                }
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
                        notes: draftData?.notes ?? (optimisticActiveShift?.notes || todayTimeEntry?.notes || null),
                    });
                }
                const messages: Record<string, string> = {
                    clock_in: gpsOptions?.skipGpsCapture
                        ? "Clocked in automatically from arrival check-in!"
                        : `Clocked in!${gps ? " 📍 Location captured." : " (no GPS)"}`,
                    clock_out: photoUrl && gps
                        ? "Clocked out! 📸 Photo & 📍 Location captured."
                        : photoUrl
                        ? "Clocked out! 📸 Photo captured. (no GPS)"
                        : gps
                        ? "Clocked out! 📍 Location captured."
                        : "Clocked out! (no GPS)",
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

    const toHHMMInput = (iso?: string | null) => {
        if (!iso) return "";
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };

    const calcBreakSlotMinutes = (
        slots: Record<"break1" | "lunch" | "break2", { start: string; end: string }>
    ): number | null => {
        let total = 0;
        let hasValidPair = false;
        (["break1", "lunch", "break2"] as const).forEach((id) => {
            const { start, end } = slots[id];
            if (start && end) {
                const [sh, sm] = start.split(":").map(Number);
                const [eh, em] = end.split(":").map(Number);
                if (!isNaN(sh) && !isNaN(eh)) {
                    let diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                    if (diff < 0) diff += 24 * 60;
                    total += diff;
                    hasValidPair = true;
                }
            }
        });
        return hasValidPair ? total : null;
    };

    const openDraftMode = () => {
        if (isOptimistic) {
            toast({ title: "Wait", description: "Please wait a moment while your shift is registered.", variant: "default" });
            return;
        }
        if (!optimisticActiveShift) return;
        setIsDraftEditing(false);
        hasDraftBreaksEditedRef.current = false;
        const now = new Date();
        const initialOutHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
        const initialInHHMM = toHHMMInput(optimisticActiveShift.clock_in);
        clockOutInitiatedAtRef.current = now.toISOString();
        initialDraftClockOutRef.current = initialOutHHMM;
        initialDraftClockInRef.current = initialInHHMM;
        setDraftClockOut(initialOutHHMM);
        setDraftClockIn(initialInHHMM);

        const parsedBreaks = parseBreaksFromEntry(optimisticActiveShift as TodayTimeEntry);
        setDraftBreakSlots({
            break1: { start: toHHMMInput(parsedBreaks.break1.start), end: toHHMMInput(parsedBreaks.break1.end) },
            lunch: { start: toHHMMInput(parsedBreaks.lunch.start), end: toHHMMInput(parsedBreaks.lunch.end) },
            break2: { start: toHHMMInput(parsedBreaks.break2.start), end: toHHMMInput(parsedBreaks.break2.end) },
        });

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

    const buildClockOutDraftPayload = () => {
        if (!optimisticActiveShift) return null;
        const baseClockIn = new Date(optimisticActiveShift.clock_in);
        const [inH, inM] = draftClockIn.split(":").map(Number);
        const [outH, outM] = draftClockOut.split(":").map(Number);

        const inDate = new Date(
            baseClockIn.getFullYear(),
            baseClockIn.getMonth(),
            baseClockIn.getDate(),
            inH,
            inM || 0,
            0,
            0
        );

        const crossesMidnight = (outH * 60 + (outM || 0)) < (inH * 60 + (inM || 0));
        let outDate = new Date(
            baseClockIn.getFullYear(),
            baseClockIn.getMonth(),
            baseClockIn.getDate(),
            outH,
            outM || 0,
            0,
            0
        );

        // If outDate is earlier than inDate (e.g. shift crossed midnight from 11pm to 3am), advance outDate by 1 day
        if (crossesMidnight && outDate.getTime() < inDate.getTime()) {
            outDate = new Date(outDate.getTime() + 24 * 60 * 60 * 1000);
        }

        const toDateOnShift = (hhmm: string) => {
            const [hh, mm] = hhmm.split(":").map(Number);
            const d = new Date(
                baseClockIn.getFullYear(),
                baseClockIn.getMonth(),
                baseClockIn.getDate(),
                hh,
                mm || 0,
                0,
                0
            );
            if (crossesMidnight && d.getTime() < inDate.getTime()) {
                d.setDate(d.getDate() + 1);
            }
            return d;
        };

        // Rebuild [BREAKS_JSON] if any break slots are present or edited
        let updatedNotes = optimisticActiveShift.notes || undefined;
        const editedBreaksList: Array<{ start: string; end: string; duration_minutes: number }> = [];
        (["break1", "lunch", "break2"] as const).forEach((id) => {
            const { start, end } = draftBreakSlots[id];
            if (start && end) {
                const bStart = toDateOnShift(start);
                let bEnd = toDateOnShift(end);
                if (bEnd.getTime() < bStart.getTime()) {
                    bEnd = new Date(bEnd.getTime() + 24 * 60 * 60 * 1000);
                }
                const dur = Math.max(0, Math.round((bEnd.getTime() - bStart.getTime()) / 60000));
                editedBreaksList.push({
                    start: bStart.toISOString(),
                    end: bEnd.toISOString(),
                    duration_minutes: dur,
                });
            }
        });

        if (editedBreaksList.length > 0 && hasDraftBreaksEditedRef.current) {
            const baseNotes = (optimisticActiveShift.notes || "").replace(/\[BREAKS_JSON:\[[\s\S]*?\]\]/g, "").trim();
            updatedNotes = `${baseNotes ? baseNotes + " " : ""}[BREAKS_JSON:${JSON.stringify(editedBreaksList)}]`;
        }

        const clockInEdited = draftClockIn !== initialDraftClockInRef.current;
        const clockOutEdited = draftClockOut !== initialDraftClockOutRef.current;

        return {
            clock_in: clockInEdited ? inDate.toISOString() : optimisticActiveShift.clock_in,
            clock_out: (clockOutEdited || !clockOutInitiatedAtRef.current) ? outDate.toISOString() : clockOutInitiatedAtRef.current,
            ...(clockOutInitiatedAtRef.current ? { system_clock_out: clockOutInitiatedAtRef.current } : {}),
            total_break_minutes: draftBreakMins,
            travel_duration_minutes: draftTravelMins,
            ...(updatedNotes !== undefined ? { notes: updatedNotes } : {}),
        };
    };

    const handleDraftModeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!optimisticActiveShift) return;
        const draftPayload = buildClockOutDraftPayload();
        if (!draftPayload) return;

        pendingClockOutDraftRef.current = draftPayload;
        tapCapturedAtRef.current = new Date().toISOString();
        setPhotoCaptureMode("clock_out");

        setGpsStatus("capturing");
        const gpsReading = await captureFreshGps();
        setGpsStatus(gpsReading.lat != null ? "captured" : "denied");
        const projAny = activeBooking?.project as any;
        const radiusFeet = projAny?.geofence_radius_feet ?? 500;
        const geo = evaluateGeofence(
            gpsReading,
            projAny?.lat ?? null,
            projAny?.lng ?? null,
            radiusFeet
        );

        if (geo.verdict === "outside_geofence" || geo.verdict === "low_accuracy" || geo.verdict === "permission_denied") {
            setClockOutExceptionType("forgot_to_clock_out");
            setClockOutExceptionEndTime(toHHMMInput(draftPayload.clock_out || new Date().toISOString()));
            setClockOutExceptionReason("");
            setClockOutExceptionOpen(true);
            return;
        }

        preCapturedGpsRef.current = gpsReading.lat != null && gpsReading.lng != null
            ? { lat: gpsReading.lat, lng: gpsReading.lng, accuracy: gpsReading.accuracyMeters ?? 0 }
            : null;

        setPhotoCaptureMode("clock_out");
        (clockOutFileInputRef.current || fileInputRef.current)?.click();
    };

    // ─── Clock In / I'm Here handler ─────────────────────────────────────────

    // Refresh server props when returning to the Time Clock tab/window (e.g. after God Mode Time Travel)
    const lastRefreshRef = useRef<number>(0);
    useEffect(() => {
        const triggerThrottledRefresh = () => {
            const nowMs = Date.now();
            if (nowMs - lastRefreshRef.current > 3000) {
                lastRefreshRef.current = nowMs;
                router.refresh();
            }
        };
        const handleRefreshOnReturn = () => {
            if (document.visibilityState === "visible") {
                triggerThrottledRefresh();
            }
        };
        document.addEventListener("visibilitychange", handleRefreshOnReturn);
        window.addEventListener("focus", triggerThrottledRefresh);
        return () => {
            document.removeEventListener("visibilitychange", handleRefreshOnReturn);
            window.removeEventListener("focus", triggerThrottledRefresh);
        };
    }, [router]);

    // Prevent auto-clock-in from ever firing if a shift already started or completed today
    useEffect(() => {
        if (
            initialActiveShift ||
            todayTimeEntry ||
            justClockedOut ||
            completedShiftFallback ||
            isShiftCompletedToday
        ) {
            autoClockInTriggeredRef.current = true;
        }
    }, [initialActiveShift, todayTimeEntry, justClockedOut, completedShiftFallback, isShiftCompletedToday]);

    // Auto clock-in at shift start if worker already checked in on-site ("I'm Here") and hasn't clocked in/out today
    useEffect(() => {
        const isAfterShiftStart = !isShiftMoreThanOneHourAway && !isShiftWithinOneHour && !isShiftExpired;
        const todayYmd = formatDateInTz(currentTimeMs, effectiveTimezone);
        const hasExistingShiftForBooking = Boolean(
            activeBooking?.id &&
            recentShifts?.some((s: any) => s.booking_id === activeBooking.id && s.clock_in && formatDateInTz(new Date(s.clock_in), effectiveTimezone) === todayYmd)
        );
        const isBlockedByApprovalOrCompliance =
            activeBooking?.worker_signed === false ||
            (activeBooking as any)?.company_signed === false ||
            activeBooking?.insurance_status === 'Pending_Verification';
        if (
            isCheckedInOnSite &&
            isAfterShiftStart &&
            !isBlockedByApprovalOrCompliance &&
            !isShiftCancelledToday &&
            !cancelledEntryToday &&
            !optimisticActiveShift &&
            !initialActiveShift &&
            !todayTimeEntry &&
            !justClockedOut &&
            !completedShiftFallback &&
            !isShiftCompletedToday &&
            !hasExistingShiftForBooking &&
            !earlyStartRequested &&
            activeBooking?.id &&
            !autoClockInTriggeredRef.current
        ) {
            autoClockInTriggeredRef.current = true;
            handleAction(
                "clock_in",
                checkedInOnSitePhotoUrl || activeBooking?.worker_checked_in_photo_url || "on_site_checkin_verified",
                undefined,
                {
                    skipGpsCapture: true,
                    preCapturedGps: checkedInOnSiteGps ?? activeBooking?.worker_checked_in_gps ?? null,
                }
            );
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isCheckedInOnSite, isShiftMoreThanOneHourAway, isShiftWithinOneHour, isShiftExpired, optimisticActiveShift, initialActiveShift, todayTimeEntry, justClockedOut, completedShiftFallback, isShiftCompletedToday, recentShifts, earlyStartRequested, activeBooking?.id]);

    const handleClockInClick = async (isRetry = false) => {
        if (!effectiveProjectId) {
            toast({
                title: "No Active Booking",
                description: "You need a confirmed booking for today to clock in.",
                variant: "destructive",
            });
            return;
        }
        tapCapturedAtRef.current = new Date().toISOString();
        setPhotoCaptureMode("clock_in");
        setGpsStatus("capturing");
        const gpsReading = await captureFreshGps(isRetry ? 20000 : 8000);
        setGpsStatus(gpsReading.lat != null ? "captured" : "denied");
        const projAny = activeBooking?.project as any;
        const radiusFeet = projAny?.geofence_radius_feet ?? 500;
        const geo = evaluateGeofence(
            gpsReading,
            projAny?.lat ?? null,
            projAny?.lng ?? null,
            radiusFeet
        );

        if (geo.verdict === "outside_geofence" || geo.verdict === "low_accuracy" || geo.verdict === "permission_denied") {
            const msg = geo.verdict === "outside_geofence"
                ? `You are ${geo.distanceFeet ?? "?"} ft from the jobsite (limit ${geo.radiusFeet} ft).`
                : geo.verdict === "low_accuracy"
                ? `GPS accuracy is too low (${geo.accuracyFeet ?? "?"} ft). Move to an open area and retry.`
                : "Location permission is required to clock in.";
            setGeofenceBlockedInfo({
                status: geo.verdict,
                message: msg,
                distanceFeet: geo.distanceFeet,
                radiusFeet: geo.radiusFeet,
            });
            return;
        }

        preCapturedGpsRef.current = gpsReading.lat != null && gpsReading.lng != null
            ? { lat: gpsReading.lat, lng: gpsReading.lng, accuracy: gpsReading.accuracyMeters ?? 0 }
            : null;
        setPhotoCaptureMode("clock_in");
        fileInputRef.current?.click();
    };

    const handleImHereClick = () => {
        if (!activeBooking?.id) {
            toast({
                title: "No Active Booking",
                description: "You need a confirmed booking to check in.",
                variant: "destructive",
            });
            return;
        }
        setPhotoCaptureMode("im_here");
        fileInputRef.current?.click();
    };

    const handleAcceptEarlyStart = async () => {
        if (!activeBooking?.id) return;
        setAcceptingEarlyStart(true);
        try {
            const res = await fetch("/api/worker/early-start", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ booking_id: activeBooking.id, action: "accept" }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to accept early start");
            }
            toast({
                title: "Shift Started Early! 🚀",
                description: "You are now clocked in. Shift timer is running.",
                variant: "default",
            });
            startTransition(() => {
                addOptimisticAction({
                    action: "clock_in",
                    projectId: effectiveProjectId,
                });
            });
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Error",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setAcceptingEarlyStart(false);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        try {
            if (!navigator.onLine && (photoCaptureMode === "clock_in" || photoCaptureMode === "clock_out")) {
                const compressedBlob = await compressImageToBlob(file);
                const clientEventId = typeof crypto !== "undefined" && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                const gps = preCapturedGpsRef.current;
                await savePendingPunchEvent({
                    client_event_id: clientEventId,
                    booking_id: activeBooking?.id ?? "",
                    time_entry_id: optimisticActiveShift?.id ?? null,
                    worker_id: activeBooking?.worker_id ?? "",
                    project_id: effectiveProjectId,
                    actor_user_id: activeBooking?.worker_id ?? "",
                    actor_role: "worker",
                    device_source: "worker_pwa",
                    event_type: photoCaptureMode,
                    tap_time: tapCapturedAtRef.current || new Date().toISOString(),
                    gps_coords: gps ? { lat: gps.lat, lng: gps.lng } : null,
                    gps_accuracy_m: gps?.accuracy ?? null,
                    gps_status: "inside",
                    photo_blob: compressedBlob,
                    created_at: new Date().toISOString(),
                });
                setPendingSyncCount((c) => c + 1);
                if (photoCaptureMode === "clock_out") {
                    pendingClockOutDraftRef.current = null;
                    setIsDraftModeOpen(false);
                }
                toast({
                    title: "Saved on this phone",
                    description: "Waiting to sync when connection returns.",
                });
                return;
            }

            const supabase = createClient();
            const filename = `${photoCaptureMode}_${Date.now()}_${Math.random().toString(36).substring(7)}.jpg`;
            const { data, error } = await supabase.storage.from("project_photos").upload(filename, file);
            if (error) throw error;
            const { data: urlData } = supabase.storage.from("project_photos").getPublicUrl(data.path);

            if (photoCaptureMode === "im_here") {
                // Record Worker Arrival Checkin ("I'm Here")
                setGpsStatus("capturing");
                const gpsResult = await captureGps();
                setGpsStatus(gpsResult.coords ? "captured" : "denied");

                const checkinRes = await fetch("/api/worker/checkin", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        booking_id: activeBooking?.id,
                        photo_url: urlData.publicUrl,
                        gps: gpsResult.coords,
                    }),
                });
                const checkinData = await checkinRes.json();
                if (!checkinRes.ok) {
                    throw new Error(checkinData.error || "Failed to record check-in");
                }
                setIsCheckedInOnSite(true);
                setCheckedInOnSiteAt(checkinData.checked_in_at || new Date().toISOString());
                setCheckedInOnSitePhotoUrl(urlData.publicUrl);
                setCheckedInOnSiteGps(gpsResult.coords || null);
                setGpsStatus("idle");
                toast({
                    title: "Arrival Checked In! 📍",
                    description: "Site supervisor has been notified that you are on site. You will be clocked in automatically at shift start.",
                });
                router.refresh();
            } else if (photoCaptureMode === "clock_out") {
                setDraftSubmitting(true);
                try {
                    const pendingDraft = pendingClockOutDraftRef.current || undefined;
                    await handleAction("clock_out", urlData.publicUrl, pendingDraft, {
                        preCapturedGps: preCapturedGpsRef.current,
                        skipGpsCapture: Boolean(preCapturedGpsRef.current),
                    });
                    pendingClockOutDraftRef.current = null;
                    setIsDraftModeOpen(false);
                } finally {
                    setDraftSubmitting(false);
                }
            } else {
                await handleAction("clock_in", urlData.publicUrl, undefined, {
                    preCapturedGps: preCapturedGpsRef.current,
                    skipGpsCapture: Boolean(preCapturedGpsRef.current),
                });
            }
        } catch (err: any) {
            toast({ title: "Photo Verification Failed", description: err.message, variant: "destructive" });
        } finally {
            setUploadingPhoto(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
            if (clockOutFileInputRef.current) clockOutFileInputRef.current.value = "";
        }
    };

    const handleClockOutExceptionSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!clockOutExceptionReason.trim()) {
            toast({ title: "Reason Required", description: "Please explain why you are clocking out away from the jobsite.", variant: "destructive" });
            return;
        }
        if (clockOutExceptionType === "forgot_to_clock_out" && !clockOutExceptionEndTime) {
            toast({ title: "End Time Required", description: "Please enter the time you actually finished work.", variant: "destructive" });
            return;
        }
        setClockOutExceptionSubmitting(true);
        try {
            const baseDraft = pendingClockOutDraftRef.current || {};
            let requestedEndIso = new Date().toISOString();
            if (clockOutExceptionType === "forgot_to_clock_out" && clockOutExceptionEndTime) {
                const [hh, mm] = clockOutExceptionEndTime.split(":").map(Number);
                const d = new Date();
                d.setHours(hh, mm, 0, 0);
                requestedEndIso = d.toISOString();
            }
            const exceptionNote = `[Clock-Out Exception: ${clockOutExceptionType === "forgot_to_clock_out" ? "Forgot to Clock Out" : "Other"}] ${clockOutExceptionReason.trim()}`;
            const mergedNotes = [baseDraft.notes, exceptionNote].filter(Boolean).join("\n");
            const draftPayload = {
                ...baseDraft,
                clock_out: requestedEndIso,
                notes: mergedNotes,
            };

            if (!navigator.onLine) {
                const clientEventId = typeof crypto !== "undefined" && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                await savePendingPunchEvent({
                    client_event_id: clientEventId,
                    booking_id: activeBooking?.id ?? "",
                    time_entry_id: optimisticActiveShift?.id ?? null,
                    worker_id: activeBooking?.worker_id ?? "",
                    project_id: effectiveProjectId,
                    actor_user_id: activeBooking?.worker_id ?? "",
                    actor_role: "worker",
                    device_source: "worker_pwa",
                    event_type: "clock_out",
                    tap_time: tapCapturedAtRef.current || new Date().toISOString(),
                    edited_time: requestedEndIso,
                    gps_status: "outside_geofence",
                    exception_type: clockOutExceptionType === "forgot_to_clock_out" ? "Forgot to Clock Out" : "Other",
                    exception_reason: clockOutExceptionReason.trim(),
                    created_at: new Date().toISOString(),
                });
                setPendingSyncCount((c) => c + 1);
                toast({ title: "Saved on this phone", description: "Clock-out exception queued to sync." });
            } else {
                await handleAction("clock_out", undefined, draftPayload, { skipGpsCapture: true });
            }
            pendingClockOutDraftRef.current = null;
            setClockOutExceptionOpen(false);
            setIsDraftModeOpen(false);
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setClockOutExceptionSubmitting(false);
        }
    };

    // ─── Formatting Helpers ───────────────────────────────────────────────────

    const formatTime = (s: number) =>
        `${Math.floor(s / 3600).toString().padStart(2, "0")}:${Math.floor((s % 3600) / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

    // ─── Render ───────────────────────────────────────────────────────────────

    const isTotallyEmpty = !optimisticActiveShift && (!activeBooking || isCancelledShiftExpired || isCompletedShiftExpired || (isShiftTooFarAway && !isShiftCompletedToday && !isShiftCancelledToday));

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
                    <SwRegister />
                    {!isOnline && (
                        <span className="flex items-center text-xs text-red-600 font-bold bg-red-50 px-3 py-1.5 rounded-full border border-red-200 shadow-sm animate-pulse">
                            Offline Mode
                        </span>
                    )}
                    {pendingSyncCount > 0 && (
                        <span className="flex items-center text-xs text-amber-700 font-semibold bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200 shadow-sm">
                            Saved on this phone · Waiting to sync ({pendingSyncCount})
                        </span>
                    )}
                    {activeBooking && !isCancelledShiftExpired ? (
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
            ) : isShiftCancelledToday ? (
                /* ── SHIFT CANCELLED / REPORTED SICK STATE ── */
                <div className="w-full max-w-3xl mx-auto space-y-6 py-4">
                    <Card className="shadow-xs border-card-border bg-white rounded-2xl p-6 sm:p-8">
                        <CardContent className="p-0 flex flex-col items-center justify-center text-center py-4 px-2 sm:px-6">
                            <h2 className="text-2xl font-bold text-gray-900 mb-6">
                                Shift Cancelled
                            </h2>

                            <div className="w-full max-w-md border border-card-border rounded-xl p-4 bg-white shadow-2xs text-left space-y-1">
                                <p className="text-sm text-gray-800">
                                    This Shift has been cancelled by:{" "}
                                    <span className="font-semibold text-gray-900">
                                        {activeBooking?.lender_company_name || activeBooking?.lender_company?.name || "Lending Company"}
                                    </span>
                                </p>
                                <p className="text-xs sm:text-sm text-text-secondary">
                                    Please contact your Manager for more information.
                                </p>
                            </div>
                        </CardContent>
                    </Card>

                    {renderTodayShiftCard("Cancelled Shift", false)}
                </div>
            ) : ((isShiftMoreThanOneHourAway || isShiftWithinOneHour) && !optimisticActiveShift && !isShiftCompletedToday && activeBooking?.worker_signed !== false) ? (
                /* ── STATE B (> 1 HR), STATE C (< 1 HR: "I'm Here") ── */
                <div className="w-full max-w-3xl mx-auto space-y-6 py-4">
                    {/* Top Card: Live Digital Wall Clock + Current Time + Actions */}
                    <Card className="shadow-xs border-card-border bg-white rounded-2xl p-6 sm:p-8">
                        <CardContent className="p-0 flex flex-col items-center justify-center space-y-6">
                            <LiveDigitalClock />

                            {/* Mutual Early Start Approval Alert Banner (when supervisor requested early start) */}
                            {earlyStartRequested && (
                                <div className="w-full max-w-md bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-center space-y-2 animate-in fade-in">
                                    <div className="flex items-center justify-center gap-1.5 text-emerald-900 font-bold text-sm">
                                        <Play size={16} className="text-emerald-600 fill-emerald-600" />
                                        Early Shift Start Requested
                                    </div>
                                    <p className="text-xs text-emerald-800 leading-relaxed">
                                        Site Supervisor <span className="font-semibold">{earlyStartRequester}</span> is on site and requested to start your shift early. Click below to approve and clock in immediately.
                                    </p>
                                    <Button
                                        size="sm"
                                        onClick={handleAcceptEarlyStart}
                                        disabled={acceptingEarlyStart}
                                        className="h-10 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs gap-1.5"
                                    >
                                        {acceptingEarlyStart ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} className="fill-white" />}
                                        Start Shift Early
                                    </Button>
                                </div>
                            )}

                            {/* Checked In On-Site Banner (after clicking I'm Here) */}
                            {isCheckedInOnSite && isShiftWithinOneHour && !earlyStartRequested && (
                                <div className="w-full max-w-md bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-center space-y-1">
                                    <p className="text-xs font-bold text-blue-900 flex items-center justify-center gap-1.5">
                                        <CheckCircle2 size={15} className="text-blue-600" />
                                        Checked In On Site
                                    </p>
                                    <p className="text-xs text-blue-700">
                                        Photo verified. Your supervisor has been notified. You will be clocked in at shift start ({formatTime12(activeBooking?.shift_start_time) || "scheduled time"}).
                                    </p>
                                </div>
                            )}

                            {/* Action Buttons: State C ("I'm Here"), State D ("Clock In"), vs State B ("Report As Sick" only) */}
                            <div className="flex flex-wrap items-center justify-center gap-3">
                                {isShiftWithinOneHour && !isCheckedInOnSite && (
                                    <Button
                                        className="h-11 px-7 text-sm font-bold bg-[#1e3a8a] hover:bg-[#172554] text-white shadow-xs rounded-xl gap-2 transition-all active:scale-95"
                                        onClick={handleImHereClick}
                                        disabled={uploadingPhoto}
                                    >
                                        {uploadingPhoto ? (
                                            <Loader2 size={16} className="animate-spin" />
                                        ) : (
                                            <Play size={16} className="fill-white" />
                                        )}
                                        I&apos;m Here
                                    </Button>
                                )}

                                <Button
                                    variant="outline"
                                    className="h-11 px-6 text-sm font-semibold border-amber-300 text-amber-900 bg-amber-50/70 hover:bg-amber-100 shadow-2xs rounded-xl"
                                    onClick={() => setIsSickModalOpen(true)}
                                >
                                    <Thermometer size={16} className="mr-2 text-amber-600" />
                                    Report As Sick
                                </Button>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Bottom Card: Shift Details */}
                    {renderTodayShiftCard(
                        !isShiftMoreThanOneHourAway ? "Today's Shift" : "Next Scheduled Shift",
                        !isShiftMoreThanOneHourAway,
                        shiftTiming.nextShiftDateStr
                    )}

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
            ) : (
                <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    
                    {/* ── LEFT COLUMN: Clock controls ── */}
                    <div className="lg:col-span-7 space-y-4">

                    {/* ── Booking Header Card (hidden during active shift and when shift completed today) ── */}
                    {activeBooking && !optimisticActiveShift && !isShiftCompletedToday && (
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

                        {/* ── ACTIVE SHIFT VIEW (STATES D, E, F) ── */}
                        {optimisticActiveShift ? (
                            <>
                                <div className="flex items-start justify-between gap-4 mb-6">
                                    <div>
                                        <p className="text-xs font-semibold text-gray-500 mb-0.5">
                                            Current Shift
                                        </p>
                                        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                                            {(optimisticActiveShift.project as any)?.name ?? activeBooking?.project?.name ?? "Wegier Kitchen"}
                                        </h2>
                                    </div>
                                    <div className="px-3 py-1 bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-semibold rounded-full flex items-center border border-emerald-200 shadow-2xs">
                                        <span className="h-2 w-2 bg-emerald-500 rounded-full mr-1.5 animate-pulse" />
                                        {optimisticActiveShift.break_start
                                            ? `On Break - ${currentBreakDurationMins ?? DEFAULT_POLICY.break_duration_minutes}m`
                                            : optimisticActiveShift.travel_start
                                            ? "Traveling"
                                            : "Clocked In"}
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

                                {/* Wall Clock & Elapsed Shift/Break Timer */}
                                <div className="flex flex-col items-center justify-center py-4 space-y-6">
                                    {/* Wall Clock: 06:02:59 PM / Current Time */}
                                    <LiveDigitalClock showDate={false} />

                                    {/* Large Monospace Timer: 00:01:29 with dynamic subtitle */}
                                    <div className="bg-slate-50/50 border border-slate-100 rounded-2xl px-6 py-4 w-full max-w-sm flex items-center justify-center shadow-2xs">
                                        {optimisticActiveShift.break_start ? (
                                            <ElapsedShiftTimer
                                                clockInTime={optimisticActiveShift.break_start}
                                                label="Current Break"
                                            />
                                        ) : (
                                            <ElapsedShiftTimer
                                                clockInTime={optimisticActiveShift.clock_in}
                                                label="Hours This Shift"
                                            />
                                        )}
                                    </div>
                                </div>

                                {/* Controls: 3 Buttons in a Row (States D, E, F) */}
                                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 mt-6 w-full max-w-full">
                                    {/* Button 1: End Break (State E) OR Clock Out (State F) OR Take Break (State D) */}
                                    {optimisticActiveShift.break_start ? (
                                        <Button
                                            size="lg"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 bg-[#f59e0b] hover:bg-[#d97706] text-white font-semibold text-xs sm:text-sm shadow-xs rounded-xl transition-all active:scale-95"
                                            onClick={() => handleAction("end_break")}
                                        >
                                            <Coffee size={16} className="mr-1.5 shrink-0" /> End Break
                                        </Button>
                                    ) : (allRequiredBreaksCompleted || isPastScheduledEnd) ? (
                                        <Button
                                            size="lg"
                                            variant="destructive"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 bg-[#dc2626] hover:bg-[#b91c1c] text-white font-semibold text-xs sm:text-sm shadow-xs rounded-xl transition-all active:scale-95"
                                            onClick={openDraftMode}
                                        >
                                            <LogOut size={16} className="mr-1.5 shrink-0" /> Clock Out
                                        </Button>
                                    ) : (
                                        <Button
                                            size="lg"
                                            variant="outline"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 border-amber-300 text-amber-900 bg-amber-50/70 hover:bg-amber-100 font-semibold text-xs sm:text-sm shadow-2xs rounded-xl transition-all active:scale-95"
                                            onClick={() => handleAction("start_break")}
                                            disabled={!!optimisticActiveShift.travel_start}
                                        >
                                            <Coffee size={16} className="mr-1.5 text-amber-600 shrink-0" /> Take Break
                                        </Button>
                                    )}

                                    {/* Button 2: Start Travel / End Travel */}
                                    {optimisticActiveShift.travel_start ? (
                                        <Button
                                            size="lg"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm shadow-xs rounded-xl transition-all active:scale-95"
                                            onClick={() => handleAction("end_travel")}
                                        >
                                            <MapPin size={16} className="mr-1.5 shrink-0" /> End Travel
                                        </Button>
                                    ) : (
                                        <Button
                                            size="lg"
                                            variant="outline"
                                            className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100/70 font-semibold text-xs sm:text-sm shadow-2xs rounded-xl transition-all active:scale-95"
                                            onClick={() => handleAction("start_travel")}
                                            disabled={!!optimisticActiveShift.break_start}
                                        >
                                            <MapPin size={16} className="mr-1.5 text-blue-600 shrink-0" /> Start Travel
                                        </Button>
                                    )}

                                    {/* Button 3: End Shift Early */}
                                    <Button
                                        size="lg"
                                        variant="outline"
                                        className="flex-1 min-w-[130px] sm:min-w-[140px] h-11 px-4 border-amber-300 text-amber-900 bg-amber-50/70 hover:bg-amber-100 font-semibold text-xs sm:text-sm shadow-2xs rounded-xl transition-all active:scale-95 gap-1.5"
                                        onClick={() => {
                                            setEndShiftReasonCode("convenience_leaving_early");
                                            setIsEndShiftOpen(true);
                                        }}
                                    >
                                        <AlertCircle size={16} className="text-amber-600 shrink-0" /> End Shift Early
                                    </Button>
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

                                {/* Review Timesheet & Clock Out Dialog — STATE I */}
                                <Dialog open={isDraftModeOpen} onOpenChange={(open) => { setIsDraftModeOpen(open); if (!open) { setIsDraftEditing(false); hasDraftBreaksEditedRef.current = false; } }}>
                                    <DialogContent className="sm:max-w-[480px]" aria-describedby={undefined}>
                                        <input
                                            ref={clockOutFileInputRef}
                                            data-testid="clock-out-photo-input"
                                            type="file"
                                            accept="image/*"
                                            capture="environment"
                                            className="hidden"
                                            onChange={handleFileChange}
                                        />
                                        <DialogHeader>
                                            <DialogTitle className="text-lg font-bold text-gray-900">
                                                Review Timesheet &amp; Clock Out
                                            </DialogTitle>
                                        </DialogHeader>

                                        {(() => {
                                            const formatSummaryHours = (h: number) => {
                                                const rounded = Math.round(h * 100) / 100;
                                                if (rounded <= 0) return "0";
                                                if (Number.isInteger(rounded)) return String(rounded);
                                                const str = String(rounded);
                                                return str.startsWith("0.") ? str.slice(1) : str;
                                            };

                                            const {
                                                scheduledNonBillableMins,
                                                scheduledBillableMins,
                                                sections,
                                            } = calcScheduledBreakBreakdown(effectiveScheduledShiftHours, breakPolicy);
                                            const scheduledNonBillableHrs = scheduledNonBillableMins / 60;
                                            const scheduledBillableHrs = scheduledBillableMins / 60;

                                            let actualElapsedMins = 0;
                                            if (draftClockIn && draftClockOut) {
                                                const [inH, inM] = draftClockIn.split(":").map(Number);
                                                const [outH, outM] = draftClockOut.split(":").map(Number);
                                                if (!isNaN(inH) && !isNaN(outH)) {
                                                    actualElapsedMins = (outH * 60 + (outM || 0)) - (inH * 60 + (inM || 0));
                                                    if (actualElapsedMins < 0) actualElapsedMins += 24 * 60;
                                                }
                                            }
                                            const draftSlotMinutes = (["break1", "lunch", "break2"] as const)
                                                .map((slotId) => {
                                                    const { start, end } = draftBreakSlots[slotId];
                                                    if (!start || !end) return 0;
                                                    const [sh, sm] = start.split(":").map(Number);
                                                    const [eh, em] = end.split(":").map(Number);
                                                    if (isNaN(sh) || isNaN(eh)) return 0;
                                                    let diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                                                    if (diff < 0) diff += 24 * 60;
                                                    return Math.max(0, diff);
                                                })
                                                .filter((m) => m > 0);
                                            const {
                                                nonBillableMinutes: actualNonBillableMins,
                                                billableMinutes: actualBillableMins,
                                            } = calcBillableAndNonBillableFromElapsed({
                                                elapsedMinutes: actualElapsedMins,
                                                totalBreakMinutes: Math.max(0, draftBreakMins),
                                                scheduledHours: effectiveScheduledShiftHours,
                                                policy: breakPolicy,
                                                recordedSlotMinutes: draftSlotMinutes,
                                            });
                                            const actualNonBillableHrs = actualNonBillableMins / 60;
                                            const actualBillableHrs = actualBillableMins / 60;

                                            const handleBreakSlotChange = (
                                                slotId: "break1" | "lunch" | "break2",
                                                field: "start" | "end",
                                                val: string
                                            ) => {
                                                hasDraftBreaksEditedRef.current = true;
                                                setDraftBreakSlots((prev) => {
                                                    const next = {
                                                        ...prev,
                                                        [slotId]: { ...prev[slotId], [field]: val },
                                                    };
                                                    const recomputed = calcBreakSlotMinutes(next);
                                                    if (recomputed !== null) {
                                                        setDraftBreakMins(recomputed);
                                                    }
                                                    return next;
                                                });
                                            };

                                            return (
                                                <div className="space-y-4 py-1">
                                                    {/* Scheduled Hours & Actual Hours Summary Cards */}
                                                    <div className="grid grid-cols-2 gap-3">
                                                        <div className="border border-[#e2e8f0] rounded-2xl p-3.5 bg-[#f8fafc]">
                                                            <p className="text-sm font-bold text-gray-900 text-center mb-2">
                                                                Scheduled Hours
                                                            </p>
                                                            <div className="space-y-1 text-xs sm:text-sm text-gray-800">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span>Billable Hours:</span>
                                                                    <span className="font-mono font-medium tabular-nums">
                                                                        {formatSummaryHours(scheduledBillableHrs)}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span>Non-Billable Hours:</span>
                                                                    <span className="font-mono font-medium tabular-nums">
                                                                        {formatSummaryHours(scheduledNonBillableHrs)}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="border border-[#e2e8f0] rounded-2xl p-3.5 bg-[#f8fafc]">
                                                            <p className="text-sm font-bold text-gray-900 text-center mb-2">
                                                                Actual Hours
                                                            </p>
                                                            <div className="space-y-1 text-xs sm:text-sm text-gray-800">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span>Billable Hours:</span>
                                                                    <span className="font-mono font-medium tabular-nums">
                                                                        {formatSummaryHours(actualBillableHrs)}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span>Non-Billable Hours:</span>
                                                                    <span className="font-mono font-medium tabular-nums">
                                                                        {formatSummaryHours(actualNonBillableHrs)}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Clock In */}
                                                    <div className="space-y-1.5">
                                                        <Label htmlFor="review-clock-in" className="text-xs font-bold text-gray-700">Clock In</Label>
                                                        <Input
                                                            id="review-clock-in"
                                                            type="time"
                                                            value={draftClockIn}
                                                            disabled={!isDraftEditing}
                                                            onChange={(e) => setDraftClockIn(e.target.value)}
                                                            className="font-mono text-sm h-11 rounded-xl disabled:bg-gray-50 disabled:text-gray-800 disabled:opacity-100"
                                                        />
                                                    </div>

                                                    {/* Sequential Breaks display */}
                                                    {(sections.length > 0 || Boolean(draftBreakSlots.break1.start) || Boolean(draftBreakSlots.lunch.start)) && (
                                                        <div className="space-y-3">
                                                            {(sections.length > 0 ? sections : [{ id: "break1" as const, startLabel: "Break Start", endLabel: "Break End" }]).map((s) => {
                                                                const slot = draftBreakSlots[s.id] || { start: "", end: "" };
                                                                return (
                                                                    <div key={s.id} className="grid grid-cols-2 gap-3">
                                                                        <div className="space-y-1.5">
                                                                            <Label htmlFor={`review-${s.id}-start`} className="text-xs font-semibold text-gray-600">{s.startLabel}</Label>
                                                                            <Input
                                                                                id={`review-${s.id}-start`}
                                                                                type="time"
                                                                                value={slot.start}
                                                                                disabled={!isDraftEditing}
                                                                                onChange={(e) => handleBreakSlotChange(s.id, "start", e.target.value)}
                                                                                className="font-mono text-sm h-11 rounded-xl disabled:bg-gray-50 disabled:text-gray-800 disabled:opacity-100"
                                                                            />
                                                                        </div>
                                                                        <div className="space-y-1.5">
                                                                            <Label htmlFor={`review-${s.id}-end`} className="text-xs font-semibold text-gray-600">{s.endLabel}</Label>
                                                                            <Input
                                                                                id={`review-${s.id}-end`}
                                                                                type="time"
                                                                                value={slot.end}
                                                                                disabled={!isDraftEditing}
                                                                                onChange={(e) => handleBreakSlotChange(s.id, "end", e.target.value)}
                                                                                className="font-mono text-sm h-11 rounded-xl disabled:bg-gray-50 disabled:text-gray-800 disabled:opacity-100"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}

                                                    {/* Clock Out */}
                                                    <div className="space-y-1.5">
                                                        <Label htmlFor="review-clock-out" className="text-xs font-bold text-gray-700">Clock Out</Label>
                                                        <Input
                                                            id="review-clock-out"
                                                            type="time"
                                                            value={draftClockOut}
                                                            disabled={!isDraftEditing}
                                                            onChange={(e) => setDraftClockOut(e.target.value)}
                                                            className="font-mono text-sm h-11 rounded-xl disabled:bg-gray-50 disabled:text-gray-800 disabled:opacity-100"
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        <DialogFooter className="pt-3 flex gap-2 sm:justify-end">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => {
                                                    setIsDraftModeOpen(false);
                                                    setIsDraftEditing(false);
                                                }}
                                                className="rounded-xl h-10 px-5"
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => setIsDraftEditing((prev) => !prev)}
                                                className={`rounded-xl h-10 px-6 ${isDraftEditing ? "border-primary text-primary bg-blue-50/60" : ""}`}
                                            >
                                                {isDraftEditing ? "Done" : "Edit"}
                                            </Button>
                                            <Button
                                                type="button"
                                                onClick={handleDraftModeSubmit}
                                                disabled={draftSubmitting || uploadingPhoto}
                                                className="bg-red-600 text-white hover:bg-red-700 font-semibold rounded-xl h-10 px-6 gap-2"
                                            >
                                                {(draftSubmitting || uploadingPhoto) ? (
                                                    <>
                                                        <Loader2 size={16} className="animate-spin" />
                                                        {uploadingPhoto
                                                            ? "Uploading Photo..."
                                                            : gpsStatus === "capturing"
                                                            ? "Acquiring GPS..."
                                                            : "Clocking Out..."}
                                                    </>
                                                ) : (
                                                    <>
                                                        <LogOut size={16} />
                                                        Confirm &amp; Clock Out
                                                    </>
                                                )}
                                            </Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </>
                        ) : activeBooking ? (
                            /* ── BOOKING EXISTS, NOT CLOCKED IN ── */
                            isShiftCompletedToday && !hasApprovedOt ? (
                                /* STATE H: Regular shift already completed & clocked out */
                                <div className="flex flex-col items-center justify-center text-center py-4 px-2 sm:px-6">
                                    <h2 className="text-2xl font-bold text-gray-900 mb-6">
                                        Shift Completed
                                    </h2>

                                    {/* Metric Boxes: Total Billable Hours & Total Non-Billable Hours */}
                                    <div className="grid grid-cols-2 gap-4 w-full max-w-md mb-6">
                                        <div className="border border-card-border rounded-xl p-4 bg-white shadow-2xs text-center">
                                            <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">
                                                Total Billable Hours
                                            </p>
                                            <p className="text-2xl sm:text-3xl font-bold text-gray-900 font-mono">
                                                {displayWorkedHours.toFixed(1)}
                                            </p>
                                        </div>
                                        <div className="border border-card-border rounded-xl p-4 bg-white shadow-2xs text-center">
                                            <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">
                                                Total Non-Billable Hours
                                            </p>
                                            <p className="text-2xl sm:text-3xl font-bold text-gray-900 font-mono">
                                                {displayNonBillableHours.toFixed(1)}
                                            </p>
                                        </div>
                                    </div>

                                    <p className="text-text-secondary max-w-md text-xs sm:text-sm leading-relaxed">
                                        You have clocked out of your shift for today. If your supervisor asks you to return or work overtime, they will request it through the app. Once approved, you can clock back in.
                                    </p>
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
                                            onClick={() => handleClockInClick()}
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
                                            onClick={() => handleClockInClick()}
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

                {/* In Active Shift (States D, E, F) or Shift Completed (State H), render shift card directly beneath the clock card */}
                {(optimisticActiveShift || (!isShiftCompletedToday && !isShiftExpired && activeBooking)) && renderTodayShiftCard("Today's Shift", Boolean(optimisticActiveShift))}
                {isShiftCompletedToday && !hasApprovedOt && renderTodayShiftCard("Completed Shift", false)}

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

            {/* Geofence Blocked Modal (Clock In) */}
            <Dialog open={Boolean(geofenceBlockedInfo)} onOpenChange={(open) => { if (!open) setGeofenceBlockedInfo(null); }}>
                <DialogContent className="sm:max-w-[440px]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-amber-700">
                            <MapPinOff className="h-5 w-5" />
                            Location Check Required
                        </DialogTitle>
                        <DialogDescription>
                            {geofenceBlockedInfo?.message || "You must be within the jobsite geofence to clock in."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                        <p className="font-semibold">Need help clocking in?</p>
                        <p>Move closer to the jobsite pin and tap <strong>Retry GPS</strong>, or <strong>see your checked-in supervisor</strong> on site to clock you in on their device.</p>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setGeofenceBlockedInfo(null)}>
                            Close
                        </Button>
                        <Button
                            onClick={() => {
                                setGeofenceBlockedInfo(null);
                                handleClockInClick(true);
                            }}
                        >
                            Retry GPS
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Clock-Out Exception Modal (Outside Geofence / Unverified GPS) */}
            <Dialog open={clockOutExceptionOpen} onOpenChange={setClockOutExceptionOpen}>
                <DialogContent className="sm:max-w-[460px]">
                    <DialogHeader>
                        <DialogTitle>Clock-Out Exception</DialogTitle>
                        <DialogDescription>
                            You appear to be outside the jobsite geofence (or GPS could not be verified). No photo is needed — please select a reason to submit your clock-out.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleClockOutExceptionSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label>Exception Type</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    variant={clockOutExceptionType === "forgot_to_clock_out" ? "default" : "outline"}
                                    onClick={() => setClockOutExceptionType("forgot_to_clock_out")}
                                    className="w-full"
                                >
                                    Forgot to Clock Out
                                </Button>
                                <Button
                                    type="button"
                                    variant={clockOutExceptionType === "other" ? "default" : "outline"}
                                    onClick={() => setClockOutExceptionType("other")}
                                    className="w-full"
                                >
                                    Other
                                </Button>
                            </div>
                        </div>

                        {clockOutExceptionType === "forgot_to_clock_out" && (
                            <div className="space-y-1.5">
                                <Label htmlFor="exception-end-time">Actual End Time</Label>
                                <Input
                                    id="exception-end-time"
                                    type="time"
                                    value={clockOutExceptionEndTime}
                                    onChange={(e) => setClockOutExceptionEndTime(e.target.value)}
                                    required
                                />
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label htmlFor="exception-reason">Reason (Required)</Label>
                            <textarea
                                id="exception-reason"
                                value={clockOutExceptionReason}
                                onChange={(e) => setClockOutExceptionReason(e.target.value)}
                                placeholder="Explain why you are clocking out away from the jobsite..."
                                rows={3}
                                required
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            />
                        </div>

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setClockOutExceptionOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={clockOutExceptionSubmitting}>
                                {clockOutExceptionSubmitting ? "Submitting..." : "Submit Clock-Out"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
