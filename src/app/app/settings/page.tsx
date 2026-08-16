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
    FileText,
    Loader2,
    Coffee,
    Search,
    UserPlus,
    Trash2,
    Info,
    Mail,
    Phone,
    ShieldCheck,
} from "lucide-react";
import { TablePagination } from "@/components/ui/table-pagination";
import { InsuranceVault } from "./insurance-vault";
import { LenderPoliciesForm } from "./lender-policies-form";
import { BreakLunchPolicyForm } from "./break-lunch-policy-form";
import { DeleteAccountModal } from "./delete-account-modal";
import { createClient } from "@/lib/supabase/client";
import {
    updateCompanyProfileAction,
    updateTeamMemberRoleAction,
    removeTeamMemberAction
} from "./actions";
import { useSearchParams, useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

export default function SettingsPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");

    const getInitialTab = (param: string | null) => {
        if (!param) return "Company Profile";
        const normalized = param.toLowerCase().replace(/[-_]/g, " ");
        if (normalized === "insurance" || normalized === "insurance vault") return "Insurance";
        if (normalized === "policies") return "Policies";
        if (normalized === "breaks & lunch" || normalized === "breaks") return "Breaks & Lunch";
        if (normalized === "banking & payouts" || normalized === "banking" || normalized === "payouts") return "Banking & Payouts";
        if (normalized === "team members" || normalized === "team") return "Team Members";
        if (normalized === "roles" || normalized === "roles & permissions") return "Roles";
        return "Company Profile";
    };

    const [activeTab, setActiveTab] = useState(getInitialTab(tabParam));
    const [company, setCompany] = useState<any>(null);
    const [stripeAccountId, setStripeAccountId] = useState<string | null>(null);
    const [isStripeFullyOnboarded, setIsStripeFullyOnboarded] = useState(false);
    const [stripeNeedsAction, setStripeNeedsAction] = useState(false);
    const [isLoadingStripe, setIsLoadingStripe] = useState(true);
    const [bankDetails, setBankDetails] = useState<{ last4: string, bankName: string } | null>(null);
    const [isConnectingStripe, setIsConnectingStripe] = useState(false);
    const [isSavingCompany, setIsSavingCompany] = useState(false);
    const [teamMembers, setTeamMembers] = useState<any[]>([]);
    const [showRoleGuideModal, setShowRoleGuideModal] = useState(false);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [loadingPage, setLoadingPage] = useState(true);
    const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
    const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState("Manager");
    const [isInviting, setIsInviting] = useState(false);

    // Team Members Table Search, Filter, and Pagination State
    const [teamSearch, setTeamSearch] = useState("");
    const [teamRoleFilter, setTeamRoleFilter] = useState("All");
    const [teamStatusFilter, setTeamStatusFilter] = useState("All");
    const [teamCurrentPage, setTeamCurrentPage] = useState(1);
    const teamItemsPerPage = 10;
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
        { name: "Insurance", icon: Shield },
        { name: "Policies", icon: FileText },
        { name: "Breaks & Lunch", icon: Coffee },
        { name: "Banking & Payouts", icon: Wallet },
        { name: "Team Members", icon: Users },
        { name: "Roles", icon: ShieldCheck },
    ];

    useEffect(() => {
        const fetchAll = async () => {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setLoadingPage(false); return; }
            setCurrentUserId(user.id);

            const memberRes = await supabase
                .from('company_members')
                .select('companies(*)')
                .eq('user_id', user.id)
                .eq('status', 'Active')
                .single();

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

    // Listen for global header "Invite Member" button click
    useEffect(() => {
        const handleOpenInvite = () => {
            setIsInviteModalOpen(true);
        };
        window.addEventListener("openTeamInviteModal", handleOpenInvite);
        return () => window.removeEventListener("openTeamInviteModal", handleOpenInvite);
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
            
            toast({ title: "Stripe Reset Success", description: data.message, variant: "success" });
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

    const handleRoleChange = async (memberId: string, newRole: string) => {
        setUpdatingMemberId(memberId);
        try {
            await updateTeamMemberRoleAction(memberId, newRole);
            setTeamMembers(prev => prev.map(m => m.id === memberId ? { ...m, roles: [newRole] } : m));
            toast({ title: "Role Updated ✓", description: `Member role set to ${newRole}.`, variant: "success" });
        } catch (err: any) {
            toast({ title: "Update Failed", description: err.message, variant: "destructive" });
        } finally {
            setUpdatingMemberId(null);
        }
    };

    const handleRemoveMember = async (memberId: string) => {
        if (!confirm("Are you sure you want to deactivate access for this member?")) return;
        try {
            await removeTeamMemberAction(memberId);
            setTeamMembers(prev => prev.filter(m => m.id !== memberId));
            toast({ title: "Member Deactivated", description: "Team member access has been removed.", variant: "success" });
        } catch (err: any) {
            toast({ title: "Failed to Remove", description: err.message, variant: "destructive" });
        }
    };

    const handleInviteSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inviteEmail) return;
        setIsInviting(true);
        try {
            const res = await fetch("/api/employees/invite", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: inviteEmail, role: inviteRole })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to send invite");
            toast({ title: "Invite Sent ✓", description: `Invitation sent to ${inviteEmail} as ${inviteRole}.`, variant: "success" });
            setIsInviteModalOpen(false);
            setInviteEmail("");
        } catch (err: any) {
            toast({ title: "Invite Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsInviting(false);
        }
    };

    const handleCompanySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!company?.id) return;
        setIsSavingCompany(true);
        try {
            const formData = new FormData(e.currentTarget);
            const name = formData.get("name") as string;
            const ein = formData.get("ein") as string;
            const website = formData.get("website") as string;
            const contact_phone = formData.get("contact_phone") as string;

            await updateCompanyProfileAction(company.id, {
                name,
                ein,
                website,
                contact_phone,
            });
            toast({ title: "Settings Saved", description: "Company profile updated." });
            setCompany((prev: any) => ({ ...prev, name, ein, website, contact_phone }));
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
        Admin: "bg-red-50 text-red-700 border-red-200 hover:bg-red-100",
        "Office Manager": "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100",
        Manager: "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100",
        "Field Supervisor": "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100",
        Supervisor: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100",
        "Field Worker": "bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200",
        Employee: "bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200",
        Member: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200",
    };

    return (
        <div className="w-full space-y-dynamic pt-2">
            {/* Tab Navigation */}
            <div className="border-b border-card-border overflow-x-auto">
                <nav className="flex space-x-1 min-w-max">
                    {tabs.map((tab) => (
                        <button
                            key={tab.name}
                            onClick={() => handleTabChange(tab.name)}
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
                                        <Button type="button" variant="outline" size="sm" className="text-primary border-primary/20 hover:/5">Upload Logo</Button>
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
                                    </div>
                                    <div className="pt-2 flex justify-end">
                                        <Button type="submit" disabled={isSavingCompany} >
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
                                    <Button size="sm" className={stripeAccountId && isStripeFullyOnboarded ? "text-purple-700 hover:bg-purple-100 w-full" : "bg-purple-600 hover:bg-purple-700 w-full"} variant={stripeAccountId && isStripeFullyOnboarded ? "ghost" : "default"} onClick={handleConnectStripe} disabled={isConnectingStripe || isLoadingStripe} >
                                        {isConnectingStripe ? "Opening..." : stripeAccountId ? "Manage Stripe Account" : "Connect Stripe"}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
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
                        long_term_recall_notice_days: company?.long_term_recall_notice_days,
                        minimum_shift_length_hours: company?.minimum_shift_length_hours,
                    }}
                />
            )}

            {/* ─── Breaks & Lunch Tab ─── */}
            {activeTab === "Breaks & Lunch" && (
                <BreakLunchPolicyForm
                    companyId={company?.id}
                    initialData={company}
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
                            <Button className={isStripeFullyOnboarded ? "text-purple-700 hover:bg-purple-100" : "bg-purple-600 hover:bg-purple-700 "} variant={isStripeFullyOnboarded ? "ghost" : "default"} onClick={handleConnectStripe} disabled={isConnectingStripe} >
                                {isConnectingStripe ? "Opening Stripe..." : isStripeFullyOnboarded ? "Manage Stripe Account" : "Connect Stripe"}
                            </Button>
                        </div>

                        {/* Developer Only Reset Tool */}
                        {process.env.NODE_ENV === 'development' && (
                            <div className="mt-8 pt-8 border-t border-gray-100 max-w-md">
                                <p className="text-xs font-bold text-red-600 tracking-wider mb-2">Developer Tools</p>
                                <div className="p-4 bg-red-50 rounded-lg border border-red-100">
                                    <p className="text-sm font-bold text-red-800 mb-1">Reset Stripe Connection</p>
                                    <p className="text-xs text-red-600 mb-4 leading-relaxed">
                                        Permanently clears the Stripe connection for this company in the database and attempts to delete the test Connect account. 
                                        Useful for testing the onboarding flow from scratch.
                                    </p>
                                    <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
                                        <DialogTrigger asChild>
                                            <Button size="sm" variant="outline" className="text-red-700 border-red-200 hover:bg-red-100 w-full" disabled={isLoadingStripe} >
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
                                                <Button variant="destructive" onClick={handleDevResetStripe} disabled={isLoadingStripe} >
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
            {activeTab === "Team Members" && (() => {
                // Filter team members by search, role, and status
                const filteredMembers = teamMembers.filter((member: any) => {
                    const user = Array.isArray(member.users) ? member.users[0] : member.users;
                    const name = user?.full_name || "";
                    const email = user?.email || "";
                    const phone = user?.mobile_number || "";
                    const rawRoles = Array.isArray(member.roles) ? member.roles : (typeof member.roles === "string" ? [member.roles] : []);
                    const primaryRole = (rawRoles[0] || "Employee").toString().trim().toLowerCase();

                    const matchesSearch = !teamSearch ||
                        name.toLowerCase().includes(teamSearch.toLowerCase()) ||
                        email.toLowerCase().includes(teamSearch.toLowerCase()) ||
                        phone.toLowerCase().includes(teamSearch.toLowerCase()) ||
                        primaryRole.toLowerCase().includes(teamSearch.toLowerCase());

                    const matchesRole = teamRoleFilter === "All" || primaryRole === teamRoleFilter.toLowerCase();
                    const matchesStatus = teamStatusFilter === "All" || member.status === teamStatusFilter;

                    return matchesSearch && matchesRole && matchesStatus;
                });

                const totalTeamPages = Math.ceil(filteredMembers.length / teamItemsPerPage);
                const safeTeamPage = Math.min(Math.max(1, teamCurrentPage), Math.max(1, totalTeamPages));
                const paginatedMembers = filteredMembers.slice((safeTeamPage - 1) * teamItemsPerPage, safeTeamPage * teamItemsPerPage);

                const ROLE_MAP: Record<string, { label: string; value: string; color: string }> = {
                    superadmin: { label: "Admin", value: "Admin", color: "bg-red-50 text-red-700 border-red-200" },
                    admin: { label: "Admin", value: "Admin", color: "bg-red-50 text-red-700 border-red-200" },
                    manager: { label: "Office Manager", value: "Manager", color: "bg-orange-50 text-orange-700 border-orange-200" },
                    supervisor: { label: "Field Supervisor", value: "Supervisor", color: "bg-blue-50 text-blue-700 border-blue-200" },
                    worker: { label: "Field Worker", value: "Employee", color: "bg-gray-100 text-gray-700 border-gray-200" },
                    employee: { label: "Field Worker", value: "Employee", color: "bg-gray-100 text-gray-700 border-gray-200" },
                    member: { label: "Member", value: "Member", color: "bg-slate-100 text-slate-600 border-slate-200" },
                };

                return (
                    <div className="space-y-4">
                        {/* Search & Filter Bar */}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                            <div className="flex flex-1 items-center gap-2 max-w-lg">
                                <div className="relative flex-1">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
                                    <Input
                                        type="text"
                                        placeholder="Search by name, email, or role..."
                                        value={teamSearch}
                                        onChange={(e) => {
                                            setTeamSearch(e.target.value);
                                            setTeamCurrentPage(1);
                                        }}
                                        className="pl-9 h-9 text-xs sm:text-sm bg-white"
                                    />
                                </div>
                                <Select
                                    value={teamRoleFilter}
                                    onValueChange={(val) => {
                                        setTeamRoleFilter(val);
                                        setTeamCurrentPage(1);
                                    }}
                                >
                                    <SelectTrigger className="w-40 h-9 text-xs bg-white cursor-pointer shrink-0">
                                        <SelectValue placeholder="All Roles" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="All">All Roles</SelectItem>
                                        <SelectItem value="admin">Admin</SelectItem>
                                        <SelectItem value="manager">Office Manager</SelectItem>
                                        <SelectItem value="supervisor">Field Supervisor</SelectItem>
                                        <SelectItem value="worker">Field Worker</SelectItem>
                                        <SelectItem value="member">Member</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Select
                                    value={teamStatusFilter}
                                    onValueChange={(val) => {
                                        setTeamStatusFilter(val);
                                        setTeamCurrentPage(1);
                                    }}
                                >
                                    <SelectTrigger className="w-28 h-9 text-xs bg-white cursor-pointer shrink-0">
                                        <SelectValue placeholder="All Status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="All">All Status</SelectItem>
                                        <SelectItem value="Active">Active</SelectItem>
                                        <SelectItem value="Pending">Pending</SelectItem>
                                        <SelectItem value="Inactive">Inactive</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-auto">
                                <button
                                    type="button"
                                    onClick={() => setShowRoleGuideModal(true)}
                                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium underline underline-offset-2 cursor-pointer transition-colors"
                                >
                                    <Info size={13} /> Role Guide
                                </button>
                                <Badge variant="outline" className="text-xs font-semibold">
                                    {filteredMembers.length} member{filteredMembers.length !== 1 ? "s" : ""}
                                </Badge>
                            </div>
                        </div>

                        {/* Table Card */}
                        <Card noPadding={true} className="border border-card-border shadow-sm overflow-hidden bg-white">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 border-b border-card-border text-xs font-semibold text-text-secondary">
                                        <tr>
                                            <th className="px-6 py-3.5 text-left whitespace-nowrap">Team Member</th>
                                            <th className="px-6 py-3.5 text-left whitespace-nowrap">Contact</th>
                                            <th className="px-6 py-3.5 text-left whitespace-nowrap">Dashboard Role</th>
                                            <th className="px-6 py-3.5 text-center whitespace-nowrap">Status</th>
                                            <th className="px-6 py-3.5 text-right w-16 whitespace-nowrap"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-table-border bg-white">
                                        {paginatedMembers.map((member: any) => {
                                            const user = Array.isArray(member.users) ? member.users[0] : member.users;
                                            const rawRoles = Array.isArray(member.roles) ? member.roles : (typeof member.roles === "string" ? [member.roles] : []);
                                            const firstRole = (rawRoles[0] || "Employee").toString().trim().toLowerCase();
                                            const roleConfig = ROLE_MAP[firstRole] || { label: rawRoles[0] || "Employee", value: "Employee", color: "bg-gray-100 text-gray-700 border-gray-200" };
                                            const primaryRole = roleConfig.value;
                                            const isCurrentUser = member.user_id === currentUserId;

                                            return (
                                                <tr key={member.id} className="hover:bg-gray-50/70 transition-colors">
                                                    {/* Member Info */}
                                                    <td className="px-6 py-3.5">
                                                        <div className="flex items-center space-x-3">
                                                            <div className="h-9 w-9 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold text-xs shrink-0">
                                                                {user?.full_name?.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2) || "?"}
                                                            </div>
                                                            <div className="flex flex-col">
                                                                <div className="flex items-center gap-1.5">
                                                                    <p className="font-bold text-gray-900 leading-tight">{user?.full_name || "—"}</p>
                                                                    {isCurrentUser && (
                                                                        <Badge className="text-[9px] bg-blue-50 text-blue-700 border-blue-200 py-0 px-1 font-semibold">
                                                                            You
                                                                        </Badge>
                                                                    )}
                                                                </div>
                                                                <p className="text-xs text-text-secondary mt-0.5">{user?.email || "—"}</p>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Contact */}
                                                    <td className="px-6 py-3.5">
                                                        <div className="flex flex-col text-xs text-text-secondary space-y-0.5">
                                                            <span className="truncate">{user?.email || "—"}</span>
                                                            {user?.mobile_number && (
                                                                <span className="text-[11px] text-text-tertiary">{user.mobile_number}</span>
                                                            )}
                                                        </div>
                                                    </td>

                                                    {/* Role Assignment */}
                                                    <td className="px-6 py-3.5">
                                                        {isCurrentUser ? (
                                                            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border ${roleConfig.color}`}>
                                                                <span>{roleConfig.label}</span>
                                                            </div>
                                                        ) : (
                                                            <Select
                                                                value={primaryRole}
                                                                disabled={updatingMemberId === member.id}
                                                                onValueChange={(val) => handleRoleChange(member.id, val)}
                                                            >
                                                                <SelectTrigger className="h-8 text-xs font-semibold w-36 bg-white border-card-border cursor-pointer">
                                                                    <SelectValue placeholder={roleConfig.label}>
                                                                        {roleConfig.label}
                                                                    </SelectValue>
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="Admin">Admin</SelectItem>
                                                                    <SelectItem value="Manager">Office Manager</SelectItem>
                                                                    <SelectItem value="Supervisor">Field Supervisor</SelectItem>
                                                                    <SelectItem value="Employee">Field Worker</SelectItem>
                                                                    <SelectItem value="Member">Member</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        )}
                                                    </td>

                                                    {/* Status Badge */}
                                                    <td className="px-6 py-3.5 text-center">
                                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                                            member.status === 'Active'
                                                                ? "bg-green-50 text-green-700 border border-green-200"
                                                                : member.status === 'Pending'
                                                                    ? "bg-yellow-50 text-yellow-700 border border-yellow-200"
                                                                    : "bg-gray-50 text-gray-600 border border-gray-200"
                                                        }`}>
                                                            {member.status}
                                                        </span>
                                                    </td>

                                                    {/* Actions */}
                                                    <td className="px-6 py-3.5 text-right">
                                                        {!isCurrentUser ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => handleRemoveMember(member.id)}
                                                                className="h-8 w-8 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                                                title="Deactivate Member"
                                                            >
                                                                <Trash2 size={14} />
                                                            </Button>
                                                        ) : (
                                                            <div className="w-8" />
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {filteredMembers.length === 0 && (
                                            <tr>
                                                <td colSpan={5} className="px-6 py-12 text-center text-text-tertiary">
                                                    {teamMembers.length === 0 ? "No team members found." : "No team members match your filter criteria."}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </Card>

                        {/* Pagination Footer */}
                        <TablePagination
                            currentPage={safeTeamPage}
                            totalPages={totalTeamPages}
                            totalItems={filteredMembers.length}
                            itemsPerPage={teamItemsPerPage}
                            itemLabel="members"
                            onPageChange={setTeamCurrentPage}
                        />

                        {/* Role Guide Modal */}
                        <Dialog open={showRoleGuideModal} onOpenChange={setShowRoleGuideModal}>
                            <DialogContent className="max-w-2xl">
                                <DialogHeader>
                                    <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                                        <Info size={16} className="text-blue-600" />
                                        Role Permissions Guide
                                    </DialogTitle>
                                    <DialogDescription className="text-xs text-text-secondary">
                                        Each role defines what a team member can see and do inside your company's dashboard.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                    {[
                                        { label: "Admin", color: "bg-red-50 border-red-200 text-red-800", badge: "bg-red-100 text-red-700", desc: "Full company administration: manages team members, insurance policies, company settings, billing, and payouts. Note: Stripe/billing access is managed separately." },
                                        { label: "Office Manager", color: "bg-orange-50 border-orange-200 text-orange-800", badge: "bg-orange-100 text-orange-700", desc: "Operations & talent: creates bookings, manages employee listings and availability, approves timesheets, and views financials." },
                                        { label: "Field Supervisor", color: "bg-blue-50 border-blue-200 text-blue-800", badge: "bg-blue-100 text-blue-700", desc: "On-site shift coordination: worker check-ins, verifies post-shift hours, and can approve timesheets for borrowed workers." },
                                        { label: "Field Worker", color: "bg-gray-50 border-gray-200 text-gray-800", badge: "bg-gray-100 text-gray-700", desc: "Personal dashboard: punch time clock, view assigned shift schedules, update personal profile, and direct messages." },
                                        { label: "Member", color: "bg-slate-50 border-slate-200 text-slate-800", badge: "bg-slate-100 text-slate-700", desc: "Read-only access: can view company data and schedules but cannot make any changes or manage resources." },
                                    ].map(role => (
                                        <div key={role.label} className={`rounded-lg border px-4 py-3.5 ${role.color}`}>
                                            <div className="flex items-center gap-2 mb-1.5">
                                                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${role.badge}`}>{role.label}</span>
                                            </div>
                                            <p className="text-xs leading-relaxed opacity-85">{role.desc}</p>
                                        </div>
                                    ))}
                                </div>
                            </DialogContent>
                        </Dialog>
                    </div>
                );
            })()}

            {/* ─── Invite Member Modal Dialog ─── */}
            <Dialog open={isInviteModalOpen} onOpenChange={setIsInviteModalOpen}>
                <DialogContent className="sm:max-w-md bg-white p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900">
                            Invite Team Member
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Send an email invitation to grant dashboard access and permissions.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleInviteSubmit} className="space-y-4 pt-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Email Address</Label>
                            <Input
                                type="email"
                                value={inviteEmail}
                                onChange={e => setInviteEmail(e.target.value)}
                                placeholder="colleague@company.com"
                                className="h-9 text-sm bg-white"
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Assign Role</Label>
                            <Select value={inviteRole} onValueChange={setInviteRole}>
                                <SelectTrigger className="h-9 text-sm bg-white cursor-pointer"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Admin">Admin</SelectItem>
                                    <SelectItem value="Manager">Office Manager</SelectItem>
                                    <SelectItem value="Supervisor">Field Supervisor</SelectItem>
                                    <SelectItem value="Employee">Field Worker</SelectItem>
                                    <SelectItem value="Member">Member (Read-only)</SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-[11px] text-text-secondary">Defines their access permissions inside the company dashboard.</p>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setIsInviteModalOpen(false)}
                                className="cursor-pointer text-xs"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={isInviting}
                                className="cursor-pointer text-xs font-semibold"
                            >
                                {isInviting ? "Sending..." : "Send Invite"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* ─── Roles & Permissions Tab ─── */}
            {activeTab === "Roles" && (() => {
                const roles = ["Admin", "Office Manager", "Field Supervisor", "Field Worker", "Member"];
                const roleColors = [
                    "text-red-700 bg-red-50 border-red-200",
                    "text-orange-700 bg-orange-50 border-orange-200",
                    "text-blue-700 bg-blue-50 border-blue-200",
                    "text-gray-700 bg-gray-100 border-gray-200",
                    "text-slate-600 bg-slate-100 border-slate-200",
                ];
                const sections = [
                    {
                        section: "Company",
                        rows: [
                            { feature: "Company Profile & Settings", access: ["Full Access", "No Access", "No Access", "No Access", "View Only"] },
                            { feature: "Billing & Stripe Payouts", access: ["Full Access", "No Access", "No Access", "No Access", "No Access"] },
                            { feature: "Team Members (Invite/Manage)", access: ["Full Access", "No Access", "No Access", "No Access", "View Only"] },
                        ]
                    },
                    {
                        section: "Operations",
                        rows: [
                            { feature: "Bookings (Create/Manage)", access: ["Full Access", "Full Access", "View Assigned", "No Access", "View Only"] },
                            { feature: "Projects", access: ["Full Access", "Full Access", "View Assigned", "No Access", "View Only"] },
                            { feature: "Schedules", access: ["Full Access", "Full Access", "View Assigned", "View Own", "View Only"] },
                        ]
                    },
                    {
                        section: "Employees",
                        rows: [
                            { feature: "Employee Profiles (Invite/Edit)", access: ["Full Access", "Full Access", "View Only", "View Own", "View Only"] },
                            { feature: "Availability Management", access: ["Full Access", "Full Access", "View Only", "Manage Own", "View Only"] },
                            { feature: "Insurance Vault", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
                        ]
                    },
                    {
                        section: "Time & Attendance",
                        rows: [
                            { feature: "Time Clock (Punch In/Out)", access: ["Full Access", "Full Access", "Full Access", "Own Shifts Only", "No Access"] },
                            { feature: "Timesheets (View)", access: ["Full Access", "Full Access", "Assigned Workers", "View Own", "View Only"] },
                            { feature: "Timesheets (Approve)", access: ["Full Access", "Full Access", "Assigned Workers", "No Access", "No Access"] },
                            { feature: "Break & Lunch Policies", access: ["Full Access", "View Only", "No Access", "No Access", "No Access"] },
                        ]
                    },
                    {
                        section: "Financials",
                        rows: [
                            { feature: "View Financial Reports", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
                            { feature: "Lender Policies", access: ["Full Access", "View Only", "No Access", "No Access", "No Access"] },
                        ]
                    },
                ];

                const accessColor = (val: string) => {
                    if (val === "Full Access") return "text-emerald-700 font-semibold";
                    if (val === "No Access") return "text-gray-400";
                    if (val.startsWith("View")) return "text-blue-600";
                    if (val.includes("Own")) return "text-orange-600";
                    return "text-gray-600";
                };

                return (
                    <div className="space-y-6">
                        <Card className="shadow-sm border-card-border">
                            <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                                <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-primary" />
                                    Roles &amp; Permissions
                                </CardTitle>
                                <p className="text-sm text-text-secondary">
                                    A read-only reference showing what each role can access and do within SmartBench.
                                </p>
                            </CardHeader>
                            <CardContent className="p-0">
                                {/* Role Headers */}
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm border-collapse">
                                        <thead>
                                            <tr className="border-b border-card-border bg-gray-50/80">
                                                <th className="text-left px-5 py-3 text-xs font-semibold text-text-secondary w-52">Feature</th>
                                                {roles.map((role, i) => (
                                                    <th key={role} className="px-4 py-3 text-center min-w-[130px]">
                                                        <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full border ${roleColors[i]}`}>
                                                            {role}
                                                        </span>
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {sections.map((sec) => (
                                                <>
                                                    <tr key={sec.section + "-header"} className="bg-gray-50 border-t border-card-border">
                                                        <td colSpan={roles.length + 1} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
                                                            {sec.section}
                                                        </td>
                                                    </tr>
                                                    {sec.rows.map((row, ri) => (
                                                        <tr key={row.feature} className={`border-t border-card-border/60 ${ri % 2 === 0 ? "bg-white" : "bg-gray-50/30"} hover:bg-blue-50/20 transition-colors`}>
                                                            <td className="px-5 py-3 text-xs font-medium text-gray-700">{row.feature}</td>
                                                            {row.access.map((val, vi) => (
                                                                <td key={vi} className={`px-4 py-3 text-center text-xs ${accessColor(val)}`}>
                                                                    {val}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="px-5 py-3 border-t border-card-border bg-gray-50/50 flex flex-wrap gap-4 text-[11px] text-text-secondary">
                                    <span className="flex items-center gap-1.5"><span className="font-semibold text-emerald-700">Full Access</span> — can view, create, edit & delete</span>
                                    <span className="flex items-center gap-1.5"><span className="font-semibold text-blue-600">View</span> — read-only access</span>
                                    <span className="flex items-center gap-1.5"><span className="font-semibold text-orange-600">Own/Assigned</span> — limited to their own or assigned records</span>
                                    <span className="flex items-center gap-1.5"><span className="font-semibold text-gray-400">No Access</span> — feature is hidden</span>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                );
            })()}

        </div>
    );
}
