"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Loader2, UserCircle, Briefcase, Navigation, CalendarDays, Shield, Calculator, DollarSign, Star, AlertTriangle, CheckCircle2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import WorkerProfileLoading from "./loading";
import { useState, useEffect } from "react";
import useSWR, { mutate } from "swr";
import { motion } from "framer-motion";
import { fetcher } from "@/lib/swr-fetcher";
import { useToast } from "@/components/ui/use-toast";

type TabType = "General" | "My Job" | "Marketplace Preferences" | "Availability";

export default function EmployeeProfileUnifiedPage() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();
    const userId = typeof params.id === "string" ? params.id : "";

    const { data, isLoading, error } = useSWR(
        userId ? `/api/employees/${userId}` : null, fetcher
    );

    const employee = data?.employee;

    const initialTabParam = searchParams.get("tab");
    const getInitialTab = (): TabType => {
        if (initialTabParam === "My Job" || initialTabParam === "my-job") return "My Job";
        if (initialTabParam === "Marketplace Preferences" || initialTabParam === "marketplace") return "Marketplace Preferences";
        if (initialTabParam === "Availability" || initialTabParam === "availability") return "Availability";
        return "General";
    };

    const [activeTab, setActiveTab] = useState<TabType>(getInitialTab());

    // Admin Rates & Controls State
    const [selectedRole, setSelectedRole] = useState("worker");
    const [basePay, setBasePay] = useState("");
    const [laborBurden, setLaborBurden] = useState("");
    const [markup, setMarkup] = useState("");
    const [lendingRate, setLendingRate] = useState("");
    const [longTermEligible, setLongTermEligible] = useState(false);
    const [shiftsWorked, setShiftsWorked] = useState("");
    const [onTimeRating, setOnTimeRating] = useState("");
    const [overallRating, setOverallRating] = useState("");
    const [savingRates, setSavingRates] = useState(false);

    useEffect(() => {
        if (!employee) return;
        const currentRoles = Array.isArray(employee.roles) ? employee.roles : [];
        const canonicalRole = currentRoles.find((r: string) => ['admin', 'manager', 'supervisor', 'worker'].includes(r.toLowerCase())) || 'worker';
        setSelectedRole(canonicalRole.toLowerCase());
        
        setBasePay(employee.base_pay_rate ? String(employee.base_pay_rate) : "");
        setLaborBurden(employee.labor_burden_rate ? String(employee.labor_burden_rate) : "");
        setMarkup(employee.markup_rate ? String(employee.markup_rate) : "");
        setLendingRate(employee.hourly_rate ? String(employee.hourly_rate) : "");
        setLongTermEligible(employee.long_term_eligible || false);
        setShiftsWorked(employee.shifts_worked != null ? String(employee.shifts_worked) : "");
        setOnTimeRating(employee.on_time_rating != null ? String(employee.on_time_rating) : "");
        setOverallRating(employee.overall_rating != null ? String(employee.overall_rating) : "");
    }, [employee]);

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

    const handleSaveAdminControls = async (shouldApprove = false) => {
        setSavingRates(true);
        try {
            const finalRate = parseFloat(lendingRate);
            const res = await fetch("/api/employees/edit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    workerId: userId,
                    role: selectedRole,
                    hourly_rate: isNaN(finalRate) ? undefined : finalRate,
                    base_pay_rate: basePay ? parseFloat(basePay) : undefined,
                    labor_burden_rate: laborBurden ? parseFloat(laborBurden) : undefined,
                    markup_rate: markup ? parseFloat(markup) : undefined,
                    long_term_eligible: longTermEligible,
                    shifts_worked: shiftsWorked ? parseInt(shiftsWorked) : undefined,
                    on_time_rating: onTimeRating ? parseInt(onTimeRating) : undefined,
                    overall_rating: overallRating ? parseFloat(overallRating) : undefined,
                    approve: shouldApprove,
                })
            });

            if (!res.ok) {
                const json = await res.json();
                throw new Error(json.error || "Failed to update financial settings");
            }

            await mutate(`/api/employees/${userId}`);
            toast({
                title: shouldApprove ? "Employee Approved ✓" : "Admin Settings Saved ✓",
                description: shouldApprove ? `${employee?.name} has been approved.` : "Lending rates & permissions saved.",
                variant: "success"
            });
        } catch (err: any) {
            toast({ title: "Save Failed", description: err.message, variant: "destructive" });
        } finally {
            setSavingRates(false);
        }
    };

    const handleTabChange = (tabName: TabType) => {
        setActiveTab(tabName);
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", tabName);
        router.push(`?${params.toString()}`, { scroll: false });
    };

    const activeFormId = 
        activeTab === "General" ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        (activeTab === "Marketplace Preferences") ? "profile-preferences-form" :
        "";

    const initialRole = (employee?.roles || []).find((r: string) => ['admin', 'manager', 'supervisor', 'worker'].includes(r.toLowerCase())) || 'worker';
    const isAdminControlsDirty = Boolean(
        employee && (
            selectedRole !== initialRole ||
            basePay !== (employee.base_pay_rate ? String(employee.base_pay_rate) : "") ||
            laborBurden !== (employee.labor_burden_rate ? String(employee.labor_burden_rate) : "") ||
            markup !== (employee.markup_rate ? String(employee.markup_rate) : "") ||
            lendingRate !== (employee.hourly_rate ? String(employee.hourly_rate) : "") ||
            longTermEligible !== (employee.long_term_eligible || false)
        )
    );

    useEffect(() => {
        if (isAdminControlsDirty && typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: true } }));
        }
    }, [isAdminControlsDirty]);

    // Listen to global header Save Profile button clicks
    useEffect(() => {
        const handleSave = async () => {
            if (activeTab === "General" && isAdminControlsDirty) {
                await handleSaveAdminControls(false);
            }
            if (activeFormId) {
                const activeForm = document.getElementById(activeFormId) as HTMLFormElement;
                if (activeForm) {
                    activeForm.requestSubmit();
                }
            }
        };
        const handleCancel = () => {
            router.push("/app/employees");
        };
        window.addEventListener("triggerEmployeeProfileSave", handleSave);
        window.addEventListener("triggerEmployeeProfileCancel", handleCancel);
        return () => {
            window.removeEventListener("triggerEmployeeProfileSave", handleSave);
            window.removeEventListener("triggerEmployeeProfileCancel", handleCancel);
        };
    }, [activeFormId, activeTab, isAdminControlsDirty, router, selectedRole, basePay, laborBurden, markup, lendingRate, longTermEligible]);

    if (isLoading) {
        return <WorkerProfileLoading />;
    }

    if (error || !employee) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
                <p className="text-text-secondary">Employee not found.</p>
                <Link href="/app/employees" className="inline-flex items-center text-sm font-semibold text-primary hover:underline">
                    <ChevronLeft size={16} className="mr-1" /> Back to Employees
                </Link>
            </div>
        );
    }

    const isListed = employee.deployment_status === "Listed";

    const tabs = [
        { name: "General" as TabType, icon: UserCircle },
        { name: "My Job" as TabType, icon: Briefcase },
        { name: "Marketplace Preferences" as TabType, icon: Navigation },
        { name: "Availability" as TabType, icon: CalendarDays },
    ];

    return (
        <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="w-full flex flex-col space-y-6 max-w-4xl mx-auto pb-16"
        >
            {/* Top Bar: Back Button & Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <Link 
                    href="/app/employees"
                    prefetch={true}
                    className="flex items-center text-sm font-semibold text-text-secondary hover:text-gray-900 transition-colors w-fit cursor-pointer"
                >
                    <ChevronLeft size={16} className="mr-1" />
                    Back to Employees
                </Link>

                <div className="flex items-center gap-2">
                    <Badge variant="outline" className={`text-xs ${isListed ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                        {isListed ? 'Listed on Marketplace' : 'Unlisted'}
                    </Badge>
                    <Badge variant="outline" className="text-xs capitalize bg-blue-50 text-blue-700 border-blue-200">
                        {selectedRole} Role
                    </Badge>
                </div>
            </div>

            {/* Tab Navigation (Segmented Control matching My Profile) */}
            <div className="flex items-center p-1 bg-gray-100 rounded-xl w-full sm:w-fit border border-gray-200/80 overflow-x-auto">
                <nav className="flex space-x-1 min-w-max">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.name;
                        return (
                            <button
                                key={tab.name}
                                onClick={() => handleTabChange(tab.name)}
                                className={`px-4 py-2 flex items-center text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                                    isActive
                                        ? "bg-white text-gray-900 shadow-xs"
                                        : "text-text-secondary hover:text-gray-900"
                                }`}
                            >
                                <tab.icon size={15} className={`mr-2 ${isActive ? "text-primary" : "text-gray-500"}`} />
                                {tab.name}
                            </button>
                        );
                    })}
                </nav>
            </div>

            {/* ─── TAB 1: General (Identical GeneralProfileTab UI + Admin Financials) ─── */}
            {activeTab === "General" && (
                <div className="space-y-6">
                    <GeneralProfileTab
                        targetUserId={userId}
                        initialData={{
                            id: userId,
                            email: employee.email || "",
                            full_name: employee.name || "",
                            phone: employee.phone || "",
                            avatar_url: employee.photo_url || "",
                            home_city: employee.home_city || "",
                            home_state: employee.home_state || "",
                            home_zip_code: employee.home_zip_code || "",
                            lat: employee.lat,
                            lng: employee.lng,
                            languages: employee.languages || [{ name: "English", proficiency: "Fluent / Professional" }],
                        }}
                    >
                        {/* Admin Financial & Metric Controls Card */}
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
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="employee-role" className="text-xs font-semibold text-gray-700">
                                            Company Dashboard Role
                                        </Label>
                                        <Select value={selectedRole} onValueChange={setSelectedRole}>
                                            <SelectTrigger id="employee-role" className="h-9 text-sm bg-white cursor-pointer">
                                                <SelectValue placeholder="Select a role" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="worker">Field Worker — Personal dashboard &amp; time clock</SelectItem>
                                                <SelectItem value="supervisor">Field Supervisor — Shift check-ins &amp; verify hours</SelectItem>
                                                <SelectItem value="manager">Office Manager — Manage employees &amp; bookings</SelectItem>
                                                <SelectItem value="admin">Admin — Full company administration</SelectItem>
                                                <SelectItem value="member">Member — Read-only viewer</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <p className="text-[11px] text-text-tertiary">Defines their dashboard permissions and access level.</p>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="long-term-booking" className="text-xs font-semibold text-gray-700">
                                            Long-Term Booking
                                        </Label>
                                        <div className="h-9 px-3 bg-white rounded-md border border-input flex items-center justify-between">
                                            <span className="text-xs font-medium text-gray-700">Eligible for weekly / monthly</span>
                                            <Switch id="long-term-booking" checked={longTermEligible} onCheckedChange={setLongTermEligible} />
                                        </div>
                                        <p className="text-[11px] text-text-tertiary">Allow borrowers to book on weekly or monthly basis.</p>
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
                                                    type="number" step="0.01" min="0" placeholder="25.00"
                                                    value={basePay} onChange={e => handleBaseChange(e.target.value)}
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
                                                    type="number" step="0.01" min="0" placeholder="5.00"
                                                    value={laborBurden} onChange={e => handleBurdenChange(e.target.value)}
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
                                                    type="number" step="0.01" min="0" placeholder="10.00"
                                                    value={markup} onChange={e => handleMarkupChange(e.target.value)}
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
                                                type="number" step="0.01" min="0.01" placeholder="40.00"
                                                value={lendingRate} onChange={e => setLendingRate(e.target.value)}
                                                className="pl-7 h-9 text-sm font-bold bg-white text-primary border-primary/40 shadow-xs"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </GeneralProfileTab>
                </div>
            )}

            {/* ─── TAB 2: My Job (Identical JobProfileTab with 5-section credentials & skills) ─── */}
            {activeTab === "My Job" && (
                <JobProfileTab
                    userId={userId}
                    initialData={{
                        trade: employee.trade || "",
                    }}
                />
            )}

            {/* ─── TAB 3: Marketplace Preferences (Identical MarketplacePreferencesTab) ─── */}
            {activeTab === "Marketplace Preferences" && (
                <div className="space-y-6">
                    <MarketplacePreferencesTab
                        targetUserId={userId}
                        initialData={{
                            travel_radius_miles: employee.travel_radius_miles || 50,
                            earliest_start_time: employee.earliest_start_time || "06:00",
                            latest_end_time: employee.latest_end_time || "17:00",
                            tools_equipment: employee.tools_equipment || "",
                        }}
                    />
                </div>
            )}

            {/* ─── TAB 4: Availability (Dedicated Calendar Interface) ─── */}
            {activeTab === "Availability" && (
                <div className="space-y-6">
                    <WorkerAvailabilityCalendar workerId={userId} />
                </div>
            )}
        </motion.div>
    );
}
