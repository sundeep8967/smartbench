"use client";

import { useState, useMemo, useEffect } from "react";
import { Loader2, Trash2, AlertTriangle, Building2, User } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";

export type DeleteBookingModalTarget =
    | { scope: "single"; booking: any }
    | { scope: "worker"; userId?: string; userName?: string; email?: string }
    | { scope: "company"; companyId?: string; companyName?: string }
    | { scope: "all" };

interface DeleteBookingsDialogProps {
    target: DeleteBookingModalTarget | null;
    bookings: any[];
    onClose: () => void;
    onDeleted: () => void | Promise<void>;
}

export function DeleteBookingsDialog({
    target,
    bookings,
    onClose,
    onDeleted,
}: DeleteBookingsDialogProps) {
    const { toast } = useToast();
    const [submitting, setSubmitting] = useState(false);
    const [entityLevel, setEntityLevel] = useState<"worker" | "company">("worker");
    const [selectedWorkerId, setSelectedWorkerId] = useState<string>("");
    const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
    const [confirmText, setConfirmText] = useState("");

    const uniqueWorkers = useMemo(() => {
        const map = new Map<string, { id: string; name: string; email: string; count: number }>();
        for (const b of bookings) {
            if (!b.worker?.id) continue;
            const cur = map.get(b.worker.id) || {
                id: b.worker.id,
                name: b.worker.full_name || "Unknown Worker",
                email: b.worker.email || "",
                count: 0,
            };
            cur.count += 1;
            map.set(b.worker.id, cur);
        }
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [bookings]);

    const uniqueCompanies = useMemo(() => {
        const map = new Map<string, { id: string; name: string; count: number }>();
        const countBookingFor = (comp: any, seen: Set<string>) => {
            if (!comp?.id || seen.has(comp.id)) return;
            seen.add(comp.id);
            const cur = map.get(comp.id) || {
                id: comp.id,
                name: comp.name || "Unknown Company",
                count: 0,
            };
            cur.count += 1;
            map.set(comp.id, cur);
        };
        for (const b of bookings) {
            const seen = new Set<string>();
            countBookingFor(b.lender_company, seen);
            countBookingFor(b.borrower_company, seen);
        }
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [bookings]);

    useEffect(() => {
        if (!target) return;
        setConfirmText("");
        if (target.scope === "worker") {
            setEntityLevel("worker");
            setSelectedWorkerId(target.userId || uniqueWorkers[0]?.id || "");
        } else if (target.scope === "company") {
            setEntityLevel("company");
            setSelectedCompanyId(target.companyId || uniqueCompanies[0]?.id || "");
        }
    }, [target, uniqueWorkers, uniqueCompanies]);

    if (!target) return null;

    const isEntityScope = target.scope === "worker" || target.scope === "company";
    const activeScope = isEntityScope ? entityLevel : target.scope;

    const matchingCount = (() => {
        if (activeScope === "single" && target.scope === "single") return 1;
        if (activeScope === "worker") {
            return uniqueWorkers.find((w) => w.id === selectedWorkerId)?.count ?? 0;
        }
        if (activeScope === "company") {
            return uniqueCompanies.find((c) => c.id === selectedCompanyId)?.count ?? 0;
        }
        if (activeScope === "all") return bookings.length;
        return 0;
    })();

    const canConfirm = (() => {
        if (submitting) return false;
        if (activeScope === "all") {
            return confirmText.trim() === "DELETE ALL BOOKINGS" && bookings.length > 0;
        }
        if (activeScope === "worker") return Boolean(selectedWorkerId) && matchingCount > 0;
        if (activeScope === "company") return Boolean(selectedCompanyId) && matchingCount > 0;
        return activeScope === "single";
    })();

    const handleConfirmDelete = async () => {
        setSubmitting(true);
        try {
            let payload: Record<string, any> = { scope: activeScope };
            if (activeScope === "single" && target.scope === "single") {
                payload = { scope: "single", bookingId: target.booking.id };
            } else if (activeScope === "worker") {
                payload = { scope: "worker", userId: selectedWorkerId };
            } else if (activeScope === "company") {
                payload = { scope: "company", companyId: selectedCompanyId };
            } else if (activeScope === "all") {
                payload = { scope: "all", confirmText: confirmText.trim() };
            }

            const res = await fetch("/api/admin/bookings", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Failed to delete booking data");
            }

            toast({
                title: "Bookings Deleted",
                description: `Deleted ${data.deletedCount ?? matchingCount} booking(s) and ${data.deletedTimeEntriesCount ?? 0} linked time entry(s).`,
                variant: "success",
            });

            await onDeleted();
            onClose();
        } catch (err: any) {
            toast({
                title: "Delete Failed",
                description: err?.message || "Could not delete booking data.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && !submitting && onClose()}>
            <DialogContent className="max-w-md bg-white">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-red-700">
                        <AlertTriangle className="h-5 w-5 shrink-0" />
                        {activeScope === "single" && "Delete Booking & Data"}
                        {activeScope === "worker" && "Delete User Bookings (Worker Level)"}
                        {activeScope === "company" && "Delete Company Bookings (Company Level)"}
                        {activeScope === "all" && "Delete All Platform Bookings"}
                    </DialogTitle>
                    <DialogDescription className="text-xs leading-relaxed">
                        Permanently removes the selected booking(s) and all associated time entries, disputes, check-in agreements, incidents, overtime requests, and shifts. Pending uncaptured payment holds are cancelled when possible.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2 text-sm">
                    {target.scope === "single" && (
                        <div className="p-3 rounded-lg bg-red-50/70 border border-red-200 space-y-1 text-xs">
                            <p className="font-mono font-bold text-red-900">
                                Booking #{target.booking.id.slice(0, 8)}
                            </p>
                            <p className="text-gray-700">
                                Worker: <strong>{target.booking.worker?.full_name || "—"}</strong>
                            </p>
                            <p className="text-gray-700">
                                {target.booking.lender_company?.name || "—"} →{" "}
                                {target.booking.borrower_company?.name || "—"}
                            </p>
                            <p className="text-gray-500">
                                {target.booking.start_date} – {target.booking.end_date}
                            </p>
                        </div>
                    )}

                    {isEntityScope && (
                        <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    variant={entityLevel === "worker" ? "default" : "outline"}
                                    size="sm"
                                    className="text-xs gap-1.5"
                                    onClick={() => setEntityLevel("worker")}
                                >
                                    <User size={13} />
                                    Worker Level
                                </Button>
                                <Button
                                    type="button"
                                    variant={entityLevel === "company" ? "default" : "outline"}
                                    size="sm"
                                    className="text-xs gap-1.5"
                                    onClick={() => setEntityLevel("company")}
                                >
                                    <Building2 size={13} />
                                    Company Level
                                </Button>
                            </div>

                            {entityLevel === "worker" ? (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold">Select Worker</Label>
                                    <Select value={selectedWorkerId} onValueChange={setSelectedWorkerId}>
                                        <SelectTrigger className="h-9 text-xs bg-white">
                                            <SelectValue placeholder="Choose a worker…" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {uniqueWorkers.length === 0 ? (
                                                <SelectItem value="none" disabled>
                                                    No workers with bookings
                                                </SelectItem>
                                            ) : (
                                                uniqueWorkers.map((w) => (
                                                    <SelectItem key={w.id} value={w.id}>
                                                        {w.name} ({w.email || w.id.slice(0, 6)}) — {w.count} booking{w.count === 1 ? "" : "s"}
                                                    </SelectItem>
                                                ))
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold">Select Company (Lender or Borrower)</Label>
                                    <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                                        <SelectTrigger className="h-9 text-xs bg-white">
                                            <SelectValue placeholder="Choose a company…" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {uniqueCompanies.length === 0 ? (
                                                <SelectItem value="none" disabled>
                                                    No companies with bookings
                                                </SelectItem>
                                            ) : (
                                                uniqueCompanies.map((c) => (
                                                    <SelectItem key={c.id} value={c.id}>
                                                        {c.name} — {c.count} booking{c.count === 1 ? "" : "s"}
                                                    </SelectItem>
                                                ))
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                                This will permanently delete <strong>{matchingCount}</strong> booking{matchingCount === 1 ? "" : "s"} and all associated records.
                            </p>
                        </div>
                    )}

                    {target.scope === "all" && (
                        <div className="space-y-3">
                            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                                You are about to permanently delete <strong>all {bookings.length} bookings</strong> and every linked time entry, dispute, agreement, shift, and overtime record across the entire platform.
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-800">
                                    Type <span className="font-mono text-red-700">DELETE ALL BOOKINGS</span> to confirm
                                </Label>
                                <Input
                                    value={confirmText}
                                    onChange={(e) => setConfirmText(e.target.value)}
                                    placeholder="DELETE ALL BOOKINGS"
                                    className="h-9 text-xs font-mono"
                                />
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={!canConfirm}
                        onClick={handleConfirmDelete}
                        className="gap-1.5"
                    >
                        {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        {activeScope === "all" ? "Delete All Bookings" : "Delete Permanently"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
