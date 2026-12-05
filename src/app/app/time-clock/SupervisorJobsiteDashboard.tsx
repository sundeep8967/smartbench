"use client";

import { useState, useMemo, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Users, Clock, MapPin, AlertTriangle, ShieldCheck,
    FileText, CheckCircle2, ChevronRight, UserCheck,
    LogOut, ExternalLink, RefreshCw, Loader2, HardHat,
    Pencil, MessageSquare, ChevronDown, Check, Play, XCircle
} from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/use-toast";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EndBookingModal } from "@/components/dashboard/bookings/end-booking-modal";
import { splitProjectAddress } from "@/lib/utils/format-location";
import { calcScheduledBreakBreakdown, calcBillableAndNonBillableFromElapsed } from "@/lib/utils/break-policy";
import { calculateDistance } from "@/lib/services/zip-codes";

export interface SupervisorJobsiteWorker {
    bookingId: string;
    workerId: string;
    workerName: string;
    workerEmail?: string;
    workerAvatarUrl?: string | null;
    projectName: string;
    projectId?: string | null;
    projectAddress?: string;
    projectLat?: number | null;
    projectLng?: number | null;
    lenderCompanyName?: string;
    shiftStartTime?: string | null;
    shiftEndTime?: string | null;
    status: 'Clocked_In' | 'On_Break' | 'Traveling' | 'Pending_Verification' | 'Not_Clocked_In';
    timeEntryId?: string | null;
    clockInTime?: string | null;
    clockOutTime?: string | null;
    breakStart?: string | null;
    breakEnd?: string | null;
    notes?: string | null;
    editAuditLog?: any[] | null;
    systemClockIn?: string | null;
    systemClockOut?: string | null;
    totalBreakMinutes?: number;
    gpsClockIn?: { lat: number; lng: number } | null;
    gpsClockOut?: { lat: number; lng: number } | null;
    photoUrl?: string | null;
    clockOutPhotoUrl?: string | null;
    safetyConfirmed?: boolean;
    workerCheckedInOnSite?: boolean;
    workerCheckedInAt?: string | null;
    earlyStartRequested?: boolean;
    breakPolicy?: any | null;
    currentEntry?: any | null;
    booking: any;
}

interface ProjectOption {
    id: string;
    name: string;
}

interface Props {
    workers: SupervisorJobsiteWorker[];
    projects?: ProjectOption[];
    supervisorOnSite: boolean;
    companyName?: string;
    hasPersonalBooking?: boolean;
}

// ─── Formatting Helpers ───────────────────────────────────────────────────────

function format12h(timeStr?: string | null): string {
    if (!timeStr) return "--:-- --";
    try {
        if (timeStr.includes("AM") || timeStr.includes("PM")) return timeStr;
        // Check if ISO timestamp
        if (timeStr.includes("T")) {
            return new Date(timeStr).toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
            });
        }
        // HH:MM or HH:MM:SS
        const parts = timeStr.split(":");
        const hour = parseInt(parts[0], 10);
        const minute = parts[1] || "00";
        if (isNaN(hour)) return timeStr;
        const ampm = hour >= 12 ? "PM" : "AM";
        const h12 = hour % 12 || 12;
        return `${h12}:${minute} ${ampm}`;
    } catch {
        return timeStr;
    }
}

function formatScheduledHoursRange(start?: string | null, end?: string | null): string {
    if (!start || !end) return "Full Day (8h)";
    return `${format12h(start)} – ${format12h(end)}`;
}

function calcShiftHours(startStr?: string | null, endStr?: string | null): number {
    if (!startStr || !endStr) return 8;
    try {
        const [sh, sm] = startStr.split(":").map(Number);
        const [eh, em] = endStr.split(":").map(Number);
        if (isNaN(sh) || isNaN(eh)) return 8;
        let diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
        if (diff <= 0) diff += 24 * 60;
        return diff / 60;
    } catch {
        return 8;
    }
}

function getScheduledBreaksText(hours: number): string {
    if (hours < 6) {
        return "One 15 min break";
    } else if (hours < 8) {
        return "One 15 min break, One 30 min lunch";
    } else {
        return "Two 15 min breaks, One 30 min lunch";
    }
}

interface ParsedBreakItem {
    start: string | null;
    end: string | null;
}

function parseBreaks(notes?: string | null, activeBreakStart?: string | null, breakEndCol?: string | null): {
    break1: ParsedBreakItem;
    lunch: ParsedBreakItem;
    break2: ParsedBreakItem;
} {
    const result = {
        break1: { start: null as string | null, end: null as string | null },
        lunch: { start: null as string | null, end: null as string | null },
        break2: { start: null as string | null, end: null as string | null },
    };

    let parsedList: Array<{ start: string; end: string }> = [];
    if (notes) {
        const match = notes.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
        if (match && match[1]) {
            try {
                parsedList = JSON.parse(match[1]);
            } catch {
                parsedList = [];
            }
        }
    }

    if (parsedList.length > 0) {
        if (parsedList[0]) result.break1 = { start: parsedList[0].start, end: parsedList[0].end };
        if (parsedList[1]) result.lunch = { start: parsedList[1].start, end: parsedList[1].end };
        if (parsedList[2]) result.break2 = { start: parsedList[2].start, end: parsedList[2].end };
    } else if (breakEndCol) {
        result.break1 = { start: activeBreakStart || null, end: breakEndCol };
    }

    // If an active break is currently ongoing (activeBreakStart is set)
    if (activeBreakStart) {
        if (!result.break1.start) {
            result.break1 = { start: activeBreakStart, end: null };
        } else if (!result.lunch.start) {
            result.lunch = { start: activeBreakStart, end: null };
        } else if (!result.break2.start) {
            result.break2 = { start: activeBreakStart, end: null };
        }
    }

    return result;
}

export function SupervisorJobsiteDashboard({
    workers,
    projects = [],
    supervisorOnSite: initialOnSite,
    companyName,
    hasPersonalBooking
}: Props) {
    const { toast } = useToast();
    const router = useRouter();
    const [supervisorOnSite, setSupervisorOnSite] = useState(initialOnSite);
    const [checkingIn, setCheckingIn] = useState(false);
    const [forceClockoutLoading, setForceClockoutLoading] = useState<string | null>(null);
    const [endShiftBooking, setEndShiftBooking] = useState<any | null>(null);

    // Build project options from projects (filtered to active bookings in the next 12 hours)
    // with fallback to projects present on the assigned workers today
    const projectOptions = useMemo(() => {
        const map = new Map<string, string>();
        (projects || []).forEach(p => {
            if (p?.id && p?.name) map.set(p.id, p.name);
        });

        // Fallback: If projects array is empty but workers exist, extract unique projects from workers
        if (map.size === 0 && workers && workers.length > 0) {
            workers.forEach(w => {
                const pid = w.projectId || w.booking?.project_id || w.booking?.project?.id;
                const pname = w.projectName || w.booking?.project?.name;
                if (pid && pname) {
                    map.set(pid, pname);
                }
            });
        }

        return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
    }, [projects, workers]);

    // Project Picker filter state: 'all' or specific project_id
    const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
        if (projects.length === 1) return projects[0].id;
        if (projects.length === 0 && workers && workers.length > 0) {
            const firstWorkerPid = workers[0]?.projectId || workers[0]?.booking?.project_id || workers[0]?.booking?.project?.id;
            const uniqueWorkerPids = new Set(workers.map(w => w.projectId || w.booking?.project_id || w.booking?.project?.id).filter(Boolean));
            if (uniqueWorkerPids.size === 1 && firstWorkerPid) return firstWorkerPid;
        }
        return "all";
    });

    useEffect(() => {
        if (projectOptions.length === 1 && selectedProjectId === "all") {
            setSelectedProjectId(projectOptions[0].id);
        } else if (selectedProjectId !== "all" && !projectOptions.some(p => p.id === selectedProjectId)) {
            setSelectedProjectId(projectOptions.length === 1 ? projectOptions[0].id : "all");
        }
    }, [projectOptions, selectedProjectId]);

    const selectedProjectName = useMemo(() => {
        if (projectOptions.length === 0) return "No Active Projects";
        if (selectedProjectId === "all") {
            return projectOptions.length === 1 ? projectOptions[0].name : "All Projects";
        }
        const found = projectOptions.find(p => p.id === selectedProjectId);
        return found ? found.name : (projectOptions.length === 1 ? projectOptions[0].name : "All Projects");
    }, [projectOptions, selectedProjectId]);

    // In-page Timesheet Modal state
    const [timesheetModalEntry, setTimesheetModalEntry] = useState<SupervisorJobsiteWorker | null>(null);
    const [timesheetActionLoading, setTimesheetActionLoading] = useState(false);
    const [approvedBookingIds, setApprovedBookingIds] = useState<Set<string>>(() => new Set());

    // Supervisor Edit Time Modal state
    const [editModal, setEditModal] = useState<{
        open: boolean;
        timeEntryId: string;
        field: 'clock_in' | 'clock_out' | 'break_start' | 'break_end';
        label: string;
        currentVal?: string | null;
        worker: SupervisorJobsiteWorker;
    } | null>(null);
    const [editTimeInput, setEditTimeInput] = useState("");
    const [editReasonInput, setEditReasonInput] = useState("");
    const [editSaving, setEditSaving] = useState(false);

    const [checkingOut, setCheckingOut] = useState(false);
    const [requestingEarlyStartId, setRequestingEarlyStartId] = useState<string | null>(null);

    const handleStartShiftEarly = async (worker: SupervisorJobsiteWorker) => {
        if (!worker.bookingId) return;
        setRequestingEarlyStartId(worker.bookingId);
        try {
            const res = await fetch("/api/worker/early-start", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_id: worker.bookingId,
                    action: "request",
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to request early start");
            }
            toast({
                title: "Early Start Requested! 🚀",
                description: `Sent proposal to ${worker.workerName}. Once they accept on their screen, the shift starts immediately.`,
            });
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Error",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setRequestingEarlyStartId(null);
        }
    };

    const handleSupervisorCheckin = async () => {
        if (projectOptions.length === 0) {
            toast({
                title: "No Active Projects",
                description: "There are no projects with active bookings scheduled in the next 12 hours.",
                variant: "destructive",
            });
            return;
        }

        if (selectedProjectId === "all" && projectOptions.length > 1) {
            toast({
                title: "Select a Specific Project",
                description: "You have multiple active projects in the next 12 hours. Please select the specific project you are checking into.",
                variant: "destructive",
            });
            return;
        }

        setCheckingIn(true);
        try {
            const targetProjectId = (selectedProjectId !== "all" ? selectedProjectId : null) || projectOptions[0]?.id || null;
            const targetBooking = workers.find(w => (w.projectId || w.booking?.project_id) === targetProjectId)?.booking || workers[0]?.booking;
            const res = await fetch("/api/supervisor/checkin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_id: targetBooking?.id || undefined,
                    project_id: targetProjectId || undefined,
                }),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to confirm on-site presence");
            }

            setSupervisorOnSite(true);
            toast({
                title: "Checked Into Project ✅",
                description: "Your presence is verified. Workers can now see supervisor is present on project.",
            });
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Check-in Error",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setCheckingIn(false);
        }
    };

    const handleSupervisorCheckout = async () => {
        if (!confirm("Are you sure you want to check out of the project?")) {
            return;
        }

        setCheckingOut(true);
        try {
            const targetProjectId = (selectedProjectId !== "all" ? selectedProjectId : null) || projectOptions[0]?.id || null;
            const targetBooking = workers.find(w => (w.projectId || w.booking?.project_id) === targetProjectId)?.booking || workers[0]?.booking;
            const res = await fetch("/api/supervisor/checkout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_id: targetBooking?.id || undefined,
                    project_id: targetProjectId || undefined,
                }),
            });

            let data: any = {};
            try {
                data = await res.json();
            } catch {
                const text = await res.text().catch(() => "");
                throw new Error(text || `Server returned error (${res.status} ${res.statusText})`);
            }

            if (!res.ok) {
                throw new Error(data?.error || `Failed to check out of project (${res.status})`);
            }

            setSupervisorOnSite(false);

            if (data.handover_occurred) {
                toast({
                    title: "Checked Out of Project (Handover Complete) ✅",
                    description: `You have successfully checked out. Oversight transferred to ${data.relief_supervisor || 'relief supervisor'}. Workers have been notified.`,
                });
            } else {
                toast({
                    title: "Checked Out of Project ✅",
                    description: "You have safely checked out of the project for today.",
                });
            }

            router.refresh();
        } catch (err: any) {
            toast({
                title: "Check-Out Restricted ⚠️",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setCheckingOut(false);
        }
    };

    const handleForceClockout = async (worker: SupervisorJobsiteWorker) => {
        if (!worker.timeEntryId) return;
        if (!confirm(`Are you sure you want to clock out ${worker.workerName}? This will submit their shift for verification.`)) {
            return;
        }

        setForceClockoutLoading(worker.timeEntryId);
        try {
            const res = await fetch("/api/timesheets/force-clockout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    time_entry_id: worker.timeEntryId,
                }),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to force clock out");
            }

            toast({
                title: "Shift Clocked Out",
                description: `${worker.workerName} has been clocked out and their timesheet is ready for review in Timesheets.`,
            });
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Action Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setForceClockoutLoading(null);
        }
    };

    // Open Edit Modal for a specific timeclock field
    const openEditTimeModal = (
        worker: SupervisorJobsiteWorker,
        field: 'clock_in' | 'clock_out' | 'break_start' | 'break_end',
        label: string,
        currentVal?: string | null
    ) => {
        if (!worker.timeEntryId) {
            toast({
                title: "No Active Time Entry",
                description: "This worker has not clocked in yet.",
                variant: "destructive",
            });
            return;
        }

        let defaultHHMM = "";
        if (currentVal) {
            try {
                const d = new Date(currentVal);
                if (!isNaN(d.getTime())) {
                    defaultHHMM = `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
                }
            } catch {
                defaultHHMM = "";
            }
        }

        setEditTimeInput(defaultHHMM);
        setEditReasonInput("");
        setEditModal({
            open: true,
            timeEntryId: worker.timeEntryId,
            field,
            label,
            currentVal,
            worker,
        });
    };

    // Save Edit via /api/timesheets action: 'edit'
    const handleSaveEdit = async () => {
        if (!editModal || !editTimeInput) return;
        setEditSaving(true);
        try {
            const res = await fetch("/api/timesheets", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    time_entry_id: editModal.timeEntryId,
                    action: "edit",
                    field: editModal.field,
                    new_time: editTimeInput,
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                    reason: editReasonInput || "Supervisor edit from Project Time Clock",
                }),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to save edit");
            }

            toast({
                title: "Time Updated ✅",
                description: `${editModal.label} has been updated. Changes are reflected immediately and recorded in the audit log.`,
            });
            setEditModal(null);
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Edit Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setEditSaving(false);
        }
    };

    // Handle Approve / Dispute Timesheet from in-page modal
    const handleTimesheetAction = async (worker: SupervisorJobsiteWorker, action: "approve" | "dispute") => {
        if (!worker.timeEntryId) return;
        setTimesheetActionLoading(true);
        try {
            const res = await fetch("/api/timesheets", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    time_entry_id: worker.timeEntryId,
                    action,
                }),
            });

            let result: any = null;
            try {
                result = await res.json();
            } catch {
                // Non-JSON response
            }

            if (!res.ok) {
                throw new Error(result?.error || `Request failed with status ${res.status}`);
            }

            toast({
                title: action === "approve" ? "Timesheet Approved ✅" : "Timesheet Disputed ⚠️",
                description: action === "approve"
                    ? (result?.payout_status === "released"
                        ? `Timesheet verified & $${((result?.payout_amount_cents || 0) / 100).toFixed(2)} payout released!`
                        : `Timesheet for ${worker.workerName} has been approved.`)
                    : `Timesheet for ${worker.workerName} has been flagged for dispute review.`,
            });
            setTimesheetModalEntry(null);
            if (action === "approve") {
                setApprovedBookingIds((prev) => {
                    const next = new Set(prev);
                    next.add(worker.bookingId);
                    return next;
                });
            }
            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event("timesheetsUpdated"));
            }
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Action Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setTimesheetActionLoading(false);
        }
    };

    // Filter out approved/verified shifts and apply selected project filter
    const filteredWorkers = workers.filter((w) => {
        if (approvedBookingIds.has(w.bookingId)) return false;
        if (String(w.currentEntry?.status || "").toLowerCase() === "verified") return false;
        if (selectedProjectId === "all") return true;
        const workerProjId = w.projectId || w.booking?.project_id || w.booking?.project?.id;
        const workerProjName = w.projectName || w.booking?.project?.name;
        return workerProjId === selectedProjectId || workerProjName === selectedProjectId;
    });

    const currentlyOnSiteCount = filteredWorkers.filter(w =>
        w.status === 'Clocked_In' ||
        w.status === 'On_Break' ||
        w.status === 'Traveling' ||
        (w.status === 'Not_Clocked_In' && w.workerCheckedInOnSite)
    ).length;

    const awaitingArrivalCount = filteredWorkers.filter(w =>
        w.status === 'Not_Clocked_In' && !w.workerCheckedInOnSite
    ).length;

    return (
        <div className="space-y-6">
            {/* ── Supervisor Jobsite Header Banner ── */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                        <HardHat className="text-amber-400 shrink-0" size={26} />
                        <h1 className="text-2xl font-bold tracking-tight text-white">
                            Supervisor Portal
                        </h1>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                        {/* Project Picker Dropdown */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    className="flex items-center gap-2 bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 rounded-xl px-3 py-1.5 shadow-xs text-xs font-sans transition-colors cursor-pointer text-white focus:outline-none focus:ring-1 focus:ring-slate-500"
                                >
                                    <span className="text-slate-400 font-medium">Project:</span>
                                    <span className="font-bold text-white max-w-[200px] truncate">
                                        {selectedProjectName}
                                    </span>
                                    <ChevronDown size={14} className="text-slate-400 shrink-0 ml-0.5" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                align="end"
                                className="w-56 bg-slate-900 border border-slate-700 text-white rounded-xl shadow-xl py-1 font-sans z-50"
                            >
                                {projectOptions.length > 1 && (
                                    <DropdownMenuItem
                                        onSelect={() => setSelectedProjectId("all")}
                                        className={`flex items-center justify-between w-full px-3 py-2 text-xs font-sans font-medium cursor-pointer transition-colors ${selectedProjectId === "all"
                                                ? "bg-primary/20 text-white font-bold"
                                                : "text-slate-200 hover:bg-slate-800 hover:text-white"
                                            }`}
                                    >
                                        <span>All Projects</span>
                                        {selectedProjectId === "all" && <Check size={14} className="text-primary shrink-0" />}
                                    </DropdownMenuItem>
                                )}
                                {projectOptions.map(p => (
                                    <DropdownMenuItem
                                        key={p.id}
                                        onSelect={() => setSelectedProjectId(p.id)}
                                        className={`flex items-center justify-between w-full px-3 py-2 text-xs font-sans font-medium cursor-pointer transition-colors ${selectedProjectId === p.id
                                                ? "bg-primary/20 text-white font-bold"
                                                : "text-slate-200 hover:bg-slate-800 hover:text-white"
                                            }`}
                                    >
                                        <span className="truncate">{p.name}</span>
                                        {selectedProjectId === p.id && <Check size={14} className="text-primary shrink-0" />}
                                    </DropdownMenuItem>
                                ))}
                                {projectOptions.length === 0 && (
                                    <div className="px-3 py-2 text-xs text-slate-400 font-sans italic">
                                        No active projects (next 12h)
                                    </div>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* On-Site Presence Verification Badge/Button & Clock Out */}
                        {supervisorOnSite ? (
                            <div className="flex items-center gap-2">
                                <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2 rounded-xl text-emerald-300 text-xs font-semibold">
                                    <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                    </span>
                                    On-Site
                                </div>
                                <Button
                                    onClick={handleSupervisorCheckout}
                                    disabled={checkingOut}
                                    variant="outline"
                                    className="border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-200 hover:text-white font-semibold text-xs gap-1.5 shadow-sm"
                                    title="Check out of project. Allowed if all workers clocked out, or another supervisor is present."
                                >
                                    {checkingOut ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                                    Check Out of Project
                                </Button>
                            </div>
                        ) : (
                            <Button
                                onClick={handleSupervisorCheckin}
                                disabled={checkingIn}
                                className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs gap-1.5 shadow-sm"
                            >
                                {checkingIn ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
                                Check Into Project
                            </Button>
                        )}
                    </div>
                </div>

                {/* Quick stats bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-800/80">
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Total Workers</p>
                        <p className="text-xl font-bold text-white mt-0.5">{filteredWorkers.length}</p>
                    </div>
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Currently On-Site</p>
                        <p className="text-xl font-bold text-emerald-400 mt-0.5">{currentlyOnSiteCount}</p>
                    </div>
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Awaiting Arrival</p>
                        <p className="text-xl font-bold text-amber-400 mt-0.5">{awaitingArrivalCount}</p>
                    </div>
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Supervisor Presence</p>
                        <p className={`text-sm font-bold mt-1 ${supervisorOnSite ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {supervisorOnSite ? 'On-Site' : 'Not Checked In'}
                        </p>
                    </div>
                </div>
            </div>

            {/* ── Workers Activity List ── */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Assigned Project Workers</h2>
                        <p className="text-xs text-text-secondary">Real-time status of workers borrowed for your projects today.</p>
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-primary gap-1"
                        onClick={() => router.refresh()}
                    >
                        <RefreshCw size={13} /> Refresh
                    </Button>
                </div>

                {filteredWorkers.length === 0 ? (
                    <Card className="border-card-border p-8 text-center bg-gray-50/50">
                        <div className="max-w-md mx-auto space-y-3">
                            <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
                                <Users size={24} />
                            </div>
                            <h3 className="font-bold text-gray-900">No Dispatched Workers Scheduled Today</h3>
                            <p className="text-xs text-text-secondary">
                                {selectedProjectId === "all"
                                    ? "You do not have active borrowed worker bookings scheduled on your projects for today."
                                    : "No borrowed workers scheduled for the selected project today."}
                            </p>
                            <Link href="/app/bookings">
                                <Button variant="outline" size="sm" className="gap-1 mt-2">
                                    View Bookings <ChevronRight size={14} />
                                </Button>
                            </Link>
                        </div>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredWorkers.map((w) => {
                            const isClockedIn = w.status === 'Clocked_In' || w.status === 'On_Break' || w.status === 'Traveling';
                            const shiftHours = calcShiftHours(w.shiftStartTime, w.shiftEndTime);
                            const scheduledBreaksText = getScheduledBreaksText(shiftHours);

                            // Parse breaks from notes, active break_start, and break_end
                            const parsedBreaks = parseBreaks(w.notes, w.breakStart, w.breakEnd);

                            const initials = (w.workerName || "W")
                                .split(" ")
                                .map((n: string) => n[0])
                                .filter(Boolean)
                                .slice(0, 2)
                                .join("")
                                .toUpperCase();

                            return (
                                <Card key={w.bookingId} className="border-card-border overflow-hidden shadow-xs hover:shadow-sm transition-shadow">
                                    <CardContent className="p-5 space-y-4">
                                        {/* Worker Header with Avatar */}
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <Avatar className="h-12 w-12 rounded-xl border border-gray-200 shrink-0">
                                                    {w.workerAvatarUrl && <AvatarImage src={w.workerAvatarUrl} alt={w.workerName} className="object-cover" />}
                                                    <AvatarFallback className="rounded-xl bg-pink-600 text-white font-bold text-base">
                                                        {initials}
                                                    </AvatarFallback>
                                                </Avatar>

                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-gray-900 text-base truncate">
                                                            {w.workerName}
                                                        </span>
                                                        {w.safetyConfirmed && (
                                                            <span title="Safety Orientation Completed" className="inline-flex text-emerald-600">
                                                                <ShieldCheck size={16} />
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-text-secondary truncate mt-0.5">
                                                        {w.projectName} {w.lenderCompanyName ? `· ${w.lenderCompanyName}` : ''}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Status Badge */}
                                            <div className="shrink-0">
                                                {w.status === 'Clocked_In' && (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        <span className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
                                                        Clocked In
                                                    </span>
                                                )}
                                                {w.status === 'On_Break' && (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                        <span className="h-2 w-2 bg-amber-500 rounded-full" />
                                                        On Break
                                                    </span>
                                                )}
                                                {w.status === 'Traveling' && (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                                        <span className="h-2 w-2 bg-blue-500 rounded-full" />
                                                        En Route
                                                    </span>
                                                )}
                                                {w.status === 'Pending_Verification' && (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                        Shift Completed
                                                    </span>
                                                )}
                                                {w.status === 'Not_Clocked_In' && (
                                                    w.workerCheckedInOnSite ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                                            <span className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
                                                            On Site Early
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                                                            Not Clocked In
                                                        </span>
                                                    )
                                                )}
                                            </div>
                                        </div>

                                        {/* Shift Schedule & Live Details Table */}
                                        <div className="bg-gray-50/80 rounded-xl p-3.5 border border-gray-100 text-xs space-y-2">
                                            <div className="flex items-center justify-between text-gray-700">
                                                <span className="text-text-tertiary">Scheduled Hours:</span>
                                                <span className="font-semibold text-gray-900">
                                                    {formatScheduledHoursRange(w.shiftStartTime, w.shiftEndTime)}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between text-gray-700">
                                                <span className="text-text-tertiary">Scheduled Breaks:</span>
                                                <span className="font-medium text-gray-900">
                                                    {scheduledBreaksText}
                                                </span>
                                            </div>

                                            {/* Timeclock Events Breakdown */}
                                            <div className="pt-2 border-t border-gray-200/60 space-y-1.5">
                                                {/* Shift Start */}
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-text-tertiary font-medium">Shift Start:</span>
                                                        {w.gpsClockIn && (
                                                            <span className="text-[11px] text-emerald-600 font-medium inline-flex items-center gap-0.5" title="GPS location captured">
                                                                <MapPin size={11} /> GPS location
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={`font-bold ${w.clockInTime ? 'text-emerald-700' : 'text-gray-400'}`}>
                                                            {format12h(w.clockInTime)}
                                                        </span>
                                                        {w.timeEntryId && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditTimeModal(w, "clock_in", "Shift Start", w.clockInTime)}
                                                                className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                title="Edit Shift Start"
                                                            >
                                                                <Pencil size={12} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Dynamic Break Events Based on Shift Duration */}
                                                {shiftHours < 6 ? (
                                                    /* 1 Break */
                                                    <>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break Start:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break1.start ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break1.start)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_start", "Break Start", parsedBreaks.break1.start)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break Start"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break End:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break1.end ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break1.end)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_end", "Break End", parsedBreaks.break1.end)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break End"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </>
                                                ) : shiftHours < 8 ? (
                                                    /* 1 Break + 1 Lunch */
                                                    <>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break Start:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break1.start ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break1.start)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_start", "Break Start", parsedBreaks.break1.start)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break Start"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break End:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break1.end ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break1.end)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_end", "Break End", parsedBreaks.break1.end)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break End"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Lunch Start:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.lunch.start ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.lunch.start)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_start", "Lunch Start", parsedBreaks.lunch.start)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Lunch Start"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Lunch End:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.lunch.end ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.lunch.end)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_end", "Lunch End", parsedBreaks.lunch.end)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Lunch End"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </>
                                                ) : (
                                                    /* 2 Breaks + 1 Lunch */
                                                    <>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break 1 Start:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break1.start ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break1.start)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_start", "Break 1 Start", parsedBreaks.break1.start)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break 1 Start"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break 1 End:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break1.end ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break1.end)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_end", "Break 1 End", parsedBreaks.break1.end)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break 1 End"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Lunch Start:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.lunch.start ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.lunch.start)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_start", "Lunch Start", parsedBreaks.lunch.start)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Lunch Start"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Lunch End:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.lunch.end ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.lunch.end)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_end", "Lunch End", parsedBreaks.lunch.end)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Lunch End"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break 2 Start:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break2.start ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break2.start)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_start", "Break 2 Start", parsedBreaks.break2.start)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break 2 Start"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-text-tertiary font-medium">Break 2 End:</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-semibold ${parsedBreaks.break2.end ? 'text-gray-900' : 'text-gray-400'}`}>
                                                                    {format12h(parsedBreaks.break2.end)}
                                                                </span>
                                                                {w.timeEntryId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditTimeModal(w, "break_end", "Break 2 End", parsedBreaks.break2.end)}
                                                                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                        title="Edit Break 2 End"
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </>
                                                )}

                                                {/* Shift End */}
                                                <div className="flex items-center justify-between">
                                                    <span className="text-text-tertiary font-medium">Shift End:</span>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={`font-bold ${w.clockOutTime ? 'text-gray-900' : 'text-gray-400'}`}>
                                                            {format12h(w.clockOutTime)}
                                                        </span>
                                                        {w.timeEntryId && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditTimeModal(w, "clock_out", "Shift End", w.clockOutTime)}
                                                                className="text-blue-500 hover:text-blue-700 p-0.5 rounded transition"
                                                                title="Edit Shift End"
                                                            >
                                                                <Pencil size={12} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Actions Toolbar for Supervisor */}
                                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                                            {/* Start Shift Early button (visible in the 1 hour prior to shift if worker clicked I'm Here) */}
                                            {w.status === 'Not_Clocked_In' && w.workerCheckedInOnSite && (
                                                <Button
                                                    size="sm"
                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-8 gap-1 shadow-2xs"
                                                    disabled={requestingEarlyStartId === w.bookingId || w.earlyStartRequested}
                                                    onClick={() => handleStartShiftEarly(w)}
                                                >
                                                    {requestingEarlyStartId === w.bookingId ? (
                                                        <Loader2 size={12} className="animate-spin" />
                                                    ) : (
                                                        <Play size={12} className="fill-white" />
                                                    )}
                                                    {w.earlyStartRequested ? "Early Start Proposed" : "Start Shift Early"}
                                                </Button>
                                            )}

                                            {isClockedIn && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="border-red-200 text-red-700 hover:bg-red-50 text-xs h-8 gap-1"
                                                    disabled={forceClockoutLoading === w.timeEntryId}
                                                    onClick={() => handleForceClockout(w)}
                                                >
                                                    {forceClockoutLoading === w.timeEntryId ? (
                                                        <Loader2 size={12} className="animate-spin" />
                                                    ) : (
                                                        <LogOut size={12} />
                                                    )}
                                                    Force Clock Out
                                                </Button>
                                            )}

                                            {/* Before shift start: Cancel Booking; During active shift: End Shift Early */}
                                            {w.status === 'Not_Clocked_In' && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="border-red-200 text-red-700 hover:bg-red-50 text-xs h-8 gap-1"
                                                    onClick={() => router.push(`/app/bookings?bookingId=${w.bookingId}`)}
                                                >
                                                    <XCircle size={12} />
                                                    Cancel Booking
                                                </Button>
                                            )}

                                            {isClockedIn && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="border-amber-200 text-amber-800 hover:bg-amber-50 text-xs h-8 gap-1"
                                                    onClick={() => setEndShiftBooking(w.booking)}
                                                >
                                                    <AlertTriangle size={12} />
                                                    End Shift Early
                                                </Button>
                                            )}

                                            {/* In-page Approve Timesheet Modal trigger (only after worker clocks out) */}
                                            {!isClockedIn && (w.status === 'Pending_Verification' || Boolean(w.clockOutTime)) && (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="text-xs text-primary h-8 gap-1"
                                                    onClick={() => setTimesheetModalEntry(w)}
                                                >
                                                    <FileText size={12} /> Approve Timesheet
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* End Booking / Mid-Shift Disruption Modal */}
            {endShiftBooking && (
                <EndBookingModal
                    booking={endShiftBooking}
                    open={!!endShiftBooking}
                    onOpenChange={(open) => {
                        if (!open) setEndShiftBooking(null);
                    }}
                    onSuccess={() => {
                        setEndShiftBooking(null);
                        router.refresh();
                    }}
                />
            )}

            {/* ── Supervisor In-Page Timesheet Detail Modal ── */}
            <Dialog open={!!timesheetModalEntry} onOpenChange={(open) => !open && setTimesheetModalEntry(null)}>
                <DialogContent className="max-w-2xl max-h-[90vh] p-0 flex flex-col overflow-hidden">
                    {timesheetModalEntry && (
                        <div className="flex flex-col h-full max-h-[90vh] overflow-hidden">
                            {/* Modal Header */}
                            <div className="px-6 pt-5 pb-4 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-9 w-9 rounded-full border border-gray-200 shrink-0">
                                            {timesheetModalEntry.workerAvatarUrl && (
                                                <AvatarImage src={timesheetModalEntry.workerAvatarUrl} alt={timesheetModalEntry.workerName} />
                                            )}
                                            <AvatarFallback className="bg-gray-900 text-white font-bold text-xs">
                                                {(timesheetModalEntry.workerName || "W").slice(0, 2).toUpperCase()}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <DialogTitle className="text-base font-bold text-gray-900">
                                                {timesheetModalEntry.workerName}
                                            </DialogTitle>
                                            <DialogDescription className="text-xs text-text-tertiary">
                                                {timesheetModalEntry.lenderCompanyName || "Lending Company"}
                                            </DialogDescription>
                                        </div>
                                    </div>

                                    {/* Status Badge */}
                                    <div>
                                        {timesheetModalEntry.status === "Pending_Verification" ? (
                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                <Clock size={12} className="mr-1.5" /> Pending Verification
                                            </span>
                                        ) : timesheetModalEntry.status === "Clocked_In" || timesheetModalEntry.status === "On_Break" ? (
                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                <span className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse mr-1.5" /> Shift In Progress
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                                                {timesheetModalEntry.status.replace(/_/g, " ")}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Modal Body */}
                            <div className="p-6 space-y-5 flex-1 overflow-y-auto min-h-0">
                                {/* Assignment Meta */}
                                <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                                    <div>
                                        <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">Project</p>
                                        <p className="text-sm font-medium text-gray-900 mt-0.5">{timesheetModalEntry.projectName}</p>
                                        {timesheetModalEntry.projectAddress && (() => {
                                            const { street, cityStateZip } = splitProjectAddress({ address: timesheetModalEntry.projectAddress });
                                            return (
                                                <div className="text-xs text-text-tertiary mt-0.5 leading-snug">
                                                    <p>{street}</p>
                                                    {cityStateZip && <p>{cityStateZip}</p>}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">Date</p>
                                        <p className="text-sm font-semibold text-gray-900 mt-0.5">
                                            {timesheetModalEntry.clockInTime
                                                ? new Date(timesheetModalEntry.clockInTime).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
                                                : "Today"}
                                        </p>
                                    </div>
                                </div>

                                {/* Shift Overview Cards */}
                                <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-sm space-y-4">
                                    <div className="flex items-center gap-2">
                                        <Clock size={16} className="text-[#1e3a8a]" />
                                        <h4 className="text-sm font-bold tracking-wider text-slate-900 uppercase">
                                            SHIFT <span className="font-extrabold">DETAILS</span>
                                        </h4>
                                    </div>

                                    {(() => {
                                        const scheduledShiftHours = calcShiftHours(timesheetModalEntry.shiftStartTime, timesheetModalEntry.shiftEndTime);
                                        const {
                                            scheduledBillableMins,
                                            scheduledNonBillableMins,
                                        } = calcScheduledBreakBreakdown(scheduledShiftHours, timesheetModalEntry.breakPolicy);

                                        const actualElapsedMins = (timesheetModalEntry.clockInTime && timesheetModalEntry.clockOutTime)
                                            ? Math.max(0, Math.round((new Date(timesheetModalEntry.clockOutTime).getTime() - new Date(timesheetModalEntry.clockInTime).getTime()) / 60000))
                                            : 0;
                                        const {
                                            billableMinutes: actualBillableMins,
                                            nonBillableMinutes: actualNonBillableMins,
                                        } = calcBillableAndNonBillableFromElapsed({
                                            elapsedMinutes: actualElapsedMins,
                                            totalBreakMinutes: timesheetModalEntry.totalBreakMinutes || 0,
                                            scheduledHours: scheduledShiftHours,
                                            policy: timesheetModalEntry.breakPolicy,
                                            notes: timesheetModalEntry.notes,
                                        });

                                        const formatSummaryHours = (h: number) => {
                                            const rounded = Math.round(h * 100) / 100;
                                            if (rounded <= 0) return "0";
                                            if (Number.isInteger(rounded)) return String(rounded);
                                            const str = String(rounded);
                                            return str.startsWith("0.") ? str.slice(1) : str;
                                        };

                                        return (
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 flex flex-col justify-center">
                                                    <p className="text-xs font-bold text-slate-900 text-center mb-1.5">Shift Schedule</p>
                                                    <div className="flex justify-between items-center text-xs py-0.5 text-slate-700">
                                                        <span>Start</span>
                                                        <span className="font-medium text-slate-900 tabular-nums">{format12h(timesheetModalEntry.shiftStartTime)}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-xs py-0.5 text-slate-700">
                                                        <span>End</span>
                                                        <span className="font-medium text-slate-900 tabular-nums">{format12h(timesheetModalEntry.shiftEndTime)}</span>
                                                    </div>
                                                </div>

                                                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 flex flex-col justify-center">
                                                    <p className="text-xs font-bold text-slate-900 text-center mb-1.5">Scheduled Hours</p>
                                                    <div className="flex justify-between items-center text-xs py-0.5 text-slate-700">
                                                        <span>Billable Hours:</span>
                                                        <span className="font-medium text-slate-900 tabular-nums">{formatSummaryHours(scheduledBillableMins / 60)}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-xs py-0.5 text-slate-700">
                                                        <span>Non-Billable Hours:</span>
                                                        <span className="font-medium text-slate-900 tabular-nums">{formatSummaryHours(scheduledNonBillableMins / 60)}</span>
                                                    </div>
                                                </div>

                                                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 flex flex-col justify-center">
                                                    <p className="text-xs font-bold text-slate-900 text-center mb-1.5">Actual Hours</p>
                                                    <div className="flex justify-between items-center text-xs py-0.5 text-slate-700">
                                                        <span>Billable Hours:</span>
                                                        <span className="font-medium text-slate-900 tabular-nums">{formatSummaryHours(actualBillableMins / 60)}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-xs py-0.5 text-slate-700">
                                                        <span>Non-Billable Hours:</span>
                                                        <span className="font-medium text-slate-900 tabular-nums">{formatSummaryHours(actualNonBillableMins / 60)}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Shift Event Times Table */}
                                    <div className="w-full text-xs border-t border-slate-100 pt-3">
                                        <div className="grid grid-cols-12 pb-2 text-slate-700 font-bold border-b border-slate-100">
                                            <div className="col-span-5">Time Event</div>
                                            <div className="col-span-5">Recorded Time</div>
                                            <div className="col-span-2 text-right">Edit</div>
                                        </div>

                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                            <div className="col-span-5 font-bold text-slate-800">Shift Start</div>
                                            <div className="col-span-5 font-medium text-slate-800">
                                                {format12h(timesheetModalEntry.clockInTime)}
                                            </div>
                                            <div className="col-span-2 text-right">
                                                {timesheetModalEntry.timeEntryId && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditTimeModal(timesheetModalEntry, "clock_in", "Shift Start", timesheetModalEntry.clockInTime)}
                                                        className="text-blue-500 hover:text-blue-700 p-1 rounded"
                                                    >
                                                        <Pencil size={13} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {(() => {
                                            const shiftHours = calcShiftHours(timesheetModalEntry.shiftStartTime, timesheetModalEntry.shiftEndTime);
                                            const pBreaks = parseBreaks(timesheetModalEntry.notes, timesheetModalEntry.breakStart, timesheetModalEntry.breakEnd);

                                            if (shiftHours < 6) {
                                                return (
                                                    <>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break Start</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break1.start)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_start", "Break Start", pBreaks.break1.start)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break End</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break1.end)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_end", "Break End", pBreaks.break1.end)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </>
                                                );
                                            } else if (shiftHours < 8) {
                                                return (
                                                    <>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break Start</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break1.start)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_start", "Break Start", pBreaks.break1.start)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break End</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break1.end)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_end", "Break End", pBreaks.break1.end)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Lunch Start</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.lunch.start)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_start", "Lunch Start", pBreaks.lunch.start)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Lunch End</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.lunch.end)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_end", "Lunch End", pBreaks.lunch.end)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </>
                                                );
                                            } else {
                                                return (
                                                    <>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break 1 Start</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break1.start)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_start", "Break 1 Start", pBreaks.break1.start)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break 1 End</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break1.end)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_end", "Break 1 End", pBreaks.break1.end)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Lunch Start</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.lunch.start)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_start", "Lunch Start", pBreaks.lunch.start)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Lunch End</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.lunch.end)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_end", "Lunch End", pBreaks.lunch.end)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break 2 Start</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break2.start)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_start", "Break 2 Start", pBreaks.break2.start)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-12 py-2.5 items-center border-b border-slate-50">
                                                            <div className="col-span-5 font-bold text-slate-800">Break 2 End</div>
                                                            <div className="col-span-5 font-medium text-slate-800">{format12h(pBreaks.break2.end)}</div>
                                                            <div className="col-span-2 text-right">
                                                                {timesheetModalEntry.timeEntryId && (
                                                                    <button type="button" onClick={() => openEditTimeModal(timesheetModalEntry, "break_end", "Break 2 End", pBreaks.break2.end)} className="text-blue-500 hover:text-blue-700 p-1 rounded">
                                                                        <Pencil size={13} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </>
                                                );
                                            }
                                        })()}

                                        <div className="grid grid-cols-12 py-2.5 items-center">
                                            <div className="col-span-5 font-bold text-slate-800">Shift End</div>
                                            <div className="col-span-5 font-medium text-slate-800">
                                                {format12h(timesheetModalEntry.clockOutTime)}
                                            </div>
                                            <div className="col-span-2 text-right">
                                                {timesheetModalEntry.timeEntryId && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditTimeModal(timesheetModalEntry, "clock_out", "Shift End", timesheetModalEntry.clockOutTime)}
                                                        className="text-blue-500 hover:text-blue-700 p-1 rounded"
                                                    >
                                                        <Pencil size={13} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Photo & GPS Verification Cards (One Card Per Event) */}
                                {(() => {
                                    const isValidImg = (u?: string | null): u is string =>
                                        typeof u === "string" && (/^https?:\/\//i.test(u) || u.startsWith("/") || u.startsWith("data:image/"));

                                    const events = [
                                        {
                                            key: "start",
                                            title: "Start of Shift Photo",
                                            alt: "Start of shift proof",
                                            photo: isValidImg(timesheetModalEntry.photoUrl) ? timesheetModalEntry.photoUrl : null,
                                            gps: timesheetModalEntry.gpsClockIn || null,
                                            timestamp: timesheetModalEntry.clockInTime || null,
                                        },
                                        {
                                            key: "end",
                                            title: "End of Shift Photo",
                                            alt: "End of shift proof",
                                            photo: isValidImg(timesheetModalEntry.clockOutPhotoUrl) ? timesheetModalEntry.clockOutPhotoUrl : null,
                                            gps: timesheetModalEntry.gpsClockOut || null,
                                            timestamp: timesheetModalEntry.clockOutTime || null,
                                        },
                                    ].filter((ev) => ev.photo || ev.gps);

                                    return events.map((ev) => (
                                        <div key={ev.key} className="border border-gray-200 rounded-xl p-4">
                                            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                                <FileText size={13} className="text-primary" /> {ev.title}
                                            </h4>
                                            <div className="flex flex-col sm:flex-row gap-4 items-start">
                                                {ev.photo ? (
                                                    <a
                                                        href={ev.photo}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="group relative rounded-lg overflow-hidden border border-gray-200 bg-gray-100 flex-shrink-0 w-32 h-32"
                                                    >
                                                        <img
                                                            src={ev.photo}
                                                            alt={ev.alt}
                                                            className="w-32 h-32 object-cover transition-transform group-hover:scale-105"
                                                            onError={(e) => {
                                                                e.currentTarget.style.display = "none";
                                                            }}
                                                        />
                                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-medium">
                                                            <ExternalLink size={14} className="mr-1" /> View Full
                                                        </div>
                                                    </a>
                                                ) : (
                                                    <div className="rounded-lg border border-gray-200 bg-gray-100 flex-shrink-0 w-32 h-32 flex items-center justify-center text-[11px] font-medium text-gray-400 text-center px-2">
                                                        No photo available
                                                    </div>
                                                )}

                                                <div className="text-xs space-y-2.5 flex-1">
                                                    {ev.gps && (
                                                        <div className="space-y-1.5">
                                                            <div>
                                                                <p className="text-xs font-bold text-gray-900">GPS Location Captured</p>
                                                                <p className="text-[11px] text-text-tertiary">
                                                                    Latitude: {ev.gps.lat.toFixed(5)}, Longitude: {ev.gps.lng.toFixed(5)}
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                {(() => {
                                                                    const pLat = timesheetModalEntry.projectLat;
                                                                    const pLng = timesheetModalEntry.projectLng;
                                                                    if (pLat == null || pLng == null) {
                                                                        return (
                                                                            <span className="text-xs font-medium px-2.5 py-0.5 bg-gray-50 text-gray-600 border border-gray-200 rounded-full inline-flex items-center">
                                                                                Site Location Unavailable
                                                                            </span>
                                                                        );
                                                                    }
                                                                    const distMeters = calculateDistance(ev.gps.lat, ev.gps.lng, pLat, pLng) * 1609.344;
                                                                    if (distMeters <= 500) {
                                                                        return (
                                                                            <span className="text-xs font-medium px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full inline-flex items-center">
                                                                                Verified On-Site
                                                                            </span>
                                                                        );
                                                                    }
                                                                    const distLabel = distMeters >= 1000
                                                                        ? `${(distMeters / 1000).toFixed(1)} km away`
                                                                        : `${Math.round(distMeters)} m away`;
                                                                    return (
                                                                        <span className="text-xs font-medium px-2.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full inline-flex items-center">
                                                                            Outside Geofence ({distLabel})
                                                                        </span>
                                                                    );
                                                                })()}
                                                                <a
                                                                    href={`https://www.google.com/maps?q=${ev.gps.lat},${ev.gps.lng}`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline bg-blue-50/60 border border-blue-200/80 px-2.5 py-0.5 rounded-md"
                                                                >
                                                                    <ExternalLink size={11} />
                                                                    <span>Open in Maps</span>
                                                                </a>
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div>
                                                        <span className="font-semibold text-text-tertiary uppercase text-[10px] tracking-wider block">
                                                            Captured Timestamp
                                                        </span>
                                                        <span className="text-gray-900 font-semibold">
                                                            {format12h(ev.timestamp)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ));
                                })()}
                            </div>

                            {/* Modal Footer Actions */}
                            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between flex-shrink-0">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setTimesheetModalEntry(null)}
                                >
                                    Close
                                </Button>

                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="text-gray-700 hover:bg-gray-100 border-gray-200"
                                        disabled={timesheetActionLoading || !timesheetModalEntry.timeEntryId}
                                        onClick={() => handleTimesheetAction(timesheetModalEntry, "dispute")}
                                    >
                                        Dispute
                                    </Button>

                                    <Button
                                        size="sm"
                                        className="bg-primary hover:bg-primary/90 text-white font-medium"
                                        disabled={timesheetActionLoading || !timesheetModalEntry.timeEntryId}
                                        onClick={() => handleTimesheetAction(timesheetModalEntry, "approve")}
                                    >
                                        {timesheetActionLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
                                        Approve Timesheet
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* ── Supervisor Edit Time Modal ── */}
            <Dialog open={!!editModal?.open} onOpenChange={(open) => !open && setEditModal(null)}>
                <DialogContent className="max-w-md p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <Pencil size={16} className="text-primary" />
                            Edit {editModal?.label}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Adjust the {editModal?.label?.toLowerCase()} for {editModal?.worker.workerName}. This change takes effect immediately and will be logged in the timesheet audit log.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div>
                            <label className="text-xs font-semibold text-gray-700 block mb-1">
                                Time (HH:MM AM/PM)
                            </label>
                            <input
                                type="time"
                                value={editTimeInput}
                                onChange={(e) => setEditTimeInput(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-xs font-semibold text-gray-700 block mb-1">
                                Reason for Edit <span className="text-text-tertiary font-normal">(optional)</span>
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Worker clocked out late, phone battery issue"
                                value={editReasonInput}
                                onChange={(e) => setEditReasonInput(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={editSaving}
                            onClick={() => setEditModal(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            disabled={editSaving || !editTimeInput}
                            className="bg-primary hover:bg-primary/90 text-white"
                            onClick={handleSaveEdit}
                        >
                            {editSaving ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
                            Save Edit
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
