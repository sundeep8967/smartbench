"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
    Building2,
    Wallet,
    Shield,
    Users,
    Bell,
    Check,
    AlertTriangle,
    Clock,
    UserCircle,
    FileText,
    Loader2,
    CreditCard,
} from "lucide-react";
import { WorkerProfileForm } from "./worker-profile-form";
import { WorkerSkillsForm } from "./worker-skills-form";
import { InsuranceVault } from "./insurance-vault";
import { LenderPoliciesForm } from "./lender-policies-form";
import { NotificationPreferencesForm } from "./notification-preferences";
import WorkerAvailabilityCalendar from "./worker-availability-calendar";
import { DeleteAccountModal } from "./delete-account-modal";
import { SubscriptionManagement } from "@/components/dashboard/settings/subscription-management";
import { createClient } from "@/lib/supabase/client";
import { updateCompanyProfileAction } from "./actions";
import { useSearchParams, useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import type { WorkerProfile } from "@/types";

export default function SettingsPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");

    // Initial tab based on URL or default
    const [activeTab, setActiveTab] = useState(tabParam || "Company Profile");
    const [profile, setProfile] = useState<any>(null);
    const [company, setCompany] = useState<any>(null);
    const [userPrefs, setUserPrefs] = useState<any>(null);
    const [stripeAccountId, setStripeAccountId] = useState<string | null>(null);
    const [isStripeFullyOnboarded, setIsStripeFullyOnboarded] = useState(false);
    const [stripeNeedsAction, setStripeNeedsAction] = useState(false);
    const [isLoadingStripe, setIsLoadingStripe] = useState(true);
    const [bankDetails, setBankDetails] = useState<{ last4: string, bankName: string } | null>(null);
    const [isConnectingStripe, setIsConnectingStripe] = useState(false);
    const [isSavingCompany, setIsSavingCompany] = useState(false);
    const [teamMembers, setTeamMembers] = useState<any[]>([]);
    const [loadingPage, setLoadingPage] = useState(true);
    const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
    const { toast } = useToast();

    // Update URL when tab changes
    const handleTabChange = (tabName: string) => {
        setActiveTab(tabName);
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", tabName);
        router.push(`?${params.toString()}`, { scroll: false });
    };

    const tabs = [
        { name: "Company Profile", icon: Building2 },
        { name: "My Profile", icon: UserCircle },
        { name: "Work Preferences", icon: Clock },
        { name: "Insurance", icon: Shield },
        { name: "Policies", icon: FileText },
        { name: "Banking & Payouts", icon: Wallet },
        { name: "Subscription", icon: CreditCard },
        { name: "Team Members", icon: Users },
        { name: "Notifications", icon: Bell },
    ];

    useEffect(() => {
        const fetchAll = async () => {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setLoadingPage(false); return; }

            const [profileRes, memberRes, prefsRes] = await Promise.all([
                supabase.from('worker_profiles').select('*').eq('user_id', user.id).single(),
                supabase.from('company_members').select('companies(*)').eq('user_id', user.id).eq('status', 'Active').single(),
                supabase.from('user_preferences').select('*').eq('user_id', user.id).maybeSingle(),
            ]);

            if (profileRes.data) setProfile(profileRes.data);
            if (prefsRes.data) setUserPrefs(prefsRes.data);

            if (memberRes.data?.companies) {
                const companiesData = Array.isArray(memberRes.data.companies) ? memberRes.data.companies[0] : memberRes.data.companies;
                if (companiesData) {
                    setCompany(companiesData);
                    setStripeAccountId(companiesData.stripe_account_id);

                    // Load team members
                    const { data: members } = await supabase
                        .from('company_members')
                        .select('id, user_id, roles, status, users(full_name, email, mobile_number)')
                        .eq('company_id', companiesData.id)
                        .order('created_at', { ascending: true });
                    setTeamMembers(members || []);

                    if (companiesData.stripe_account_id) {
                        try {
                            const statusRes = await fetch('/api/stripe/status');
                            if (statusRes.ok) {
                                const statusData = await statusRes.ok ? await statusRes.json() : null;
                                if (statusData) {
                                    setIsStripeFullyOnboarded(statusData.is_fully_onboarded);
                                    setStripeNeedsAction(statusData.needs_action);
                                    if (statusData.last4) setBankDetails({ last4: statusData.last4, bankName: statusData.bank_name || 'Bank Account' });

                                    // Dispatch custom event to notify layout alert to refresh
                                    window.dispatchEvent(new CustomEvent("smartbench:stripe_status_refresh"));
                                }
                            }
                        } catch { /* ignore */ }
                    }
                }
            }
            setIsLoadingStripe(false);
            setLoadingPage(false);
        };
        fetchAll();
    }, []);

    // Also handle browser back button/direct URL navigation
    useEffect(() => {
        if (tabParam && tabParam !== activeTab) {
            setActiveTab(tabParam);
        }
    }, [tabParam]);

    const handleConnectStripe = async () => {
        setIsConnectingStripe(true);
        try {
            const res = await fetch("/api/stripe/connect", { method: "POST" });
            const data = await res.json();
            if (data.url) window.location.href = data.url;
            else throw new Error(data.error || "Failed to connect");
        } catch (err: any) { alert(err.message); }
        finally { setIsConnectingStripe(false); }
    };

    const handleDevResetStripe = async () => {
        setIsLoadingStripe(true);
        setIsResetDialogOpen(false);
        try {
            const res = await fetch("/api/dev/stripe/reset", { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Reset failed");
            
            toast({ title: "Stripe Reset Success", description: data.message });
            setStripeAccountId(null);
            setIsStripeFullyOnboarded(false);
            setStripeNeedsAction(false);
            setBankDetails(null);
        } catch (err: any) {
            toast({ title: "Reset Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsLoadingStripe(false);
        }
    };

    const handleCompanySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!company?.id) return;
        setIsSavingCompany(true);
        try {
            const formData = new FormData(e.currentTarget);
            await updateCompanyProfileAction(company.id, {
                minimum_shift_length_hours: Number(formData.get("min_shift_length"))
            });
            toast({ title: "Settings Saved", description: "Company profile updated." });
            setCompany((prev: any) => ({ ...prev, minimum_shift_length_hours: Number(formData.get("min_shift_length")) }));
        } catch (error: any) {
            toast({ title: "Update Failed", description: error.message, variant: "destructive" });
        } finally { setIsSavingCompany(false); }
    };

    if (loadingPage) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
                <span className="ml-3 text-text-secondary">Loading settings...</span>
            </div>
        );
    }

    const ROLE_COLORS: Record<string, string> = {
        Admin: "bg-red-100 text-red-700 border-red-200",
        Manager: "bg-orange-100 text-orange-700 border-orange-200",
        Supervisor: "bg-primary/10 text-primary border-primary/20",
        "Field Worker": "bg-gray-100 text-text-secondary border-card-border",
    };

    return (
        <div className="w-full space-y-dynamic pt-2">
            {/* Tab Navigation */}
            <div className="border-b border-card-border overflow-x-auto">
                <nav className="flex space-x-1 min-w-max">
                    {tabs.map((tab) => (
                        <button
                            key={tab.name}
                            onClick={() => setActiveTab(tab.name)}
                            className={`pb-3 px-2 flex items-center text-sm font-medium border-b-2 transition-all whitespace-nowrap ${activeTab === tab.name
                                ? "border-primary text-primary"
                                : "border-transparent text-text-secondary hover:text-text-secondary hover:border-table-border"
                                }`}
                        >
                            <tab.icon size={15} className={`mr-1.5 ${activeTab === tab.name ? "text-primary" : "text-text-tertiary"}`} />
                            {tab.name}
                        </button>
                    ))}
                </nav>
            </div>

            {/* ─── Company Profile Tab ─── */}
            {activeTab === "Company Profile" && (
                <div className="grid gap-dynamic lg:grid-cols-3">
                    <div className="lg:col-span-2 space-y-dynamic">
                        <Card className="shadow-sm border-card-border">
                            <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                                <CardTitle className="text-base font-bold text-gray-900">Company Identity</CardTitle>
                                <p className="text-sm text-text-secondary">Update your company details and public information.</p>
                            </CardHeader>
                            <CardContent className="p-6">
                                <form onSubmit={handleCompanySubmit} className="space-y-6">
                                    <div className="flex items-center space-x-4">
                                        <div className="h-16 w-16 rounded-lg bg-orange-100 flex items-center justify-center text-2xl border border-orange-200 text-orange-600">
                                            <Building2 />
                                        </div>
                                        <Button type="button" variant="outline" size="sm" className="text-primary border-primary/20 hover:bg-primary/5">Upload Logo</Button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1">Company Name</label>
                                            <input name="name" type="text" defaultValue={company?.name || ""} className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1">EIN / Tax ID</label>
                                            <div className="relative">
                                                <input name="ein" type="text" defaultValue={company?.ein || ""} className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm md:pr-24" />
                                                <span className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 items-center text-xs text-green-600 font-medium"><Check size={12} className="mr-1" /> Verified</span>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1">Website</label>
                                            <input name="website" type="text" defaultValue={company?.website || ""} placeholder="https://" className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1">Phone Number</label>
                                            <input name="contact_phone" type="text" defaultValue={company?.contact_phone || ""} className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1">Minimum Shift Length (Hours)</label>
                                            <select name="min_shift_length" defaultValue={company?.minimum_shift_length_hours?.toString() || "8"} className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm bg-white">
                                                {[2, 3, 4, 5, 6, 7, 8].map(h => <option key={h} value={h}>{h} Hours</option>)}
                                            </select>
                                        </div>
                                    </div>
                                    <div className="pt-2 flex justify-end">
                                        <Button type="submit" disabled={isSavingCompany} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                                            {isSavingCompany ? "Saving..." : "Save Changes"}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>

                        <Card className="shadow-sm border-red-200 bg-red-50/30">
                            <CardHeader className="border-b border-red-100 pb-4">
                                <CardTitle className="text-base font-bold text-red-700">Danger Zone</CardTitle>
                            </CardHeader>
                            <CardContent className="p-6 flex items-center justify-between">
                                <div>
                                    <p className="font-bold text-gray-900">Close Account</p>
                                    <p className="text-sm text-text-secondary text-balance max-w-md">Deactivate your account and revoke your access immediately. Your data will be kept on record per our retention policies.</p>
                                </div>
                                <DeleteAccountModal />
                            </CardContent>
                        </Card>
                    </div>

                    {/* Payout Sidebar */}
                    <div className="space-y-dynamic">
                        <Card className="shadow-sm border-card-border">
                            <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                                <CardTitle className="text-base font-bold text-gray-900">Payout Method</CardTitle>
                            </CardHeader>
                            <CardContent className="p-6">
                                <div className="flex flex-col space-y-4 p-4 bg-purple-50 rounded-lg border border-purple-100">
                                    <div className="flex items-center">
                                        <div className="h-10 w-10 rounded bg-purple-100 flex items-center justify-center mr-4 shrink-0">
                                            <span className="text-purple-600 font-bold">S</span>
                                        </div>
                                        <div className="flex-1">
                                            {isLoadingStripe ? (
                                                <p className="text-sm text-text-secondary">Checking status...</p>
                                            ) : isStripeFullyOnboarded ? (
                                                <>
                                                    <p className="font-bold text-gray-900 flex items-center">Stripe Connected <Check size={14} className="ml-1 text-green-600" /></p>
                                                    {bankDetails && <p className="text-sm text-text-secondary">{bankDetails.bankName} ending in •••• {bankDetails.last4}</p>}
                                                </>
                                            ) : stripeNeedsAction ? (
                                                <>
                                                    <p className="font-bold text-gray-900">Action Required <AlertTriangle size={14} className="inline ml-1 text-yellow-500" /></p>
                                                    <p className="text-sm text-text-secondary">Finish onboarding to enable payouts.</p>
                                                </>
                                            ) : stripeAccountId ? (
                                                <>
                                                    <p className="font-bold text-gray-900 flex items-center text-primary">Verification in Progress <Clock size={14} className="ml-1" /></p>
                                                    <p className="text-sm text-text-secondary">Stripe is verifying your details.</p>
                                                </>
                                            ) : (
                                                <>
                                                    <p className="font-bold text-gray-900">Not Connected</p>
                                                    <p className="text-sm text-text-secondary">Connect to receive payouts.</p>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <Button
                                        size="sm"
                                        className={stripeAccountId && isStripeFullyOnboarded ? "text-purple-700 hover:bg-purple-100 w-full" : "bg-purple-600 hover:bg-purple-700 text-white w-full"}
                                        variant={stripeAccountId && isStripeFullyOnboarded ? "ghost" : "default"}
                                        onClick={handleConnectStripe}
                                        disabled={isConnectingStripe || isLoadingStripe}
                                    >
                                        {isConnectingStripe ? "Opening..." : stripeAccountId ? "Manage Stripe Account" : "Connect Stripe"}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            )}

            {/* ─── My Profile Tab ─── */}
            {activeTab === "My Profile" && (
                <WorkerSkillsForm
                    initialData={{
                        trade: profile?.trade,
                        skills: profile?.skills,
                        tools_equipment: profile?.tools_equipment,
                        languages: profile?.languages,
                        certifications: profile?.certifications,
                        photo_url: profile?.photo_url,
                    }}
                />
            )}

            {/* ─── Work Preferences Tab ─── */}
            {activeTab === "Work Preferences" && (
                <div className="space-y-dynamic">
                    <WorkerProfileForm initialData={profile || undefined} />
                    <WorkerAvailabilityCalendar />
                </div>
            )}

            {/* ─── Insurance Tab ─── */}
            {activeTab === "Insurance" && (
                <InsuranceVault companyId={company?.id} />
            )}

            {/* ─── Policies Tab ─── */}
            {activeTab === "Policies" && (
                <LenderPoliciesForm
                    companyId={company?.id}
                    initialData={{
                        break_policy_type: company?.break_policy_type,
                        break_duration_minutes: company?.break_duration_minutes,
                        break_required_after_hours: company?.break_required_after_hours,
                        break_policy_details: company?.break_policy_details,
                        lunch_policy_type: company?.lunch_policy_type,
                        lunch_duration_minutes: company?.lunch_duration_minutes,
                        lunch_required_after_hours: company?.lunch_required_after_hours,
                        ot_rate_type: company?.ot_rate_type,
                        ot_rule_daily: company?.ot_rule_daily,
                        ot_rule_weekly: company?.ot_rule_weekly,
                        ot_rule_weekend: company?.ot_rule_weekend,
                        trial_policy: company?.trial_policy,
                        no_show_fee_hours: company?.no_show_fee_hours,
                    }}
                />
            )}

            {/* ─── Banking & Payouts Tab ─── */}
            {activeTab === "Banking & Payouts" && (
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Banking & Payouts</CardTitle>
                        <p className="text-sm text-text-secondary">Manage your Stripe Connect account to receive employee lending payouts.</p>
                    </CardHeader>
                    <CardContent className="p-6">
                        <div className="flex flex-col space-y-4 p-6 bg-purple-50 rounded-lg border border-purple-100 max-w-md">
                            <div className="flex items-center gap-4">
                                <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                                    <span className="text-purple-600 font-bold text-xl">S</span>
                                </div>
                                <div>
                                    {isLoadingStripe ? (
                                        <p className="text-sm text-text-secondary">Checking Stripe status...</p>
                                    ) : isStripeFullyOnboarded ? (
                                        <>
                                            <p className="font-bold text-gray-900">Stripe Connected ✓</p>
                                            {bankDetails && <p className="text-sm text-text-secondary">{bankDetails.bankName} •••• {bankDetails.last4}</p>}
                                        </>
                                    ) : (
                                        <>
                                            <p className="font-bold text-gray-900">
                                                {stripeNeedsAction ? "Action Required" : stripeAccountId ? "Verification in Progress" : "Not Connected"}
                                            </p>
                                            <p className="text-sm text-text-secondary">
                                                {stripeNeedsAction ? "Finish Stripe setup to enable payouts." : stripeAccountId ? "Stripe is currently verifying your details." : "Connect your bank account to receive payouts."}
                                            </p>
                                        </>
                                    )}
                                </div>
                            </div>
                            <Button
                                className={isStripeFullyOnboarded ? "text-purple-700 hover:bg-purple-100" : "bg-purple-600 hover:bg-purple-700 text-white"}
                                variant={isStripeFullyOnboarded ? "ghost" : "default"}
                                onClick={handleConnectStripe}
                                disabled={isConnectingStripe}
                            >
                                {isConnectingStripe ? "Opening Stripe..." : isStripeFullyOnboarded ? "Manage Stripe Account" : "Connect Stripe"}
                            </Button>
                        </div>

                        {/* Developer Only Reset Tool */}
                        {process.env.NODE_ENV === 'development' && (
                            <div className="mt-8 pt-8 border-t border-gray-100 max-w-md">
                                <p className="text-xs font-bold text-red-600 uppercase tracking-wider mb-2">Developer Tools</p>
                                <div className="p-4 bg-red-50 rounded-lg border border-red-100">
                                    <p className="text-sm font-bold text-red-800 mb-1">Reset Stripe Connection</p>
                                    <p className="text-xs text-red-600 mb-4 leading-relaxed">
                                        Permanently clears the Stripe connection for this company in the database and attempts to delete the test Connect account. 
                                        Useful for testing the onboarding flow from scratch.
                                    </p>
                                    <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
                                        <DialogTrigger asChild>
                                            <Button 
                                                size="sm" 
                                                variant="outline" 
                                                className="text-red-700 border-red-200 hover:bg-red-100 w-full"
                                                disabled={isLoadingStripe}
                                            >
                                                Execute Reset
                                            </Button>
                                        </DialogTrigger>
                                        <DialogContent>
                                            <DialogHeader>
                                                <DialogTitle className="text-red-600">Reset Stripe Connection</DialogTitle>
                                                <DialogDescription>
                                                    DEV ONLY: Are you sure you want to reset the Stripe connection?
                                                    <br/><br/>
                                                    This will permanently clear the account ID from the database and attempt to delete the test Connect account from Stripe. This action cannot be undone.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <DialogFooter className="mt-4">
                                                <Button variant="outline" onClick={() => setIsResetDialogOpen(false)}>Cancel</Button>
                                                <Button variant="destructive" onClick={handleDevResetStripe} disabled={isLoadingStripe} className="text-white">
                                                    {isLoadingStripe ? "Resetting..." : "Yes, Reset Connection"}
                                                </Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* ─── Team Members Tab ─── */}
            {activeTab === "Team Members" && (
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-base font-bold text-gray-900">Team Members</CardTitle>
                                <p className="text-sm text-text-secondary">Manage your company's members and their roles.</p>
                            </div>
                            <Badge variant="outline" className="text-xs">{teamMembers.length} member{teamMembers.length !== 1 ? "s" : ""}</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {teamMembers.length === 0 ? (
                            <div className="text-center py-12">
                                <Users className="h-12 w-12 text-gray-200 mx-auto mb-3" />
                                <p className="text-sm text-text-secondary">No team members yet. Invite employees from the Employees page.</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-table-border">
                                {teamMembers.map((member: any) => {
                                    const user = Array.isArray(member.users) ? member.users[0] : member.users;
                                    const roles: string[] = Array.isArray(member.roles) ? member.roles : [];
                                    return (
                                        <div key={member.id} className="flex items-center justify-between px-6 py-4 hover:bg-gray-50/50 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
                                                    {user?.full_name?.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2) || "?"}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-gray-900">{user?.full_name || "—"}</p>
                                                    <p className="text-xs text-text-secondary">{user?.email || user?.mobile_number || "—"}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {roles.map(role => (
                                                    <Badge key={role} className={`text-xs border ${ROLE_COLORS[role] || "bg-gray-100 text-text-tertiary"}`}>
                                                        {role}
                                                    </Badge>
                                                ))}
                                                <Badge variant="outline" className={`text-xs ml-1 ${member.status === 'Active' ? "text-green-700 border-green-200 bg-green-50" : "text-text-secondary"}`}>
                                                    {member.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* ─── Subscription Tab ─── */}
            {activeTab === "Subscription" && (
                <SubscriptionManagement />
            )}

            {/* ─── Notifications Tab ─── */}
            {activeTab === "Notifications" && (
                <NotificationPreferencesForm initialData={userPrefs || undefined} />
            )}
        </div>
    );
}
