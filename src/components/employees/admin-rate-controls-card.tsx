"use client";

import React, { useState, useEffect, useImperativeHandle, forwardRef, useRef } from "react";
import { Shield, Calculator, Info } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { mutate } from "swr";
import { useToast } from "@/components/ui/use-toast";

export interface AdminRateControlsRef {
    save: (suppressToast?: boolean) => Promise<boolean>;
    isDirty: boolean;
}

interface AdminRateControlsCardProps {
    workerId: string;
    initialRole?: string;               // kept for API compat but no longer shown in UI
    initialBasePay?: number | null;
    initialLaborBurden?: number | null;
    initialMarkup?: number | null;
    initialHourlyRate?: number | null;
    initialOvertimeRate?: number | null;
    initialOtBasePay?: number | null;
    initialOtLaborBurden?: number | null;
    initialOtMarkup?: number | null;
    companyOtRateType?: string | null;
    initialLongTermEligible?: boolean;  // kept for API compat but managed on Marketplace Preferences page
    initialMinShiftLength?: string;     // kept for API compat
    onDirtyChange?: (isDirty: boolean) => void;
}

export const AdminRateControlsCard = forwardRef<AdminRateControlsRef, AdminRateControlsCardProps>(function AdminRateControlsCard(
    {
        workerId,
        initialRole = "worker",
        initialBasePay,
        initialLaborBurden,
        initialMarkup,
        initialHourlyRate,
        initialOvertimeRate,
        initialOtBasePay,
        initialOtLaborBurden,
        initialOtMarkup,
        companyOtRateType,
        initialLongTermEligible = false,
        initialMinShiftLength,
        onDirtyChange,
    },
    ref
) {
    const { toast } = useToast();
    const canonicalInitialRole = initialRole.toLowerCase();
    const [selectedRole, setSelectedRole] = useState(canonicalInitialRole);
    const [basePay, setBasePay] = useState(initialBasePay ? String(initialBasePay) : "");
    const [laborBurden, setLaborBurden] = useState(initialLaborBurden ? String(initialLaborBurden) : "");
    const [markup, setMarkup] = useState(initialMarkup ? String(initialMarkup) : "");
    const [lendingRate, setLendingRate] = useState(initialHourlyRate ? String(initialHourlyRate) : "");

    // Overtime Rate Breakdown
    const [otBasePay, setOtBasePay] = useState(initialOtBasePay ? String(initialOtBasePay) : "");
    const [otLaborBurden, setOtLaborBurden] = useState(initialOtLaborBurden ? String(initialOtLaborBurden) : "");
    const [otMarkup, setOtMarkup] = useState(initialOtMarkup ? String(initialOtMarkup) : "");
    const [overtimeRate, setOvertimeRate] = useState(initialOvertimeRate ? String(initialOvertimeRate) : "");

    const [longTermEligible, setLongTermEligible] = useState(initialLongTermEligible);
    const [saving, setSaving] = useState(false);

    const isCustomOvertime =
        companyOtRateType?.toLowerCase() === "custom_rate" ||
        companyOtRateType?.toLowerCase() === "custom rate";

    // Keep state in sync if initial props change
    useEffect(() => {
        setSelectedRole(canonicalInitialRole);
        setBasePay(initialBasePay ? String(initialBasePay) : "");
        setLaborBurden(initialLaborBurden ? String(initialLaborBurden) : "");
        setMarkup(initialMarkup ? String(initialMarkup) : "");
        setLendingRate(initialHourlyRate ? String(initialHourlyRate) : "");

        setOtBasePay(initialOtBasePay ? String(initialOtBasePay) : "");
        setOtLaborBurden(initialOtLaborBurden ? String(initialOtLaborBurden) : "");
        setOtMarkup(initialOtMarkup ? String(initialOtMarkup) : "");
        setOvertimeRate(initialOvertimeRate ? String(initialOvertimeRate) : "");

        setLongTermEligible(initialLongTermEligible);
    }, [
        canonicalInitialRole,
        initialBasePay,
        initialLaborBurden,
        initialMarkup,
        initialHourlyRate,
        initialOvertimeRate,
        initialOtBasePay,
        initialOtLaborBurden,
        initialOtMarkup,
        initialLongTermEligible,
    ]);

    // Keydown preventer for non-numeric keys in currency inputs
    const preventInvalidKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
        // Disallow scientific 'e' / 'E', signs '+', '-', and letters
        if (["e", "E", "+", "-", " "].includes(e.key)) {
            e.preventDefault();
        }
    };

    // Clean currency / numeric string: only allows digits and at most one decimal point with up to 2 decimal places
    const cleanNumber = (val: string): string => {
        // Strip any character that is not a digit or dot
        let sanitized = val.replace(/[^0-9.]/g, "");
        const parts = sanitized.split(".");
        if (parts.length > 2) {
            sanitized = parts[0] + "." + parts.slice(1).join("");
        }
        if (parts.length === 2 && parts[1].length > 2) {
            sanitized = parts[0] + "." + parts[1].slice(0, 2);
        }
        return sanitized;
    };

    // Recalculate standard lending rate automatically when base, burden, or markup change
    const handleBaseChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setBasePay(cleaned);
        const b = parseFloat(cleaned) || 0;
        const l = parseFloat(laborBurden) || 0;
        const m = parseFloat(markup) || 0;
        if (b > 0 || l > 0 || m > 0) setLendingRate((b + l + m).toFixed(2));
    };

    const handleBurdenChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setLaborBurden(cleaned);
        const b = parseFloat(basePay) || 0;
        const l = parseFloat(cleaned) || 0;
        const m = parseFloat(markup) || 0;
        if (b > 0 || l > 0 || m > 0) setLendingRate((b + l + m).toFixed(2));
    };

    const handleMarkupChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setMarkup(cleaned);
        const b = parseFloat(basePay) || 0;
        const l = parseFloat(laborBurden) || 0;
        const m = parseFloat(cleaned) || 0;
        if (b > 0 || l > 0 || m > 0) setLendingRate((b + l + m).toFixed(2));
    };

    // Recalculate overtime lending rate automatically when OT base, burden, or markup change
    const handleOtBaseChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setOtBasePay(cleaned);
        const b = parseFloat(cleaned) || 0;
        const l = parseFloat(otLaborBurden) || 0;
        const m = parseFloat(otMarkup) || 0;
        if (b > 0 || l > 0 || m > 0) setOvertimeRate((b + l + m).toFixed(2));
    };

    const handleOtBurdenChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setOtLaborBurden(cleaned);
        const b = parseFloat(otBasePay) || 0;
        const l = parseFloat(cleaned) || 0;
        const m = parseFloat(otMarkup) || 0;
        if (b > 0 || l > 0 || m > 0) setOvertimeRate((b + l + m).toFixed(2));
    };

    const handleOtMarkupChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setOtMarkup(cleaned);
        const b = parseFloat(otBasePay) || 0;
        const l = parseFloat(otLaborBurden) || 0;
        const m = parseFloat(cleaned) || 0;
        if (b > 0 || l > 0 || m > 0) setOvertimeRate((b + l + m).toFixed(2));
    };

    const standardDirty = Boolean(
        parseFloat(basePay || "0") !== parseFloat(String(initialBasePay || 0)) ||
        parseFloat(laborBurden || "0") !== parseFloat(String(initialLaborBurden || 0)) ||
        parseFloat(markup || "0") !== parseFloat(String(initialMarkup || 0)) ||
        parseFloat(lendingRate || "0") !== parseFloat(String(initialHourlyRate || 0))
    );

    const overtimeDirty = isCustomOvertime && Boolean(
        parseFloat(otBasePay || "0") !== parseFloat(String(initialOtBasePay || 0)) ||
        parseFloat(otLaborBurden || "0") !== parseFloat(String(initialOtLaborBurden || 0)) ||
        parseFloat(otMarkup || "0") !== parseFloat(String(initialOtMarkup || 0)) ||
        parseFloat(overtimeRate || "0") !== parseFloat(String(initialOvertimeRate || 0))
    );

    const isDirty = standardDirty || overtimeDirty;

    const prevDirty = useRef<boolean | null>(null);
    useEffect(() => {
        if (prevDirty.current !== isDirty) {
            prevDirty.current = isDirty;
            onDirtyChange?.(isDirty);
        }
    }, [isDirty, onDirtyChange]);

    const saveSettings = async (suppressToast = false): Promise<boolean> => {
        setSaving(true);
        try {
            const finalRate = parseFloat(lendingRate);
            const finalOtRate = parseFloat(overtimeRate);
            const payload: Record<string, any> = {
                workerId,
                hourly_rate: isNaN(finalRate) ? undefined : finalRate,
                base_pay_rate: basePay ? parseFloat(basePay) : undefined,
                labor_burden_rate: laborBurden ? parseFloat(laborBurden) : undefined,
                markup_rate: markup ? parseFloat(markup) : undefined,
            };

            if (isCustomOvertime) {
                payload.overtime_rate = isNaN(finalOtRate) ? undefined : finalOtRate;
                payload.ot_base_pay_rate = otBasePay ? parseFloat(otBasePay) : undefined;
                payload.ot_labor_burden_rate = otLaborBurden ? parseFloat(otLaborBurden) : undefined;
                payload.ot_markup_rate = otMarkup ? parseFloat(otMarkup) : undefined;
            }

            const res = await fetch("/api/employees/edit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const json = await res.json();
                throw new Error(json.error || "Failed to update financial settings");
            }

            await mutate(`/api/employees/${workerId}`);
            if (!suppressToast) {
                toast({ title: "Success", description: "Financial settings updated successfully", variant: "success" });
            }
            return true;
        } catch (err: any) {
            console.error("Failed to save admin settings:", err);
            if (!suppressToast) {
                toast({ title: "Error", description: err.message || "Failed to update financial settings", variant: "destructive" });
            }
            return false;
        } finally {
            setSaving(false);
        }
    };

    useImperativeHandle(ref, () => ({
        save: saveSettings,
        isDirty,
    }));

    return (
        <Card className="border border-card-border shadow-sm bg-white">
            <CardHeader className="pb-4">
                <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    Employee Lending Rate
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">

                {/* Standard Lending Rate Breakdown */}
                <div className="bg-gray-50/60 rounded-xl p-4 border border-card-border space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-card-border/60">
                        <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                            <Calculator size={14} className="text-primary" />
                            Standard Lending Rate
                        </span>
                        <span className="text-[11px] text-text-tertiary">Base + Burden + Markup</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Employee&apos;s Base Hourly Rate</Label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={basePay}
                                    onKeyDown={preventInvalidKeys}
                                    onChange={(e) => handleBaseChange(e.target.value)}
                                    className="pl-6 h-9 text-sm bg-white"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Labor Burden</Label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={laborBurden}
                                    onKeyDown={preventInvalidKeys}
                                    onChange={(e) => handleBurdenChange(e.target.value)}
                                    className="pl-6 h-9 text-sm bg-white"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Company Markup</Label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={markup}
                                    onKeyDown={preventInvalidKeys}
                                    onChange={(e) => handleMarkupChange(e.target.value)}
                                    className="pl-6 h-9 text-sm bg-white"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Final Standard Lending Rate */}
                    <div className="pt-3 border-t border-card-border/60 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <Label className="text-xs font-bold text-gray-900">Total Lending Rate / Hr</Label>
                            <TooltipProvider delayDuration={100}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 cursor-default shrink-0">
                                            <Info size={10} strokeWidth={2.5} />
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0">
                                        Amount you are paid per hour for your employee.
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                        <div className="relative w-36">
                            <span className="absolute left-3 top-2 text-sm text-primary font-bold">$</span>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0.00"
                                value={lendingRate}
                                onKeyDown={preventInvalidKeys}
                                onChange={(e) => setLendingRate(cleanNumber(e.target.value))}
                                className="pl-7 h-9 text-sm font-bold bg-white text-primary border-primary/40 shadow-xs"
                            />
                        </div>
                    </div>
                </div>

                {/* Overtime Lending Rate Breakdown — shown only if OVERTIME RATE TYPE = CUSTOM RATE */}
                {isCustomOvertime && (
                    <div className="bg-gray-50/60 rounded-xl p-4 border border-card-border space-y-4">
                        <div className="flex items-center justify-between pb-2 border-b border-card-border/60">
                            <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                                <Calculator size={14} className="text-primary" />
                                Overtime Lending Rate
                            </span>
                            <span className="text-[11px] text-text-tertiary">Base + Burden + Markup</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Employee&apos;s Overtime Hourly Rate</Label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                    <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        value={otBasePay}
                                        onKeyDown={preventInvalidKeys}
                                        onChange={(e) => handleOtBaseChange(e.target.value)}
                                        className="pl-6 h-9 text-sm bg-white"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Labor Burden</Label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                    <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        value={otLaborBurden}
                                        onKeyDown={preventInvalidKeys}
                                        onChange={(e) => handleOtBurdenChange(e.target.value)}
                                        className="pl-6 h-9 text-sm bg-white"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Company Markup</Label>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                    <Input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        value={otMarkup}
                                        onKeyDown={preventInvalidKeys}
                                        onChange={(e) => handleOtMarkupChange(e.target.value)}
                                        className="pl-6 h-9 text-sm bg-white"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Final Overtime Lending Rate */}
                        <div className="pt-3 border-t border-card-border/60 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <Label className="text-xs font-bold text-gray-900">Total Lending Rate / Hr</Label>
                                <TooltipProvider delayDuration={100}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 cursor-default shrink-0">
                                                <Info size={10} strokeWidth={2.5} />
                                            </span>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0">
                                            Amount you are paid per hour for your employee during overtime.
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                            <div className="relative w-36">
                                <span className="absolute left-3 top-2 text-sm text-primary font-bold">$</span>
                                <Input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={overtimeRate}
                                    onKeyDown={preventInvalidKeys}
                                    onChange={(e) => setOvertimeRate(cleanNumber(e.target.value))}
                                    className="pl-7 h-9 text-sm font-bold bg-white text-primary border-primary/40 shadow-xs"
                                />
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
});
