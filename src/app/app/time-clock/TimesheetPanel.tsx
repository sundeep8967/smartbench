"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
    Pencil, Lock, CheckCircle2, Clock, AlertCircle,
    Loader2, Info, Timer
} from "lucide-react";
import { editTimeEntryFieldAction, submitManualTimesheetForBookingAction } from "./actions";
import { useToast } from "@/components/ui/use-toast";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BreakPolicy {
    break_required_after_hours: number;
    break_duration_minutes: number;
    break_is_paid: boolean;
    lunch_required_after_hours: number;
    lunch_duration_minutes: number;
    lunch_is_paid: boolean;
}

export interface TodayTimeEntry {
    id: string;
    clock_in: string | null;
    clock_out: string | null;
    break_start: string | null;
    break_end: string | null;
    total_break_minutes: number;
    status: string;
    notes: string | null;
    auto_approval_at?: string | null;
}

export interface ActiveBooking {
    id: string;
    start_date: string;
    end_date?: string | null;
    shift_start_time?: string | null;
    shift_end_time?: string | null;
    lender_company_id?: string | null;
    borrower_company_id?: string | null;
    worker_id?: string | null;
    lender_company_name: string | null;
    lender_company?: { name: string } | null;
    project: { id: string; name: string; address: string } | null;
    access_window: { open: string; close: string } | null;
    safety_orientation_confirmed?: boolean;
    insurance_status?: string | null;
    supervisor_on_site?: boolean;
    worker_signed?: boolean;
}

interface TimesheetPanelProps {
    timeEntry: TodayTimeEntry | null;
    booking: ActiveBooking;
    breakPolicy: BreakPolicy | null;
    isActiveShift: boolean; // user currently has an active (clocked-in) shift
    scheduledShiftHours?: number;
}

// ─── Constants & Helpers ─────────────────────────────────────────────────────

export const DEFAULT_POLICY: BreakPolicy = {
    break_required_after_hours: 4,
    break_duration_minutes: 15,
    break_is_paid: false,
    lunch_required_after_hours: 6,
    lunch_duration_minutes: 30,
    lunch_is_paid: false,
};

function isoToHHMM(iso: string | null | undefined): string {
    if (!iso) return "";
    try {
        const d = new Date(iso);
        const h = d.getHours().toString().padStart(2, "0");
        const m = d.getMinutes().toString().padStart(2, "0");
        return `${h}:${m}`;
    } catch { return ""; }
}

function isoTo12h(iso: string | null | undefined): string {
    if (!iso) return "--:-- --";
    try {
        return new Date(iso).toLocaleTimeString("en-US", {
            hour: "2-digit", minute: "2-digit", hour12: true
        });
    } catch { return "--:-- --"; }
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

function calcShiftHours(entry: TodayTimeEntry | null, isActive: boolean, fallbackHours: number = 8): number {
    if (!entry?.clock_in) return fallbackHours;
    const start = new Date(entry.clock_in).getTime();
    const end = entry.clock_out
        ? new Date(entry.clock_out).getTime()
        : isActive ? Date.now() : start + fallbackHours * 3600000;
    return Math.max(0, (end - start) / 3600000);
}

function calcManualHours(ci: string, co: string): number {
    if (!ci || !co) return 0;
    const d = new Date().toISOString().split("T")[0];
    const s = new Date(`${d}T${ci}:00`).getTime();
    let e = new Date(`${d}T${co}:00`).getTime();
    if (e <= s) e += 86400000;
    return Math.max(0, (e - s) / 3600000);
}

export interface BreakSection {
    id: "break1" | "lunch" | "break2";
    startLabel: string;
    endLabel: string;
    type: "break" | "lunch";
    durationMins: number;
}

export function getBreakSections(hours: number, policy: BreakPolicy | null): BreakSection[] {
    const p = policy || DEFAULT_POLICY;
    const sections: BreakSection[] = [];
    if (hours >= p.break_required_after_hours) {
        sections.push({
            id: "break1",
            startLabel: "Break Start",
            endLabel: "Break End",
            type: "break",
            durationMins: p.break_duration_minutes
        });
    }
    if (hours >= p.lunch_required_after_hours) {
        sections.push({
            id: "lunch",
            startLabel: "Lunch Start",
            endLabel: "Lunch End",
            type: "lunch",
            durationMins: p.lunch_duration_minutes
        });
    }
    if (hours >= 8) {
        sections.push({
            id: "break2",
            startLabel: "Break Start",
            endLabel: "Break End",
            type: "break",
            durationMins: p.break_duration_minutes
        });
    }
    return sections;
}

export interface ParsedBreakItem {
    start: string | null;
    end: string | null;
}

export function parseBreaksFromEntry(entry: TodayTimeEntry | null): {
    break1: ParsedBreakItem;
    lunch: ParsedBreakItem;
    break2: ParsedBreakItem;
} {
    const result = {
        break1: { start: null as string | null, end: null as string | null },
        lunch: { start: null as string | null, end: null as string | null },
        break2: { start: null as string | null, end: null as string | null },
    };

    if (!entry) return result;

    let parsedList: Array<{ start: string; end: string; duration_minutes?: number }> = [];
    if (entry.notes) {
        const match = entry.notes.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
        if (match && match[1]) {
            try {
                parsedList = JSON.parse(match[1]);
            } catch {
                parsedList = [];
            }
        }
    }

    // Populate completed breaks from parsed JSON list
    if (parsedList.length > 0) {
        if (parsedList[0]) {
            result.break1 = { start: parsedList[0].start, end: parsedList[0].end };
        }
        if (parsedList[1]) {
            result.lunch = { start: parsedList[1].start, end: parsedList[1].end };
        }
        if (parsedList[2]) {
            result.break2 = { start: parsedList[2].start, end: parsedList[2].end };
        }
    } else {
        // Fallback for single completed break stored directly in columns
        if (entry.break_end) {
            let derivedStart = entry.break_start || null;
            if (!derivedStart && entry.total_break_minutes && entry.total_break_minutes > 0) {
                // If break_start was cleared but total_break_minutes and break_end exist, derive start
                const endMs = new Date(entry.break_end).getTime();
                if (!isNaN(endMs)) {
                    derivedStart = new Date(endMs - entry.total_break_minutes * 60000).toISOString();
                }
            }
            result.break1 = { start: derivedStart, end: entry.break_end };
        }
    }

    // If an active break is currently in progress (break_start is non-null), place it into the next available slot
    if (entry.break_start) {
        if (!result.break1.start) {
            result.break1 = { start: entry.break_start, end: null };
        } else if (!result.lunch.start) {
            result.lunch = { start: entry.break_start, end: null };
        } else if (!result.break2.start) {
            result.break2 = { start: entry.break_start, end: null };
        }
    }

    return result;
}

// ─── TimeFieldDisplay ─────────────────────────────────────────────────────────

interface TimeFieldDisplayProps {
    label: string;
    isoValue: string | null;
    isLocked: boolean;
    canEnter?: boolean;
    onEdit?: () => void;
    onEnter?: () => void;
}

function TimeFieldDisplay({ label, isoValue, isLocked, canEnter, onEdit, onEnter }: TimeFieldDisplayProps) {
    const hasValue = !!isoValue;
    const isActionable = (!isLocked && hasValue && onEdit) || (!isLocked && !hasValue && canEnter && onEnter);

    return (
        <div className="space-y-2 flex flex-col">
            <span className="text-[15px] font-bold text-gray-900 select-none tracking-tight">
                {label}
            </span>
            <div
                onClick={() => {
                    if (isLocked) return;
                    if (hasValue && onEdit) onEdit();
                    else if (!hasValue && canEnter && onEnter) onEnter();
                }}
                className={`flex items-center justify-between px-4 py-3 rounded-2xl border border-gray-200 bg-white transition-all min-h-[48px] shadow-[0_1px_2px_rgba(0,0,0,0.02)] ${
                    isActionable ? "cursor-pointer hover:border-gray-400 group" : ""
                }`}
            >
                <span className={`font-mono text-[14px] tracking-widest tabular-nums select-none ${
                    hasValue ? "text-gray-900 font-medium" : "text-gray-400 font-normal"
                }`}>
                    {isoTo12h(isoValue)}
                </span>
                <div className="flex items-center gap-1.5">
                    {!isLocked && hasValue && onEdit && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onEdit(); }}
                            title={`Edit ${label}`}
                            className="p-1 rounded-md text-gray-400 group-hover:text-primary hover:bg-primary/10 transition-colors"
                        >
                            <Pencil size={13} />
                        </button>
                    )}
                    {isLocked && hasValue && (
                        <Lock size={13} className="text-gray-300 stroke-[2] flex-shrink-0" />
                    )}
                </div>
            </div>
        </div>
    );
}

// ─── EditTimeDialog ───────────────────────────────────────────────────────────

interface EditTimeDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    fieldLabel: string;
    currentISO: string | null;
    onSave: (newHHMM: string, reason: string) => Promise<void>;
}

function EditTimeDialog({ open, onOpenChange, fieldLabel, currentISO, onSave }: EditTimeDialogProps) {
    const [time, setTime] = useState(isoToHHMM(currentISO));
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState("");
    const isEditing = !!currentISO;

    const handleSave = async () => {
        if (!time) { setErr("Please select a time."); return; }
        if (!reason.trim() || reason.trim().length < 5) {
            setErr("Please provide a reason (at least 5 characters).");
            return;
        }
        setSaving(true);
        setErr("");
        try {
            await onSave(time, reason.trim());
            onOpenChange(false);
            setReason("");
        } catch (e: any) {
            setErr(e.message || "Failed to save. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!saving) { onOpenChange(v); if (!v) { setErr(""); setReason(""); } } }}>
            <DialogContent className="sm:max-w-[400px] lg:left-[calc(50%+128px)]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <Clock size={17} className="text-primary" />
                        {isEditing ? "Edit" : "Enter"} {fieldLabel}
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-1">
                    {isEditing && currentISO && (
                        <div className="flex items-center gap-2.5 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-lg">
                            <AlertCircle size={13} className="text-amber-600 flex-shrink-0" />
                            <p className="text-sm text-amber-800">
                                Current value: <span className="font-bold">{isoTo12h(currentISO)}</span>
                            </p>
                        </div>
                    )}
                    <div className="space-y-1.5">
                        <Label>New Time</Label>
                        <Input
                            type="time"
                            value={time}
                            onChange={e => { setTime(e.target.value); setErr(""); }}
                            className="font-mono text-base"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label>
                            Reason <span className="text-red-500">*</span>
                            <span className="text-text-tertiary font-normal ml-1.5 text-xs">visible to supervisor</span>
                        </Label>
                        <textarea
                            value={reason}
                            onChange={e => { setReason(e.target.value); setErr(""); }}
                            placeholder="e.g. Forgot to clock out for break, phone died, no signal..."
                            className="w-full border border-input rounded-lg px-3 py-2.5 text-sm min-h-[90px] resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                            maxLength={500}
                        />
                        <div className="flex justify-between">
                            <p className="text-xs text-text-tertiary">This edit is permanently recorded.</p>
                            <p className="text-xs text-text-tertiary">{reason.length}/500</p>
                        </div>
                    </div>
                    {err && (
                        <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg border border-red-100">
                            <AlertCircle size={13} className="flex-shrink-0" />
                            {err}
                        </div>
                    )}
                </div>
                <DialogFooter className="pt-2">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
                    <Button onClick={handleSave} disabled={saving || !time || !reason.trim()}>
                        {saving ? <><Loader2 size={13} className="mr-1.5 animate-spin" />Saving...</> : "Save Change"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
    Active: { label: "● Shift In Progress", className: "bg-green-50 text-green-700 border-green-100" },
    Pending_Verification: { label: "Pending Review", className: "bg-orange-50 text-orange-700 border-orange-100" },
    Verified: { label: "✓ Verified", className: "bg-green-50 text-green-700 border-green-100" },
    Disputed: { label: "Disputed", className: "bg-red-50 text-red-700 border-red-100" },
    Pending_Supervisor_Verification: { label: "Pending Supervisor", className: "bg-blue-50 text-blue-700 border-blue-100" },
};

// ─── ManualForm ───────────────────────────────────────────────────────────────

type ManualFormState = {
    clockIn: string; clockOut: string;
    break1Start: string; break1End: string;
    lunchStart: string; lunchEnd: string;
    break2Start: string; break2End: string;
    reason: string;
};

const EMPTY_FORM: ManualFormState = {
    clockIn: "", clockOut: "", break1Start: "", break1End: "",
    lunchStart: "", lunchEnd: "", break2Start: "", break2End: "", reason: "",
};

const BREAK_LABEL_MAP: Record<BreakSection["id"], { startKey: keyof ManualFormState; endKey: keyof ManualFormState; displayLabel: string }> = {
    break1: { startKey: "break1Start", endKey: "break1End", displayLabel: "Break" },
    lunch: { startKey: "lunchStart", endKey: "lunchEnd", displayLabel: "Lunch" },
    break2: { startKey: "break2Start", endKey: "break2End", displayLabel: "Break" },
};

// ─── Main Component ───────────────────────────────────────────────────────────

export default function TimesheetPanel({
    timeEntry,
    booking,
    breakPolicy,
    isActiveShift,
    scheduledShiftHours = 8,
}: TimesheetPanelProps) {
    const { toast } = useToast();

    const [showManualForm, setShowManualForm] = useState(false);
    const [form, setForm] = useState<ManualFormState>(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);

    const [editDialog, setEditDialog] = useState<{
        open: boolean;
        field: "clock_in" | "clock_out" | "break_start" | "break_end";
        label: string;
        currentISO: string | null;
    } | null>(null);
    // Compute shift hours for break section logic:
    // 1. If booking has start/end times, derive duration from them (supports both HH:MM:SS and HH:MM AM/PM)
    // 2. If scheduledShiftHours is provided and > 0, use it
    // 3. Fall back to completed timeEntry elapsed hours, or 8h default
    const derivedBookingHours = useMemo(() => {
        if (booking?.shift_start_time && booking?.shift_end_time) {
            // Helper supports 24h (08:00:00, 12:00) and 12h (8:00 AM, 12:00 PM) formats
            const parseMinutes = (t: string) => {
                const match = t.trim().match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
                if (!match) return null;
                let hour = parseInt(match[1], 10);
                const min = parseInt(match[2], 10);
                const mer = match[3]?.toUpperCase();
                if (mer === "PM" && hour < 12) hour += 12;
                if (mer === "AM" && hour === 12) hour = 0;
                return hour * 60 + min;
            };
            const sMin = parseMinutes(booking.shift_start_time);
            const eMin = parseMinutes(booking.shift_end_time);
            if (sMin !== null && eMin !== null) {
                let diff = eMin - sMin;
                if (diff <= 0) diff += 24 * 60;
                return diff / 60;
            }
        }
        return (booking as any)?.shift_hours || null;
    }, [booking?.shift_start_time, booking?.shift_end_time, (booking as any)?.shift_hours]);

    const effectiveBaseHours = derivedBookingHours && derivedBookingHours > 0
        ? derivedBookingHours
        : (scheduledShiftHours && scheduledShiftHours > 0 ? scheduledShiftHours : 8);

    const shiftHours = useMemo(() => {
        if (isActiveShift) return effectiveBaseHours;
        if (timeEntry?.clock_in && timeEntry?.clock_out) {
            // For a completed shift, the schedule policy was established by the booked shift duration
            return effectiveBaseHours;
        }
        if (timeEntry) return calcShiftHours(timeEntry, isActiveShift, effectiveBaseHours);
        if (form.clockIn && form.clockOut) return calcManualHours(form.clockIn, form.clockOut) || effectiveBaseHours;
        return effectiveBaseHours;
    }, [timeEntry, isActiveShift, form.clockIn, form.clockOut, effectiveBaseHours]);

    const parsedBreaks = useMemo(() => parseBreaksFromEntry(timeEntry), [timeEntry]);

    const breakSections = useMemo(() => {
        const sections = getBreakSections(shiftHours, breakPolicy);
        if ((parsedBreaks.lunch.start || parsedBreaks.lunch.end) && !sections.some(s => s.id === "lunch")) {
            sections.push({
                id: "lunch",
                startLabel: "Lunch  Start Time",
                endLabel: "Lunch  End Time",
                type: "lunch",
                durationMins: (breakPolicy || DEFAULT_POLICY).lunch_duration_minutes || 30
            });
        }
        if ((parsedBreaks.break2.start || parsedBreaks.break2.end) && !sections.some(s => s.id === "break2")) {
            sections.push({
                id: "break2",
                startLabel: "Break  Start Time",
                endLabel: "Break  End Time",
                type: "break",
                durationMins: (breakPolicy || DEFAULT_POLICY).break_duration_minutes || 15
            });
        }
        return sections;
    }, [shiftHours, breakPolicy, parsedBreaks]);

    const isLocked = timeEntry?.status === "Verified";
    const isPendingVerification = timeEntry?.status === "Pending_Verification";
    const baseDate = timeEntry?.clock_in
        ? new Date(timeEntry.clock_in).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0];

    const statusCfg = timeEntry ? (STATUS_CONFIG[timeEntry.status] ?? { label: timeEntry.status, className: "bg-gray-50 text-gray-600 border-gray-100" }) : null;

    // ── Access Window Guard ──────────────────────────────────────────────────────
    const now = new Date();
    // If a timeEntry already exists (e.g. clocked out / completed shift today),
    // always show the timesheet card so the worker can review their shift record.
    // Only lock out with "Not Yet Available" if they haven't clocked in yet and it's outside access window.
    // Prioritize booking.shift_start_time / booking.shift_end_time for local wall-clock calculation.
    let outsideWindow = false;
    let isTooEarly = false;
    let windowOpenTimeStr = "";
    let windowCloseTimeStr = "";

    if (!isActiveShift && !timeEntry) {
        if (booking.shift_start_time && booking.shift_end_time) {
            const startMins = parseMinutesFromTimeStr(booking.shift_start_time);
            const endMins = parseMinutesFromTimeStr(booking.shift_end_time);
            if (startMins !== null && endMins !== null) {
                const schedStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(startMins / 60), startMins % 60, 0);
                if (now.getHours() >= 20 && Math.floor(startMins / 60) <= 4) {
                    schedStart.setDate(schedStart.getDate() + 1);
                }
                const schedEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(endMins / 60), endMins % 60, 0);
                if (endMins <= startMins) {
                    schedEnd.setDate(schedEnd.getDate() + 1);
                }

                const openTimeMs = schedStart.getTime() - 60 * 60 * 1000;
                const closeTimeMs = schedEnd.getTime() + 4 * 60 * 60 * 1000;

                if (now.getTime() < openTimeMs) {
                    outsideWindow = true;
                    isTooEarly = true;
                } else if (now.getTime() > closeTimeMs) {
                    outsideWindow = true;
                    isTooEarly = false;
                }

                windowOpenTimeStr = new Date(openTimeMs).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
                windowCloseTimeStr = new Date(closeTimeMs).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
            }
        } else if (booking.access_window) {
            const openDate = new Date(booking.access_window.open);
            const closeDate = new Date(booking.access_window.close);
            if (now < openDate || now > closeDate) {
                outsideWindow = true;
                isTooEarly = now < openDate;
                windowOpenTimeStr = openDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
                windowCloseTimeStr = closeDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
            }
        }
    }

    if (outsideWindow) {
        const openTime = windowOpenTimeStr;
        const closeTime = windowCloseTimeStr;
        return (
            <Card className="border-card-border shadow-sm" noPadding>
                <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                        <CardTitle className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                            Today&apos;s Timesheet
                        </CardTitle>
                        <span className="text-xs font-medium px-2.5 py-1 rounded-full border bg-gray-50 text-gray-400 border-gray-100">
                            {isTooEarly ? "Not Yet Available" : "Window Closed"}
                        </span>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col items-center pt-2 pb-0 text-center">
                        <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                            <Timer size={20} className="text-text-tertiary" />
                        </div>
                        <p className="text-sm font-semibold text-gray-700 mb-1">
                            {isTooEarly ? "Timesheet not yet available" : "Timesheet edit window has closed"}
                        </p>
                        <p className="text-xs text-text-tertiary max-w-xs">
                            {isTooEarly
                                ? <>Timesheet access opens at <span className="font-semibold text-gray-700">{openTime}</span> (1 hour before your shift).</>
                                : <>The edit window closed at <span className="font-semibold text-gray-700">{closeTime}</span>. Please contact your supervisor for any corrections.</>}
                        </p>
                    </div>
                </CardContent>
            </Card>
        );
    }

    // Field edit handler
    const handleEditSave = async (newTime: string, reason: string) => {
        if (!editDialog || !timeEntry) throw new Error("No edit context");
        await editTimeEntryFieldAction(timeEntry.id, editDialog.field, newTime, baseDate, reason);
        toast({ title: "Time Updated", description: `${editDialog.label} updated. Your supervisor will see the change.` });
    };

    // Open edit dialog helper
    const openEdit = (field: "clock_in" | "clock_out" | "break_start" | "break_end", label: string, currentISO: string | null) =>
        setEditDialog({ open: true, field, label, currentISO });

    // Manual form field setter
    const setField = (key: keyof ManualFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(prev => ({ ...prev, [key]: e.target.value }));

    // Manual form submit
    const handleManualSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.clockIn || !form.clockOut) {
            toast({ title: "Validation", description: "Shift start and end times are required.", variant: "destructive" });
            return;
        }
        if (!form.reason.trim() || form.reason.trim().length < 10) {
            toast({ title: "Validation", description: "Please provide a reason (min. 10 characters).", variant: "destructive" });
            return;
        }
        setSubmitting(true);
        try {
            await submitManualTimesheetForBookingAction({
                bookingId: booking.id,
                shiftDate: baseDate,
                clockIn: form.clockIn,
                clockOut: form.clockOut,
                break1Start: form.break1Start || undefined,
                break1End: form.break1End || undefined,
                lunchStart: form.lunchStart || undefined,
                lunchEnd: form.lunchEnd || undefined,
                break2Start: form.break2Start || undefined,
                break2End: form.break2End || undefined,
                reason: form.reason,
            });
            toast({ title: "Timesheet Submitted", description: "Submitted for supervisor review. Auto-approved in 4 hours if no response." });
            setShowManualForm(false);
            setForm(EMPTY_FORM);
        } catch (err: any) {
            toast({ title: "Submission Failed", description: err.message, variant: "destructive" });
        } finally {
            setSubmitting(false);
        }
    };

    // ── RENDER: Active Shift Preview (read-only snapshot while clocked in) ──
    if (isActiveShift && timeEntry) {
        return (
            <Card className="border-card-border shadow-sm" noPadding>
                <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                        <CardTitle className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                            Today&apos;s Timesheet
                        </CardTitle>
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_CONFIG.Active.className}`}>
                            {STATUS_CONFIG.Active.label}
                        </span>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Shift Start Row (Row 1: Left column only) */}
                    <div className="grid grid-cols-2 gap-4">
                        <TimeFieldDisplay
                            label="Shift Start"
                            isoValue={timeEntry.clock_in}
                            isLocked={true}
                        />
                        <div />
                    </div>

                    {/* Dynamic Break Rows */}
                    {breakSections.map(s => {
                        const slot = parsedBreaks[s.id] || { start: null, end: null };
                        return (
                            <div key={s.id} className="grid grid-cols-2 gap-4">
                                <TimeFieldDisplay
                                    label={s.startLabel}
                                    isoValue={slot.start}
                                    isLocked={true}
                                />
                                <TimeFieldDisplay
                                    label={s.endLabel}
                                    isoValue={slot.end}
                                    isLocked={true}
                                />
                            </div>
                        );
                    })}

                    {/* Shift End Row (Final Row: Left column only) */}
                    <div className="grid grid-cols-2 gap-4">
                        <TimeFieldDisplay
                            label="Shift End"
                            isoValue={null}
                            isLocked={true}
                        />
                        <div />
                    </div>

                    <p className="text-center text-xs text-text-tertiary pt-1">
                        Edits are available after you clock out
                    </p>
                </CardContent>
            </Card>
        );
    }

    // ── RENDER: Populated Timesheet (clocked out — view + edit icons) ──
    if (timeEntry) {
        return (
            <>
                {editDialog && (
                    <EditTimeDialog
                        open={editDialog.open}
                        onOpenChange={open => !open && setEditDialog(null)}
                        fieldLabel={editDialog.label}
                        currentISO={editDialog.currentISO}
                        onSave={handleEditSave}
                    />
                )}
                <Card className="border-card-border shadow-sm" noPadding>
                    <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                            <CardTitle className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                                Today&apos;s Timesheet
                            </CardTitle>
                            {statusCfg && (
                                <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${statusCfg.className}`}>
                                    {statusCfg.label}
                                </span>
                            )}
                        </div>

                        {isLocked && (
                            <div className="flex items-center gap-2 mt-2 text-xs text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
                                <CheckCircle2 size={12} className="flex-shrink-0" />
                                Verified by supervisor — no further edits allowed.
                            </div>
                        )}
                        {isPendingVerification && !isLocked && (
                            <div className="space-y-1.5 mt-2">
                                <div className="flex items-center gap-2 text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2">
                                    <Clock size={12} className="flex-shrink-0" />
                                    <span>
                                        Awaiting supervisor review. Tap <Pencil size={10} className="inline mx-0.5" /> to correct any time — edits are visible to them.
                                    </span>
                                </div>
                                {timeEntry.auto_approval_at && (
                                    <div className="text-[11px] text-text-tertiary flex items-center justify-between px-1">
                                        <span>Tacit Approval Window:</span>
                                        <span className="font-medium text-orange-600">
                                            {new Date(timeEntry.auto_approval_at).getTime() <= Date.now()
                                                ? "Window elapsed (auto-approving shortly)"
                                                : `Auto-approves at ${new Date(timeEntry.auto_approval_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}
                    </CardHeader>

                    <CardContent className="space-y-4">
                        {/* Shift Start Row (Row 1: Left column only) */}
                        <div className="grid grid-cols-2 gap-4">
                            <TimeFieldDisplay
                                label="Shift Start"
                                isoValue={timeEntry.clock_in}
                                isLocked={isLocked}
                                onEdit={() => openEdit("clock_in", "Shift Start", timeEntry.clock_in)}
                            />
                            <div />
                        </div>

                        {/* Break Sections */}
                        {breakSections.map(s => {
                            const slot = parsedBreaks[s.id] || { start: null, end: null };
                            const startISO = slot.start;
                            const endISO = slot.end;
                            const startField = "break_start" as const;
                            const endField = "break_end" as const;

                            return (
                                <div key={s.id} className="grid grid-cols-2 gap-4">
                                    <TimeFieldDisplay
                                        label={s.startLabel}
                                        isoValue={startISO}
                                        isLocked={isLocked || s.id !== "break1"}
                                        canEnter={s.id === "break1" && !startISO}
                                        onEdit={s.id === "break1" ? () => openEdit(startField, `${BREAK_LABEL_MAP[s.id].displayLabel} Start`, startISO) : undefined}
                                        onEnter={s.id === "break1" ? () => openEdit(startField, `${BREAK_LABEL_MAP[s.id].displayLabel} Start`, null) : undefined}
                                    />
                                    <TimeFieldDisplay
                                        label={s.endLabel}
                                        isoValue={endISO}
                                        isLocked={isLocked || s.id !== "break1"}
                                        canEnter={s.id === "break1" && !!startISO && !endISO}
                                        onEdit={s.id === "break1" ? () => openEdit(endField, `${BREAK_LABEL_MAP[s.id].displayLabel} End`, endISO) : undefined}
                                        onEnter={s.id === "break1" ? () => openEdit(endField, `${BREAK_LABEL_MAP[s.id].displayLabel} End`, null) : undefined}
                                    />
                                </div>
                            );
                        })}

                        {/* Shift End Row (Final Row: Left column only) */}
                        <div className="grid grid-cols-2 gap-4">
                            <TimeFieldDisplay
                                label="Shift End"
                                isoValue={timeEntry.clock_out}
                                isLocked={isLocked}
                                canEnter={!timeEntry.clock_out}
                                onEdit={() => openEdit("clock_out", "Shift End", timeEntry.clock_out)}
                                onEnter={() => openEdit("clock_out", "Shift End", null)}
                            />
                            <div />
                        </div>

                        {/* Total break info */}
                        {timeEntry.total_break_minutes > 0 && (
                            <div className="flex items-center gap-2 text-xs text-text-tertiary bg-gray-50 border border-card-border rounded-lg px-3 py-2">
                                <Info size={11} />
                                Total break time recorded:&nbsp;
                                <span className="font-semibold text-text-secondary">{timeEntry.total_break_minutes} min</span>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </>
        );
    }

    // ── RENDER: No time entry — Grid with --:-- -- & Manual Entry Options ──
    return (
        <Card className="border-card-border shadow-sm" noPadding>
            <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                    <CardTitle className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                        Today&apos;s Timesheet
                    </CardTitle>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full border bg-gray-50 text-gray-400 border-gray-100">
                        Not Started
                    </span>
                </div>
            </CardHeader>

            <CardContent>
                {!showManualForm ? (
                    <div className="space-y-4">
                        {/* Row 1: Shift Start Time | Empty */}
                        <div className="grid grid-cols-2 gap-4">
                            <TimeFieldDisplay
                                label="Shift Start"
                                isoValue={null}
                                isLocked={false}
                                canEnter={true}
                                onEnter={() => setShowManualForm(true)}
                            />
                            <div />
                        </div>

                        {/* Dynamic Break Rows */}
                        {breakSections.map(s => (
                            <div key={s.id} className="grid grid-cols-2 gap-4">
                                <TimeFieldDisplay
                                    label={s.startLabel}
                                    isoValue={null}
                                    isLocked={false}
                                    canEnter={true}
                                    onEnter={() => setShowManualForm(true)}
                                />
                                <TimeFieldDisplay
                                    label={s.endLabel}
                                    isoValue={null}
                                    isLocked={false}
                                    canEnter={true}
                                    onEnter={() => setShowManualForm(true)}
                                />
                            </div>
                        ))}

                        {/* Final Row: Shift End Time | Empty */}
                        <div className="grid grid-cols-2 gap-4">
                            <TimeFieldDisplay
                                label="Shift End"
                                isoValue={null}
                                isLocked={false}
                                canEnter={true}
                                onEnter={() => setShowManualForm(true)}
                            />
                            <div />
                        </div>

                        {/* Action prompt */}
                        <div className="pt-2 flex flex-col items-center text-center">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setShowManualForm(true)}
                                className="w-full text-xs font-medium text-gray-700 hover:text-primary hover:bg-primary/5 border-gray-200"
                            >
                                Forgot to Clock In? Submit Manual Timesheet
                            </Button>
                        </div>
                    </div>
                ) : (
                    /* ── Manual entry form ── */
                    <form onSubmit={handleManualSubmit} className="space-y-4">
                        {/* Warning banner */}
                        <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
                            <AlertCircle size={13} className="flex-shrink-0 mt-0.5" />
                            <span>Manual entries go to <strong>Pending Supervisor Verification</strong> and auto-approve in 4 hours if not actioned.</span>
                        </div>

                        {/* Row 1: Shift Start Time | Empty */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2 flex flex-col">
                                <span className="text-[15px] font-bold text-gray-900 select-none tracking-tight">
                                    Shift Start
                                </span>
                                <Input
                                    type="time"
                                    value={form.clockIn}
                                    onChange={setField("clockIn")}
                                    required
                                    className="font-mono text-sm px-4 py-3 h-[48px] rounded-2xl border-gray-200"
                                />
                            </div>
                            <div />
                        </div>

                        {/* Dynamic break sections based on shift hours */}
                        {breakSections.map(s => {
                            const map = BREAK_LABEL_MAP[s.id];
                            return (
                                <div key={s.id} className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2 flex flex-col">
                                        <span className="text-[15px] font-bold text-gray-900 select-none tracking-tight">
                                            {s.startLabel}
                                        </span>
                                        <Input
                                            type="time"
                                            value={(form as any)[map.startKey]}
                                            onChange={setField(map.startKey)}
                                            className="font-mono text-sm px-4 py-3 h-[48px] rounded-2xl border-gray-200"
                                        />
                                    </div>
                                    <div className="space-y-2 flex flex-col">
                                        <span className="text-[15px] font-bold text-gray-900 select-none tracking-tight">
                                            {s.endLabel}
                                        </span>
                                        <Input
                                            type="time"
                                            value={(form as any)[map.endKey]}
                                            onChange={setField(map.endKey)}
                                            className="font-mono text-sm px-4 py-3 h-[48px] rounded-2xl border-gray-200"
                                        />
                                    </div>
                                </div>
                            );
                        })}

                        {/* Final Row: Shift End Time | Empty */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2 flex flex-col">
                                <span className="text-[15px] font-bold text-gray-900 select-none tracking-tight">
                                    Shift End
                                </span>
                                <Input
                                    type="time"
                                    value={form.clockOut}
                                    onChange={setField("clockOut")}
                                    required
                                    className="font-mono text-sm px-4 py-3 h-[48px] rounded-2xl border-gray-200"
                                />
                            </div>
                            <div />
                        </div>

                        {/* Duration hint — shows after both times are entered */}
                        {form.clockIn && form.clockOut && (
                            <div className="flex items-center gap-2 text-xs text-primary bg-primary/5 border border-primary/20 rounded-lg px-3 py-2">
                                <Clock size={11} />
                                ~{calcManualHours(form.clockIn, form.clockOut).toFixed(1)}h shift ·{" "}
                                {breakSections.length === 0
                                    ? "No breaks required"
                                    : `${breakSections.length} break section${breakSections.length > 1 ? "s" : ""} shown`}
                            </div>
                        )}

                        {/* Reason */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">
                                Reason for Manual Entry <span className="text-red-500">*</span>
                            </Label>
                            <textarea
                                value={form.reason}
                                onChange={setField("reason")}
                                placeholder="Explain why you're entering times manually (e.g. forgot to clock in, phone died, no signal on site)..."
                                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm min-h-[80px] resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                                required
                                minLength={10}
                                maxLength={500}
                            />
                        </div>

                        <div className="flex gap-3 pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => { setShowManualForm(false); setForm(EMPTY_FORM); }}
                                className="flex-1"
                                disabled={submitting}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" className="flex-1" disabled={submitting}>
                                {submitting
                                    ? <><Loader2 size={13} className="mr-1.5 animate-spin" />Submitting...</>
                                    : "Submit Timesheet"}
                            </Button>
                        </div>
                    </form>
                )}
            </CardContent>
        </Card>
    );
}
