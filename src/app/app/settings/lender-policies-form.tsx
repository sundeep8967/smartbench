"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import { Info, Lock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/lib/contexts/AuthContext";

interface PolicyData {
    break_policy_type: string;
    break_duration_minutes: number;
    break_required_after_hours: number;
    break_policy_details: string;
    lunch_policy_type: string;
    lunch_duration_minutes: number;
    lunch_required_after_hours: number;
    ot_rate_type: string;
    ot_rule_daily: boolean;
    ot_rule_weekly: boolean;
    ot_rule_weekend: boolean;
    trial_policy: string;
    no_show_fee_hours: number | string;
    long_term_recall_notice_days: number | string;
    minimum_shift_length_hours: number;
    // Policy §6: Cancellation Tier selection
    cancellation_tier_id?: string;
    // Legal.md §5: Insurance fallback policy toggle
    allow_fallback_borrower_extra_time: boolean;
    acord_fallback_penalty_hours: number;
}

interface LenderPoliciesFormProps {
    company?: any;
    initialData?: Partial<PolicyData>;
    companyId?: string;
    onSaved?: () => void | Promise<void>;
}

const buildFormValues = (data?: any): PolicyData => ({
    break_policy_type: data?.break_policy_type || 'Paid',
    break_duration_minutes: data?.break_duration_minutes ?? 15,
    break_required_after_hours: data?.break_required_after_hours ?? 4,
    break_policy_details: data?.break_policy_details || '',
    lunch_policy_type: data?.lunch_policy_type || 'Unpaid',
    lunch_duration_minutes: data?.lunch_duration_minutes ?? 30,
    lunch_required_after_hours: data?.lunch_required_after_hours ?? 6,
    ot_rate_type: data?.ot_rate_type || 'No_OT',
    ot_rule_daily: data?.ot_rule_daily ?? false,
    ot_rule_weekly: data?.ot_rule_weekly ?? false,
    ot_rule_weekend: data?.ot_rule_weekend ?? false,
    trial_policy: data?.trial_policy || '2_Hours',
    no_show_fee_hours: data?.no_show_fee_hours !== undefined && data?.no_show_fee_hours !== null && data?.no_show_fee_hours !== '' ? Number(data.no_show_fee_hours) : 4.0,
    long_term_recall_notice_days: data?.long_term_recall_notice_days !== undefined && data?.long_term_recall_notice_days !== null && data?.long_term_recall_notice_days !== '' ? Number(data.long_term_recall_notice_days) : 3,
    minimum_shift_length_hours: data?.minimum_shift_length_hours ?? 8,
    cancellation_tier_id: data?.cancellation_tier_id || '',
    allow_fallback_borrower_extra_time: data?.allow_fallback_borrower_extra_time ?? false,
    acord_fallback_penalty_hours: data?.acord_fallback_penalty_hours ? Number(data.acord_fallback_penalty_hours) : 4,
});


function InfoTooltip({ content, side = "top" }: { content: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 hover:bg-blue-200 hover:text-blue-700 cursor-pointer shrink-0 transition-colors" aria-label="More information">
                        <Info size={10} strokeWidth={2.5} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side={side} className="max-w-sm text-xs leading-relaxed bg-slate-900 text-slate-100 p-3 rounded-lg shadow-xl border border-slate-700 font-normal">
                    {content}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

export function LenderPoliciesForm({ company, initialData, companyId, onSaved }: LenderPoliciesFormProps) {
    const { toast } = useToast();
    const { isAdmin, isSuperAdmin } = useAuth();
    const canEdit = isAdmin || isSuperAdmin;
    const [saving, setSaving] = useState(false);

    const sourceData = company || initialData;
    const targetCompanyId = companyId || company?.id || sourceData?.id;

    const [baselineData, setBaselineData] = useState<PolicyData>(() => {
        const initial = buildFormValues(sourceData);
        if (typeof window !== "undefined") {
            const savedTier = localStorage.getItem(`smartbench_cancellation_tier_${targetCompanyId}`);
            if (savedTier && !initial.cancellation_tier_id) {
                initial.cancellation_tier_id = savedTier;
            }
        }
        return initial;
    });
    const [formData, setFormData] = useState<PolicyData>(() => {
        const initial = buildFormValues(sourceData);
        if (typeof window !== "undefined") {
            const savedTier = localStorage.getItem(`smartbench_cancellation_tier_${targetCompanyId}`);
            if (savedTier && !initial.cancellation_tier_id) {
                initial.cancellation_tier_id = savedTier;
            }
        }
        return initial;
    });
    const [cancellationTiers, setCancellationTiers] = useState<any[]>([]);

    useEffect(() => {
        fetch("/api/cancellation-tiers")
            .then(res => res.ok ? res.json() : { tiers: [] })
            .then(data => {
                if (data.tiers && Array.isArray(data.tiers)) {
                    setCancellationTiers(data.tiers);
                }
            })
            .catch(err => console.error("Failed to load cancellation tiers:", err));
    }, []);

    const isDirtyRef = useRef(false);
    const hasInitializedRef = useRef(Boolean(sourceData?.id));

    // Synchronize baseline when fresh company data arrives from server (without wiping active user edits)
    useEffect(() => {
        if (!sourceData?.id) return;
        if (!hasInitializedRef.current || !isDirtyRef.current) {
            hasInitializedRef.current = true;
            const updated = buildFormValues(sourceData);
            if (typeof window !== "undefined") {
                const savedTier = localStorage.getItem(`smartbench_cancellation_tier_${targetCompanyId}`);
                if (savedTier && !updated.cancellation_tier_id) {
                    updated.cancellation_tier_id = savedTier;
                }
            }
            setBaselineData(updated);
            setFormData(updated);
        }
    }, [sourceData?.id, sourceData?.updated_at]);

    const handleChange = (field: keyof PolicyData, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };


    const isDirty = useMemo(() => {
        return JSON.stringify(formData) !== JSON.stringify(baselineData);
    }, [formData, baselineData]);

    isDirtyRef.current = isDirty;

    // Dispatch dirty status so the global header Save button enables/disables
    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    // Clean up dirty state on unmount
    useEffect(() => {
        return () => {
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        };
    }, []);

    const handleSave = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!canEdit) {
            toast({
                title: "Permission Denied",
                description: "Only company admins can modify company policies.",
                variant: "destructive",
            });
            return;
        }
        if (formData.long_term_recall_notice_days === "" || Number(formData.long_term_recall_notice_days) < 3) {
            toast({
                title: "Invalid Recall Notice",
                description: "Recall notice cannot be less than 3 days. Minimum allowed is 3 days.",
                variant: "destructive",
            });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
            return;
        }

        setSaving(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }

        try {
            const res = await fetch("/api/company/policies", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...formData,
                    no_show_fee_hours: formData.no_show_fee_hours === "" ? 0 : Number(formData.no_show_fee_hours),
                    long_term_recall_notice_days: Number(formData.long_term_recall_notice_days),
                    companyId: targetCompanyId,
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "Failed to save policies");
            }

            // Immediately reset saving and dirty states so the top-right button stops spinning right away
            setSaving(false);
            setBaselineData(formData);
            if (typeof window !== "undefined") {
                if (formData.cancellation_tier_id) {
                    localStorage.setItem(`smartbench_cancellation_tier_${targetCompanyId}`, formData.cancellation_tier_id);
                }
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
            toast({ title: "Policies Saved ✓", description: "Your company policies have been updated successfully.", variant: "success" });


            // Trigger background parent refresh non-blocking so it never keeps the save button spinning
            if (onSaved) {
                try {
                    void onSaved();
                } catch (refreshErr) {
                    console.error("Background refresh error after policy save:", refreshErr);
                }
            }
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        }
    };

    const handleSaveRef = useRef(handleSave);
    handleSaveRef.current = handleSave;

    // Listen to global header Save button click
    useEffect(() => {
        const handleTrigger = () => {
            handleSaveRef.current();
        };
        window.addEventListener("triggerProfileSave", handleTrigger);
        return () => window.removeEventListener("triggerProfileSave", handleTrigger);
    }, []);

    return (
        <form id="lender-policies-form" onSubmit={handleSave} className="space-y-6">
            {!canEdit && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs text-slate-700 shadow-xs">
                    <div className="flex items-center gap-2">
                        <Lock size={14} className="text-slate-500 shrink-0" />
                        <span className="font-semibold text-slate-900">Read-Only View:</span>
                        <span>Shift policies can only be edited and saved by Company Admins.</span>
                    </div>
                    <span className="px-2 py-0.5 bg-slate-200 text-slate-700 font-semibold rounded text-[10px] uppercase tracking-wider">Admin Only</span>
                </div>
            )}
            <fieldset disabled={!canEdit} className="space-y-6 border-none p-0 m-0 min-w-0">
                {/* Shift Details */}
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                        <CardTitle className="text-base font-bold text-gray-900">Shift Details</CardTitle>
                    </CardHeader>
                    <CardContent className="p-5">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* 1. Minimum Shift Length */}
                            <div className="space-y-2">
                                <div className="flex items-center gap-1.5">
                                    <Label className="text-sm font-semibold text-gray-900">Minimum Shift Length</Label>
                                    <InfoTooltip
                                        side="top"
                                        content="The minimum hours required for each booked shift."
                                    />
                                </div>
                                <Select
                                    value={Math.round(Number(formData.minimum_shift_length_hours || 8)).toString()}
                                    onValueChange={v => handleChange('minimum_shift_length_hours', parseInt(v, 10) || 8)}
                                >
                                    <SelectTrigger className="bg-white h-9 text-sm w-full">
                                        <SelectValue placeholder="8 Hours" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {[2, 3, 4, 5, 6, 7, 8].map(h => (
                                            <SelectItem key={h} value={h.toString()}>{h} Hours</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* 2. Trial Period */}
                            <div className="space-y-2">
                                <div className="flex items-center gap-1.5">
                                    <Label className="text-sm font-semibold text-gray-900">Trial Period</Label>
                                    <InfoTooltip
                                        side="top"
                                        content={
                                            <div className="space-y-1.5">
                                                <p className="font-semibold text-white">Trial Period Policy:</p>
                                                <p className="text-slate-300">Applies only on the first day of the first booking between a Borrower and Worker.</p>
                                                <p className="text-blue-300 font-medium">
                                                    <span className="font-semibold text-blue-200">Platform Fee Waiver:</span> If a Borrowing Company sends a worker back during this trial window, SmartBench will waive the platform fee for the original booking so that the borrowing contractor can get all their money back, less the stripe fee.
                                                </p>
                                            </div>
                                        }
                                    />
                                </div>
                                <Select value={formData.trial_policy || "2_Hours"} onValueChange={v => handleChange('trial_policy', v)}>
                                    <SelectTrigger className="bg-white h-9 text-sm w-full">
                                        <SelectValue placeholder="2 Hours" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="None">No Trial Period</SelectItem>
                                        <SelectItem value="30_Minutes">30 Minutes</SelectItem>
                                        <SelectItem value="1_Hour">1 Hour</SelectItem>
                                        <SelectItem value="1.5_Hours">1.5 Hours</SelectItem>
                                        <SelectItem value="2_Hours">2 Hours</SelectItem>
                                        <SelectItem value="3_Hours">3 Hours</SelectItem>
                                        <SelectItem value="4_Hours">4 Hours</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* 3. No-Show Fee */}
                            <div className="space-y-2">
                                <div className="flex items-center gap-1.5">
                                    <Label className="text-sm font-semibold text-gray-900">No-Show Fee</Label>
                                    <InfoTooltip
                                        side="top"
                                        content={
                                            <div className="space-y-1.5">
                                                <p className="font-semibold text-white">No-Show Fee Policy:</p>
                                                <p className="text-slate-300">Billable hours charged when a worker or supervisor fails to show.</p>
                                            </div>
                                        }
                                    />
                                </div>
                                <Select
                                    value={Math.round(Number(formData.no_show_fee_hours || 4)).toString()}
                                    onValueChange={v => handleChange('no_show_fee_hours', parseInt(v, 10) || 4)}
                                >
                                    <SelectTrigger className="bg-white h-9 text-sm w-full">
                                        <SelectValue placeholder="4 Hours" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="1">1 Hour</SelectItem>
                                        <SelectItem value="2">2 Hours</SelectItem>
                                        <SelectItem value="3">3 Hours</SelectItem>
                                        <SelectItem value="4">4 Hours</SelectItem>
                                        <SelectItem value="5">5 Hour</SelectItem>
                                        <SelectItem value="6">6 Hours</SelectItem>
                                        <SelectItem value="7">7 Hours</SelectItem>
                                        <SelectItem value="8">8 Hours</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Cancellation & Reliability Policy Tier */}
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                        <div className="flex items-center gap-1.5">
                            <CardTitle className="text-base font-bold text-gray-900">Cancellation & Reliability Policy</CardTitle>
                            <InfoTooltip
                                side="top"
                                content="Set the cancellation fee schedule for your listings. Levels range from Flexible (Level 1) to Strict (Level 6), with dynamically derived recall notice windows."
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="p-5 space-y-4">
                        <div className="space-y-2 max-w-xl">
                            <Label className="text-sm font-semibold text-gray-900">Cancellation Policy Tier</Label>
                            <Select
                                value={formData.cancellation_tier_id || ""}
                                onValueChange={v => handleChange('cancellation_tier_id', v)}
                            >
                                <SelectTrigger className="bg-white h-9 text-sm w-full">
                                    <SelectValue placeholder="Select Tier (Level 1 - Level 6)" />
                                </SelectTrigger>
                                <SelectContent>
                                    {cancellationTiers.length === 0 ? (
                                        <SelectItem value="none" disabled>Loading tiers...</SelectItem>
                                    ) : (
                                        cancellationTiers.map(t => (
                                            <SelectItem key={t.id} value={t.id}>
                                                Level {t.level}: {t.name} (Min Notice: {t.min_notice_hours}h)
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Selected Tier Penalty Rate Matrix Preview */}
                        {(() => {
                            const selectedTier = cancellationTiers.find(t => t.id === formData.cancellation_tier_id);
                            if (!selectedTier) return null;
                            return (
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
                                    <div className="flex items-center justify-between font-semibold text-slate-800">
                                        <span>Penalty Rates Schedule</span>
                                        <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-bold">
                                            Recall Window: {selectedTier.min_notice_hours} Hours Notice
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-5 gap-2 text-center pt-1 text-[11px]">
                                        <div className="bg-white p-1.5 rounded border border-slate-200">
                                            <span className="text-slate-500 block">&gt; 72h</span>
                                            <span className="font-bold text-slate-900">{selectedTier.fee_percent_gt_72h}%</span>
                                        </div>
                                        <div className="bg-white p-1.5 rounded border border-slate-200">
                                            <span className="text-slate-500 block">48 – 72h</span>
                                            <span className="font-bold text-slate-900">{selectedTier.fee_percent_48_72h}%</span>
                                        </div>
                                        <div className="bg-white p-1.5 rounded border border-slate-200">
                                            <span className="text-slate-500 block">24 – 48h</span>
                                            <span className="font-bold text-slate-900">{selectedTier.fee_percent_24_48h}%</span>
                                        </div>
                                        <div className="bg-white p-1.5 rounded border border-slate-200">
                                            <span className="text-slate-500 block">12 – 24h</span>
                                            <span className="font-bold text-slate-900">{selectedTier.fee_percent_12_24h}%</span>
                                        </div>
                                        <div className="bg-white p-1.5 rounded border border-slate-200">
                                            <span className="text-slate-500 block">&lt; 12h</span>
                                            <span className="font-bold text-slate-900">{selectedTier.fee_percent_lt_12h}%</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </CardContent>
                </Card>

                {/* Overtime */}
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                        <div className="flex items-center gap-1.5">
                            <CardTitle className="text-base font-bold text-gray-900">Overtime</CardTitle>
                            <InfoTooltip
                                side="top"
                                content="Configure when overtime rates apply for your workers."
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <div className="space-y-2">
                            <Label>Allow Overtime</Label>
                            <Select value={formData.ot_rate_type} onValueChange={v => handleChange('ot_rate_type', v)}>
                                <SelectTrigger className="max-w-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Custom_Rate">Yes</SelectItem>
                                    <SelectItem value="No_OT">No</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {formData.ot_rate_type === "Custom_Rate" && (
                            <>
                                <div className="rounded-lg border border-blue-200 bg-blue-50/80 p-3.5 flex items-start gap-2.5">
                                    <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 shrink-0 mt-0.5">
                                        <Info size={10} strokeWidth={2.5} />
                                    </span>
                                    <p className="text-xs text-blue-900 leading-relaxed font-medium">
                                        You can set the overtime rate for each employee individually in their Hourly Rate tab.
                                    </p>
                                </div>

                                <Separator />

                                <div className="space-y-3">
                                    <Label>Overtime Triggers</Label>
                                    <div className="space-y-2">
                                        <div className="flex items-center space-x-2">
                                            <Checkbox id="ot_daily" checked={formData.ot_rule_daily} onCheckedChange={c => handleChange('ot_rule_daily', c === true)} />
                                            <Label htmlFor="ot_daily" className="cursor-pointer">Daily OT after 8 hours/day</Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <Checkbox id="ot_weekly" checked={formData.ot_rule_weekly} onCheckedChange={c => handleChange('ot_rule_weekly', c === true)} />
                                            <Label htmlFor="ot_weekly" className="cursor-pointer">Weekly OT after 40 hours/week</Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <Checkbox id="ot_weekend" checked={formData.ot_rule_weekend} onCheckedChange={c => handleChange('ot_rule_weekend', c === true)} />
                                            <Label htmlFor="ot_weekend" className="cursor-pointer">Weekend / Holiday rate applies</Label>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>



                {/* Insurance Fallback Policy — Legal.md §5 */}
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                        <CardTitle className="text-base font-bold text-gray-900">Borrowing Company Insurance Verification</CardTitle>
                        <div className="space-y-2 mt-1.5 text-xs leading-relaxed text-text-secondary">
                            <p>
                                Each party is required to approve the other party&apos;s insurance documents before a booking is finalized. By default, this must occur within the SLA approval window of 30 minutes for Same-Day bookings and 1 hour for all other bookings. While this works great for companies that are able to get blanket coverage. Some companies still need to ask their insurance agent for a new insurance document each time they work with a new company, which does take some extra time.
                            </p>
                            <p>
                                Allowing companies this extra time increases your pool of eligible borrowers. Bookings will still require the certificate before the worker can clock in. To keep the platform fair, and limit abuse of this policy, we have also created a penalty that will be applied if the Borrowing Company does not produce the ACORD Certificate prior to the time of the booking.
                            </p>
                        </div>
                    </CardHeader>
                    <CardContent className="p-5">
                        <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1 flex-1">
                                <Label className="text-sm font-semibold text-gray-900">Allow Borrowing Companies without blanket insurance coverage extra time to get their ACORD Certificate after checkout.</Label>
                                <p className="text-xs text-text-secondary mt-1">
                                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">✓ Recommended:</span>{" "}
                                    Allowing extra time increases your pool of eligible Borrowers. Bookings will still require the certificate before the worker can clock in.
                                </p>
                                {formData.allow_fallback_borrower_extra_time === false && (
                                    <p className="text-xs text-amber-700 mt-1">
                                        ⚠ When set to No, your company will only work with Borrowers who have blanket insurance coverage, which may reduce your available search results.
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                                <span className={`text-xs font-semibold ${formData.allow_fallback_borrower_extra_time ? 'text-emerald-700' : 'text-gray-500'}`}>
                                    {formData.allow_fallback_borrower_extra_time ? 'Yes' : 'No'}
                                </span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={formData.allow_fallback_borrower_extra_time}
                                    onClick={() => handleChange('allow_fallback_borrower_extra_time', !formData.allow_fallback_borrower_extra_time)}
                                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer ${formData.allow_fallback_borrower_extra_time ? 'bg-emerald-500' : 'bg-gray-300'
                                        }`}
                                >
                                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${formData.allow_fallback_borrower_extra_time ? 'translate-x-6' : 'translate-x-1'
                                        }`} />
                                </button>
                            </div>
                        </div>

                        {formData.allow_fallback_borrower_extra_time && (
                            <div className="mt-5 pt-4 border-t border-gray-100 space-y-3">
                                <div className="max-w-md space-y-2">
                                    <Label className="text-sm font-semibold text-gray-900">
                                        Penalty for Not Providing ACORD Certificate prior to booking
                                    </Label>
                                    <Select
                                        value={String(formData.acord_fallback_penalty_hours || 4)}
                                        onValueChange={(val) => handleChange('acord_fallback_penalty_hours', Number(val))}
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue placeholder="Select penalty hours" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="1">1 Hour</SelectItem>
                                            <SelectItem value="2">2 Hours</SelectItem>
                                            <SelectItem value="3">3 Hours</SelectItem>
                                            <SelectItem value="4">4 Hours</SelectItem>
                                            <SelectItem value="5">5 Hours</SelectItem>
                                            <SelectItem value="6">6 Hours</SelectItem>
                                            <SelectItem value="7">7 Hours</SelectItem>
                                            <SelectItem value="8">8 Hours</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Bottom Action Bar */}
                <div className="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-xl shadow-xs">
                    <div className="text-xs text-gray-500">
                        {isDirty ? (
                            <span className="text-amber-600 font-semibold flex items-center gap-1.5">
                                <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                                Unsaved changes detected
                            </span>
                        ) : (
                            <span className="text-gray-400">All policy changes saved</span>
                        )}
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            type="submit"
                            disabled={saving || !isDirty}
                            className="inline-flex items-center justify-center px-5 py-2 text-xs font-bold uppercase tracking-wider text-white bg-primary hover:bg-primary/90 rounded-lg shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            {saving ? "Saving Policies..." : "Save Policies"}
                        </button>
                    </div>
                </div>
            </fieldset>
        </form>
    );
}

