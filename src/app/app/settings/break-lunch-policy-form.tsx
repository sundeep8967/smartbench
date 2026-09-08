"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Coffee,
    Utensils,
    Plus,
    Trash2,
    Edit2,
    Clock,
    CheckCircle2,
    AlertCircle,
    Info,
    Sparkles,
    Sliders,
    ChevronDown,
    ChevronUp,
    ShieldAlert,
    Lock
} from "lucide-react";
import { useAuth } from "@/lib/contexts/AuthContext";

export interface BreakRule {
    id: string;
    name: string;
    break_type: "REST" | "MEAL" | "CUSTOM";
    duration_minutes: number;
    is_paid: boolean;
    trigger_type: "AFTER_HOURS" | "BEFORE_HOUR" | "MIDPOINT" | "FIXED_TIME";
    trigger_value_hours?: number;
    is_mandatory: boolean;
    is_duty_free: boolean;
    is_waivable: boolean;
    waiver_max_shift_hours?: number;
    if_missed_action?: "PAY_REGULAR_TIME" | "REQUIRE_RESCHEDULE" | "PREMIUM_PENALTY_PAY";
}

interface BreakLunchPolicyFormProps {
    companyId?: string;
    initialData?: any;
}

const TEMPLATES: Record<string, { name: string; description: string; time_tracking_method: string; rules: BreakRule[]; borrower_notes: string }> = {
    federal: {
        name: "Standard Federal / Basic",
        description: "1x 30-min unpaid meal, 2x 15-min paid rest breaks.",
        time_tracking_method: "MANUAL_CLOCK_OUT",
        rules: [
            {
                id: "rule-1",
                name: "1st Rest Break",
                break_type: "REST",
                duration_minutes: 15,
                is_paid: true,
                trigger_type: "AFTER_HOURS",
                trigger_value_hours: 2,
                is_mandatory: true,
                is_duty_free: true,
                is_waivable: false,
            },
            {
                id: "rule-2",
                name: "Meal Break (Lunch)",
                break_type: "MEAL",
                duration_minutes: 30,
                is_paid: false,
                trigger_type: "BEFORE_HOUR",
                trigger_value_hours: 5,
                is_mandatory: true,
                is_duty_free: true,
                is_waivable: true,
                waiver_max_shift_hours: 6,
                if_missed_action: "PAY_REGULAR_TIME",
            },
            {
                id: "rule-3",
                name: "2nd Rest Break",
                break_type: "REST",
                duration_minutes: 15,
                is_paid: true,
                trigger_type: "AFTER_HOURS",
                trigger_value_hours: 6,
                is_mandatory: true,
                is_duty_free: true,
                is_waivable: false,
            }
        ],
        borrower_notes: "Ensure workers take their scheduled 30-minute meal break prior to the 5th hour of work. Paid 15-minute rest breaks must be provided."
    },
    california: {
        name: "California Strict Compliance",
        description: "Strict CA timing, duty-free meal before hr 5, waiver under 6h, premium pay penalty.",
        time_tracking_method: "MANUAL_CLOCK_OUT",
        rules: [
            {
                id: "rule-ca-1",
                name: "1st Rest Break",
                break_type: "REST",
                duration_minutes: 10,
                is_paid: true,
                trigger_type: "AFTER_HOURS",
                trigger_value_hours: 2,
                is_mandatory: true,
                is_duty_free: true,
                is_waivable: false,
            },
            {
                id: "rule-ca-2",
                name: "Mandatory Meal Break",
                break_type: "MEAL",
                duration_minutes: 30,
                is_paid: false,
                trigger_type: "BEFORE_HOUR",
                trigger_value_hours: 5,
                is_mandatory: true,
                is_duty_free: true,
                is_waivable: true,
                waiver_max_shift_hours: 6,
                if_missed_action: "PREMIUM_PENALTY_PAY",
            },
            {
                id: "rule-ca-3",
                name: "2nd Rest Break",
                break_type: "REST",
                duration_minutes: 10,
                is_paid: true,
                trigger_type: "AFTER_HOURS",
                trigger_value_hours: 6,
                is_mandatory: true,
                is_duty_free: true,
                is_waivable: false,
            }
        ],
        borrower_notes: "Strict California compliance: Meal break must be completely duty-free and provided before the 5th hour. Any non-compliant meal break will incur a 1-hour premium pay penalty."
    }
};

export function BreakLunchPolicyForm({ companyId, initialData }: BreakLunchPolicyFormProps) {
    const { toast } = useToast();
    const { isAdmin, isSuperAdmin } = useAuth();
    const canEdit = isAdmin || isSuperAdmin;
    const [isSaving, setIsSaving] = useState(false);

    // High Level Policy State
    const [policyName, setPolicyName] = useState(initialData?.break_policy_name || "Standard Company Policy");
    const [timeTrackingMethod, setTimeTrackingMethod] = useState<string>(
        initialData?.time_tracking_method || "MANUAL_CLOCK_OUT"
    );
    const [borrowerNotes, setBorrowerNotes] = useState<string>(
        initialData?.break_policy_details ||
        "Workers receive scheduled paid rest breaks and an unpaid meal break. Ensure workers notify shift supervisor before leaving the floor."
    );

    // Rules State
    const [rules, setRules] = useState<BreakRule[]>(() => {
        // Hydrate from initialData if available, otherwise default to Federal template
        if (initialData?.break_rules && Array.isArray(initialData.break_rules) && initialData.break_rules.length > 0) {
            return initialData.break_rules;
        }
        return TEMPLATES.federal.rules;
    });

    // Rule Modal State
    const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
    const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
    const [ruleForm, setRuleForm] = useState<BreakRule>({
        id: "",
        name: "Rest Break",
        break_type: "REST",
        duration_minutes: 15,
        is_paid: true,
        trigger_type: "AFTER_HOURS",
        trigger_value_hours: 2,
        is_mandatory: true,
        is_duty_free: true,
        is_waivable: false,
        waiver_max_shift_hours: 6,
        if_missed_action: "PAY_REGULAR_TIME"
    });
    const [showAdvancedCompliance, setShowAdvancedCompliance] = useState(false);

    // Template Modal State
    const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);

    // Simulator State
    const [simulatedShiftHours, setSimulatedShiftHours] = useState<number>(8.0);

    const applyTemplate = (key: string) => {
        const template = TEMPLATES[key];
        if (!template) return;
        setPolicyName(template.name);
        setTimeTrackingMethod(template.time_tracking_method);
        setRules([...template.rules]);
        setBorrowerNotes(template.borrower_notes);
        setIsTemplateModalOpen(false);
        toast({ title: "Template Applied", description: `Loaded rules for ${template.name}` });
    };

    const handleOpenAddRule = () => {
        if (!canEdit) return;
        setEditingRuleId(null);
        setRuleForm({
            id: `rule-${Date.now()}`,
            name: "Rest Break",
            break_type: "REST",
            duration_minutes: 15,
            is_paid: true,
            trigger_type: "AFTER_HOURS",
            trigger_value_hours: 2,
            is_mandatory: true,
            is_duty_free: true,
            is_waivable: false,
            waiver_max_shift_hours: 6,
            if_missed_action: "PAY_REGULAR_TIME"
        });
        setShowAdvancedCompliance(false);
        setIsRuleModalOpen(true);
    };

    const handleOpenEditRule = (rule: BreakRule) => {
        if (!canEdit) return;
        setEditingRuleId(rule.id);
        setRuleForm({ ...rule });
        setShowAdvancedCompliance(rule.is_waivable || rule.if_missed_action === "PREMIUM_PENALTY_PAY");
        setIsRuleModalOpen(true);
    };

    const handleSaveRule = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit) return;
        if (editingRuleId) {
            setRules(rules.map(r => r.id === editingRuleId ? ruleForm : r));
        } else {
            setRules([...rules, ruleForm]);
        }
        setIsRuleModalOpen(false);
        toast({ title: "Rule Updated", description: `Saved configuration for ${ruleForm.name}.` });
    };

    const handleDeleteRule = (id: string) => {
        if (!canEdit) return;
        setRules(rules.filter(r => r.id !== id));
        toast({ title: "Rule Removed", description: "Break rule has been deleted." });
    };

    const handleSavePolicy = async () => {
        if (!companyId || !canEdit) return;
        setIsSaving(true);

        try {
            // Find main meal and rest breaks for legacy sync
            const mealRule = rules.find(r => r.break_type === "MEAL");
            const restRule = rules.find(r => r.break_type === "REST");

            const payload = {
                break_policy_name: policyName,
                time_tracking_method: timeTrackingMethod,
                break_rules: rules,
                break_policy_type: restRule ? (restRule.is_paid ? "Paid" : "Unpaid") : "None",
                break_duration_minutes: restRule ? restRule.duration_minutes : 15,
                break_required_after_hours: restRule?.trigger_value_hours || 4,
                break_policy_details: borrowerNotes,
                lunch_policy_type: mealRule ? (mealRule.is_paid ? "Paid" : "Unpaid") : "None",
                lunch_duration_minutes: mealRule ? mealRule.duration_minutes : 30,
                lunch_required_after_hours: mealRule?.trigger_value_hours || 5,
            };

            const res = await fetch("/api/company/policies", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.error || "Failed to save policy");
            }

            toast({ title: "Policies Saved ✓", description: "Breaks & Lunch policy settings have been updated.", variant: "success" });
        } catch (err: any) {
            console.error("Error saving breaks policy:", err);
            toast({ title: "Save Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    // Calculate auto-summary
    const mealBreaks = rules.filter(r => r.break_type === "MEAL");
    const restBreaks = rules.filter(r => r.break_type === "REST");

    return (
        <div className="space-y-6">
            {!canEdit && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs text-slate-700 shadow-xs">
                    <div className="flex items-center gap-2">
                        <Lock size={14} className="text-slate-500 shrink-0" />
                        <span className="font-semibold text-slate-900">Read-Only View:</span>
                        <span>Breaks &amp; Lunch policies can only be edited and saved by Company Admins.</span>
                    </div>
                    <span className="px-2 py-0.5 bg-slate-200 text-slate-700 font-semibold rounded text-[10px] uppercase tracking-wider">Admin Only</span>
                </div>
            )}
            <fieldset disabled={!canEdit} className="space-y-6 border-none p-0 m-0 min-w-0">
            {/* ─── Top Header Card with Templates & Action ─── */}
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                                <Coffee className="h-5 w-5 text-primary" />
                                Breaks &amp; Lunch Policy
                            </CardTitle>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setIsTemplateModalOpen(true)}
                                disabled={!canEdit}
                                className="bg-white hover:bg-gray-50 text-gray-800 border-gray-200 text-xs font-semibold h-9 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Sparkles size={14} className="mr-1.5 text-primary" /> Load Template
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleSavePolicy}
                                disabled={isSaving || !companyId || !canEdit}
                                className="h-9 text-xs font-semibold px-4 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isSaving ? "Saving..." : "Save Policy"}
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-6">
                    <div className="max-w-md space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Policy Name</Label>
                        <Input
                            value={policyName}
                            onChange={e => setPolicyName(e.target.value)}
                            placeholder="e.g. Standard Company Policy"
                            className="h-9 text-sm bg-white"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* ─── Main 2-Column: Rule Builder (Left) & Live Simulator/Summary (Right) ─── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* ─── Left Column (7 cols): Break Rules List ─── */}
                <div className="lg:col-span-7 space-y-6">
                    <Card className="shadow-sm border-card-border">
                        <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3 flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                                    <Sliders size={16} className="text-primary" />
                                    Scheduled Break Rules
                                </CardTitle>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleOpenAddRule}
                                className="h-8 text-xs font-semibold bg-white hover:bg-gray-50 border-gray-300 cursor-pointer"
                            >
                                <Plus size={13} className="mr-1" /> Add Break
                            </Button>
                        </CardHeader>
                        <CardContent className="p-5 space-y-3">
                            {rules.length === 0 ? (
                                <div className="text-center py-8 bg-gray-50/60 rounded-xl border border-dashed border-gray-200">
                                    <Coffee className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                                    <p className="text-xs font-semibold text-gray-700">No Break Rules Configured</p>
                                    <p className="text-[11px] text-gray-500 mt-0.5 max-w-xs mx-auto">Click &quot;Add Break&quot; or load a standard template to configure your rules.</p>
                                </div>
                            ) : (
                                rules.map((rule, idx) => (
                                    <div
                                        key={rule.id || idx}
                                        className="rounded-xl border border-card-border bg-white p-4 flex items-center justify-between hover:border-primary/40 transition-colors shadow-2xs"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                                rule.break_type === "MEAL" ? "bg-indigo-50 text-indigo-600" : "bg-emerald-50 text-emerald-600"
                                            }`}>
                                                {rule.break_type === "MEAL" ? <Utensils size={17} /> : <Coffee size={17} />}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-sm font-bold text-gray-900">{rule.name}</span>
                                                    <Badge className={rule.is_paid ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-2 py-0" : "bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] px-2 py-0"}>
                                                        {rule.duration_minutes}m {rule.is_paid ? "Paid" : "Unpaid"}
                                                    </Badge>
                                                    {rule.is_mandatory && (
                                                        <Badge variant="outline" className="text-[10px] text-gray-600 px-1.5 py-0">
                                                            Mandatory
                                                        </Badge>
                                                    )}
                                                    {rule.if_missed_action === "PREMIUM_PENALTY_PAY" && (
                                                        <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-[10px] px-1.5 py-0 flex items-center gap-1">
                                                            <ShieldAlert size={10} /> Premium Pay
                                                        </Badge>
                                                    )}
                                                </div>
                                                <p className="text-xs text-text-secondary mt-1">
                                                    Timing: <span className="font-medium text-gray-800">
                                                        {rule.trigger_type === "AFTER_HOURS" && `After ${rule.trigger_value_hours} hours worked`}
                                                        {rule.trigger_type === "BEFORE_HOUR" && `Before Hour ${rule.trigger_value_hours} of shift`}
                                                        {rule.trigger_type === "MIDPOINT" && "At Shift Midpoint"}
                                                        {rule.trigger_type === "FIXED_TIME" && "At Fixed Scheduled Time"}
                                                    </span>
                                                    {rule.is_waivable && (
                                                        <span className="text-amber-700 ml-2 font-medium">
                                                            • Waivable on shifts ≤ {rule.waiver_max_shift_hours}h
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0 ml-3">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleOpenEditRule(rule)}
                                                className="h-8 w-8 p-0 text-gray-500 hover:text-gray-900 cursor-pointer"
                                            >
                                                <Edit2 size={14} />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleDeleteRule(rule.id)}
                                                className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                            >
                                                <Trash2 size={14} />
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>

                    {/* Instructions for Borrowing Company */}
                    <Card className="shadow-sm border-card-border">
                        <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                            <CardTitle className="text-sm font-bold text-gray-900">Instructions for Borrowing Company</CardTitle>
                            <CardDescription className="text-xs">
                                Notes visible to the borrowing contractor on marketplace job postings and dispatch sheets.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="p-5">
                            <textarea
                                rows={3}
                                value={borrowerNotes}
                                onChange={e => setBorrowerNotes(e.target.value)}
                                placeholder="e.g. Workers must take meal breaks in the break room. Supervisor sign-off required for missed lunches."
                                className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-xs resize-none"
                            />
                            <p className="text-[10px] text-text-tertiary mt-1">This text is shown publicly on marketplace worker listings.</p>
                        </CardContent>
                    </Card>
                </div>

                {/* ─── Right Column (5 cols): Live Timeline Simulator & Auto-Summary ─── */}
                <div className="lg:col-span-5 space-y-6">
                    {/* Shift Simulator & Graphical Timeline */}
                    <Card className="shadow-sm border-card-border bg-linear-to-b from-blue-50/30 to-white">
                        <CardHeader className="border-b border-card-border bg-gray-50/50 pb-3">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                                    <Clock size={15} className="text-primary" />
                                    Shift Simulator &amp; Preview
                                </CardTitle>
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs text-text-secondary font-medium">Shift:</span>
                                    <Select
                                        value={simulatedShiftHours.toString()}
                                        onValueChange={v => setSimulatedShiftHours(parseFloat(v))}
                                    >
                                        <SelectTrigger className="h-7 text-xs bg-white w-28"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="2">2.0 Hours</SelectItem>
                                            <SelectItem value="3">3.0 Hours</SelectItem>
                                            <SelectItem value="4">4.0 Hours</SelectItem>
                                            <SelectItem value="5">5.0 Hours</SelectItem>
                                            <SelectItem value="6">6.0 Hours</SelectItem>
                                            <SelectItem value="7">7.0 Hours</SelectItem>
                                            <SelectItem value="8">8.0 Hours</SelectItem>
                                            <SelectItem value="9">9.0 Hours</SelectItem>
                                            <SelectItem value="10">10.0 Hours</SelectItem>
                                            <SelectItem value="11">11.0 Hours</SelectItem>
                                            <SelectItem value="12">12.0 Hours</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 space-y-4">
                            {/* Graphic Visual Bar Timeline */}
                            <div className="space-y-2">
                                <div className="flex justify-between text-[11px] text-gray-500 font-semibold">
                                    <span>0h (Start)</span>
                                    <span>{simulatedShiftHours / 2}h (Midpoint)</span>
                                    <span>{simulatedShiftHours}h (End)</span>
                                </div>

                                <div className="relative h-9 bg-gray-100 rounded-lg overflow-hidden border border-gray-200 flex items-center p-1">
                                    {/* Work baseline bar */}
                                    <div className="absolute inset-0 bg-gray-200/50" />

                                    {/* Markers for configured rules */}
                                    {(() => {
                                        // Applicable rules for this shift duration:
                                        // - Rest breaks: 2 rest breaks for a typical work shift
                                        // - Meal break: If meal is waivable and shift is <= waiver_max_shift_hours (e.g. 5h or 6h), meal is waived
                                        const applicableRules = rules.filter(rule => {
                                            if (rule.break_type === "MEAL") {
                                                // If waivable and shift is <= waiver limit (default 6h), meal is waived
                                                if (rule.is_waivable) {
                                                    const maxWaiver = rule.waiver_max_shift_hours ?? 6;
                                                    if (simulatedShiftHours <= maxWaiver) {
                                                        return false;
                                                    }
                                                }
                                                const requiredShift = rule.trigger_value_hours || 5;
                                                return simulatedShiftHours >= requiredShift;
                                            }
                                            return true;
                                        });

                                        const mealIdx = applicableRules.findIndex(r => r.break_type === "MEAL");
                                        const hasMeal = mealIdx !== -1;

                                        return applicableRules.map((rule, idx) => {
                                            let offsetPercent = 50;

                                            if (applicableRules.length === 2) {
                                                // When Two Bubbles Exist:
                                                // 1st bubble between "0h" and "Midpoint" (25%)
                                                // 2nd bubble between "Midpoint" and "End" (75%)
                                                offsetPercent = idx === 0 ? 25 : 75;
                                            } else if (applicableRules.length === 3 && hasMeal) {
                                                // When Three bubbles exist:
                                                // Meal in the middle (50%)
                                                // Each rest break shown equally in the middle on either side (25% and 75%)
                                                if (idx === mealIdx) {
                                                    offsetPercent = 50;
                                                } else {
                                                    const nonMealIndices = applicableRules
                                                        .map((r, i) => (i !== mealIdx ? i : -1))
                                                        .filter(i => i !== -1);
                                                    const rank = nonMealIndices.indexOf(idx);
                                                    offsetPercent = rank === 0 ? 25 : 75;
                                                }
                                            } else {
                                                // Original trigger positioning logic
                                                if (rule.trigger_type === "AFTER_HOURS" && rule.trigger_value_hours) {
                                                    offsetPercent = Math.min(90, Math.max(5, (rule.trigger_value_hours / simulatedShiftHours) * 100));
                                                } else if (rule.trigger_type === "BEFORE_HOUR" && rule.trigger_value_hours) {
                                                    offsetPercent = Math.min(90, Math.max(5, ((rule.trigger_value_hours - 0.5) / simulatedShiftHours) * 100));
                                                } else if (rule.trigger_type === "MIDPOINT") {
                                                    offsetPercent = 50;
                                                } else {
                                                    offsetPercent = Math.round(((idx + 1) / (applicableRules.length + 1)) * 100);
                                                }
                                            }

                                            return (
                                                <div
                                                    key={rule.id || idx}
                                                    style={{ left: `${offsetPercent}%` }}
                                                    className={`absolute -translate-x-1/2 px-2 py-0.5 rounded text-[10px] font-bold shadow-xs flex items-center gap-1 z-10 ${
                                                        rule.break_type === "MEAL"
                                                            ? "bg-indigo-600 text-white"
                                                            : "bg-emerald-600 text-white"
                                                    }`}
                                                >
                                                    {rule.break_type === "MEAL" ? <Utensils size={10} /> : <Coffee size={10} />}
                                                    <span>{rule.duration_minutes}m</span>
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>

                                <div className="flex items-center justify-center gap-4 text-[11px] text-gray-600 pt-1">
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 inline-block" /> Paid Rest
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 inline-block" /> Unpaid Meal
                                    </span>
                                </div>
                            </div>

                            {/* Auto-Generated Summary for Workers */}
                            <div className="bg-white p-4 rounded-xl border border-gray-200 space-y-2 text-xs">
                                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                                    <Info size={13} className="text-primary" />
                                    Policy Auto-Summary (For Workers)
                                </p>
                                <ul className="space-y-1 text-gray-600 text-[11px] list-disc list-inside">
                                    <li>
                                        {mealBreaks.length > 0
                                            ? `${mealBreaks.length} unpaid meal period (${mealBreaks[0].duration_minutes} min)`
                                            : "No meal periods scheduled"}
                                    </li>
                                    <li>
                                        {restBreaks.length > 0
                                            ? `${restBreaks.length} paid rest break(s) (${restBreaks[0].duration_minutes} min each)`
                                            : "No paid rest breaks scheduled"}
                                    </li>
                                    {mealBreaks.some(m => m.trigger_type === "BEFORE_HOUR") && (
                                        <li>Meal break required before 5th hour of work.</li>
                                    )}
                                    {mealBreaks.some(m => m.is_waivable) && (
                                        <li>Meal break waivable by mutual consent on shifts ≤ 6.0 hours.</li>
                                    )}
                                    <li>
                                        Break &amp; Meal Tracking: Mandatory clock in/out on mobile application.
                                    </li>
                                </ul>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
            </fieldset>

            {/* ─── Add / Edit Break Rule Modal Dialog ─── */}
            <Dialog open={isRuleModalOpen} onOpenChange={setIsRuleModalOpen}>
                <DialogContent className="sm:max-w-md bg-white p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900">
                            {editingRuleId ? "Edit Break Rule" : "Add Break Rule"}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Define the break type, timing trigger, duration, and compliance requirements.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSaveRule} className="space-y-4 pt-2">
                        {/* Rule Name */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Break Label / Name</Label>
                            <Input
                                value={ruleForm.name}
                                onChange={e => setRuleForm({ ...ruleForm, name: e.target.value })}
                                placeholder="e.g. 1st Rest Break, Lunch"
                                className="h-9 text-sm bg-white"
                                required
                            />
                        </div>

                        {/* Break Type, Duration & Paid Status */}
                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Type</Label>
                                <Select
                                    value={ruleForm.break_type}
                                    onValueChange={(v: "REST" | "MEAL" | "CUSTOM") => {
                                        setRuleForm({
                                            ...ruleForm,
                                            break_type: v,
                                            is_paid: v === "REST" ? true : false,
                                            duration_minutes: v === "MEAL" ? 30 : 15
                                        });
                                    }}
                                >
                                    <SelectTrigger className="h-9 text-xs bg-white"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="REST">Rest Break</SelectItem>
                                        <SelectItem value="MEAL">Meal / Lunch</SelectItem>
                                        <SelectItem value="CUSTOM">Custom</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Duration</Label>
                                <Select
                                    value={ruleForm.duration_minutes.toString()}
                                    onValueChange={v => setRuleForm({ ...ruleForm, duration_minutes: parseInt(v) || 15 })}
                                >
                                    <SelectTrigger className="h-9 text-xs bg-white"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="10">10 mins</SelectItem>
                                        <SelectItem value="15">15 mins</SelectItem>
                                        <SelectItem value="20">20 mins</SelectItem>
                                        <SelectItem value="30">30 mins</SelectItem>
                                        <SelectItem value="45">45 mins</SelectItem>
                                        <SelectItem value="60">60 mins</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Compensation</Label>
                                <Select
                                    value={ruleForm.is_paid ? "paid" : "unpaid"}
                                    onValueChange={v => setRuleForm({ ...ruleForm, is_paid: v === "paid" })}
                                >
                                    <SelectTrigger className="h-9 text-xs bg-white"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="paid">Paid</SelectItem>
                                        <SelectItem value="unpaid">Unpaid</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Timing Trigger */}
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Trigger Type</Label>
                                <Select
                                    value={ruleForm.trigger_type}
                                    onValueChange={(v: any) => setRuleForm({ ...ruleForm, trigger_type: v })}
                                >
                                    <SelectTrigger className="h-9 text-xs bg-white"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="AFTER_HOURS">After Hours Worked</SelectItem>
                                        <SelectItem value="BEFORE_HOUR">Before Hour of Shift</SelectItem>
                                        <SelectItem value="MIDPOINT">At Midpoint</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Hour Value</Label>
                                <Input
                                    type="number"
                                    min={0.5}
                                    max={12}
                                    step={0.5}
                                    value={ruleForm.trigger_value_hours || 2}
                                    onChange={e => setRuleForm({ ...ruleForm, trigger_value_hours: parseFloat(e.target.value) || 2 })}
                                    className="h-9 text-xs bg-white"
                                />
                            </div>
                        </div>

                        {/* Mandatory Flag */}
                        <div className="flex items-center gap-2 pt-1">
                            <Checkbox
                                id="rule-mandatory"
                                checked={ruleForm.is_mandatory}
                                onCheckedChange={v => setRuleForm({ ...ruleForm, is_mandatory: v === true })}
                            />
                            <Label htmlFor="rule-mandatory" className="text-xs text-gray-800 font-medium cursor-pointer">
                                Mandatory break (worker must be provided this time)
                            </Label>
                        </div>

                        {/* Advanced Compliance & Exceptions Toggle */}
                        <div className="pt-2">
                            <button
                                type="button"
                                onClick={() => setShowAdvancedCompliance(!showAdvancedCompliance)}
                                className="flex items-center justify-between w-full text-xs font-bold text-gray-700 hover:text-primary py-1 border-t border-gray-100 cursor-pointer"
                            >
                                <span className="flex items-center gap-1.5">
                                    <ShieldAlert size={13} className="text-amber-600" />
                                    Advanced Compliance &amp; Exceptions
                                </span>
                                {showAdvancedCompliance ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>

                            {showAdvancedCompliance && (
                                <div className="space-y-3 pt-3 bg-amber-50/50 p-3 rounded-xl border border-amber-100 text-xs mt-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id="duty-free"
                                            checked={ruleForm.is_duty_free}
                                            onCheckedChange={v => setRuleForm({ ...ruleForm, is_duty_free: v === true })}
                                        />
                                        <Label htmlFor="duty-free" className="text-xs text-gray-800 cursor-pointer">
                                            Duty-Free (Worker fully relieved of all duties)
                                        </Label>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2">
                                            <Checkbox
                                                id="waivable"
                                                checked={ruleForm.is_waivable}
                                                onCheckedChange={v => setRuleForm({ ...ruleForm, is_waivable: v === true })}
                                            />
                                            <Label htmlFor="waivable" className="text-xs text-gray-800 cursor-pointer">
                                                Waivable by mutual consent on short shifts
                                            </Label>
                                        </div>
                                        {ruleForm.is_waivable && (
                                            <div className="pl-6 flex items-center gap-2">
                                                <span className="text-[11px] text-gray-600">Only allowed if shift is ≤</span>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    max={10}
                                                    value={ruleForm.waiver_max_shift_hours || 6}
                                                    onChange={e => setRuleForm({ ...ruleForm, waiver_max_shift_hours: parseFloat(e.target.value) || 6 })}
                                                    className="w-16 h-7 text-xs bg-white"
                                                />
                                                <span className="text-[11px] text-gray-600">hours</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-1 pt-1">
                                        <Label className="text-[11px] font-semibold text-gray-700">If unpaid break is missed or denied:</Label>
                                        <Select
                                            value={ruleForm.if_missed_action || "PAY_REGULAR_TIME"}
                                            onValueChange={(v: any) => setRuleForm({ ...ruleForm, if_missed_action: v })}
                                        >
                                            <SelectTrigger className="h-8 text-xs bg-white"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="PAY_REGULAR_TIME">Worker stays on clock &amp; gets regular pay</SelectItem>
                                                <SelectItem value="PREMIUM_PENALTY_PAY">Premium Pay Penalty (1 extra hour paid)</SelectItem>
                                                <SelectItem value="REQUIRE_RESCHEDULE">Require supervisor to reschedule</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Modal Action Buttons */}
                        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setIsRuleModalOpen(false)}
                                className="cursor-pointer text-xs"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                className="cursor-pointer text-xs font-semibold"
                            >
                                Save Rule
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ─── Template Selector Modal Dialog ─── */}
            <Dialog open={isTemplateModalOpen} onOpenChange={setIsTemplateModalOpen}>
                <DialogContent className="sm:max-w-md bg-white p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900">
                            Select Break Policy Template
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Choose a compliant baseline template to pre-populate rules and disclosures.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3 pt-3">
                        {Object.entries(TEMPLATES).map(([key, template]) => (
                            <div
                                key={key}
                                onClick={() => applyTemplate(key)}
                                className="rounded-xl border border-card-border p-4 hover:border-primary hover:bg-blue-50/30 transition-all cursor-pointer space-y-1.5 shadow-2xs"
                            >
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-bold text-gray-900">{template.name}</p>
                                    <Badge variant="outline" className="text-[10px] text-primary">Pre-Configured</Badge>
                                </div>
                                <p className="text-xs text-text-secondary">{template.description}</p>
                                <p className="text-[11px] text-gray-500 font-medium">
                                    Rules: {template.rules.map(r => `${r.duration_minutes}m ${r.is_paid ? 'Paid' : 'Unpaid'}`).join(" • ")}
                                </p>
                            </div>
                        ))}
                    </div>

                    <div className="flex justify-end pt-2 border-t border-gray-100">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setIsTemplateModalOpen(false)}
                            className="cursor-pointer text-xs"
                        >
                            Close
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
