"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@/components/ui/tabs";
import {
    Shield, Upload, CheckCircle2, AlertTriangle, ExternalLink,
    Loader2, FileText, X, RefreshCw, Car, Pencil, Trash2, Plus, ArrowLeft
} from "lucide-react";

// ─── Carrier List from Legal.md §5 ───────────────────────────────────────────
const TOP_CARRIERS = [
    "Allstate Ins Group", "Amer Family Ins Group", "Berkshire Hathaway Ins",
    "Chubb INA Group", "Farmers Ins Group", "Liberty Mutual Ins Cos",
    "Nationwide P&C Group", "Progressive Ins Group", "State Farm Group",
    "Travelers Group", "USAA Group",
];

const ALL_CARRIERS = [
    "Acuity, A Mutual Ins Co","AF Group","Alfa Ins Group","Allianz US PC Ins Companies",
    "Allstate Ins Group","Amer Family Ins Group","Amer Intl Group","Amica Mutual Group",
    "AmTrust Group","Arbella Ins Group","Arch Ins Group","Aspen US Ins Group",
    "Assurant P&C Group","AU Hldg Co Group","Auto Club Enterprises Ins Group",
    "Auto Club Group","Auto-Owners Ins Group","BAMR US PC Group","Berkshire Hathaway Ins",
    "Chubb INA Group","Church Mutual Ins Group","Cincinnati Ins Cos",
    "Citizens Property Ins Corporation","CNA Ins Cos","Coaction Specialty Ins Group",
    "Core Specialty Ins Group","COUNTRY Financial PC Group","CSAA Ins Group",
    "CUMIS Ins Society Group","Donegal Ins Group","EMC Ins","Encova Mutual Ins Group",
    "Erie Ins Group","Everest Re US Group","Fairfax Financial (USA) Group",
    "Farm Bureau P&C Group","Farmers Ins Group","FCCI Ins Group","Federated Mutual Group",
    "FM Group","Frankenmuth Ins Group","Grange Ins Pool","Great Amer P & C Ins Group",
    "Greater NY Group","Hanover Ins Group Prop & Cas Cos","Hartford Ins Group",
    "IAT Ins Group","ICW Group","Intact US Ins Group","Kemper PC Companies",
    "Kinsale Ins Co","KY Farm Bureau Group","Liberty Mutual Ins Cos",
    "MAPFRE North America Group","Markel Ins Group","Mercury Casualty Group",
    "Michigan Farm Bureau PC Companies","Munich-Amer Hldg Corp Cos",
    "Nationwide P&C Group","NJM Ins Group","North Carolina Farm Bureau Ins Group",
    "NYCM Ins Group","Old Republic Ins Group","Palisades Group","PartnerRe US Group",
    "Plymouth Rock Cos","Progressive Ins Group","QBE North America Ins Group",
    "RenaissanceRe US Group","RLI Group","Safety Group","SCOR US Group",
    "Selective Ins Group","Sentry Ins Group","Shelter Ins Cos",
    "Skyward Specialty Ins Group","Sompo Hldgs US Group",
    "Southern Farm Bureau Casualty Group","Starr Intl Group",
    "State Compensation Ins Fund","State Farm Group","State Ins Fund WC Fund",
    "Swiss Reins Group","Texas Farm Bureau Ins Group","Texas Mutual Ins Co",
    "The Doctors Co Ins Group","TN Farmers Ins Cos","Tokio Marine US PC Group",
    "Travelers Group","Trupanion Ins Group","United Fire & Cas Group",
    "Universal Ins Hldgs Group","USAA Group","Utica Natl Ins Group",
    "W. R. Berkley Ins Group","West Bend Ins Group","Western Natl Ins Group",
    "Westfield Group","XL America Companies","Zurich Ins US PC Group",
];

type PolicyType = "General_Liability" | "Workers_Compensation" | "Automobile_Liability";

interface InsurancePolicy {
    id: string;
    insurance_type: PolicyType;
    expiration_date: string;
    document_url: string | null;
    is_active: boolean | null;
    uploaded_at: string | null;
    is_self_certified_by_lender?: boolean | null;
    carrier_name?: string | null;
    policy_number?: string | null;
    per_occurrence_limit?: number | null;
    general_aggregate_limit?: number | null;
    additional_insured_type?: string | null;
    blanket_waiver_of_subrogation?: boolean | null;
    wc_part1_type?: string | null;
    wc_part2_employer_liability_limit?: number | null;
    wc_part3_other_states?: string | null;
    wc_specific_states?: string[] | null;
    aee_coverage_type?: string | null;
    auto_covered_autos?: string[] | null;
    auto_csl_limit?: number | null;
    auto_additional_insured?: boolean | null;
}

interface PolicyFormState {
    selected: boolean;
    carrier_name: string;
    policy_number: string;
    expiration_date: string;
    blanket_waiver: boolean;
    per_occurrence_limit: string;
    general_aggregate_limit: string;
    additional_insured_type: string;
    wc_part1_type: string;
    wc_part2_limit: string;
    wc_part3_states: string;
    wc_specific_states: string[];
    aee_coverage_type: string;
    auto_covered_autos: string[];
    auto_csl_limit: string;
    auto_additional_insured: boolean;
}

const defaultPolicyForm = (): PolicyFormState => ({
    selected: false,
    carrier_name: "",
    policy_number: "",
    expiration_date: "",
    blanket_waiver: false,
    per_occurrence_limit: "",
    general_aggregate_limit: "",
    additional_insured_type: "",
    wc_part1_type: "statutory_limits",
    wc_part2_limit: "",
    wc_part3_states: "",
    wc_specific_states: [],
    aee_coverage_type: "",
    auto_covered_autos: [],
    auto_csl_limit: "",
    auto_additional_insured: false,
});

function parseExpirationDate(dateStr: string): Date | null {
    if (!dateStr) return null;
    const cleanStr = dateStr.includes("T") ? dateStr.split("T")[0] : dateStr.trim();
    const parts = cleanStr.split("-");
    if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
            return new Date(y, m, d);
        }
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
}

function getDaysUntil(dateStr: string): number {
    const expDate = parseExpirationDate(dateStr);
    if (!expDate) return 0;
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const expStart = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate()).getTime();
    return Math.round((expStart - todayStart) / (1000 * 60 * 60 * 24));
}

function formatExpirationDate(dateStr: string): string {
    const exp = parseExpirationDate(dateStr);
    if (!exp) return dateStr;
    return exp.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function getPolicyStatus(expirationDate: string) {
    const daysLeft = getDaysUntil(expirationDate);
    if (daysLeft <= 0) return { label: "Expired", badgeColor: "bg-red-50 text-red-700 border-red-200", isExpired: true, isExpiringSoon: false };
    if (daysLeft <= 3) return { label: `Expires in ${daysLeft}d`, badgeColor: "bg-red-50 text-red-700 border-red-200", isExpired: false, isExpiringSoon: true };
    if (daysLeft <= 30) return { label: `Expires in ${daysLeft}d`, badgeColor: "bg-amber-50 text-amber-700 border-amber-200", isExpired: false, isExpiringSoon: false };
    return { label: "Active & Verified", badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200", isExpired: false, isExpiringSoon: false };
}

const POLICY_META: Record<PolicyType, { label: string; short: string; icon: React.ElementType; color: string }> = {
    General_Liability: { label: "Commercial General Liability", short: "CGL", icon: Shield, color: "text-blue-600" },
    Workers_Compensation: { label: "Workers' Compensation & Employer's Liability", short: "WC", icon: Shield, color: "text-purple-600" },
    Automobile_Liability: { label: "Automobile Liability", short: "Auto", icon: Car, color: "text-emerald-600" },
};

const ALL_TYPES: PolicyType[] = ["General_Liability", "Workers_Compensation", "Automobile_Liability"];

function CarrierCombobox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    const [query, setQuery] = useState(value || "");
    const [open, setOpen] = useState(false);
    const filtered = query.trim().length > 0
        ? ALL_CARRIERS.filter(c => c.toLowerCase().includes(query.toLowerCase())).slice(0, 12)
        : TOP_CARRIERS;
    useEffect(() => { setQuery(value || ""); }, [value]);
    const select = (carrier: string) => { 
        onChange(carrier); 
        setQuery(carrier); 
        setOpen(false); 
    };
    return (
        <div className="relative">
            <Input 
                value={query} 
                onChange={e => { setQuery(e.target.value); onChange(e.target.value); setOpen(true); }}
                onClick={() => setOpen(prev => !prev)}
                onBlur={() => setTimeout(() => setOpen(false), 200)}
                placeholder="Search or type carrier name..." 
                className="h-9 text-sm bg-white" 
            />
            {open && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {query.trim().length === 0 && <p className="text-[10px] text-gray-400 px-3 pt-2 pb-1 font-semibold uppercase tracking-wider">Top Carriers</p>}
                    {filtered.map(carrier => (
                        <button key={carrier} type="button" onMouseDown={() => select(carrier)}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 hover:text-primary transition-colors cursor-pointer">{carrier}</button>
                    ))}
                    {query.trim().length > 0 && !ALL_CARRIERS.includes(query) && (
                        <button key="custom-carrier" type="button" onMouseDown={() => select(query)}
                            className="w-full text-left px-3 py-2 text-xs text-primary font-semibold hover:bg-blue-50 transition-colors border-t border-gray-100 cursor-pointer">
                            + Use &ldquo;{query}&rdquo;
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

const formatCurrencyInput = (val: string) => {
    const numeric = val.replace(/\D/g, "");
    if (!numeric) return "";
    return Number(numeric).toLocaleString();
};

function CGLFields({ form, setForm }: { form: PolicyFormState; setForm: (f: PolicyFormState) => void }) {
    const handlePerOccurrenceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value.replace(/\D/g, "");
        setForm({ ...form, per_occurrence_limit: raw });
    };

    const handleAggregateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value.replace(/\D/g, "");
        setForm({ ...form, general_aggregate_limit: raw });
    };

    return (
        <div className="space-y-4 border-t border-blue-100 pt-4 mt-2">
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                    <Label className="text-xs font-semibold text-gray-700">Per Occurrence Limit <span className="text-red-500">*</span></Label>
                    <p className="text-[10px] text-gray-400">Min $1,000,000</p>
                    <div className="relative flex items-center">
                        <span className="absolute left-3 text-sm text-gray-500 font-medium select-none">$</span>
                        <Input
                            type="text"
                            inputMode="numeric"
                            placeholder="1,000,000"
                            value={formatCurrencyInput(form.per_occurrence_limit)}
                            onChange={handlePerOccurrenceChange}
                            className="h-8 text-sm bg-white pl-7"
                        />
                    </div>
                </div>
                <div className="space-y-1">
                    <Label className="text-xs font-semibold text-gray-700">General Aggregate Limit <span className="text-red-500">*</span></Label>
                    <p className="text-[10px] text-gray-400">Min $2,000,000</p>
                    <div className="relative flex items-center">
                        <span className="absolute left-3 text-sm text-gray-500 font-medium select-none">$</span>
                        <Input
                            type="text"
                            inputMode="numeric"
                            placeholder="2,000,000"
                            value={formatCurrencyInput(form.general_aggregate_limit)}
                            onChange={handleAggregateChange}
                            className="h-8 text-sm bg-white pl-7"
                        />
                    </div>
                </div>
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Additional Insured Coverage Type <span className="text-red-500">*</span></Label>
                <Select value={form.additional_insured_type || undefined} onValueChange={v => setForm({ ...form, additional_insured_type: v })}>
                    <SelectTrigger className="h-8 text-xs bg-white"><SelectValue placeholder="Select..." /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="blanket">Blanket Additional Insured</SelectItem>
                        <SelectItem value="per_booking_fallback">Per-Booking</SelectItem>
                    </SelectContent>
                </Select>
                {form.additional_insured_type === "none" && (
                    <p className="text-[10px] text-red-600 font-semibold">⚠ Validation Error: Cannot participate on platform without AI.</p>
                )}
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Does Your Policy Have a Blanket Waiver of Subrogation <span className="text-red-500">*</span></Label>
                <Select
                    value={form.blanket_waiver ? "yes" : "no"}
                    onValueChange={v => setForm({ ...form, blanket_waiver: v === "yes" })}
                >
                    <SelectTrigger className="h-8 text-xs bg-white">
                        <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="yes">Yes</SelectItem>
                        <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>
    );
}

function WCFields({ form, setForm }: { form: PolicyFormState; setForm: (f: PolicyFormState) => void }) {
    const toggleState = (state: string) => {
        const current = form.wc_specific_states;
        setForm({ ...form, wc_specific_states: current.includes(state) ? current.filter(s => s !== state) : [...current, state] });
    };

    const handleLimitChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value.replace(/\D/g, "");
        setForm({ ...form, wc_part2_limit: raw });
    };

    return (
        <div className="space-y-4 border-t border-purple-100 pt-4 mt-2">
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Part 1: Workers&apos; Compensation <span className="text-red-500">*</span></Label>
                <Select value={form.wc_part1_type || undefined} onValueChange={v => setForm({ ...form, wc_part1_type: v })}>
                    <SelectTrigger className="h-8 text-xs bg-white"><SelectValue placeholder="Select..." /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="statutory_limits">Statutory Limits (Required)</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-1">
                <Label className="text-xs font-semibold text-gray-700">Part 2: Employer&apos;s Liability Limit <span className="text-red-500">*</span></Label>
                <p className="text-[10px] text-gray-400">Min $1,000,000</p>
                <div className="relative flex items-center">
                    <span className="absolute left-3 text-sm text-gray-500 font-medium select-none">$</span>
                    <Input
                        type="text"
                        inputMode="numeric"
                        placeholder="1,000,000"
                        value={formatCurrencyInput(form.wc_part2_limit)}
                        onChange={handleLimitChange}
                        className="h-8 text-sm bg-white pl-7"
                    />
                </div>
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Part 3: Covered States</Label>
                <Select value={form.wc_part3_states || undefined} onValueChange={v => setForm({ ...form, wc_part3_states: v, wc_specific_states: [] })}>
                    <SelectTrigger className="h-8 text-xs bg-white"><SelectValue placeholder="Select..." /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all_states">All States (Excluding Monopolistic States)</SelectItem>
                        <SelectItem value="specific_states">Specific States Only</SelectItem>
                    </SelectContent>
                </Select>
                {form.wc_part3_states === "specific_states" && (
                    <div className="flex gap-3 mt-2">
                        {["Minnesota", "Wisconsin"].map(state => (
                            <div key={state} className="flex items-center gap-1.5">
                                <Checkbox id={`state-${state}`} checked={form.wc_specific_states.includes(state)} onCheckedChange={() => toggleState(state)} />
                                <Label htmlFor={`state-${state}`} className="text-xs text-gray-700 cursor-pointer">{state}</Label>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Alternate Employer Endorsement (AEE) Coverage Type <span className="text-red-500">*</span></Label>
                <Select value={form.aee_coverage_type || undefined} onValueChange={v => setForm({ ...form, aee_coverage_type: v })}>
                    <SelectTrigger className="h-8 text-xs bg-white"><SelectValue placeholder="Select..." /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="blanket">Blanket Alternate Employer Endorsement</SelectItem>
                        <SelectItem value="per_booking_fallback">Per-Booking</SelectItem>
                    </SelectContent>
                </Select>
                {form.aee_coverage_type === "none" && (
                    <p className="text-[10px] text-red-600 font-semibold">⚠ Validation Error: Cannot list or lend workers on platform.</p>
                )}
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Does Your Policy Have a Blanket Waiver of Subrogation <span className="text-red-500">*</span></Label>
                <Select
                    value={form.blanket_waiver ? "yes" : "no"}
                    onValueChange={v => setForm({ ...form, blanket_waiver: v === "yes" })}
                >
                    <SelectTrigger className="h-8 text-xs bg-white">
                        <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="yes">Yes</SelectItem>
                        <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>
    );
}

function AutoFields({ form, setForm }: { form: PolicyFormState; setForm: (f: PolicyFormState) => void }) {
    const autoOptions = [
        { value: "any_auto", label: "Any Auto (Symbol 1)" },
        { value: "all_owned", label: "All Owned Autos" },
        { value: "hired", label: "Hired Autos" },
        { value: "non_owned", label: "Non-Owned Autos" },
    ];
    const toggleAuto = (val: string) => {
        const current = form.auto_covered_autos;
        setForm({ ...form, auto_covered_autos: current.includes(val) ? current.filter(v => v !== val) : [...current, val] });
    };
    const autos = form.auto_covered_autos;
    const autoValid = autos.includes("any_auto") || (autos.includes("hired") && autos.includes("non_owned"));

    const handleCslChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value.replace(/\D/g, "");
        setForm({ ...form, auto_csl_limit: raw });
    };

    return (
        <div className="space-y-4 border-t border-emerald-100 pt-4 mt-2">
            <div className="space-y-2">
                <Label className="text-xs font-semibold text-gray-700">Covered Autos <span className="text-red-500">*</span></Label>
                <p className="text-[10px] text-gray-400">Must select &ldquo;Any Auto&rdquo; OR both &ldquo;Hired Autos&rdquo; and &ldquo;Non-Owned Autos&rdquo;</p>
                {autoOptions.map(opt => (
                    <div key={opt.value} className="flex items-center gap-2">
                        <Checkbox id={`auto-${opt.value}`} checked={form.auto_covered_autos.includes(opt.value)} onCheckedChange={() => toggleAuto(opt.value)} />
                        <Label htmlFor={`auto-${opt.value}`} className="text-xs text-gray-700 cursor-pointer">{opt.label}</Label>
                    </div>
                ))}
                {form.auto_covered_autos.length > 0 && !autoValid && (
                    <p className="text-[10px] text-red-600 font-semibold">⚠ Must select &ldquo;Any Auto&rdquo; OR both &ldquo;Hired Autos&rdquo; and &ldquo;Non-Owned Autos&rdquo;</p>
                )}
            </div>
            <div className="space-y-1">
                <Label className="text-xs font-semibold text-gray-700">Combined Single Limit (CSL) <span className="text-red-500">*</span></Label>
                <p className="text-[10px] text-gray-400">Min $1,000,000</p>
                <div className="relative flex items-center">
                    <span className="absolute left-3 text-sm text-gray-500 font-medium select-none">$</span>
                    <Input
                        type="text"
                        inputMode="numeric"
                        placeholder="1,000,000"
                        value={formatCurrencyInput(form.auto_csl_limit)}
                        onChange={handleCslChange}
                        className="h-8 text-sm bg-white pl-7"
                    />
                </div>
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Additional Insured Coverage Type <span className="text-red-500">*</span></Label>
                <Select
                    value={form.additional_insured_type || undefined}
                    onValueChange={v => setForm({ ...form, additional_insured_type: v, auto_additional_insured: true })}
                >
                    <SelectTrigger className="h-8 text-xs bg-white"><SelectValue placeholder="Select..." /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="blanket">Blanket Additional Insured</SelectItem>
                        <SelectItem value="per_booking_fallback">Per-Booking</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Does Your Policy Have a Blanket Waiver of Subrogation <span className="text-red-500">*</span></Label>
                <Select
                    value={form.blanket_waiver ? "yes" : "no"}
                    onValueChange={v => setForm({ ...form, blanket_waiver: v === "yes" })}
                >
                    <SelectTrigger className="h-8 text-xs bg-white">
                        <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="yes">Yes</SelectItem>
                        <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>
    );
}

function ComplianceBadge({ status, policies = [] }: { status: string; policies?: InsurancePolicy[] }) {
    if (status === "verified_unrestricted") return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <p className="text-xs font-bold text-emerald-800">Active Insurance Policies Meet SmartBench Requirements</p>
        </div>
    );
    if (status === "verified_restricted") return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <div>
                <p className="text-xs font-bold text-amber-800">Verified — Restricted (Fallback Mode)</p>
                <p className="text-[10px] text-amber-700">Bookings placed in &ldquo;Pending Certificate&rdquo; state until per-booking COI is uploaded.</p>
            </div>
        </div>
    );
    if (status === "action_required") {
        const issues: string[] = [];

        const cgl = policies.find(p => p.insurance_type === "General_Liability");
        const wc = policies.find(p => p.insurance_type === "Workers_Compensation");
        const auto = policies.find(p => p.insurance_type === "Automobile_Liability");

        // 1. Missing coverages
        if (!cgl) issues.push("Missing Commercial General Liability (CGL) policy");
        if (!wc) issues.push("Missing Workers' Compensation & Employer's Liability (WC) policy");
        if (!auto) issues.push("Missing Commercial Automobile Liability policy");

        // 2. Expirations and advance renewal requirements (> 3 days)
        if (cgl) {
            const dl = getDaysUntil(cgl.expiration_date);
            if (dl <= 0) {
                issues.push(`Commercial General Liability expired on ${formatExpirationDate(cgl.expiration_date)}`);
            } else if (dl <= 3) {
                issues.push(`Commercial General Liability expires in ${dl} day${dl === 1 ? "" : "s"} (must renew > 3 days prior)`);
            }
            if (cgl.additional_insured_type === "none") {
                issues.push("Commercial General Liability has Additional Insured (AI) set to None");
            }
        }

        if (wc) {
            const dl = getDaysUntil(wc.expiration_date);
            if (dl <= 0) {
                issues.push(`Workers' Compensation expired on ${formatExpirationDate(wc.expiration_date)}`);
            } else if (dl <= 3) {
                issues.push(`Workers' Compensation expires in ${dl} day${dl === 1 ? "" : "s"} (must renew > 3 days prior)`);
            }
            if (wc.aee_coverage_type === "none") {
                issues.push("Workers' Compensation has Alternate Employer Endorsement (AEE) set to None");
            }
        }

        if (auto) {
            const dl = getDaysUntil(auto.expiration_date);
            if (dl <= 0) {
                issues.push(`Commercial Automobile Liability expired on ${formatExpirationDate(auto.expiration_date)}`);
            } else if (dl <= 3) {
                issues.push(`Commercial Automobile Liability expires in ${dl} day${dl === 1 ? "" : "s"} (must renew > 3 days prior)`);
            }
        }

        return (
            <div className="flex items-start gap-3 p-3 rounded-lg bg-red-50 border border-red-200">
                <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 flex-1">
                    <div>
                        <p className="text-xs font-bold text-red-800">Action Required / Suspended</p>
                        <p className="text-[11px] text-red-700 leading-snug">Worker listings hidden from marketplace; cannot initiate or accept bookings.</p>
                    </div>
                    {issues.length > 0 && (
                        <div className="pt-1 border-t border-red-200/60">
                            <p className="text-[11px] font-semibold text-red-800 mb-1">Specific Issue{issues.length > 1 ? "s" : ""}:</p>
                            <ul className="list-disc list-inside space-y-0.5">
                                {issues.map((issue, idx) => (
                                    <li key={idx} className="text-[11px] text-red-700 leading-tight font-medium">
                                        {issue}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            </div>
        );
    }
    return null;
}

function ActivePolicyCard({
    policy,
    onUpdate,
    onEdit,
    onDelete,
    deleting
}: {
    policy: InsurancePolicy;
    onUpdate: () => void;
    onEdit: () => void;
    onDelete: () => void;
    deleting?: boolean;
}) {
    const meta = POLICY_META[policy.insurance_type];
    const status = getPolicyStatus(policy.expiration_date);
    const Icon = meta.icon;
    return (
        <div className={`rounded-2xl border p-5 flex flex-col justify-between space-y-4 shadow-sm ${status.isExpiringSoon || status.isExpired ? "bg-red-50/40 border-red-200" : "bg-[#f8faff] border-blue-100"}`}>
            <div>
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                        <div className={`h-8 w-8 rounded-full bg-blue-100/80 flex items-center justify-center ${meta.color}`}>
                            <Icon className="h-4 w-4" />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-gray-900">{meta.short}</p>
                            <p className="text-[11px] text-gray-500">{policy.carrier_name || "Carrier not specified"}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <Badge className={`text-xs px-2 py-0.5 font-semibold shadow-2xs ${status.badgeColor}`}>{status.label}</Badge>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={deleting}
                            onClick={onDelete}
                            className="h-7 w-7 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Delete Policy"
                        >
                            {deleting ? <Loader2 size={13} className="animate-spin text-red-600" /> : <Trash2 size={14} />}
                        </Button>
                    </div>
                </div>
                <div className="space-y-1.5 bg-white p-3 rounded-xl border border-blue-100/60 text-xs">
                    {policy.policy_number && (
                        <div className="flex justify-between">
                            <span className="text-gray-500">Policy #:</span>
                            <span className="font-semibold text-gray-900">{policy.policy_number}</span>
                        </div>
                    )}
                    <div className="flex justify-between">
                        <span className="text-gray-500">Expiration:</span>
                        <span className={`font-semibold ${status.isExpired || status.isExpiringSoon ? "text-red-600" : "text-gray-900"}`}>
                            {formatExpirationDate(policy.expiration_date)}
                        </span>
                    </div>
                    {(policy.insurance_type === "General_Liability" || policy.insurance_type === "Automobile_Liability") && policy.additional_insured_type && (
                        <div className="flex justify-between">
                            <span className="text-gray-500">AI Coverage:</span>
                            <span className={`font-semibold ${policy.additional_insured_type === "blanket" ? "text-emerald-700" : policy.additional_insured_type === "none" ? "text-red-600" : "text-amber-700"}`}>
                                {policy.additional_insured_type === "blanket" ? "Blanket" : policy.additional_insured_type === "per_booking_fallback" ? "Per-Booking" : "None"}
                            </span>
                        </div>
                    )}
                    {policy.insurance_type === "Workers_Compensation" && policy.aee_coverage_type && (
                        <div className="flex justify-between">
                            <span className="text-gray-500">AEE Coverage:</span>
                            <span className={`font-semibold ${policy.aee_coverage_type === "blanket" ? "text-emerald-700" : policy.aee_coverage_type === "none" ? "text-red-600" : "text-amber-700"}`}>
                                {policy.aee_coverage_type === "blanket" ? "Blanket" : policy.aee_coverage_type === "per_booking_fallback" ? "Per-Booking" : "None"}
                            </span>
                        </div>
                    )}
                </div>
            </div>
            <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-blue-100 flex-wrap">
                {policy.document_url ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => window.open(policy.document_url!, "_blank")}
                        className="text-xs text-primary hover:bg-blue-100/50 h-8 px-2 cursor-pointer font-medium">
                        <ExternalLink size={13} className="mr-1" /> View PDF
                    </Button>
                ) : <div />}
                <Button type="button" variant="outline" size="sm" onClick={onEdit}
                    className="ml-auto bg-white hover:bg-gray-50 text-gray-800 border-gray-200 text-xs font-semibold h-8 px-3 rounded-lg shadow-sm cursor-pointer">
                    <Pencil size={12} className="mr-1.5 text-gray-500" /> Edit / Renew
                </Button>
            </div>
        </div>
    );
}

export function InsuranceVault({ companyId }: { companyId?: string }) {
    const { toast } = useToast();
    const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [resolvedCompanyId, setResolvedCompanyId] = useState<string | undefined>(companyId);
    const [complianceStatus, setComplianceStatus] = useState<string>("pending");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalStep, setModalStep] = useState<1 | 2>(1);
    const [activePolicyTab, setActivePolicyTab] = useState<PolicyType>("General_Liability");
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [fileChosen, setFileChosen] = useState(false);
    const [selfCertified, setSelfCertified] = useState(false);
    const [renewingType, setRenewingType] = useState<PolicyType | null>(null);
    const [forms, setForms] = useState<Record<PolicyType, PolicyFormState>>({
        General_Liability: defaultPolicyForm(),
        Workers_Compensation: defaultPolicyForm(),
        Automobile_Liability: defaultPolicyForm(),
    });

    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [editingPolicy, setEditingPolicy] = useState<InsurancePolicy | null>(null);
    const [editForm, setEditForm] = useState<PolicyFormState>(defaultPolicyForm());
    const [editUploadFile, setEditUploadFile] = useState<File | null>(null);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editSaving, setEditSaving] = useState(false);

    const setForm = (type: PolicyType, f: PolicyFormState) => setForms(prev => ({ ...prev, [type]: f }));

    const loadPolicies = useCallback(async () => {
        let activeCompanyId = companyId || resolvedCompanyId;
        const supabase = createClient();
        if (!activeCompanyId) {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data: member } = await supabase.from("company_members").select("company_id")
                    .eq("user_id", user.id).eq("status", "Active").maybeSingle();
                if (member?.company_id) { activeCompanyId = member.company_id; setResolvedCompanyId(activeCompanyId); }
            }
        }
        if (!activeCompanyId) { setLoading(false); return; }
        const [{ data: policyData }, { data: companyData }] = await Promise.all([
            supabase.from("insurance_policies").select("*").eq("company_id", activeCompanyId).eq("is_active", true).order("uploaded_at", { ascending: false }),
            supabase.from("companies").select("insurance_compliance_status").eq("id", activeCompanyId).maybeSingle(),
        ]);
        const loadedPolicies = (policyData as any as InsurancePolicy[]) || [];
        setPolicies(loadedPolicies);

        // Dynamically compute live compliance status so expired or expiring (< 3 days) policies immediately reflect Action Required
        let liveStatus = "pending";
        if (loadedPolicies.length > 0) {
            const cgl = loadedPolicies.find(p => p.insurance_type === "General_Liability");
            const wc = loadedPolicies.find(p => p.insurance_type === "Workers_Compensation");
            const auto = loadedPolicies.find(p => p.insurance_type === "Automobile_Liability");

            if (!cgl || !wc || !auto) {
                liveStatus = "action_required";
            } else {
                const cglValid = cgl.expiration_date ? getDaysUntil(cgl.expiration_date) > 3 : false;
                const wcValid = wc.expiration_date ? getDaysUntil(wc.expiration_date) > 3 : false;
                const autoValid = auto.expiration_date ? getDaysUntil(auto.expiration_date) > 3 : false;

                if (!cglValid || !wcValid || !autoValid) {
                    liveStatus = "action_required";
                } else if (cgl.additional_insured_type === "none" || wc.aee_coverage_type === "none") {
                    liveStatus = "action_required";
                } else if (cgl.additional_insured_type === "per_booking_fallback" || wc.aee_coverage_type === "per_booking_fallback") {
                    liveStatus = "verified_restricted";
                } else {
                    liveStatus = "verified_unrestricted";
                }
            }
        }
        setComplianceStatus(liveStatus !== "pending" ? liveStatus : ((companyData as any)?.insurance_compliance_status || "pending"));
        setLoading(false);
    }, [companyId, resolvedCompanyId]);

    useEffect(() => { loadPolicies(); }, [loadPolicies]);

    const openModal = (type?: PolicyType) => {
        setUploadFile(null); setFileChosen(false); setSelfCertified(false); setRenewingType(null);
        setModalStep(1);

        // If a specific type was requested (e.g. from empty state button), select only that type.
        // Otherwise, if some policies already exist, default to only the missing policies so active policies aren't accidentally overwritten.
        // If no policies exist at all, select all 3 (standard initial ACORD 25 upload).
        const hasMissing = missingTypes.length > 0;
        const defaultSelected = (t: PolicyType) => {
            if (type) return t === type;
            if (policies.length > 0 && hasMissing) return missingTypes.includes(t);
            return true;
        };

        const initialTab = type || (policies.length > 0 && hasMissing ? missingTypes[0] : "General_Liability");
        setActivePolicyTab(initialTab);
        setForms({
            General_Liability: { ...defaultPolicyForm(), selected: defaultSelected("General_Liability") },
            Workers_Compensation: { ...defaultPolicyForm(), selected: defaultSelected("Workers_Compensation") },
            Automobile_Liability: { ...defaultPolicyForm(), selected: defaultSelected("Automobile_Liability") },
        });
        setIsModalOpen(true);
    };

    const openEditModal = (policy: InsurancePolicy) => {
        setEditingPolicy(policy);
        setEditForm({
            selected: true,
            carrier_name: policy.carrier_name || "",
            policy_number: policy.policy_number || "",
            expiration_date: policy.expiration_date ? policy.expiration_date.split("T")[0] : "",
            blanket_waiver: policy.blanket_waiver_of_subrogation ?? false,
            per_occurrence_limit: policy.per_occurrence_limit ? String(policy.per_occurrence_limit) : "",
            general_aggregate_limit: policy.general_aggregate_limit ? String(policy.general_aggregate_limit) : "",
            additional_insured_type: policy.additional_insured_type || "",
            wc_part1_type: policy.wc_part1_type || "statutory_limits",
            wc_part2_limit: policy.wc_part2_employer_liability_limit ? String(policy.wc_part2_employer_liability_limit) : "",
            wc_part3_states: policy.wc_part3_other_states || "",
            wc_specific_states: Array.isArray(policy.wc_specific_states) ? policy.wc_specific_states : [],
            aee_coverage_type: policy.aee_coverage_type || "",
            auto_covered_autos: Array.isArray(policy.auto_covered_autos) ? policy.auto_covered_autos : [],
            auto_csl_limit: policy.auto_csl_limit ? String(policy.auto_csl_limit) : "",
            auto_additional_insured: policy.auto_additional_insured ?? false,
        });
        setEditUploadFile(null);
        setIsEditModalOpen(true);
    };

    const [policyToDelete, setPolicyToDelete] = useState<InsurancePolicy | null>(null);

    const confirmDelete = async () => {
        if (!policyToDelete) return;
        const policy = policyToDelete;
        const meta = POLICY_META[policy.insurance_type];
        setDeletingId(policy.id);
        setPolicyToDelete(null);
        try {
            // Refresh session before the DELETE request to keep the auth cookie fresh
            const _supabase = createClient();
            await _supabase.auth.refreshSession();

            const res = await fetch(`/api/upload/insurance?id=${encodeURIComponent(policy.id)}`, {
                method: "DELETE",
            });
            const result = await res.json();
            if (!res.ok || result.error) throw new Error(result.error || "Failed to delete policy");

            toast({ title: `${meta.short} Policy deleted`, variant: "success" });
            if (result.compliance_status) {
                setComplianceStatus(result.compliance_status);
            }
            await loadPolicies();
        } catch (err: any) {
            toast({ title: "Delete Failed", description: err.message, variant: "destructive" });
        } finally {
            setDeletingId(null);
        }
    };

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingPolicy) return;

        if (!editForm.carrier_name) {
            toast({ title: "Carrier name is required", variant: "destructive" });
            return;
        }
        if (!editForm.policy_number) {
            toast({ title: "Policy number is required", variant: "destructive" });
            return;
        }
        if (!editForm.expiration_date) {
            toast({ title: "Expiration date is required", variant: "destructive" });
            return;
        }
        if (!validateExpiry(editForm.expiration_date)) {
            toast({ title: "Expiration date must be more than 3 days in the future", variant: "destructive" });
            return;
        }

        if (editingPolicy.insurance_type === "Automobile_Liability") {
            const autos = editForm.auto_covered_autos;
            const autoValid = autos.includes("any_auto") || (autos.includes("hired") && autos.includes("non_owned"));
            if (!autoValid) {
                toast({ title: "Invalid Covered Autos Selection", description: 'Must select "Any Auto" OR both "Hired Autos" AND "Non-Owned Autos".', variant: "destructive" });
                return;
            }
        }

        // Refresh session before upload to ensure the auth cookie is fresh
        const _supabase = createClient();
        await _supabase.auth.refreshSession();

        setEditSaving(true);
        try {
            const fd = new FormData();
            fd.append("policy_id", editingPolicy.id);
            fd.append("carrier_name", editForm.carrier_name);
            fd.append("policy_number", editForm.policy_number);
            fd.append("expiration_date", editForm.expiration_date);
            fd.append("blanket_waiver_of_subrogation", String(editForm.blanket_waiver));

            if (editingPolicy.insurance_type === "General_Liability") {
                if (editForm.per_occurrence_limit) fd.append("per_occurrence_limit", editForm.per_occurrence_limit);
                if (editForm.general_aggregate_limit) fd.append("general_aggregate_limit", editForm.general_aggregate_limit);
                fd.append("additional_insured_type", editForm.additional_insured_type);
            } else if (editingPolicy.insurance_type === "Workers_Compensation") {
                fd.append("wc_part1_type", editForm.wc_part1_type);
                if (editForm.wc_part2_limit) fd.append("wc_part2_employer_liability_limit", editForm.wc_part2_limit);
                fd.append("wc_part3_other_states", editForm.wc_part3_states);
                fd.append("wc_specific_states", JSON.stringify(editForm.wc_specific_states));
                fd.append("aee_coverage_type", editForm.aee_coverage_type);
            } else if (editingPolicy.insurance_type === "Automobile_Liability") {
                fd.append("auto_covered_autos", JSON.stringify(editForm.auto_covered_autos));
                if (editForm.auto_csl_limit) fd.append("auto_csl_limit", editForm.auto_csl_limit);
                fd.append("auto_additional_insured", String(editForm.auto_additional_insured));
                if (editForm.additional_insured_type) fd.append("additional_insured_type", editForm.additional_insured_type);
            }

            if (editUploadFile) {
                fd.append("file", editUploadFile);
            }

            const res = await fetch("/api/upload/insurance", {
                method: "PATCH",
                body: fd,
            });
            const result = await res.json();
            if (!res.ok || result.error) throw new Error(result.error || "Failed to update policy");

            toast({ title: editUploadFile ? "Policy & document renewed ✓" : "Policy updated successfully ✓", variant: "success" });
            if (result.compliance_status) {
                setComplianceStatus(result.compliance_status);
            }
            setIsEditModalOpen(false);
            await loadPolicies();
        } catch (err: any) {
            toast({ title: "Update Failed", description: err.message, variant: "destructive" });
        } finally {
            setEditSaving(false);
        }
    };

    const validateFile = (file: File) => {
        if (file.type !== "application/pdf") { toast({ title: "Invalid File", description: "Only PDF documents are accepted.", variant: "destructive" }); return false; }
        if (file.size > 10 * 1024 * 1024) { toast({ title: "File Too Large", description: "Max file size is 10MB.", variant: "destructive" }); return false; }
        return true;
    };

    const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault(); setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && validateFile(file)) { setUploadFile(file); setFileChosen(true); }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && validateFile(file)) { setUploadFile(file); setFileChosen(true); }
    };

    const validateExpiry = (dateStr: string) => {
        if (!dateStr) return false;
        return getDaysUntil(dateStr) > 3;
    };

    const validatePolicyForm = (type: PolicyType, notify = true): boolean => {
        const f = forms[type];
        const meta = POLICY_META[type];
        if (!f.carrier_name?.trim()) {
            if (notify) toast({ title: `Insurance carrier name required for ${meta.short}`, variant: "destructive" });
            return false;
        }
        if (!f.policy_number?.trim()) {
            if (notify) toast({ title: `Policy number required for ${meta.short}`, variant: "destructive" });
            return false;
        }
        if (!f.expiration_date) {
            if (notify) toast({ title: `Expiration date required for ${meta.short}`, variant: "destructive" });
            return false;
        }
        if (!validateExpiry(f.expiration_date)) {
            if (notify) toast({ title: "Expiration date must be more than 3 days in the future", description: `${meta.short} policy expires too soon.`, variant: "destructive" });
            return false;
        }
        if (type === "General_Liability") {
            if (!f.per_occurrence_limit) {
                if (notify) toast({ title: "Per Occurrence Limit is required for CGL", variant: "destructive" });
                return false;
            }
            if (!f.general_aggregate_limit) {
                if (notify) toast({ title: "General Aggregate Limit is required for CGL", variant: "destructive" });
                return false;
            }
            if (!f.additional_insured_type) {
                if (notify) toast({ title: "Additional Insured Coverage Type is required for CGL", variant: "destructive" });
                return false;
            }
        }
        if (type === "Workers_Compensation") {
            if (!f.wc_part1_type) {
                if (notify) toast({ title: "Part 1 Workers' Compensation is required", variant: "destructive" });
                return false;
            }
            if (!f.wc_part2_limit) {
                if (notify) toast({ title: "Employer's Liability Limit is required for WC", variant: "destructive" });
                return false;
            }
            if (!f.aee_coverage_type) {
                if (notify) toast({ title: "AEE Coverage Type is required for WC", variant: "destructive" });
                return false;
            }
        }
        if (type === "Automobile_Liability") {
            const autos = f.auto_covered_autos;
            const autoValid = autos.includes("any_auto") || (autos.includes("hired") && autos.includes("non_owned"));
            if (!autoValid) {
                if (notify) toast({ title: "Invalid Covered Autos Selection", description: 'Must select "Any Auto" OR both "Hired Autos" AND "Non-Owned Autos".', variant: "destructive" });
                return false;
            }
            if (!f.auto_csl_limit) {
                if (notify) toast({ title: "Combined Single Limit (CSL) is required for Auto", variant: "destructive" });
                return false;
            }
            if (!f.additional_insured_type) {
                if (notify) toast({ title: "Additional Insured Coverage Type is required for Auto", variant: "destructive" });
                return false;
            }
        }
        return true;
    };

    const selectedTypes = ALL_TYPES.filter(t => forms[t].selected);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const targetCompanyId = companyId || resolvedCompanyId;
        if (!targetCompanyId) return;
        if (selectedTypes.length === 0) { toast({ title: "Select at least one policy type", variant: "destructive" }); return; }
        if (!uploadFile) { toast({ title: "Certificate PDF Required", description: "You must attach a PDF certificate to complete insurance upload.", variant: "destructive" }); return; }
        if (!selfCertified) { toast({ title: "Self-Certification Required", variant: "destructive" }); return; }
        for (const type of selectedTypes) {
            const f = forms[type];
            if (!f.carrier_name) { toast({ title: `Carrier name required for ${POLICY_META[type].short}`, variant: "destructive" }); return; }
            if (!f.policy_number) { toast({ title: `Policy number required for ${POLICY_META[type].short}`, variant: "destructive" }); return; }
            if (!f.expiration_date) { toast({ title: `Expiration date required for ${POLICY_META[type].short}`, variant: "destructive" }); return; }
            if (!validateExpiry(f.expiration_date)) { toast({ title: "Expiration date must be more than 3 days in the future", description: `${POLICY_META[type].short} policy expires too soon.`, variant: "destructive" }); return; }
            if (type === "Automobile_Liability") {
                const autos = f.auto_covered_autos;
                const autoValid = autos.includes("any_auto") || (autos.includes("hired") && autos.includes("non_owned"));
                if (!autoValid) {
                    toast({ title: "Invalid Covered Autos Selection", description: 'Must select "Any Auto" OR both "Hired Autos" AND "Non-Owned Autos".', variant: "destructive" });
                    return;
                }
            }
        }
        // Refresh session before upload to ensure the auth cookie is fresh
        const _supabase = createClient();
        await _supabase.auth.refreshSession();

        setSaving(true);
        try {
            for (const type of selectedTypes) {
                const f = forms[type];
                const fd = new FormData();
                fd.append("insurance_type", type);
                fd.append("expiration_date", f.expiration_date);
                fd.append("is_self_certified", "true");
                fd.append("carrier_name", f.carrier_name);
                fd.append("policy_number", f.policy_number);
                fd.append("blanket_waiver_of_subrogation", String(f.blanket_waiver));
                if (type === "General_Liability") {
                    fd.append("per_occurrence_limit", f.per_occurrence_limit);
                    fd.append("general_aggregate_limit", f.general_aggregate_limit);
                    fd.append("additional_insured_type", f.additional_insured_type);
                }
                if (type === "Workers_Compensation") {
                    fd.append("wc_part1_type", f.wc_part1_type);
                    fd.append("wc_part2_employer_liability_limit", f.wc_part2_limit);
                    fd.append("wc_part3_other_states", f.wc_part3_states);
                    fd.append("wc_specific_states", JSON.stringify(f.wc_specific_states));
                    fd.append("aee_coverage_type", f.aee_coverage_type);
                }
                if (type === "Automobile_Liability") {
                    fd.append("auto_covered_autos", JSON.stringify(f.auto_covered_autos));
                    fd.append("auto_csl_limit", f.auto_csl_limit);
                    fd.append("auto_additional_insured", String(f.auto_additional_insured));
                    if (f.additional_insured_type) fd.append("additional_insured_type", f.additional_insured_type);
                }
                if (uploadFile) fd.append("file", uploadFile);
                const res = await fetch("/api/upload/insurance", { method: "POST", body: fd });
                const result = await res.json();
                if (!res.ok || result.error) throw new Error(result.error || "Upload failed");
            }
            toast({ title: `${selectedTypes.length} polic${selectedTypes.length > 1 ? "ies" : "y"} uploaded ✓`, variant: "success" });
            setIsModalOpen(false);
            await loadPolicies();
        } catch (err: any) {
            toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const coveredTypes = policies.map(p => p.insurance_type as PolicyType);
    const missingTypes = ALL_TYPES.filter(t => !coveredTypes.includes(t));
    const minPlus4 = new Date(); minPlus4.setDate(minPlus4.getDate() + 4);
    const minDateStr = minPlus4.toISOString().split("T")[0];

    if (loading) return (
        <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-text-tertiary mr-2" />
            <span className="text-sm text-text-secondary">Loading insurance coverage...</span>
        </div>
    );

    return (
        <div className="space-y-6">
            {complianceStatus !== "pending" && <ComplianceBadge status={complianceStatus} policies={policies} />}

            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4 flex flex-row items-center justify-between gap-4">
                    <div>
                        <CardTitle className="text-base font-bold text-gray-900">Active Insurance Policies</CardTitle>
                        <p className="text-sm text-text-secondary">All three coverages are required to participate on the platform: Commercial General Liability, Workers&apos; Compensation, and Commercial Automobile Liability.</p>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => openModal()}
                        className="cursor-pointer shrink-0 font-semibold text-xs shadow-sm bg-primary hover:bg-primary/90 text-white"
                    >
                        <Plus size={14} className="mr-1.5" /> Upload Certificate
                    </Button>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                    {policies.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {policies.map(policy => (
                                <ActivePolicyCard
                                    key={policy.id}
                                    policy={policy}
                                    onUpdate={() => openModal(policy.insurance_type as PolicyType)}
                                    onEdit={() => openEditModal(policy)}
                                    onDelete={() => setPolicyToDelete(policy)}
                                    deleting={deletingId === policy.id}
                                />
                            ))}
                        </div>
                    )}

                    {missingTypes.length > 0 && (
                        <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
                            {missingTypes.map(type => {
                                const meta = POLICY_META[type];
                                const Icon = meta.icon;
                                return (
                                    <div key={type} className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/40 p-5 text-center flex flex-col items-center justify-between gap-3 min-h-[170px]">
                                        <div className="flex flex-col items-center gap-2">
                                            <div className={`h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center ${meta.color}`}>
                                                <Icon className="h-4.5 w-4.5" />
                                            </div>
                                            <div>
                                                <h4 className="text-xs font-bold text-gray-700">{meta.short} Required</h4>
                                                <p className="text-[10px] text-gray-500 mt-0.5 max-w-[200px] leading-relaxed">{meta.label}</p>
                                            </div>
                                        </div>
                                        <Button variant="outline" size="sm" onClick={() => openModal(type)}
                                            className="bg-white hover:bg-gray-50 text-gray-700 border-gray-300 text-xs font-semibold h-7 px-3 rounded-lg shadow-sm cursor-pointer">
                                            Upload {meta.short}
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-2xl w-[95vw] bg-white p-0 max-h-[85vh] flex flex-col overflow-hidden">
                    <DialogHeader className="p-5 pb-3 border-b border-gray-100 shrink-0">
                        <DialogTitle className="text-base font-bold text-gray-900">
                            {renewingType 
                                ? `Update ${POLICY_META[renewingType].label}` 
                                : modalStep === 1 
                                    ? "Upload Insurance Certificate" 
                                    : "Insurance Policy Details"}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            {renewingType 
                                ? "Upload your renewed certificate PDF and update the policy details." 
                                : modalStep === 1 
                                    ? "Upload your ACORD 25 certificate and select the policies it covers." 
                                    : "Enter the coverage and policy details for the selected insurance policies."}
                        </DialogDescription>
                    </DialogHeader>

                    {modalStep === 1 && !renewingType ? (
                        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                            <div className="flex-1 overflow-y-auto p-5 space-y-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-gray-700">Insurance Certificate (PDF)</Label>
                                    <div
                                        onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                        onDragLeave={() => setIsDragging(false)}
                                        onDrop={handleFileDrop}
                                        onClick={() => document.getElementById("ins-pdf-input")?.click()}
                                        className={`border-2 border-dashed rounded-xl p-5 text-center transition-all cursor-pointer flex flex-col items-center gap-2 ${isDragging ? "border-primary bg-primary/10" : uploadFile ? "border-emerald-300 bg-emerald-50/40" : "border-gray-300 bg-gray-50/50 hover:bg-blue-50/40 hover:border-primary/50"}`}>
                                        <input id="ins-pdf-input" type="file" accept=".pdf" className="hidden" onChange={handleFileSelect} />
                                        {uploadFile ? (
                                            <div className="flex items-center gap-2">
                                                <FileText size={18} className="text-emerald-600" />
                                                <div className="text-left">
                                                    <p className="text-xs font-bold text-gray-900 truncate max-w-[300px]">{uploadFile.name}</p>
                                                    <p className="text-[10px] text-gray-500">{(uploadFile.size / (1024 * 1024)).toFixed(2)} MB · Click to replace</p>
                                                </div>
                                                <button type="button" onClick={e => { e.stopPropagation(); setUploadFile(null); setFileChosen(false); }} className="ml-2 text-gray-400 hover:text-gray-700">
                                                    <X size={14} />
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <Upload size={18} className="text-gray-400" />
                                                <p className="text-xs font-semibold text-gray-700"><span className="text-primary">Click to browse</span> or drag and drop PDF</p>
                                                <p className="text-[10px] text-gray-400">PDF only · Max 10MB · ACORD 25 multi-policy documents accepted</p>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-semibold text-gray-700">Please choose the insurance policies defined in this PDF.</Label>
                                        <span className="text-[11px] text-gray-500">PDF is required to proceed</span>
                                    </div>
                                    <div className="space-y-2">
                                        {ALL_TYPES.map(type => {
                                            const meta = POLICY_META[type];
                                            const isSelected = forms[type].selected;
                                            const isAlreadyActive = coveredTypes.includes(type);
                                            return (
                                                <div key={type}
                                                    role="button"
                                                    tabIndex={0}
                                                    className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer select-none ${isSelected ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-200 hover:border-gray-300"}`}
                                                    onClick={() => setForm(type, { ...forms[type], selected: !isSelected })}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter" || e.key === " ") {
                                                            e.preventDefault();
                                                            setForm(type, { ...forms[type], selected: !isSelected });
                                                        }
                                                    }}>
                                                    <div className="flex items-center gap-2.5">
                                                        <Checkbox checked={isSelected} className="pointer-events-none" tabIndex={-1} />
                                                        <span className={`text-xs font-semibold ${meta.color}`}>{meta.short}</span>
                                                        <span className="text-xs text-gray-600">{meta.label}</span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 p-4 border-t border-gray-100 bg-gray-50/50 shrink-0">
                                <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)} className="cursor-pointer text-xs">Cancel</Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        if (!uploadFile) {
                                            toast({ title: "Certificate PDF Required", description: "Please attach your insurance certificate PDF document to proceed.", variant: "destructive" });
                                            return;
                                        }
                                        if (selectedTypes.length === 0) {
                                            toast({ title: "Select at least one insurance policy", variant: "destructive" });
                                            return;
                                        }
                                        if (!selectedTypes.includes(activePolicyTab)) {
                                            setActivePolicyTab(selectedTypes[0]);
                                        }
                                        setModalStep(2);
                                    }}
                                    disabled={!uploadFile || selectedTypes.length === 0}
                                    className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-white font-semibold px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                            <div className="flex-1 overflow-y-auto p-5 space-y-4">
                                {renewingType && (
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold text-gray-700">Insurance Certificate (PDF)</Label>
                                        <div
                                            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                            onDragLeave={() => setIsDragging(false)}
                                            onDrop={handleFileDrop}
                                            onClick={() => document.getElementById("ins-pdf-input-renew")?.click()}
                                            className={`border-2 border-dashed rounded-xl p-5 text-center transition-all cursor-pointer flex flex-col items-center gap-2 ${isDragging ? "border-primary bg-primary/10" : uploadFile ? "border-emerald-300 bg-emerald-50/40" : "border-gray-300 bg-gray-50/50 hover:bg-blue-50/40 hover:border-primary/50"}`}>
                                            <input id="ins-pdf-input-renew" type="file" accept=".pdf" className="hidden" onChange={handleFileSelect} />
                                            {uploadFile ? (
                                                <div className="flex items-center gap-2">
                                                    <FileText size={18} className="text-emerald-600" />
                                                    <div className="text-left">
                                                        <p className="text-xs font-bold text-gray-900 truncate max-w-[300px]">{uploadFile.name}</p>
                                                        <p className="text-[10px] text-gray-500">{(uploadFile.size / (1024 * 1024)).toFixed(2)} MB · Click to replace</p>
                                                    </div>
                                                    <button type="button" onClick={e => { e.stopPropagation(); setUploadFile(null); setFileChosen(false); }} className="ml-2 text-gray-400 hover:text-gray-700">
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <>
                                                    <Upload size={18} className="text-gray-400" />
                                                    <p className="text-xs font-semibold text-gray-700"><span className="text-primary">Click to browse</span> or drag and drop PDF</p>
                                                    <p className="text-[10px] text-gray-400">PDF only · Max 10MB</p>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {!renewingType && uploadFile && (
                                    <div className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg border border-gray-200 text-xs">
                                        <div className="flex items-center gap-2">
                                            <FileText size={15} className="text-emerald-600 shrink-0" />
                                            <span className="font-medium text-gray-800 truncate max-w-[320px]">{uploadFile.name}</span>
                                            <span className="text-gray-400">({(uploadFile.size / (1024 * 1024)).toFixed(2)} MB)</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setModalStep(1)}
                                            className="text-primary hover:underline font-semibold cursor-pointer text-xs"
                                        >
                                            Change
                                        </button>
                                    </div>
                                )}

                                {selectedTypes.length > 1 ? (
                                    <Tabs
                                        value={selectedTypes.includes(activePolicyTab) ? activePolicyTab : selectedTypes[0]}
                                        onValueChange={v => {
                                            const targetType = v as PolicyType;
                                            const currentIdx = selectedTypes.indexOf(activePolicyTab);
                                            const targetIdx = selectedTypes.indexOf(targetType);
                                            // If moving forward to a future tab, ensure the current active tab is valid first
                                            if (targetIdx > currentIdx && !validatePolicyForm(activePolicyTab, true)) {
                                                return;
                                            }
                                            setActivePolicyTab(targetType);
                                        }}
                                        className="w-full space-y-4"
                                    >
                                        <TabsList className="w-full flex h-auto p-1 bg-gray-100/90 rounded-xl gap-1">
                                            {selectedTypes.map(type => {
                                                const meta = POLICY_META[type];
                                                const isFilled = validatePolicyForm(type, false);
                                                return (
                                                    <TabsTrigger
                                                        key={type}
                                                        value={type}
                                                        className="flex-1 text-xs py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 data-[state=active]:bg-white data-[state=active]:text-gray-900 data-[state=active]:shadow-sm cursor-pointer"
                                                    >
                                                        <span className={meta.color}>{meta.short}</span>
                                                        <span className="hidden sm:inline text-gray-700">{type === "General_Liability" ? "General Liability" : type === "Workers_Compensation" ? "Workers' Comp" : "Auto Liability"}</span>
                                                        {isFilled && <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />}
                                                    </TabsTrigger>
                                                );
                                            })}
                                        </TabsList>

                                        {selectedTypes.map(type => {
                                            const meta = POLICY_META[type];
                                            const f = forms[type];
                                            return (
                                                <TabsContent key={type} value={type} className="m-0 focus-visible:outline-none">
                                                    <div className="border border-gray-200 rounded-xl p-4 space-y-4 bg-white">
                                                        <div className="flex items-center justify-between pb-1 border-b border-gray-100">
                                                            <p className={`text-xs font-bold ${meta.color}`}>{meta.label}</p>
                                                            <span className="text-[11px] text-gray-400">Step 2 of 2</span>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-semibold text-gray-700">Insurance Carrier Name <span className="text-red-500">*</span></Label>
                                                            <CarrierCombobox value={f.carrier_name} onChange={v => setForm(type, { ...f, carrier_name: v })} />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-semibold text-gray-700">Policy Number <span className="text-red-500">*</span></Label>
                                                            <Input placeholder="Policy number" value={f.policy_number} onChange={e => setForm(type, { ...f, policy_number: e.target.value })} className="h-8 text-sm bg-white" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs font-semibold text-gray-700">Expiration Date <span className="text-red-500">*</span></Label>
                                                            <Input type="date" value={f.expiration_date} min={minDateStr} onChange={e => setForm(type, { ...f, expiration_date: e.target.value })} className="h-8 text-sm bg-white" />
                                                            <p className="text-[10px] text-gray-400">Must be more than 3 days in the future.</p>
                                                        </div>
                                                        {type === "General_Liability" && <CGLFields form={f} setForm={nf => setForm(type, nf)} />}
                                                        {type === "Workers_Compensation" && <WCFields form={f} setForm={nf => setForm(type, nf)} />}
                                                        {type === "Automobile_Liability" && <AutoFields form={f} setForm={nf => setForm(type, nf)} />}
                                                    </div>
                                                </TabsContent>
                                            );
                                        })}
                                    </Tabs>
                                ) : (
                                    selectedTypes.map(type => {
                                        const meta = POLICY_META[type];
                                        const f = forms[type];
                                        return (
                                            <div key={type} className="border border-gray-200 rounded-xl p-4 space-y-4 bg-white">
                                                <p className={`text-xs font-bold ${meta.color}`}>{meta.label}</p>
                                                <div className="space-y-1">
                                                    <Label className="text-xs font-semibold text-gray-700">Insurance Carrier Name <span className="text-red-500">*</span></Label>
                                                    <CarrierCombobox value={f.carrier_name} onChange={v => setForm(type, { ...f, carrier_name: v })} />
                                                </div>
                                                <div className="space-y-1">
                                                    <Label className="text-xs font-semibold text-gray-700">Policy Number <span className="text-red-500">*</span></Label>
                                                    <Input placeholder="Policy number" value={f.policy_number} onChange={e => setForm(type, { ...f, policy_number: e.target.value })} className="h-8 text-sm bg-white" />
                                                </div>
                                                <div className="space-y-1">
                                                    <Label className="text-xs font-semibold text-gray-700">Expiration Date <span className="text-red-500">*</span></Label>
                                                    <Input type="date" value={f.expiration_date} min={minDateStr} onChange={e => setForm(type, { ...f, expiration_date: e.target.value })} className="h-8 text-sm bg-white" />
                                                    <p className="text-[10px] text-gray-400">Must be more than 3 days in the future.</p>
                                                </div>
                                                {type === "General_Liability" && <CGLFields form={f} setForm={nf => setForm(type, nf)} />}
                                                {type === "Workers_Compensation" && <WCFields form={f} setForm={nf => setForm(type, nf)} />}
                                                {type === "Automobile_Liability" && <AutoFields form={f} setForm={nf => setForm(type, nf)} />}
                                            </div>
                                        );
                                    })
                                )}

                                {selectedTypes.length > 0 && (
                                    <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 space-y-2">
                                        <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" /> Legal Self-Certification Required
                                        </p>
                                        <div className="flex items-start gap-2.5">
                                            <Checkbox id="self-cert" checked={selfCertified} onCheckedChange={v => setSelfCertified(v === true)} className="mt-0.5" />
                                            <Label htmlFor="self-cert" className="text-[11px] text-amber-900 leading-relaxed cursor-pointer">
                                                I certify under penalty of fraud that the expiration date, policy number, and all coverage details provided above are accurate and current.
                                            </Label>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-between gap-2 p-4 border-t border-gray-100 bg-gray-50/50 shrink-0">
                                {!renewingType ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            if (selectedTypes.length > 1) {
                                                const currentIdx = selectedTypes.indexOf(activePolicyTab);
                                                if (currentIdx > 0) {
                                                    setActivePolicyTab(selectedTypes[currentIdx - 1]);
                                                    return;
                                                }
                                            }
                                            setModalStep(1);
                                        }}
                                        className="cursor-pointer text-xs"
                                    >
                                        <ArrowLeft size={13} className="mr-1.5" /> Back
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setIsModalOpen(false)}
                                        className="cursor-pointer text-xs"
                                    >
                                        Cancel
                                    </Button>
                                )}
                                <div className="flex items-center gap-2">
                                    {!renewingType && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setIsModalOpen(false)}
                                            className="cursor-pointer text-xs"
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                    {selectedTypes.length > 1 && selectedTypes.indexOf(activePolicyTab) < selectedTypes.length - 1 ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            disabled={!validatePolicyForm(activePolicyTab, false)}
                                            onClick={() => {
                                                if (!validatePolicyForm(activePolicyTab, true)) {
                                                    return;
                                                }
                                                const currentIdx = selectedTypes.indexOf(activePolicyTab);
                                                if (currentIdx < selectedTypes.length - 1) {
                                                    setActivePolicyTab(selectedTypes[currentIdx + 1]);
                                                }
                                            }}
                                            className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-white font-semibold px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Next
                                        </Button>
                                    ) : (
                                        <Button type="submit" size="sm"
                                            disabled={saving || selectedTypes.length === 0 || !selfCertified || !(companyId || resolvedCompanyId) || !selectedTypes.every(t => validatePolicyForm(t, false))}
                                            className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-white disabled:opacity-50 disabled:cursor-not-allowed">
                                            {saving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Upload size={13} className="mr-1.5" />}
                                            {saving ? "Saving..." : `Submit ${selectedTypes.length > 1 ? selectedTypes.length + " Policies" : "Policy"}`}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Edit Policy Details Modal */}
            <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
                <DialogContent className="sm:max-w-2xl w-[95vw] bg-white p-0 max-h-[85vh] flex flex-col overflow-hidden">
                    <DialogHeader className="p-5 pb-3 border-b border-gray-100 shrink-0">
                        <DialogTitle className="text-base font-bold text-gray-900">
                            {editingPolicy ? `Edit ${POLICY_META[editingPolicy.insurance_type].label}` : "Edit Policy"}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Update policy coverage details, limits, carrier information, or expiration date.
                        </DialogDescription>
                    </DialogHeader>

                    {editingPolicy && (
                        <form onSubmit={handleEditSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                            <div className="flex-1 overflow-y-auto p-5 space-y-4">
                                <div className="space-y-1.5 p-3 rounded-xl border border-gray-200 bg-gray-50/60">
                                    <Label className="text-xs font-semibold text-gray-700 flex items-center justify-between">
                                        <span>Policy Certificate (PDF)</span>
                                        {editingPolicy.document_url && (
                                            <button
                                                type="button"
                                                onClick={() => window.open(editingPolicy.document_url!, "_blank")}
                                                className="text-[11px] text-primary hover:underline flex items-center gap-1 font-normal cursor-pointer"
                                            >
                                                <ExternalLink size={11} /> View Current PDF
                                            </button>
                                        )}
                                    </Label>
                                    <div
                                        onClick={() => document.getElementById("edit-ins-pdf-input")?.click()}
                                        className={`border border-dashed rounded-lg p-3 text-center transition-all cursor-pointer flex items-center justify-center gap-2 ${editUploadFile ? "border-emerald-300 bg-emerald-50/60" : "border-gray-300 bg-white hover:border-primary/50 hover:bg-blue-50/30"}`}
                                    >
                                        <input
                                            id="edit-ins-pdf-input"
                                            type="file"
                                            accept=".pdf"
                                            className="hidden"
                                            onChange={e => {
                                                const file = e.target.files?.[0];
                                                if (file && validateFile(file)) {
                                                    setEditUploadFile(file);
                                                }
                                            }}
                                        />
                                        {editUploadFile ? (
                                            <div className="flex items-center justify-between w-full px-2">
                                                <div className="flex items-center gap-2 text-left">
                                                    <FileText size={16} className="text-emerald-600 shrink-0" />
                                                    <div className="truncate max-w-[280px]">
                                                        <p className="text-xs font-bold text-gray-900 truncate">{editUploadFile.name}</p>
                                                        <p className="text-[10px] text-gray-500">{(editUploadFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to upload</p>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={e => { e.stopPropagation(); setEditUploadFile(null); }}
                                                    className="text-gray-400 hover:text-gray-700 cursor-pointer p-1"
                                                    title="Remove file"
                                                >
                                                    <X size={14} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-2 text-gray-600">
                                                <Upload size={14} className="text-gray-400" />
                                                <span className="text-xs">
                                                    <span className="text-primary font-medium hover:underline">Upload replacement PDF</span> (optional)
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-gray-700">Insurance Carrier Name <span className="text-red-500">*</span></Label>
                                    <CarrierCombobox value={editForm.carrier_name} onChange={v => setEditForm(prev => ({ ...prev, carrier_name: v }))} />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-gray-700">Policy Number <span className="text-red-500">*</span></Label>
                                    <Input
                                        placeholder="Policy number"
                                        value={editForm.policy_number}
                                        onChange={e => setEditForm(prev => ({ ...prev, policy_number: e.target.value }))}
                                        className="h-8 text-sm bg-white"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-gray-700">Expiration Date <span className="text-red-500">*</span></Label>
                                    <Input
                                        type="date"
                                        value={editForm.expiration_date}
                                        min={minDateStr}
                                        onChange={e => setEditForm(prev => ({ ...prev, expiration_date: e.target.value }))}
                                        className="h-8 text-sm bg-white"
                                    />
                                    <p className="text-[10px] text-gray-400">Must be more than 3 days in the future.</p>
                                </div>

                                {editingPolicy.insurance_type === "General_Liability" && (
                                    <CGLFields form={editForm} setForm={setEditForm} />
                                )}
                                {editingPolicy.insurance_type === "Workers_Compensation" && (
                                    <WCFields form={editForm} setForm={setEditForm} />
                                )}
                                {editingPolicy.insurance_type === "Automobile_Liability" && (
                                    <AutoFields form={editForm} setForm={setEditForm} />
                                )}
                            </div>

                            <div className="flex justify-end gap-2 p-4 border-t border-gray-100 bg-gray-50/50 shrink-0">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsEditModalOpen(false)}
                                    className="cursor-pointer text-xs"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={editSaving}
                                    className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-white"
                                >
                                    {editSaving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Pencil size={13} className="mr-1.5" />}
                                    {editSaving ? "Saving..." : "Save Changes"}
                                </Button>
                            </div>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Modal */}
            <Dialog open={!!policyToDelete} onOpenChange={open => { if (!open) setPolicyToDelete(null); }}>
                <DialogContent className="max-w-md bg-white p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
                            Delete Insurance Policy
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary pt-1">
                            {policyToDelete && (
                                <>
                                    Are you sure you want to delete this{" "}
                                    <span className="font-semibold text-gray-800">
                                        {POLICY_META[policyToDelete.insurance_type].label}
                                    </span>{" "}
                                    policy{policyToDelete.policy_number ? ` (#${policyToDelete.policy_number})` : ""}? 
                                    This action will mark the policy inactive and re-evaluate your marketplace compliance status.
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPolicyToDelete(null)}
                            className="cursor-pointer text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={confirmDelete}
                            className="cursor-pointer text-xs bg-red-600 hover:bg-red-700 text-white font-semibold"
                        >
                            <Trash2 size={13} className="mr-1.5" />
                            Delete Policy
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
