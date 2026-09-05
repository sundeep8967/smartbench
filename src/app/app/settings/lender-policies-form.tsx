"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import { AlertTriangle, Save, Loader2, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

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
    no_show_fee_hours: number;
    long_term_recall_notice_days: number | string;
    minimum_shift_length_hours: number;
    // Legal.md §5: Insurance fallback policy toggle
    allow_fallback_borrower_extra_time: boolean;
}

interface LenderPoliciesFormProps {
    initialData?: Partial<PolicyData>;
    companyId?: string;
}

const buildFormValues = (data?: Partial<PolicyData>): PolicyData => ({
    break_policy_type: data?.break_policy_type || 'Paid',
    break_duration_minutes: data?.break_duration_minutes ?? 15,
    break_required_after_hours: data?.break_required_after_hours ?? 4,
    break_policy_details: (data as any)?.break_policy_details || '',
    lunch_policy_type: data?.lunch_policy_type || 'Unpaid',
    lunch_duration_minutes: data?.lunch_duration_minutes ?? 30,
    lunch_required_after_hours: data?.lunch_required_after_hours ?? 6,
    ot_rate_type: data?.ot_rate_type || 'No_OT',
    ot_rule_daily: data?.ot_rule_daily ?? false,
    ot_rule_weekly: data?.ot_rule_weekly ?? false,
    ot_rule_weekend: data?.ot_rule_weekend ?? false,
    trial_policy: data?.trial_policy || '2_Hours',
    no_show_fee_hours: data?.no_show_fee_hours ?? 4.0,
    long_term_recall_notice_days: (data as any)?.long_term_recall_notice_days ?? 3,
    minimum_shift_length_hours: (data as any)?.minimum_shift_length_hours ?? 8,
    allow_fallback_borrower_extra_time: (data as any)?.allow_fallback_borrower_extra_time ?? false,
});

export function LenderPoliciesForm({ initialData, companyId }: LenderPoliciesFormProps) {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    const [selfAttested, setSelfAttested] = useState(false);

    const [baselineData, setBaselineData] = useState<PolicyData>(() => buildFormValues(initialData));
    const [formData, setFormData] = useState<PolicyData>(() => buildFormValues(initialData));

    // Keep baseline synchronized when initialData loads or changes from server fetch
    const initialDataRef = useRef(initialData);
    useEffect(() => {
        if (initialData && initialData !== initialDataRef.current) {
            initialDataRef.current = initialData;
            const updatedBaseline = buildFormValues(initialData);
            setBaselineData(updatedBaseline);
            setFormData(prev => {
                // If the user hasn't edited anything away from previous baseline, update form directly
                const isFormDirty = JSON.stringify(prev) !== JSON.stringify(baselineData);
                return isFormDirty ? prev : updatedBaseline;
            });
        }
    }, [initialData, baselineData]);

    const handleChange = (field: keyof PolicyData, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const isDirty = useMemo(() => {
        return JSON.stringify(formData) !== JSON.stringify(baselineData);
    }, [formData, baselineData]);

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
        if (formData.long_term_recall_notice_days === "" || Number(formData.long_term_recall_notice_days) < 3) {
            toast({
                title: "Invalid Recall Notice",
                description: "Recall notice cannot be less than 3 days. Minimum allowed is 3 days.",
                variant: "destructive",
            });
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
                    long_term_recall_notice_days: Number(formData.long_term_recall_notice_days),
                    companyId,
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "Failed to save policies");
            }
            toast({ title: "Policies Saved ✓", description: "Your company policies have been updated successfully.", variant: "success" });
            setBaselineData(formData);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    // Listen to global header Save button click
    useEffect(() => {
        const handleTrigger = () => {
            handleSave();
        };
        window.addEventListener("triggerProfileSave", handleTrigger);
        return () => window.removeEventListener("triggerProfileSave", handleTrigger);
    });

    return (
        <form id="lender-policies-form" onSubmit={handleSave} className="space-y-6">
            {/* Shift Details */}
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                    <CardTitle className="text-base font-bold text-gray-900">Shift Details</CardTitle>
                </CardHeader>
                <CardContent className="p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                                <Label className="text-sm font-semibold text-gray-900">Minimum Shift Length</Label>
                                <TooltipProvider delayDuration={150}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center text-text-tertiary hover:text-gray-700 transition-colors cursor-help"
                                                aria-label="Minimum shift length information"
                                            >
                                                <Info size={14} className="text-gray-400 hover:text-gray-600" />
                                            </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="max-w-xs text-xs">
                                            The minimum hours required for each booked shift.
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                            <Select
                                value={formData.minimum_shift_length_hours?.toString() || "8"}
                                onValueChange={v => handleChange('minimum_shift_length_hours', parseInt(v) || 8)}
                            >
                                <SelectTrigger className="bg-white h-9 text-sm w-full"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {[2, 3, 4, 5, 6, 7, 8].map(h => (
                                         <SelectItem key={h} value={h.toString()}>{h} Hours</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                                <Label className="text-sm font-semibold text-gray-900">Trial Period</Label>
                                <TooltipProvider delayDuration={150}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center text-text-tertiary hover:text-gray-700 transition-colors cursor-help"
                                                aria-label="Trial period information"
                                            >
                                                <Info size={14} className="text-gray-400 hover:text-gray-600" />
                                            </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="max-w-xs text-xs">
                                            Trial applies only on the first day of the first booking between a Borrower and Worker.
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                            <Select value={formData.trial_policy} onValueChange={v => handleChange('trial_policy', v)}>
                                <SelectTrigger className="bg-white h-9 text-sm w-full"><SelectValue /></SelectTrigger>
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

                        <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                                <Label className="text-sm font-semibold text-gray-900">No-Show Fee (hours)</Label>
                                <TooltipProvider delayDuration={150}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center text-text-tertiary hover:text-gray-700 transition-colors cursor-help"
                                                aria-label="No-show fee information"
                                            >
                                                <Info size={14} className="text-gray-400 hover:text-gray-600" />
                                            </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="max-w-xs text-xs">
                                            Billable hours charged when a worker or supervisor fails to show. Default: 4 hours.
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                            <Input
                                type="number"
                                min={0}
                                max={24}
                                step={0.5}
                                value={formData.no_show_fee_hours}
                                onChange={e => handleChange('no_show_fee_hours', parseFloat(e.target.value) || 0)}
                                className="bg-white h-9 text-sm w-full"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>
            {/* Overtime */}
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                    <CardTitle className="text-base font-bold text-gray-900">Overtime Rules</CardTitle>
                    <CardDescription>Configure when overtime rates apply for your workers.</CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                    <div className="space-y-2">
                        <Label>Overtime Rate Type</Label>
                        <Select value={formData.ot_rate_type} onValueChange={v => handleChange('ot_rate_type', v)}>
                            <SelectTrigger className="max-w-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="No_OT">No Overtime (Flat Rate Always)</SelectItem>
                                <SelectItem value="Custom_Rate">Custom Rate (Set per worker)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Separator />
                    <div className="space-y-3">
                        <Label>Overtime Triggers</Label>
                        <div className="space-y-2">
                            <div className="flex items-center space-x-2">
                                <Checkbox id="ot_daily" checked={formData.ot_rule_daily} onCheckedChange={c => handleChange('ot_rule_daily', c === true)} disabled={formData.ot_rate_type === 'No_OT'} />
                                <Label htmlFor="ot_daily" className={formData.ot_rate_type === 'No_OT' ? 'text-text-tertiary' : ''}>Daily OT after 8 hours/day</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                                <Checkbox id="ot_weekly" checked={formData.ot_rule_weekly} onCheckedChange={c => handleChange('ot_rule_weekly', c === true)} disabled={formData.ot_rate_type === 'No_OT'} />
                                <Label htmlFor="ot_weekly" className={formData.ot_rate_type === 'No_OT' ? 'text-text-tertiary' : ''}>Weekly OT after 40 hours/week</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                                <Checkbox id="ot_weekend" checked={formData.ot_rule_weekend} onCheckedChange={c => handleChange('ot_rule_weekend', c === true)} disabled={formData.ot_rate_type === 'No_OT'} />
                                <Label htmlFor="ot_weekend" className={formData.ot_rate_type === 'No_OT' ? 'text-text-tertiary' : ''}>Weekend / Holiday rate applies</Label>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>



            {/* Insurance Fallback Policy — Legal.md §5 */}
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                    <CardTitle className="text-base font-bold text-gray-900">Insurance Coverage Policy</CardTitle>
                    <CardDescription>Configure how your company handles bookings with counterparties that use per-booking (Fallback Mode) insurance certificates instead of blanket coverage.</CardDescription>
                </CardHeader>
                <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1 flex-1">
                            <Label className="text-sm font-semibold text-gray-900">Allow Borrowing Companies that do not have blanket insurance coverage additional time to get their insurance documents after checkout, but before the start of the Booking.</Label>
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
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer ${
                                    formData.allow_fallback_borrower_extra_time ? 'bg-emerald-500' : 'bg-gray-300'
                                }`}
                            >
                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                    formData.allow_fallback_borrower_extra_time ? 'translate-x-6' : 'translate-x-1'
                                }`} />
                            </button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Labor Law Self-Attestation */}
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                <p className="text-sm font-semibold text-amber-800 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    Labor Law Compliance Self-Attestation
                </p>
                <p className="text-xs text-amber-700">
                    By saving, you certify that these policies comply with all applicable local and federal labor laws. You accept full liability for policy compliance. The platform does not validate policies against state minimums.
                </p>
                <div className="flex items-start gap-3">
                    <Checkbox
                        id="labor-attest"
                        checked={selfAttested}
                        onCheckedChange={v => setSelfAttested(v === true)}
                    />
                    <Label htmlFor="labor-attest" className="text-xs text-amber-700 leading-relaxed cursor-pointer">
                        I certify that my company's break, lunch, and overtime policies comply with all applicable labor laws. I accept full legal liability for these configurations.
                    </Label>
                </div>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={saving || !isDirty}>
                    {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : <><Save className="mr-2 h-4 w-4" /> Save Policies</>}
                </Button>
            </div>
        </form>
    );
}


