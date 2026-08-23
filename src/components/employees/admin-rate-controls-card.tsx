"use client";

import React, { useState, useEffect, useImperativeHandle, forwardRef, useRef } from "react";
import { Shield, Calculator } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { mutate } from "swr";
import { useToast } from "@/components/ui/use-toast";

export interface AdminRateControlsRef {
    save: (suppressToast?: boolean) => Promise<boolean>;
    isDirty: boolean;
}

interface AdminRateControlsCardProps {
    workerId: string;
    initialRole?: string;
    initialBasePay?: number | null;
    initialLaborBurden?: number | null;
    initialMarkup?: number | null;
    initialHourlyRate?: number | null;
    initialLongTermEligible?: boolean;
    initialMinShiftLength?: string;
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
    const [longTermEligible, setLongTermEligible] = useState(initialLongTermEligible);
    const [minShiftLength, setMinShiftLength] = useState(initialMinShiftLength || "8");
    const [saving, setSaving] = useState(false);

    // Keep state in sync if initial props change
    useEffect(() => {
        setSelectedRole(canonicalInitialRole);
        setBasePay(initialBasePay ? String(initialBasePay) : "");
        setLaborBurden(initialLaborBurden ? String(initialLaborBurden) : "");
        setMarkup(initialMarkup ? String(initialMarkup) : "");
        setLendingRate(initialHourlyRate ? String(initialHourlyRate) : "");
        setLongTermEligible(initialLongTermEligible);
        setMinShiftLength(initialMinShiftLength || "8");
    }, [canonicalInitialRole, initialBasePay, initialLaborBurden, initialMarkup, initialHourlyRate, initialLongTermEligible, initialMinShiftLength]);

    // Recalculate lending rate automatically when base, burden, or markup change
    const handleBaseChange = (val: string) => {
        setBasePay(val);
        const b = parseFloat(val) || 0;
        const l = parseFloat(laborBurden) || 0;
        const m = parseFloat(markup) || 0;
        if (b > 0 || l > 0 || m > 0) setLendingRate((b + l + m).toFixed(2));
    };

    const handleBurdenChange = (val: string) => {
        setLaborBurden(val);
        const b = parseFloat(basePay) || 0;
        const l = parseFloat(val) || 0;
        const m = parseFloat(markup) || 0;
        if (b > 0 || l > 0 || m > 0) setLendingRate((b + l + m).toFixed(2));
    };

    const handleMarkupChange = (val: string) => {
        setMarkup(val);
        const b = parseFloat(basePay) || 0;
        const l = parseFloat(laborBurden) || 0;
        const m = parseFloat(val) || 0;
        if (b > 0 || l > 0 || m > 0) setLendingRate((b + l + m).toFixed(2));
    };

    const isDirty = Boolean(
        selectedRole.toLowerCase() !== canonicalInitialRole ||
        (parseFloat(basePay || "0") !== parseFloat(String(initialBasePay || 0))) ||
        (parseFloat(laborBurden || "0") !== parseFloat(String(initialLaborBurden || 0))) ||
        (parseFloat(markup || "0") !== parseFloat(String(initialMarkup || 0))) ||
        (parseFloat(lendingRate || "0") !== parseFloat(String(initialHourlyRate || 0))) ||
        longTermEligible !== initialLongTermEligible ||
        (parseFloat(minShiftLength || "8") !== parseFloat(initialMinShiftLength || "8"))
    );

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
            const res = await fetch("/api/employees/edit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    workerId,
                    role: selectedRole,
                    hourly_rate: isNaN(finalRate) ? undefined : finalRate,
                    base_pay_rate: basePay ? parseFloat(basePay) : undefined,
                    labor_burden_rate: laborBurden ? parseFloat(laborBurden) : undefined,
                    markup_rate: markup ? parseFloat(markup) : undefined,
                    long_term_eligible: longTermEligible,
                    minimum_shift_length_hours: parseInt(minShiftLength),
                }),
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
        <Card className="border border-card-border shadow-sm bg-white border-l-4 border-l-primary">
            <CardHeader className="pb-4">
                <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    Company Admin &amp; Lending Rate Controls
                </CardTitle>
                <CardDescription className="text-xs text-text-secondary mt-1">
                    Configure portal access roles and the calculated marketplace lending rate for this employee.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="employee-role" className="text-xs font-semibold text-gray-700">
                            Company Dashboard Role
                        </Label>
                        <Select value={selectedRole} onValueChange={setSelectedRole}>
                            <SelectTrigger id="employee-role" className="h-9 text-sm bg-white cursor-pointer">
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="worker">Field Worker — Personal dashboard</SelectItem>
                                <SelectItem value="supervisor">Field Supervisor — Shift check-ins</SelectItem>
                                <SelectItem value="manager">Office Manager — Manage employees</SelectItem>
                                <SelectItem value="admin">Admin — Full company administration</SelectItem>
                                <SelectItem value="member">Member — Read-only viewer</SelectItem>
                            </SelectContent>
                        </Select>
                        <p className="text-[11px] text-text-tertiary">Defines dashboard permissions.</p>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="shift_length" className="text-xs font-semibold text-gray-700">
                            Minimum Shift Length (Hours)
                        </Label>
                        <Select value={minShiftLength} onValueChange={setMinShiftLength}>
                            <SelectTrigger id="shift_length" className="h-9 text-sm bg-white cursor-pointer">
                                <SelectValue placeholder="Select hours" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="2">2 Hours</SelectItem>
                                <SelectItem value="3">3 Hours</SelectItem>
                                <SelectItem value="4">4 Hours</SelectItem>
                                <SelectItem value="5">5 Hours</SelectItem>
                                <SelectItem value="6">6 Hours</SelectItem>
                                <SelectItem value="7">7 Hours</SelectItem>
                                <SelectItem value="8">8 Hours</SelectItem>
                            </SelectContent>
                        </Select>
                        <p className="text-[11px] text-text-tertiary">Minimum daily shift required.</p>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="long-term-booking" className="text-xs font-semibold text-gray-700">
                            Long-Term Booking
                        </Label>
                        <div className="h-9 px-3 bg-white rounded-md border border-input flex items-center justify-between">
                            <span className="text-xs font-medium text-gray-700">Eligible for weekly</span>
                            <Switch id="long-term-booking" checked={longTermEligible} onCheckedChange={setLongTermEligible} />
                        </div>
                        <p className="text-[11px] text-text-tertiary">Allow weekly/monthly basis.</p>
                    </div>
                </div>

                {/* Lending Rate Breakdown */}
                <div className="bg-gray-50/60 rounded-xl p-4 border border-card-border space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-card-border/60">
                        <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                            <Calculator size={14} className="text-primary" />
                            Marketplace Lending Rate Breakdown
                        </span>
                        <span className="text-[11px] text-text-tertiary">Base + Burden + Markup</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Base Pay Rate</Label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="25.00"
                                    value={basePay}
                                    onChange={(e) => handleBaseChange(e.target.value)}
                                    className="pl-6 h-9 text-sm bg-white"
                                />
                            </div>
                            <span className="text-[11px] text-text-tertiary">Worker hourly wage</span>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Labor Burden</Label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="5.00"
                                    value={laborBurden}
                                    onChange={(e) => handleBurdenChange(e.target.value)}
                                    className="pl-6 h-9 text-sm bg-white"
                                />
                            </div>
                            <span className="text-[11px] text-text-tertiary">Taxes &amp; insurance</span>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Company Markup</Label>
                            <div className="relative">
                                <span className="absolute left-2.5 top-2.5 text-xs text-text-tertiary font-bold">$</span>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="10.00"
                                    value={markup}
                                    onChange={(e) => handleMarkupChange(e.target.value)}
                                    className="pl-6 h-9 text-sm bg-white"
                                />
                            </div>
                            <span className="text-[11px] text-text-tertiary">Company margin</span>
                        </div>
                    </div>

                    {/* Final Lending Rate */}
                    <div className="pt-3 border-t border-card-border/60 flex items-center justify-between">
                        <div>
                            <Label className="text-xs font-bold text-gray-900">Total Lending Rate / Hr</Label>
                            <p className="text-[11px] text-text-tertiary">Amount billed to marketplace borrowers</p>
                        </div>
                        <div className="relative w-36">
                            <span className="absolute left-3 top-2 text-sm text-primary font-bold">$</span>
                            <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="40.00"
                                value={lendingRate}
                                onChange={(e) => setLendingRate(e.target.value)}
                                className="pl-7 h-9 text-sm font-bold bg-white text-primary border-primary/40 shadow-xs"
                            />
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
});
