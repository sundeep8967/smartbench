"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Save, Zap, Clock, Moon, CalendarDays, Globe, UserCheck, ShieldCheck } from "lucide-react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const TIMEZONES = [
    { value: "America/New_York",     label: "Eastern Time (ET) — New York" },
    { value: "America/Chicago",      label: "Central Time (CT) — Chicago" },
    { value: "America/Denver",       label: "Mountain Time (MT) — Denver" },
    { value: "America/Phoenix",      label: "Mountain Time (no DST) — Phoenix" },
    { value: "America/Los_Angeles",  label: "Pacific Time (PT) — Los Angeles" },
    { value: "America/Anchorage",    label: "Alaska Time — Anchorage" },
    { value: "Pacific/Honolulu",     label: "Hawaii Time — Honolulu" },
];

interface Manager {
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    roles: string[];
}

interface MarketplaceSettingsTabProps {
    company: any;
    onSaved?: () => void;
}

function Toggle({ value, onChange, activeColor = "bg-primary" }: { value: boolean; onChange: (v: boolean) => void; activeColor?: string }) {
    return (
        <button
            type="button"
            onClick={() => onChange(!value)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${value ? activeColor : "bg-gray-300"}`}
        >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${value ? "translate-x-6" : "translate-x-1"}`} />
        </button>
    );
}

export function MarketplaceSettingsTab({ company, onSaved }: MarketplaceSettingsTabProps) {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    const [managers, setManagers] = useState<Manager[]>([]);
    const [loadingManagers, setLoadingManagers] = useState(true);

    // Form state
    const [sameDayOptIn, setSameDayOptIn]     = useState<boolean>(company?.same_day_opt_in ?? false);
    const [longTermOptIn, setLongTermOptIn]   = useState<boolean>(company?.long_term_opt_in ?? false);
    const [businessStart, setBusinessStart]   = useState<string>(company?.business_hours_start?.slice(0, 5) ?? "05:00");
    const [businessEnd, setBusinessEnd]       = useState<string>(company?.business_hours_end?.slice(0, 5) ?? "16:00");
    const [quietStart, setQuietStart]         = useState<string>(company?.quiet_hours_start?.slice(0, 5) ?? "20:00");
    const [quietEnd, setQuietEnd]             = useState<string>(company?.quiet_hours_end?.slice(0, 5) ?? "05:00");
    const [timezone, setTimezone]             = useState<string>(company?.timezone ?? "America/Chicago");
    const [managerDelegationId, setManagerDelegationId] = useState<string>(company?.manager_delegation_id ?? "__none__");
    const [delegateEmployeeInsurance, setDelegateEmployeeInsurance] = useState<boolean>(company?.delegate_employee_insurance_verification ?? false);

    // Load managers for the delegation dropdown
    useEffect(() => {
        async function fetchManagers() {
            if (!company?.id) return;
            setLoadingManagers(true);
            const supabase = createClient();
            const { data } = await supabase
                .from("company_members")
                .select("id, user_id, roles, users(full_name, email)")
                .eq("company_id", company.id)
                .eq("status", "Active")
                .in("roles", [["manager"], ["admin"], ["superadmin"]]);

            if (data) {
                const mapped: Manager[] = data.map((m: any) => ({
                    id: m.id,
                    user_id: m.user_id,
                    full_name: m.users?.full_name || "Unknown",
                    email: m.users?.email || "",
                    roles: m.roles,
                }));
                setManagers(mapped);
            }
            setLoadingManagers(false);
        }
        fetchManagers();
    }, [company?.id]);

    const handleSave = async () => {
        if (!company?.id) return;
        setSaving(true);
        try {
            const res = await fetch("/api/company/marketplace-settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    companyId: company.id,
                    same_day_opt_in: sameDayOptIn,
                    long_term_opt_in: longTermOptIn,
                    business_hours_start: businessStart + ":00",
                    business_hours_end: businessEnd + ":00",
                    quiet_hours_start: quietStart + ":00",
                    quiet_hours_end: quietEnd + ":00",
                    timezone,
                    manager_delegation_id: managerDelegationId === "__none__" ? null : managerDelegationId,
                    delegate_employee_insurance_verification: delegateEmployeeInsurance,
                }),
            });
            if (!res.ok) {
                const d = await res.json();
                throw new Error(d.error || "Failed to save");
            }
            toast({ title: "Marketplace Settings Saved ✓", description: "Your marketplace preferences have been updated.", variant: "success" });
            onSaved?.();
        } catch (err: any) {
            toast({ title: "Save Failed", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6 max-w-2xl">

            {/* ─── Timezone ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-sky-50 flex items-center justify-center">
                            <Globe className="h-4 w-4 text-sky-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Company Timezone</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Used to calculate the 4:00 PM booking cutoff, SLA windows, and quiet hours — all relative to your job site time
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <Select value={timezone} onValueChange={setTimezone}>
                        <SelectTrigger className="h-9 text-sm bg-white">
                            <SelectValue placeholder="Select timezone" />
                        </SelectTrigger>
                        <SelectContent>
                            {TIMEZONES.map(tz => (
                                <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </CardContent>
            </Card>

            {/* ─── Same-Day Opt-In ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-orange-50 flex items-center justify-center">
                            <Zap className="h-4 w-4 text-orange-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Same-Day Listings</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Allow your workers to appear in urgent same-day searches (posted after your business day cutoff)
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <div>
                            <p className="text-sm font-semibold text-gray-900">Enable Same-Day Opt-In</p>
                            <p className="text-xs text-text-secondary mt-0.5">Workers who individually opt-in will appear in same-day marketplace searches</p>
                        </div>
                        <Toggle value={sameDayOptIn} onChange={setSameDayOptIn} activeColor="bg-orange-500" />
                    </div>
                    {sameDayOptIn && (
                        <p className="text-xs text-orange-700 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2 mt-3">
                            ⚡ Same-Day is enabled company-wide. Individual workers still need to opt-in on their own profiles and set their arrival notice buffer.
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* ─── Long-Term Opt-In ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center">
                            <CalendarDays className="h-4 w-4 text-blue-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Long-Term Placements</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Allow your workers to be booked for continuous full-time placements (min. 1 week, 40 hrs/week, no set end date)
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <div>
                            <p className="text-sm font-semibold text-gray-900">Enable Long-Term Opt-In</p>
                            <p className="text-xs text-text-secondary mt-0.5">Workers who individually opt-in will appear in long-term placement searches</p>
                        </div>
                        <Toggle value={longTermOptIn} onChange={setLongTermOptIn} activeColor="bg-blue-500" />
                    </div>
                    {longTermOptIn && (
                        <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 mt-3">
                            📅 Long-Term is enabled. You retain a 3-business-day recall right to bring back any worker from a continuous placement at any time.
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* ─── Business Hours ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-green-50 flex items-center justify-center">
                            <Clock className="h-4 w-4 text-green-600" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Business Hours</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Bookings placed during these hours follow the 1-hour Standard SLA. Bookings after the cutoff trigger the 30-minute Same-Day SLA.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Business Day Starts</Label>
                            <Input type="time" value={businessStart} onChange={e => setBusinessStart(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 5:00 AM</p>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Business Day Ends (Cutoff)</Label>
                            <Input type="time" value={businessEnd} onChange={e => setBusinessEnd(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 4:00 PM — bookings after this are Same-Day</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ─── Quiet Hours ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                            <Moon className="h-4 w-4 text-indigo-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Quiet Hours</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Automated calls, SMS, and IVR alerts are paused during these hours. SLA clocks also pause and resume at your Business Hours start.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Quiet Hours Start</Label>
                            <Input type="time" value={quietStart} onChange={e => setQuietStart(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 8:00 PM</p>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Quiet Hours End</Label>
                            <Input type="time" value={quietEnd} onChange={e => setQuietEnd(e.target.value)} className="h-9 text-sm bg-white" />
                            <p className="text-[10px] text-text-tertiary">Default: 5:00 AM</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ─── Manager Delegation ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-violet-50 flex items-center justify-center">
                            <UserCheck className="h-4 w-4 text-violet-500" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Notification Delegate (Manager)</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Optionally assign a manager to receive ALL platform SMS, Push, and IVR notifications instead of the company owner. The owner is bypassed entirely when set.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                    {loadingManagers ? (
                        <div className="flex items-center gap-2 text-xs text-text-secondary">
                            <Loader2 size={12} className="animate-spin" /> Loading managers...
                        </div>
                    ) : (
                        <Select value={managerDelegationId} onValueChange={setManagerDelegationId}>
                            <SelectTrigger className="h-9 text-sm bg-white">
                                <SelectValue placeholder="No delegation — Owner receives all notifications" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__none__">No delegation — Owner receives all notifications</SelectItem>
                                {managers.map(m => (
                                    <SelectItem key={m.id} value={m.id}>
                                        {m.full_name} ({m.roles.join(", ")}) — {m.email}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    {managerDelegationId && managerDelegationId !== "__none__" && (
                        <p className="text-xs text-violet-700 bg-violet-50 border border-violet-100 rounded-lg px-3 py-2">
                            👤 All booking notifications, SMS alerts, and IVR calls will be routed to this manager's phone. The owner will not receive direct notifications.
                        </p>
                    )}
                    {(!managerDelegationId || managerDelegationId === "__none__") && managers.length === 0 && !loadingManagers && (
                        <p className="text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
                            No managers found. Add team members with the Manager or Admin role to enable delegation.
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* ─── Employee COI Delegation ─── */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center">
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-gray-900">Employee COI Verification Delegation</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Allow the dispatched worker to perform the administrative insurance check (COI, Workers' Comp, AEE). Owner/Manager are still notified concurrently.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <div>
                            <p className="text-sm font-semibold text-gray-900">Delegate Insurance Check to Worker</p>
                            <p className="text-xs text-text-secondary mt-0.5">
                                Worker confirms: (1) Policy Active, (2) GL Limits, (3) Workers' Comp, (4) Blanket AEE — against the borrower's uploaded PDF
                            </p>
                        </div>
                        <Toggle value={delegateEmployeeInsurance} onChange={setDelegateEmployeeInsurance} activeColor="bg-emerald-500" />
                    </div>
                    {delegateEmployeeInsurance && (
                        <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2 mt-3">
                            ✅ Workers can approve dispatch bookings. The Owner/Manager will still receive concurrent notifications and can approve on the worker's behalf if needed.
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* ─── Save Button ─── */}
            <div className="flex justify-end pt-2">
                <Button onClick={handleSave} disabled={saving} size="sm" className="gap-2">
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Save Marketplace Settings
                </Button>
            </div>
        </div>
    );
}
