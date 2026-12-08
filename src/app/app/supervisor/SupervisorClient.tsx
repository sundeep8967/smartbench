"use client";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { SwRegister } from "@/components/pwa/sw-register";
import { SupervisorAttestationModal, SupervisorReviewModal, SupervisorMissingTimesheetModal } from "./SupervisorModals";
import { captureFreshGps, evaluateGeofence } from "@/lib/utils/geofence";
import {
    savePendingPunchEvent,
    listPendingPunchEvents,
    removePendingPunchEvent,
    compressImageToBlob,
} from "@/lib/offline/time-clock-db";
import { MapPin, CheckCircle2, Clock, Coffee, LogOut, Play, WifiOff, RefreshCw } from "lucide-react";

interface ProjectItem {
    id: string;
    name: string;
    address: string;
    lat: number | null;
    lng: number | null;
    geofence_radius_feet: number | null;
}

interface RosterWorker {
    booking_id: string;
    worker_id: string;
    worker_name: string;
    shift_start_time: string | null;
    shift_end_time: string | null;
    time_entry: {
        id: string;
        clock_in: string | null;
        clock_out: string | null;
        break_start: string | null;
        break_end: string | null;
        status: string;
    } | null;
}

export default function SupervisorClient({
    userId,
    projects,
}: {
    userId: string;
    projects: ProjectItem[];
}) {
    const { toast } = useToast();
    const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || "");
    const [checkedIn, setCheckedIn] = useState(false);
    const [checkingIn, setCheckingIn] = useState(false);
    const [roster, setRoster] = useState<RosterWorker[]>([]);
    const [loadingRoster, setLoadingRoster] = useState(false);
    const [isOnline, setIsOnline] = useState(true);
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [submittingWorkerId, setSubmittingWorkerId] = useState<string | null>(null);
    const [attestationOpen, setAttestationOpen] = useState(false);
    const [attestationReason, setAttestationReason] = useState("");
    const [attestationPhoto, setAttestationPhoto] = useState<File | null>(null);
    const [reviewWorker, setReviewWorker] = useState<RosterWorker | null>(null);
    const [missingTimesheetWorker, setMissingTimesheetWorker] = useState<RosterWorker | null>(null);
    const pendingPunchRef = useRef<{
        worker: RosterWorker;
        eventType: "clock_in" | "break_start" | "break_end" | "clock_out";
        tapTime: string;
        gps: { lat: number; lng: number; accuracyMeters?: number } | null;
    } | null>(null);

    const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;

    const refreshPendingCount = async () => {
        try {
            const evs = await listPendingPunchEvents();
            setPendingSyncCount(evs.length);
        } catch {
            // ignore
        }
    };

    const syncPendingEvents = async () => {
        if (!navigator.onLine) return;
        const events = await listPendingPunchEvents();
        for (const ev of events) {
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
                }));
                if (ev.photo_blob) {
                    fd.append("photo", ev.photo_blob, `${ev.client_event_id}.jpg`);
                }
                const res = await fetch("/api/time-clock/events/sync", { method: "POST", body: fd });
                if (res.ok) {
                    await removePendingPunchEvent(ev.client_event_id);
                }
            } catch {
                // retry next online
            }
        }
        await refreshPendingCount();
    };

    useEffect(() => {
        setIsOnline(navigator.onLine);
        refreshPendingCount();
        const onOnline = () => {
            setIsOnline(true);
            syncPendingEvents();
        };
        const onOffline = () => setIsOnline(false);
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
        if (navigator.onLine) syncPendingEvents();
        return () => {
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, []);

    const loadStatusAndRoster = async (projectId: string) => {
        if (!projectId || !navigator.onLine) return;
        setLoadingRoster(true);
        try {
            const [checkinRes, rosterRes] = await Promise.all([
                fetch(`/api/supervisor/checkin?project_id=${encodeURIComponent(projectId)}`),
                fetch(`/api/supervisor/roster?project_id=${encodeURIComponent(projectId)}`),
            ]);
            if (checkinRes.ok) {
                const cData = await checkinRes.json();
                setCheckedIn(Boolean(cData.checked_in));
            }
            if (rosterRes.ok) {
                const rData = await rosterRes.json();
                setRoster(rData.roster || []);
            }
        } finally {
            setLoadingRoster(false);
        }
    };

    useEffect(() => {
        if (selectedProjectId) {
            loadStatusAndRoster(selectedProjectId);
        }
    }, [selectedProjectId]);

    const handleSupervisorCheckIn = async () => {
        if (!selectedProject) return;
        setCheckingIn(true);
        try {
            const gps = await captureFreshGps();
            const geo = evaluateGeofence(
                gps,
                selectedProject.lat,
                selectedProject.lng,
                selectedProject.geofence_radius_feet ?? 500
            );
            if (
                geo.verdict === "outside_geofence" ||
                geo.verdict === "low_accuracy" ||
                geo.verdict === "permission_denied" ||
                geo.verdict === "unavailable"
            ) {
                setAttestationReason("");
                setAttestationPhoto(null);
                setAttestationOpen(true);
                return;
            }

            const res = await fetch("/api/supervisor/checkin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    project_id: selectedProject.id,
                    gps_lat: gps.lat ?? null,
                    gps_lng: gps.lng ?? null,
                    gps_accuracy_m: gps.accuracyMeters ?? null,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Check-in failed");
            }
            setCheckedIn(true);
            toast({ title: "Checked In On-Site", description: `You are checked in at ${selectedProject.name}.` });
            await loadStatusAndRoster(selectedProject.id);
        } catch (err: any) {
            toast({ title: "Check-In Error", description: err.message, variant: "destructive" });
        } finally {
            setCheckingIn(false);
        }
    };

    const dispatchWorkerPunch = async (
        worker: RosterWorker,
        eventType: "clock_in" | "break_start" | "break_end" | "clock_out",
        photoFile?: File | null
    ) => {
        if (!selectedProject) return;
        setSubmittingWorkerId(worker.worker_id);
        try {
            const tapTime = pendingPunchRef.current?.tapTime || new Date().toISOString();
            const gps = pendingPunchRef.current?.gps ?? null;
            const clientEventId = typeof crypto !== "undefined" && crypto.randomUUID
                ? crypto.randomUUID()
                : `sup_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

            const photoBlob = photoFile ? await compressImageToBlob(photoFile) : null;

            if (!navigator.onLine) {
                await savePendingPunchEvent({
                    client_event_id: clientEventId,
                    booking_id: worker.booking_id,
                    time_entry_id: worker.time_entry?.id ?? null,
                    worker_id: worker.worker_id,
                    project_id: selectedProject.id,
                    actor_user_id: userId,
                    actor_role: "supervisor",
                    device_source: "supervisor_device",
                    event_type: eventType,
                    tap_time: tapTime,
                    gps_coords: gps ? { lat: gps.lat, lng: gps.lng } : null,
                    gps_accuracy_m: gps?.accuracyMeters ?? null,
                    gps_status: gps ? "inside" : "unavailable",
                    photo_blob: photoBlob,
                    created_at: new Date().toISOString(),
                });
                await refreshPendingCount();
                toast({ title: "Saved on this device", description: `${worker.worker_name} (${eventType}) queued to sync.` });
                return;
            }

            const fd = new FormData();
            fd.append("payload", JSON.stringify({
                client_event_id: clientEventId,
                event_type: eventType,
                booking_id: worker.booking_id,
                project_id: selectedProject.id,
                time_entry_id: worker.time_entry?.id ?? null,
                worker_id: worker.worker_id,
                actor_user_id: userId,
                actor_role: "supervisor",
                device_source: "supervisor_device",
                tap_time: tapTime,
                gps_coords: gps ? { lat: gps.lat, lng: gps.lng } : null,
                gps_accuracy_m: gps?.accuracyMeters ?? null,
                gps_status: gps ? "inside" : "unavailable",
            }));
            if (photoBlob) {
                fd.append("photo", photoBlob, `${clientEventId}.jpg`);
            }
            const res = await fetch("/api/time-clock/events/sync", { method: "POST", body: fd });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to record punch");
            }
            toast({ title: "Punch Recorded", description: `${worker.worker_name}: ${eventType.replace("_", " ")}` });
            if (eventType === "clock_out") {
                setReviewWorker(worker);
            }
            await loadStatusAndRoster(selectedProject.id);
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setSubmittingWorkerId(null);
            pendingPunchRef.current = null;
        }
    };

    const handleWorkerPunchClick = async (
        worker: RosterWorker,
        eventType: "clock_in" | "break_start" | "break_end" | "clock_out"
    ) => {
        const tapTime = new Date().toISOString();
        const gpsReading = await captureFreshGps();
        const gps = gpsReading.lat != null && gpsReading.lng != null
            ? { lat: gpsReading.lat, lng: gpsReading.lng, accuracyMeters: gpsReading.accuracyMeters }
            : null;
        pendingPunchRef.current = { worker, eventType, tapTime, gps };
        await dispatchWorkerPunch(worker, eventType, null);
    };

    return (
        <div className="space-y-6">
            <SwRegister />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Supervisor Kiosk</h1>
                    <p className="text-sm text-gray-500">Check in on-site to clock workers in/out when their phone is unavailable.</p>
                </div>
                <div className="flex items-center gap-2">
                    {!isOnline && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-full">
                            <WifiOff className="h-3.5 w-3.5" /> Offline Mode
                        </span>
                    )}
                    {pendingSyncCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full">
                            Saved on this device · Waiting to sync ({pendingSyncCount})
                        </span>
                    )}
                </div>
            </div>

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-primary" />
                            Jobsite Selection & On-Site Check-In
                        </span>
                        {checkedIn && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Checked In On-Site
                            </span>
                        )}
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-3">
                    <select
                        value={selectedProjectId}
                        onChange={(e) => setSelectedProjectId(e.target.value)}
                        className="flex-1 min-w-[220px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                        {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.name} — {p.address}
                            </option>
                        ))}
                    </select>
                    <Button onClick={handleSupervisorCheckIn} disabled={checkingIn || !selectedProjectId}>
                        {checkingIn ? "Verifying GPS..." : checkedIn ? "Re-Verify On-Site" : "Check In On-Site"}
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => selectedProjectId && loadStatusAndRoster(selectedProjectId)}
                        title="Refresh Roster"
                    >
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                </CardContent>
            </Card>

            {checkedIn && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Clock className="h-4 w-4 text-primary" />
                            Today&apos;s Booked Workers ({roster.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {loadingRoster ? (
                            <p className="text-sm text-gray-500">Loading roster...</p>
                        ) : roster.length === 0 ? (
                            <p className="text-sm text-gray-500">No workers booked for this jobsite today.</p>
                        ) : (
                            roster.map((w) => {
                                const entry = w.time_entry;
                                const isClockedIn = Boolean(entry?.clock_in && !entry?.clock_out);
                                const isOnBreak = Boolean(entry?.break_start && !entry?.break_end);
                                const isCompleted = Boolean(entry?.clock_out);
                                const busy = submittingWorkerId === w.worker_id;

                                return (
                                    <div
                                        key={w.booking_id}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                                    >
                                        <div>
                                            <p className="font-semibold text-sm text-gray-900">{w.worker_name}</p>
                                            <p className="text-xs text-gray-500">
                                                {isCompleted
                                                    ? "Shift Completed"
                                                    : isOnBreak
                                                    ? "On Break"
                                                    : isClockedIn
                                                    ? "Clocked In"
                                                    : "Not Clocked In"}
                                            </p>
                                            {!isCompleted && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={busy}
                                                    onClick={() => setMissingTimesheetWorker(w)}
                                                >
                                                    No Timesheet Received
                                                </Button>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            {!entry?.clock_in && (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        disabled={busy}
                                                        onClick={() => handleWorkerPunchClick(w, "clock_in")}
                                                    >
                                                        <Play className="h-3.5 w-3.5 mr-1" /> Clock In
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={busy}
                                                        onClick={() => handleWorkerPunchClick(w, "break_start")}
                                                        title="Use if worker clocked in offline and their phone died"
                                                    >
                                                        <Coffee className="h-3.5 w-3.5 mr-1" /> Start Break (Offline Clock-In)
                                                    </Button>
                                                </>
                                            )}
                                            {isClockedIn && !isOnBreak && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={busy}
                                                    onClick={() => handleWorkerPunchClick(w, "break_start")}
                                                >
                                                    <Coffee className="h-3.5 w-3.5 mr-1" /> Start Break
                                                </Button>
                                            )}
                                            {isClockedIn && isOnBreak && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={busy}
                                                    onClick={() => handleWorkerPunchClick(w, "break_end")}
                                                >
                                                    <Coffee className="h-3.5 w-3.5 mr-1" /> End Break
                                                </Button>
                                            )}
                                            {isClockedIn && (
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    disabled={busy}
                                                    onClick={() => handleWorkerPunchClick(w, "clock_out")}
                                                >
                                                    <LogOut className="h-3.5 w-3.5 mr-1" /> Clock Out
                                                </Button>
                                            )}
                                            {!isCompleted && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={busy}
                                                    onClick={() => setMissingTimesheetWorker(w)}
                                                >
                                                    No Timesheet Received
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </CardContent>
                </Card>
            )}

            <SupervisorAttestationModal
                open={attestationOpen}
                onOpenChange={setAttestationOpen}
                projectName={selectedProject?.name || "Jobsite"}
                reason={attestationReason}
                onReasonChange={setAttestationReason}
                photo={attestationPhoto}
                onPhotoChange={setAttestationPhoto}
                submitting={checkingIn}
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (!selectedProject || !attestationPhoto || !attestationReason.trim()) return;
                    setCheckingIn(true);
                    try {
                        const res = await fetch("/api/supervisor/checkin", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                project_id: selectedProject.id,
                                photo_url: `attestation_${Date.now()}_${attestationPhoto.name}`,
                                attestation_reason: attestationReason.trim(),
                            }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || "Attestation failed");
                        setCheckedIn(true);
                        setAttestationOpen(false);
                        toast({ title: "Checked In (Flagged)", description: `On-site attestation recorded for ${selectedProject.name}.` });
                        await loadStatusAndRoster(selectedProject.id);
                    } catch (err: any) {
                        toast({ title: "Attestation Error", description: err.message, variant: "destructive" });
                    } finally {
                        setCheckingIn(false);
                    }
                }}
            />

            <SupervisorReviewModal
                workerName={reviewWorker?.worker_name ?? null}
                clockIn={reviewWorker?.time_entry?.clock_in ?? null}
                onClose={() => setReviewWorker(null)}
                onConfirm={() => {
                    toast({ title: "Sent to Worker", description: `Timesheet for ${reviewWorker?.worker_name} sent for worker approval.` });
                    setReviewWorker(null);
                }}
            />

            <SupervisorMissingTimesheetModal
                workerName={missingTimesheetWorker?.worker_name ?? null}
                hasClockIn={Boolean(missingTimesheetWorker?.time_entry?.clock_in)}
                onClose={() => setMissingTimesheetWorker(null)}
                onSubmit={async (payload) => {
                    if (!missingTimesheetWorker || !selectedProject) return;
                    const res = await fetch("/api/supervisor/missing-timesheet", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            ...payload,
                            booking_id: missingTimesheetWorker.booking_id,
                            project_id: selectedProject.id,
                            worker_id: missingTimesheetWorker.worker_id,
                            time_entry_id: missingTimesheetWorker.time_entry?.id ?? null,
                        }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                        const msg = data.error || "Failed to update missing timesheet";
                        toast({ title: "Error", description: msg, variant: "destructive" });
                        throw new Error(msg);
                    }
                    toast({ title: "Updated", description: `Missing timesheet action (${payload.action}) saved.` });
                    await loadStatusAndRoster(selectedProject.id);
                }}
            />
        </div>
    );
}
