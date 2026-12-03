"use client";

import { useState, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Store, Loader2, AlertTriangle, X, Pencil, Check } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase/client";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";

interface CancellationTier {
    id: string;
    name: string;
    min_notice_hours: number;
    fee_percent_gt_72h: number;
    fee_percent_48_72h: number;
    fee_percent_24_48h: number;
    fee_percent_12_24h: number;
    fee_percent_lt_12h: number;
}

interface ListEmployeeDialogProps {
    employeeId: string;
    employeeName: string;
    trade: string | null;
    rate: number | null;
    homeZipCode: string | null;
    userState?: string;
    defaultMinShiftLength?: number;
    hasInsurance?: boolean;
    onListSuccess?: () => void;
    trigger?: React.ReactNode;
}

const TRIAL_LABELS: Record<string, string> = {
    None: "No Trial Period",
    "30_Minutes": "30 Minutes",
    "1_Hour": "1 Hour",
    "1.5_Hours": "1.5 Hours",
    "2_Hours": "2 Hours",
    "3_Hours": "3 Hours",
    "4_Hours": "4 Hours",
};

export function ListEmployeeDialog({
    employeeId,
    employeeName,
    trade,
    rate,
    homeZipCode,
    userState,
    defaultMinShiftLength = 8,
    hasInsurance = true,
    onListSuccess,
    trigger,
}: ListEmployeeDialogProps) {
    const [open, setOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<"defaults" | "availability">("defaults");
    const [loading, setLoading] = useState(false);
    const [loadingSettings, setLoadingSettings] = useState(false);
    const [insuranceError, setInsuranceError] = useState<string | null>(null);
    const { toast } = useToast();

    const effectiveRate = rate ? Number(rate) : 0;

    // Live listing settings (initialized from worker_availability overrides or company defaults)
    const [availableDaysCount, setAvailableDaysCount] = useState<number>(0);
    const [minShiftLength, setMinShiftLength] = useState<number>(defaultMinShiftLength || 8);
    const [trialPolicy, setTrialPolicy] = useState<string>("2_Hours");
    const [noShowFeeHours, setNoShowFeeHours] = useState<number>(4);
    const [cancellationTierId, setCancellationTierId] = useState<string>("");
    const [cancellationTiers, setCancellationTiers] = useState<CancellationTier[]>([]);

    // Inline edit toggles for each setting
    const [editingField, setEditingField] = useState<"minShift" | "trial" | "noShow" | "cancellation" | null>(null);

    const fetchListingContext = useCallback(async (onlyAvailability = false) => {
        if (!onlyAvailability) setLoadingSettings(true);
        try {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: member } = await supabase
                .from("company_members")
                .select("company_id")
                .eq("user_id", user.id)
                .eq("status", "Active")
                .limit(1)
                .maybeSingle();

            if (!member?.company_id) return;

            const { data: avail } = await (supabase
                .from("worker_availability") as any)
                .select("available_dates, minimum_shift_length_hours, trial_policy, no_show_fee_hours, cancellation_tier_id")
                .eq("worker_id", employeeId)
                .eq("company_id", member.company_id)
                .maybeSingle();

            const now = new Date();
            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
            const rawDates = Array.isArray(avail?.available_dates) ? avail.available_dates : [];
            const dates = rawDates.filter((d: any) => typeof d === "string" && d.slice(0, 10) >= todayStr);
            setAvailableDaysCount(dates.length);

            if (onlyAvailability) return;

            const [companyRes, tiersJson] = await Promise.all([
                (supabase.from("companies") as any)
                    .select("minimum_shift_length_hours, trial_policy, no_show_fee_hours, cancellation_tier_id")
                    .eq("id", member.company_id)
                    .maybeSingle(),
                fetch("/api/cancellation-tiers").then((r) => (r.ok ? r.json() : { tiers: [] })).catch(() => ({ tiers: [] })),
            ]);

            const comp = companyRes.data;
            const tiers: CancellationTier[] = (tiersJson?.tiers as any[]) || [];
            setCancellationTiers(tiers);

            setMinShiftLength(Number(avail?.minimum_shift_length_hours ?? comp?.minimum_shift_length_hours ?? defaultMinShiftLength ?? 8));
            setTrialPolicy(avail?.trial_policy || comp?.trial_policy || "2_Hours");
            setNoShowFeeHours(Number(avail?.no_show_fee_hours ?? comp?.no_show_fee_hours ?? 4));
            setCancellationTierId(avail?.cancellation_tier_id || comp?.cancellation_tier_id || tiers[0]?.id || "");
        } catch (err) {
            console.error("Failed to load listing context:", err);
        } finally {
            if (!onlyAvailability) setLoadingSettings(false);
        }
    }, [employeeId, defaultMinShiftLength]);

    useEffect(() => {
        if (open) {
            setActiveTab("defaults");
            setEditingField(null);
            setInsuranceError(null);
            fetchListingContext(false);
        }
    }, [open, fetchListingContext]);

    const handleTabSwitch = (tab: "defaults" | "availability") => {
        setActiveTab(tab);
        if (tab === "defaults") {
            fetchListingContext(true);
        }
    };

    const handleList = async (e: React.FormEvent) => {
        e.preventDefault();
        if (availableDaysCount === 0) {
            toast({
                title: "Availability Required",
                description: "Please add at least one day to the calendar on the Availability tab before listing this employee.",
                variant: "destructive",
            });
            setActiveTab("availability");
            return;
        }

        setLoading(true);
        setInsuranceError(null);

        try {
            const response = await fetch("/api/employees/list", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    workerId: employeeId,
                    minimum_shift_length_hours: minShiftLength,
                    hourly_rate: effectiveRate,
                    trial_policy: trialPolicy,
                    no_show_fee_hours: noShowFeeHours,
                    cancellation_tier_id: cancellationTierId || null,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                const errorMessage = errorData.error || "Failed to list worker";
                if (errorMessage.toLowerCase().includes("insurance")) {
                    setInsuranceError(errorMessage);
                }
                throw new Error(errorMessage);
            }

            toast({
                title: "Employee Listed",
                description: `${employeeName} is now active on the marketplace.`,
                variant: "success",
            });

            setOpen(false);
            if (onListSuccess) onListSuccess();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to list employee. Please try again.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const selectedTier = cancellationTiers.find((t) => t.id === cancellationTierId);
    const isProfileIncomplete = !trade || !homeZipCode || effectiveRate <= 0 || userState === "Pending_Profile";
    const canSubmit = !loading && !isProfileIncomplete && !insuranceError && hasInsurance && availableDaysCount > 0;

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger || (
                    <Button variant="outline" size="sm" className="text-primary border-primary/20 hover:/5">
                        <Store size={14} className="mr-1.5" /> List
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className={activeTab === "availability" ? "sm:max-w-[700px] flex flex-col max-h-[85vh] p-0 overflow-hidden bg-white gap-0" : "sm:max-w-[480px] flex flex-col max-h-[85vh] p-0 overflow-hidden bg-white gap-0"}>
                <form onSubmit={handleList} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                    <DialogHeader className="px-6 pt-5 pb-0 shrink-0">
                        <DialogTitle className="text-lg font-bold text-gray-900">List Employee on Marketplace</DialogTitle>
                        <DialogDescription className="sr-only">
                            Review company defaults and availability for {employeeName}.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Tabs */}
                    <div className="flex border-b border-gray-200 px-6 mt-4 gap-6 shrink-0">
                        <button
                            type="button"
                            onClick={() => handleTabSwitch("defaults")}
                            className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                                activeTab === "defaults"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-gray-500 hover:text-gray-800"
                            }`}
                        >
                            Company Defaults
                        </button>
                        <button
                            type="button"
                            onClick={() => handleTabSwitch("availability")}
                            className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                                activeTab === "availability"
                                    ? "border-primary text-primary"
                                    : "border-transparent text-gray-500 hover:text-gray-800"
                            }`}
                        >
                            Availability
                            <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                                availableDaysCount > 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                            }`}>
                                {availableDaysCount}
                            </span>
                        </button>
                    </div>

                    {activeTab === "defaults" ? (
                        <div className="px-6 py-4 space-y-4 flex-1 min-h-0 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full">
                            {/* Employee Summary Card */}
                            <div className="bg-slate-50/80 p-4 rounded-xl border border-gray-100 space-y-2 text-sm">
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-600">Name:</span>
                                    <span className="font-medium text-gray-900">{employeeName}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-600">Current Rate:</span>
                                    <span className="font-bold text-gray-900">
                                        {effectiveRate > 0 ? `$${effectiveRate % 1 === 0 ? effectiveRate : effectiveRate.toFixed(2)}/hr` : "Not Set"}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-600">Calendar Availability:</span>
                                    <button
                                        type="button"
                                        onClick={() => handleTabSwitch("availability")}
                                        className={`font-semibold underline-offset-2 hover:underline cursor-pointer ${
                                            availableDaysCount > 0 ? "text-emerald-700" : "text-amber-700"
                                        }`}
                                    >
                                        {availableDaysCount} {availableDaysCount === 1 ? "day" : "days"}
                                    </button>
                                </div>
                            </div>

                            {availableDaysCount === 0 && !loadingSettings && (
                                <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs p-3 rounded-lg">
                                    <span>Add at least one day to the calendar on the <strong>Availability</strong> tab.</span>
                                </div>
                            )}

                            {/* Default Company Settings */}
                            <div className="space-y-3">
                                <h4 className="text-sm font-bold text-gray-900">Default Company Settings</h4>

                                {loadingSettings ? (
                                    <div className="flex items-center justify-center py-6 text-xs text-gray-500">
                                        <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading settings...
                                    </div>
                                ) : (
                                    <div className="space-y-2.5 text-sm">
                                        {/* Minimum Shift Length */}
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-gray-600">Minimum Shift Length:</span>
                                            <div className="flex items-center gap-2">
                                                {editingField === "minShift" ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Select value={String(minShiftLength)} onValueChange={(v) => setMinShiftLength(parseInt(v, 10))}>
                                                            <SelectTrigger className="h-8 w-28 text-xs bg-white">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {[2, 3, 4, 5, 6, 7, 8].map((h) => (
                                                                    <SelectItem key={h} value={String(h)}>{h} Hours</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <button type="button" onClick={() => setEditingField(null)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer">
                                                            <Check size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <span className="font-medium text-gray-900">{minShiftLength} Hours</span>
                                                        <button type="button" onClick={() => setEditingField("minShift")} className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer" title="Override Minimum Shift Length">
                                                            <Pencil size={13} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Trial Period */}
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-gray-600">Trial Period:</span>
                                            <div className="flex items-center gap-2">
                                                {editingField === "trial" ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Select value={trialPolicy} onValueChange={setTrialPolicy}>
                                                            <SelectTrigger className="h-8 w-36 text-xs bg-white">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {Object.entries(TRIAL_LABELS).map(([val, label]) => (
                                                                    <SelectItem key={val} value={val}>{label}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <button type="button" onClick={() => setEditingField(null)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer">
                                                            <Check size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <span className="font-medium text-gray-900">{TRIAL_LABELS[trialPolicy] || trialPolicy}</span>
                                                        <button type="button" onClick={() => setEditingField("trial")} className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer" title="Override Trial Period">
                                                            <Pencil size={13} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* No-Show Fee */}
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-gray-600">No-Show Fee:</span>
                                            <div className="flex items-center gap-2">
                                                {editingField === "noShow" ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Select value={String(noShowFeeHours)} onValueChange={(v) => setNoShowFeeHours(parseInt(v, 10))}>
                                                            <SelectTrigger className="h-8 w-28 text-xs bg-white">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {[1, 2, 3, 4, 5, 6, 7, 8].map((h) => (
                                                                    <SelectItem key={h} value={String(h)}>{h} {h === 1 ? "Hour" : "Hours"}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <button type="button" onClick={() => setEditingField(null)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer">
                                                            <Check size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <span className="font-medium text-gray-900">{noShowFeeHours} {noShowFeeHours === 1 ? "Hour" : "Hours"}</span>
                                                        <button type="button" onClick={() => setEditingField("noShow")} className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer" title="Override No-Show Fee">
                                                            <Pencil size={13} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Cancellation Policy */}
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-gray-600">Cancellation Policy:</span>
                                            <div className="flex items-center gap-2">
                                                {editingField === "cancellation" ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Select value={cancellationTierId} onValueChange={setCancellationTierId}>
                                                            <SelectTrigger className="h-8 w-44 text-xs bg-white">
                                                                <SelectValue placeholder="Select tier" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {cancellationTiers.map((t) => (
                                                                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <button type="button" onClick={() => setEditingField(null)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer">
                                                            <Check size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <span className="font-medium text-gray-900">{selectedTier?.name || "Not Configured"}</span>
                                                        <button type="button" onClick={() => setEditingField("cancellation")} className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer" title="Override Cancellation Policy">
                                                            <Pencil size={13} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Cancellation Policy Fee Schedule Box */}
                                        {selectedTier && (
                                            <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
                                                <div className="flex items-center justify-between font-semibold text-slate-800">
                                                    <span>Cancellation Policy Fee Schedule</span>
                                                    <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-bold text-[11px]">
                                                        Recall: {selectedTier.min_notice_hours}h Notice
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                                                    <div className="bg-white p-1.5 rounded border border-slate-200">
                                                        <span className="text-slate-500 block">&gt; 72h</span>
                                                        <span className="font-bold text-slate-900">{selectedTier.fee_percent_gt_72h}%</span>
                                                    </div>
                                                    <div className="bg-white p-1.5 rounded border border-slate-200">
                                                        <span className="text-slate-500 block">48–72h</span>
                                                        <span className="font-bold text-slate-900">{selectedTier.fee_percent_48_72h}%</span>
                                                    </div>
                                                    <div className="bg-white p-1.5 rounded border border-slate-200">
                                                        <span className="text-slate-500 block">24–48h</span>
                                                        <span className="font-bold text-slate-900">{selectedTier.fee_percent_24_48h}%</span>
                                                    </div>
                                                    <div className="bg-white p-1.5 rounded border border-slate-200">
                                                        <span className="text-slate-500 block">12–24h</span>
                                                        <span className="font-bold text-slate-900">{selectedTier.fee_percent_12_24h}%</span>
                                                    </div>
                                                    <div className="bg-white p-1.5 rounded border border-slate-200">
                                                        <span className="text-slate-500 block">&lt; 12h</span>
                                                        <span className="font-bold text-slate-900">{selectedTier.fee_percent_lt_12h}%</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {isProfileIncomplete && (
                                <div className="bg-red-50 border border-red-100 text-red-700 text-xs p-3 rounded-lg">
                                    <strong>Incomplete Profile / Rate:</strong> Employees must have their profile (Trade &amp; Role, Zip Code) and lending rate configured before they can be listed.
                                </div>
                            )}

                            {!hasInsurance && (
                                <div className="bg-red-50 border border-red-100 text-red-700 text-xs p-3 rounded-lg flex gap-2.5 items-start">
                                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                    <div>
                                        <strong>Insurance Required:</strong> Active GL, Workers&apos; Comp, and Auto insurance must be configured before listing.
                                    </div>
                                </div>
                            )}

                            {insuranceError && (
                                <div className="bg-red-50 border border-red-100 p-3 rounded-lg space-y-2 text-xs text-red-700">
                                    <p className="font-semibold text-red-900">Insurance Required</p>
                                    <p>{insuranceError}</p>
                                    <Button type="button" variant="outline" size="sm" className="w-full bg-white text-red-700 border-red-200 hover:bg-red-50" onClick={() => (window.location.href = "/app/settings?tab=Insurance")}>
                                        Go to Insurance Settings
                                    </Button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="p-0 bg-white flex-1 min-h-0 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full">
                            <WorkerAvailabilityCalendar
                                workerId={employeeId}
                                borderless
                                onAvailabilityChange={setAvailableDaysCount}
                            />
                        </div>
                    )}

                    <DialogFooter className="px-6 py-4 border-t border-gray-100 bg-gray-50/40 sm:justify-center gap-3 shrink-0">
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            <X className="mr-1.5 h-4 w-4" /> Cancel
                        </Button>
                        <Button type="submit" disabled={!canSubmit}>
                            {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Store className="mr-1.5 h-4 w-4" />}
                            List Employee
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
