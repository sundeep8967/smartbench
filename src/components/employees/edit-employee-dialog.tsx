"use client";

import { useState, cloneElement, isValidElement } from "react";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
    Loader2,
    PenSquare,
    X,
    Save,
    User,
    Briefcase,
    Award,
    Wrench,
    MapPin,
    DollarSign,
    Calculator,
    ShieldCheck,
    CheckCircle2,
    AlertTriangle,
    ExternalLink
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/contexts/AuthContext";

interface EditEmployeeDialogProps {
    employeeId: string;
    employeeName: string;
    trade?: string | null;
    currentRate?: number | null;
    basePayRate?: number | null;
    laborBurdenRate?: number | null;
    markupRate?: number | null;
    currentRole?: string | null;
    photoUrl?: string | null;
    email?: string | null;
    primaryRole?: { role_name: string; trade_name: string; years_of_experience?: number; specialties?: any[] } | null;
    secondaryRoles?: string[];
    skills?: string[];
    certifications?: any[];
    toolsEquipment?: string | null;
    homeZipCode?: string | null;
    maxTravelDistance?: number | null;
    userState?: string;
    isListed: boolean;
    hideHourlyRate?: boolean;
    onEditSuccess?: () => void;
    onReject?: () => void;
    trigger?: React.ReactNode;
}

export function EditEmployeeDialog({
    employeeId,
    employeeName,
    trade,
    currentRate,
    basePayRate,
    laborBurdenRate,
    markupRate,
    currentRole,
    userState,
    photoUrl,
    email,
    primaryRole,
    secondaryRoles = [],
    skills = [],
    certifications = [],
    toolsEquipment,
    homeZipCode,
    maxTravelDistance,
    isListed,
    hideHourlyRate = false,
    onEditSuccess,
    onReject,
    trigger
}: EditEmployeeDialogProps) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<"profile" | "hourly-rate">("profile");

    const { isAdmin, isSuperAdmin } = useAuth();
    const isCompanyAdmin = isAdmin || isSuperAdmin;
    const canEditRates = isCompanyAdmin && !hideHourlyRate;

    // Rates & Financials State
    const [basePay, setBasePay] = useState(basePayRate !== undefined && basePayRate !== null ? String(basePayRate) : "");
    const [laborBurden, setLaborBurden] = useState(laborBurdenRate !== undefined && laborBurdenRate !== null ? String(laborBurdenRate) : "");
    const [markup, setMarkup] = useState(markupRate !== undefined && markupRate !== null ? String(markupRate) : "");
    const [lendingRate, setLendingRate] = useState(currentRate !== undefined && currentRate !== null ? String(currentRate) : "");
    
    const [minShiftLength, setMinShiftLength] = useState("8");
    const [selectedRole, setSelectedRole] = useState(currentRole || "worker");
    const { toast } = useToast();

    // Keydown preventer for non-numeric keys in currency inputs
    const preventInvalidKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (["e", "E", "+", "-", " "].includes(e.key)) {
            e.preventDefault();
        }
    };

    // Clean currency / numeric string: only allows digits and at most one decimal point with up to 2 decimal places
    const cleanNumber = (val: string): string => {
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

    // Auto-compute Lending Rate when Base + Burden + Markup change
    const handleBaseChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setBasePay(cleaned);
        const b = parseFloat(cleaned) || 0;
        const l = parseFloat(laborBurden) || 0;
        const m = parseFloat(markup) || 0;
        if (b > 0 || l > 0 || m > 0) {
            setLendingRate((b + l + m).toFixed(2));
        }
    };

    const handleBurdenChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setLaborBurden(cleaned);
        const b = parseFloat(basePay) || 0;
        const l = parseFloat(cleaned) || 0;
        const m = parseFloat(markup) || 0;
        if (b > 0 || l > 0 || m > 0) {
            setLendingRate((b + l + m).toFixed(2));
        }
    };

    const handleMarkupChange = (val: string) => {
        const cleaned = cleanNumber(val);
        setMarkup(cleaned);
        const b = parseFloat(basePay) || 0;
        const l = parseFloat(laborBurden) || 0;
        const m = parseFloat(cleaned) || 0;
        if (b > 0 || l > 0 || m > 0) {
            setLendingRate((b + l + m).toFixed(2));
        }
    };

    const handleLendingRateChange = (val: string) => {
        setLendingRate(cleanNumber(val));
    };

    const handleSave = async (e: React.FormEvent, shouldApprove: boolean = false) => {
        e.preventDefault();
        setLoading(true);

        try {
            const finalRate = parseFloat(lendingRate);
            const response = await fetch('/api/employees/edit', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    workerId: employeeId,
                    role: selectedRole,
                    minimum_shift_length_hours: parseInt(minShiftLength),
                    hourly_rate: isCompanyAdmin && !isNaN(finalRate) ? finalRate : undefined,
                    base_pay_rate: isCompanyAdmin && basePay ? parseFloat(basePay) : undefined,
                    labor_burden_rate: isCompanyAdmin && laborBurden ? parseFloat(laborBurden) : undefined,
                    markup_rate: isCompanyAdmin && markup ? parseFloat(markup) : undefined,
                    approve: shouldApprove,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to update employee details');
            }

            toast({
                title: shouldApprove ? "Employee Approved & Ready to List ✓" : "Employee Verified & Saved ✓",
                description: shouldApprove 
                    ? `${employeeName}'s profile has been approved! You can now list them on the marketplace.`
                    : `${employeeName}'s profile and lending rates have been updated.`,
                variant: "success"
            });

            setOpen(false);
            if (onEditSuccess) {
                onEditSuccess();
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to update employee. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {trigger && isValidElement(trigger) ? (
                cloneElement(trigger as React.ReactElement<any>, {
                    onSelect: (e: any) => {
                        e.preventDefault();
                        setOpen(true);
                        if ((trigger as React.ReactElement<any>).props.onSelect) {
                            (trigger as React.ReactElement<any>).props.onSelect(e);
                        }
                    },
                    onClick: (e: any) => {
                        setOpen(true);
                        if ((trigger as React.ReactElement<any>).props.onClick) {
                            (trigger as React.ReactElement<any>).props.onClick(e);
                        }
                    }
                })
            ) : (
                <DialogTrigger asChild>
                    <Button variant="ghost" size="sm" className=" hover:text-primary h-8 w-8 p-0" title="Edit Employee">
                        <PenSquare size={16} />
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <form onSubmit={handleSave}>
                    <DialogHeader>
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="h-12 w-12 rounded-full overflow-hidden bg-gray-100 border border-card-border flex items-center justify-center shrink-0">
                                    {photoUrl ? (
                                        <img 
                                            src={photoUrl} 
                                            alt={employeeName} 
                                            className="h-full w-full object-cover" 
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(employeeName)}&background=1f2937&color=fff&bold=true`;
                                            }}
                                        />
                                    ) : (
                                        <User className="h-6 w-6 text-text-tertiary" />
                                    )}
                                </div>
                                <div>
                                    <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                        {employeeName}
                                        <Badge variant="outline" className={`text-xs ${isListed ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                                            {isListed ? 'Listed on Marketplace' : 'Unlisted'}
                                        </Badge>
                                    </DialogTitle>
                                    <DialogDescription className="text-xs text-text-secondary">
                                        {email || 'Company Employee'}
                                    </DialogDescription>
                                </div>
                            </div>
                            <Link
                                href={`/app/employee/${employeeId}`}
                                prefetch={true}
                                onClick={() => setOpen(false)}
                                className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0"
                            >
                                Open Full Details <ExternalLink size={12} />
                            </Link>
                        </div>

                        {/* ── Tab Navigation (Segmented Control) ── */}
                        <div className="mt-4 flex items-center p-1 bg-gray-100/90 rounded-lg w-fit border border-gray-200/80">
                            <button
                                type="button"
                                onClick={() => setActiveTab("profile")}
                                className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all ${
                                    activeTab === "profile"
                                        ? "bg-white text-gray-900 shadow-xs"
                                        : "text-text-secondary hover:text-gray-900"
                                }`}
                            >
                                <Briefcase size={13} className={activeTab === "profile" ? "text-primary" : "text-gray-500"} />
                                Profile Review
                            </button>
                            {canEditRates && (
                                <button
                                    type="button"
                                    onClick={() => setActiveTab("hourly-rate")}
                                    className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all ${
                                        activeTab === "hourly-rate"
                                            ? "bg-white text-gray-900 shadow-xs"
                                            : "text-text-secondary hover:text-gray-900"
                                    }`}
                                >
                                    <DollarSign size={13} className={activeTab === "hourly-rate" ? "text-primary" : "text-gray-500"} />
                                    Hourly Rate
                                </button>
                            )}
                        </div>
                    </DialogHeader>

                    <div className="py-4 space-y-5">
                        {!primaryRole?.role_name && (
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5">
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                    <p className="text-xs font-bold text-amber-900">Missing Primary Role</p>
                                    <p className="text-xs text-amber-700">
                                        This employee has not selected a Primary Trade &amp; Role in their profile. They must complete their trade selection before their profile can be approved.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* ─── TAB 1: Profile Review (self-assessment, read-only) ─── */}
                        {activeTab === "profile" && (
                            <div className="space-y-4">
                                <div className="bg-gray-50/80 rounded-lg p-4 border border-card-border space-y-3">
                                    <div className="flex items-center justify-between pb-2 border-b border-card-border/60">
                                        <span className="text-xs font-bold uppercase tracking-wider text-text-tertiary flex items-center gap-1.5">
                                            <Briefcase size={14} className="text-primary" />
                                            Skill &amp; Trade Assessment
                                        </span>
                                        {primaryRole?.years_of_experience !== undefined && (
                                            <span className="text-xs font-semibold text-gray-700">
                                                {primaryRole.years_of_experience} yrs experience
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                        <div>
                                            <span className="text-text-secondary block mb-0.5">Primary Trade / Role:</span>
                                            <span className="font-semibold text-gray-900">
                                                {primaryRole ? `${primaryRole.trade_name} › ${primaryRole.role_name}` : (trade || "Not specified")}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-text-secondary block mb-0.5">Location &amp; Radius:</span>
                                            <span className="font-semibold text-gray-900 flex items-center gap-1">
                                                <MapPin size={12} className="text-text-tertiary" />
                                                {homeZipCode || "Zip N/A"} {maxTravelDistance ? `(${maxTravelDistance} mi radius)` : ""}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Specialties & Skills */}
                                    {((primaryRole?.specialties && primaryRole.specialties.length > 0) || skills.length > 0) && (
                                        <div>
                                            <span className="text-text-secondary text-xs block mb-1.5">Specialties &amp; Skills:</span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {(primaryRole?.specialties || []).map((s: any, i: number) => (
                                                    <span key={i} className="px-2 py-0.5 text-[11px] font-medium bg-blue-50 text-blue-700 rounded-md border border-blue-200">
                                                        {typeof s === 'string' ? s : s.name}
                                                    </span>
                                                ))}
                                                {skills.map((skill, i) => {
                                                    const label = typeof skill === 'string' ? skill : (skill as any)?.name ?? '';
                                                    return label ? (
                                                        <span key={`skill-${i}`} className="px-2 py-0.5 text-[11px] font-medium bg-gray-100 text-gray-700 rounded-md border border-gray-200">
                                                            {label}
                                                        </span>
                                                    ) : null;
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Certifications */}
                                    {certifications && certifications.length > 0 && (
                                        <div>
                                            <span className="text-text-secondary text-xs block mb-1.5 flex items-center gap-1">
                                                <Award size={12} className="text-amber-600" />
                                                Certifications &amp; Licenses:
                                            </span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {certifications.map((cert: any, i: number) => (
                                                    <span key={i} className="px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-800 rounded-md border border-amber-200">
                                                        {typeof cert === 'string' ? cert : (cert.name || cert.certification_name || 'Certification')}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Tools & Equipment */}
                                    {toolsEquipment && (
                                        <div className="text-xs">
                                            <span className="text-text-secondary block mb-0.5 flex items-center gap-1">
                                                <Wrench size={12} className="text-text-tertiary" />
                                                Tools &amp; Equipment Provided:
                                            </span>
                                            <p className="text-gray-800 italic">{toolsEquipment}</p>
                                        </div>
                                    )}
                                </div>

                                <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg flex items-center justify-between">
                                    <span className="text-xs text-blue-900 font-medium">Need to edit full profile details, add secondary roles, or view files?</span>
                                    <Link
                                        href={`/app/employee/${employeeId}`}
                                        prefetch={true}
                                        onClick={() => setOpen(false)}
                                        className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                                    >
                                        Open Full Details <ExternalLink size={12} />
                                    </Link>
                                </div>
                            </div>
                        )}

                        {/* ─── TAB 2: Hourly Rate (Admin-Only — never shown to employee) ─── */}
                        {!hideHourlyRate && activeTab === "hourly-rate" && (
                            <div className="space-y-5">
                                {/* Lending Rate Breakdown */}
                                <div className="bg-white rounded-lg p-4 border border-card-border shadow-xs space-y-3">
                                    <div className="flex items-center justify-between pb-2 border-b border-card-border/60">
                                        <span className="text-xs font-bold uppercase tracking-wider text-text-tertiary flex items-center gap-1.5">
                                            <Calculator size={14} className="text-emerald-600" />
                                            Lending Rate Breakdown
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <Label htmlFor="base_pay" className="text-xs text-text-secondary">Base Hourly Rate</Label>
                                            <div className="relative mt-1">
                                                <span className="absolute left-2.5 top-2 text-text-tertiary text-xs">$</span>
                                                <Input
                                                    id="base_pay"
                                                    type="text"
                                                    inputMode="decimal"
                                                    placeholder="0.00"
                                                    value={basePay}
                                                    onKeyDown={preventInvalidKeys}
                                                    onChange={(e) => handleBaseChange(e.target.value)}
                                                    className="h-8 pl-6 text-xs bg-white"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <Label htmlFor="labor_burden" className="text-xs text-text-secondary">Labor Burden ($/hr)</Label>
                                            <div className="relative mt-1">
                                                <span className="absolute left-2.5 top-2 text-text-tertiary text-xs">$</span>
                                                <Input
                                                    id="labor_burden"
                                                    type="text"
                                                    inputMode="decimal"
                                                    placeholder="0.00"
                                                    value={laborBurden}
                                                    onKeyDown={preventInvalidKeys}
                                                    onChange={(e) => handleBurdenChange(e.target.value)}
                                                    className="h-8 pl-6 text-xs bg-white"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <Label htmlFor="markup" className="text-xs text-text-secondary">Markup ($/hr)</Label>
                                            <div className="relative mt-1">
                                                <span className="absolute left-2.5 top-2 text-text-tertiary text-xs">$</span>
                                                <Input
                                                    id="markup"
                                                    type="text"
                                                    inputMode="decimal"
                                                    placeholder="0.00"
                                                    value={markup}
                                                    onKeyDown={preventInvalidKeys}
                                                    onChange={(e) => handleMarkupChange(e.target.value)}
                                                    className="h-8 pl-6 text-xs bg-white"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Total Lending Rate Result Banner */}
                                    <div className="mt-3 p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center justify-between">
                                        <div>
                                            <span className="text-xs font-semibold text-emerald-900 block">Total Lending Rate ($/hr)</span>
                                            <span className="text-[11px] text-emerald-700">Calculated Marketplace Lending Rate (Base + Burden + Markup)</span>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <span className="text-lg font-bold text-emerald-800">$</span>
                                            <Input
                                                id="hourly_rate"
                                                type="text"
                                                inputMode="decimal"
                                                value={lendingRate}
                                                onKeyDown={preventInvalidKeys}
                                                onChange={(e) => handleLendingRateChange(e.target.value)}
                                                placeholder="0.00"
                                                className="h-9 w-24 text-right font-bold text-sm bg-white border-emerald-300 text-emerald-900"
                                                required
                                            />
                                            <span className="text-xs text-emerald-700 font-medium">/hr</span>
                                        </div>
                                    </div>
                                </div>

                                {/* ─── Role & Shift Settings ─── */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="user_role" className="text-xs font-semibold text-gray-700">User Role</Label>
                                        <Select value={selectedRole} onValueChange={setSelectedRole}>
                                            <SelectTrigger className="h-9 text-xs bg-white">
                                                <SelectValue placeholder="Select role" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="worker">Field Worker</SelectItem>
                                                <SelectItem value="supervisor">Field Supervisor</SelectItem>
                                                <SelectItem value="manager">Office Manager</SelectItem>
                                                <SelectItem value="admin">Admin</SelectItem>
                                                <SelectItem value="member" disabled className="opacity-50 cursor-not-allowed">Member (Disabled)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="shift_length" className="text-xs font-semibold text-gray-700">Minimum Shift Length (Hours)</Label>
                                        <Select value={minShiftLength} onValueChange={setMinShiftLength}>
                                            <SelectTrigger className="h-9 text-xs bg-white">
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
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="border-t border-card-border pt-4 flex flex-col sm:flex-row items-center justify-between gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                            <X className="mr-1.5 h-3.5 w-3.5" /> Cancel
                        </Button>
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                            {onReject && (
                                <Button 
                                    type="button" 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => {
                                        setOpen(false);
                                        onReject();
                                    }}
                                    className="font-semibold text-red-600 border-red-200 hover:bg-red-50"
                                >
                                    <X className="mr-1.5 h-3.5 w-3.5" /> Reject
                                </Button>
                            )}
                            <Button 
                                type="button" 
                                size="sm" 
                                disabled={loading || !lendingRate || !primaryRole?.role_name} 
                                onClick={(e) => handleSave(e, true)}
                                title={!primaryRole?.role_name ? "Worker must select a Primary Role before approval" : undefined}
                                className={`font-semibold shadow-xs text-white ${
                                    !primaryRole?.role_name 
                                        ? "bg-gray-300 text-gray-500 cursor-not-allowed hover:bg-gray-300" 
                                        : "bg-emerald-600 hover:bg-emerald-700"
                                }`}
                            >
                                {loading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
                                Approve
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
