"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
    Users, Clock, MapPin, AlertTriangle, ShieldCheck, 
    FileText, CheckCircle2, ChevronRight, UserCheck, 
    LogOut, ExternalLink, RefreshCw, Loader2, HardHat
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EndBookingModal } from "@/components/dashboard/bookings/end-booking-modal";

export interface SupervisorJobsiteWorker {
    bookingId: string;
    workerId: string;
    workerName: string;
    workerEmail?: string;
    projectName: string;
    projectAddress?: string;
    lenderCompanyName?: string;
    shiftStartTime?: string | null;
    shiftEndTime?: string | null;
    status: 'Clocked_In' | 'On_Break' | 'Traveling' | 'Pending_Verification' | 'Not_Clocked_In';
    timeEntryId?: string | null;
    clockInTime?: string | null;
    clockOutTime?: string | null;
    totalBreakMinutes?: number;
    gpsClockIn?: { lat: number; lng: number } | null;
    photoUrl?: string | null;
    safetyConfirmed?: boolean;
    booking: any;
}

interface Props {
    workers: SupervisorJobsiteWorker[];
    supervisorOnSite: boolean;
    companyName?: string;
    hasPersonalBooking?: boolean;
}

export function SupervisorJobsiteDashboard({ workers, supervisorOnSite: initialOnSite, companyName, hasPersonalBooking }: Props) {
    const { toast } = useToast();
    const router = useRouter();
    const [supervisorOnSite, setSupervisorOnSite] = useState(initialOnSite);
    const [checkingIn, setCheckingIn] = useState(false);
    const [forceClockoutLoading, setForceClockoutLoading] = useState<string | null>(null);
    const [endShiftBooking, setEndShiftBooking] = useState<any | null>(null);

    const handleSupervisorCheckin = async () => {
        setCheckingIn(true);
        try {
            const firstBooking = workers[0]?.booking;
            const res = await fetch("/api/supervisor/checkin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_id: firstBooking?.id,
                    project_id: firstBooking?.project_id,
                }),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to confirm on-site presence");
            }

            setSupervisorOnSite(true);
            toast({
                title: "Checked In On Site ✅",
                description: "Your presence is verified. Workers can now see supervisor is present on jobsite.",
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

    const clockedInCount = workers.filter(w => w.status === 'Clocked_In' || w.status === 'On_Break' || w.status === 'Traveling').length;

    return (
        <div className="space-y-6">
            {/* ── Supervisor Jobsite Header Banner ── */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                Host Supervisor Portal
                            </span>
                            {companyName && (
                                <span className="text-xs text-slate-300 font-medium">· {companyName}</span>
                            )}
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                            <HardHat className="text-amber-400" size={26} />
                            Jobsite Time Clock Oversight
                        </h1>
                        <p className="text-sm text-slate-300 max-w-2xl">
                            Monitor borrowed workers on-site today, manage early shift disruptions, force clock-outs if workers forget, and review submitted timesheets.
                        </p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                        {/* On-Site Presence Verification Badge/Button */}
                        {supervisorOnSite ? (
                            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2 rounded-xl text-emerald-300 text-xs font-semibold">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                </span>
                                Verified On-Site Today
                            </div>
                        ) : (
                            <Button
                                onClick={handleSupervisorCheckin}
                                disabled={checkingIn}
                                className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs gap-1.5 shadow-sm"
                            >
                                {checkingIn ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
                                Clock Into Jobsite (Confirm Presence)
                            </Button>
                        )}

                        <Link href="/app/timesheets">
                            <Button variant="outline" className="border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-white text-xs gap-1.5">
                                <FileText size={14} />
                                Review Timesheets
                            </Button>
                        </Link>

                        {hasPersonalBooking && (
                            <Link href="/app/time-clock?view=worker">
                                <Button className="bg-primary hover:bg-primary/90 text-white text-xs gap-1.5 shadow-sm font-semibold">
                                    <Clock size={14} />
                                    My Personal Time Clock
                                </Button>
                            </Link>
                        )}
                    </div>
                </div>

                {/* Quick stats bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-800/80">
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Total Dispatched Workers</p>
                        <p className="text-xl font-bold text-white mt-0.5">{workers.length}</p>
                    </div>
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Currently On-Site</p>
                        <p className="text-xl font-bold text-emerald-400 mt-0.5">{clockedInCount}</p>
                    </div>
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Awaiting Arrival</p>
                        <p className="text-xl font-bold text-amber-400 mt-0.5">{workers.filter(w => w.status === 'Not_Clocked_In').length}</p>
                    </div>
                    <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800">
                        <p className="text-[11px] font-medium text-slate-400">Supervisor Presence</p>
                        <p className={`text-sm font-bold mt-1 ${supervisorOnSite ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {supervisorOnSite ? 'Verified On-Site' : 'Not Checked In'}
                        </p>
                    </div>
                </div>
            </div>

            {/* ── Workers Activity List ── */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Assigned Jobsite Workers</h2>
                        <p className="text-xs text-text-secondary">Real-time status of workers borrowed for your job sites today.</p>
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

                {workers.length === 0 ? (
                    <Card className="border-card-border p-8 text-center bg-gray-50/50">
                        <div className="max-w-md mx-auto space-y-3">
                            <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
                                <Users size={24} />
                            </div>
                            <h3 className="font-bold text-gray-900">No Dispatched Workers Scheduled Today</h3>
                            <p className="text-xs text-text-secondary">
                                You do not have active borrowed worker bookings scheduled on your job sites for today.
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
                        {workers.map((w) => {
                            const isClockedIn = w.status === 'Clocked_In' || w.status === 'On_Break' || w.status === 'Traveling';
                            const clockInDate = w.clockInTime ? new Date(w.clockInTime) : null;

                            return (
                                <Card key={w.bookingId} className="border-card-border overflow-hidden shadow-xs hover:shadow-sm transition-shadow">
                                    <CardContent className="p-5 space-y-4">
                                        <div className="flex items-start justify-between gap-3">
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

                                            {/* Status Badge */}
                                            <div>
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
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                                                        Not Clocked In
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Shift Schedule & Live Details */}
                                        <div className="bg-gray-50/80 rounded-xl p-3 border border-gray-100 text-xs space-y-1.5">
                                            <div className="flex items-center justify-between text-gray-700">
                                                <span className="text-text-tertiary">Scheduled Hours:</span>
                                                <span className="font-medium">
                                                    {w.shiftStartTime && w.shiftEndTime 
                                                        ? `${w.shiftStartTime} – ${w.shiftEndTime}`
                                                        : 'Full Day (8h)'}
                                                </span>
                                            </div>

                                            {clockInDate && (
                                                <div className="flex items-center justify-between text-gray-700">
                                                    <span className="text-text-tertiary">Clocked In At:</span>
                                                    <span className="font-semibold text-emerald-700">
                                                        {clockInDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    </span>
                                                </div>
                                            )}

                                            {w.gpsClockIn && (
                                                <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium pt-0.5">
                                                    <MapPin size={12} /> GPS location captured on clock-in
                                                </div>
                                            )}
                                        </div>

                                        {/* Actions Toolbar for Supervisor */}
                                        <div className="flex items-center gap-2 pt-1 flex-wrap">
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

                                            {/* End Shift Early / Mid-Shift Disruption Button */}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="border-amber-200 text-amber-800 hover:bg-amber-50 text-xs h-8 gap-1"
                                                onClick={() => setEndShiftBooking(w.booking)}
                                            >
                                                <AlertTriangle size={12} />
                                                End Shift Early
                                            </Button>

                                            <Link href="/app/timesheets">
                                                <Button size="sm" variant="ghost" className="text-xs text-primary h-8 gap-1">
                                                    <FileText size={12} /> Timesheets
                                                </Button>
                                            </Link>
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
        </div>
    );
}
