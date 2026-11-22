"use client";

import React, { useState, useEffect } from "react";
import {
    Building2,
    Wallet,
    Shield,
    Users,
    FileText,
    Loader2,
    Coffee,
    ShieldCheck,
    Store,
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useSearchParams, useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/contexts/AuthContext";

import { InsuranceVault } from "./insurance-vault";
import { LenderPoliciesForm } from "./lender-policies-form";
import { BreakLunchPolicyForm } from "./break-lunch-policy-form";
import { CompanyProfileTab } from "./company-profile-tab";
import { BankingPayoutsTab } from "./banking-payouts-tab";
import { TeamMembersTab, TeamMember } from "./team-members-tab";
import { RolesMatrixTab } from "./roles-matrix-tab";
import { MarketplaceSettingsTab } from "./marketplace-settings-tab";

import {
    updateCompanyProfileAction,
    updateTeamMemberRoleAction,
    removeTeamMemberAction,
    designateCompanyRepresentativeAction,
    fetchCompanySettingsDataAction,
} from "./actions";

export default function SettingsPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");
    const { toast } = useToast();
    const { isAdmin, isSuperAdmin } = useAuth();
    const isCompanyAdmin = isAdmin || isSuperAdmin;

    const getInitialTab = (param: string | null) => {
        if (!param) return "Company Profile";
        const normalized = param.toLowerCase().replace(/[-_]/g, " ");
        if (normalized === "insurance" || normalized === "insurance vault") return "Insurance";
        if (normalized === "policies") return "Policies";
        if (normalized === "breaks & lunch" || normalized === "breaks") return "Breaks";
        if (normalized === "banking & payouts" || normalized === "banking" || normalized === "payouts") return "Banking";
        if (normalized === "marketplace" || normalized === "marketplace settings") return "Marketplace";
        if (normalized === "team members" || normalized === "team" || normalized === "users") return "Users";
        if (normalized === "roles" || normalized === "roles & permissions" || normalized === "roles matrix") return "Roles";
        return "Company Profile";
    };

    const [activeTab, setActiveTab] = useState(getInitialTab(tabParam));
    const [company, setCompany] = useState<any>(null);
    const [stripeAccountId, setStripeAccountId] = useState<string | null>(null);
    const [isStripeFullyOnboarded, setIsStripeFullyOnboarded] = useState(false);
    const [stripeNeedsAction, setStripeNeedsAction] = useState(false);
    const [isLoadingStripe, setIsLoadingStripe] = useState(true);
    const [bankDetails, setBankDetails] = useState<{ last4: string; bankName: string } | null>(null);
    const [isConnectingStripe, setIsConnectingStripe] = useState(false);
    const [isSavingCompany, setIsSavingCompany] = useState(false);
    const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [loadingPage, setLoadingPage] = useState(true);
    const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
    const [companyRepDelegationId, setCompanyRepDelegationId] = useState<string | null>(null);

    // Invite Modal State
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState("manager");
    const [isInviting, setIsInviting] = useState(false);

    const allTabs = [
        { name: "Company Profile", icon: Building2 },
        { name: "Insurance", icon: Shield },
        { name: "Policies", icon: FileText },
        { name: "Breaks", icon: Coffee },
        { name: "Banking", icon: Wallet, adminOnly: true },
        { name: "Marketplace", icon: Store },
        { name: "Users", icon: Users },
        { name: "Roles", icon: ShieldCheck },
    ];

    const tabs = allTabs.filter(t => !t.adminOnly || isCompanyAdmin);

    useEffect(() => {
        if (!loadingPage && !isCompanyAdmin && activeTab === "Banking") {
            setActiveTab("Company Profile");
        }
    }, [isCompanyAdmin, activeTab, loadingPage]);

    const tabToSlug: Record<string, string> = {
        "Company Profile": "company-profile",
        "Insurance": "insurance",
        "Policies": "policies",
        "Breaks": "breaks",
        "Banking": "banking",
        "Marketplace": "marketplace",
        "Users": "users",
        "Roles": "roles",
    };

    const handleTabChange = (tabName: string) => {
        setActiveTab(tabName);
        const slug = tabToSlug[tabName] || tabName.toLowerCase().replace(/\s+/g, "-");
        const params = new URLSearchParams(window.location.search);
        params.set("tab", slug);
        const newUrl = `${window.location.pathname}?${params.toString()}`;
        window.history.pushState(null, "", newUrl);
    };

    const fetchAll = async () => {
        try {
            const data = await fetchCompanySettingsDataAction();
            if (data.currentUserId) setCurrentUserId(data.currentUserId);
            if (data.company) {
                setCompany(data.company);
                setStripeAccountId(data.company.stripe_account_id);
                setCompanyRepDelegationId((data.company as any)?.company_rep_delegation_id || null);
                setTeamMembers(data.members || []);

                if (data.company.stripe_account_id) {
                    try {
                        const statusRes = await fetch("/api/stripe/status");
                        if (statusRes.ok) {
                            const statusData = await statusRes.json();
                            if (statusData) {
                                setIsStripeFullyOnboarded(statusData.is_fully_onboarded);
                                setStripeNeedsAction(statusData.needs_action);
                                if (statusData.last4) setBankDetails({ last4: statusData.last4, bankName: statusData.bank_name || "Bank Account" });
                                if (statusData.company_name && statusData.company_name !== data.company.name) {
                                    setCompany((prev: any) => prev ? { ...prev, name: statusData.company_name } : prev);
                                }
                            }
                        }
                    } catch { /* ignore */ }
                }
            }
        } catch (err) {
            console.error("Error in fetchAll:", err);
        } finally {
            setIsLoadingStripe(false);
            setLoadingPage(false);
        }
    };

    useEffect(() => {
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

    useEffect(() => {
        if (tabParam) {
            const normalized = getInitialTab(tabParam);
            if (normalized !== activeTab) {
                setActiveTab(normalized);
            }
        }
    }, [tabParam]);

    const handleConnectStripe = async () => {
        setIsConnectingStripe(true);
        try {
            const res = await fetch("/api/stripe/connect", { method: "POST" });
            const data = await res.json();
            if (data.url) window.location.href = data.url;
            else throw new Error(data.error || "Failed to connect");
        } catch (err: any) { 
            toast({ title: "Stripe Error", description: err.message, variant: "destructive" });
        } finally { 
            setIsConnectingStripe(false); 
        }
    };

    const handleCompanySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!company?.id) return;
        setIsSavingCompany(true);
        try {
            const formData = new FormData(e.currentTarget);
            await updateCompanyProfileAction(company.id, {
                name: formData.get("name") as string,
                contact_phone: formData.get("contact_phone") as string,
                address: (formData.get("address") as string) || undefined,
                city: (formData.get("city") as string) || undefined,
                state: (formData.get("state") as string) || undefined,
                zip_code: (formData.get("zip_code") as string) || undefined,
                lat: formData.get("lat") ? parseFloat(formData.get("lat") as string) : undefined,
                lng: formData.get("lng") ? parseFloat(formData.get("lng") as string) : undefined,
            });
            toast({ title: "Company Profile Updated ✓", description: "Company profile details saved successfully.", variant: "success" });
            await fetchAll();
        } catch (err: any) {
            toast({ title: "Save Failed", description: err.message, variant: "destructive" });
            throw err;
        } finally {
            setIsSavingCompany(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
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
        try {
            await removeTeamMemberAction(memberId);
            setTeamMembers(prev => prev.filter(m => m.id !== memberId));
            toast({ title: "Member Deactivated", description: "Team member access has been removed.", variant: "success" });
        } catch (err: any) {
            toast({ title: "Failed to Remove", description: err.message, variant: "destructive" });
        }
    };

    const handleDesignateRep = async (memberId: string, typedName?: string, isWorker?: boolean) => {
        if (!company?.id) return;
        try {
            await designateCompanyRepresentativeAction({
                memberId,
                typedName: typedName || "representative",
                designeeIsAlsoWorker: isWorker ?? false,
            });
            setCompanyRepDelegationId(memberId);
            toast({ title: "Company Representative Updated ✓", description: `Delegation of Authority recorded for ${typedName || "representative"}.`, variant: "success" });
        } catch (err: any) {
            toast({ title: "Designation Failed", description: err.message, variant: "destructive" });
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
            const firstResult = data.results?.[0];
            if (!res.ok || (firstResult && firstResult.status === 'error')) {
                throw new Error(data.error || firstResult?.error || "Failed to send invite");
            }
            toast({ title: "Invite Sent ✓", description: `Invitation sent to ${inviteEmail} as ${inviteRole}.`, variant: "success" });
            setIsInviteModalOpen(false);
            setInviteEmail("");
        } catch (err: any) {
            toast({ title: "Invite Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsInviting(false);
        }
    };

    if (loadingPage) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin text-text-tertiary" />
            </div>
        );
    }

    return (
        <div className="w-full space-y-dynamic pt-2">
            {/* Tab Navigation */}
            <div className="border-b border-card-border overflow-x-auto">
                <nav className="flex space-x-1 min-w-max">
                    {tabs.map((tab) => (
                        <button
                            key={tab.name}
                            onClick={() => handleTabChange(tab.name)}
                            className={`pb-3 px-2 flex items-center text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
                                activeTab === tab.name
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
                <CompanyProfileTab
                    company={company}
                    isStripeFullyOnboarded={isStripeFullyOnboarded}
                    onSaveCompany={handleCompanySubmit}
                    onLogoUpdated={(url) => setCompany((prev: any) => prev ? { ...prev, logo_url: url } : prev)}
                    isSavingCompany={isSavingCompany}
                />
            )}

            {/* ─── Insurance Tab ─── */}
            {activeTab === "Insurance" && (
                <InsuranceVault companyId={company?.id} />
            )}

            {/* ─── Policies Tab ─── */}
            {activeTab === "Policies" && (
                <LenderPoliciesForm
                    company={company}
                    companyId={company?.id}
                    onSaved={fetchAll}
                />
            )}

            {/* ─── Breaks Tab ─── */}
            {activeTab === "Breaks" && (
                <BreakLunchPolicyForm
                    companyId={company?.id}
                    initialData={company}
                />
            )}

            {/* ─── Banking Tab ─── */}
            {activeTab === "Banking" && (
                <BankingPayoutsTab
                    stripeAccountId={stripeAccountId}
                    isStripeFullyOnboarded={isStripeFullyOnboarded}
                    stripeNeedsAction={stripeNeedsAction}
                    isLoadingStripe={isLoadingStripe}
                    bankDetails={bankDetails}
                    onStatusRefresh={fetchAll}
                />
            )}

            {/* ─── Users Tab ─── */}
            {activeTab === "Users" && (
                <TeamMembersTab
                    teamMembers={teamMembers}
                    currentUserId={currentUserId}
                    currentRepDelegationId={companyRepDelegationId}
                    updatingMemberId={updatingMemberId}
                    onRoleChange={handleRoleChange}
                    onRemoveMember={handleRemoveMember}
                    onDesignateRep={handleDesignateRep}
                />
            )}

            {/* ─── Marketplace Settings Tab ─── */}
            {activeTab === "Marketplace" && (
                <MarketplaceSettingsTab company={company} onSaved={fetchAll} />
            )}

            {/* ─── Roles & Permissions Matrix Tab ─── */}
            {activeTab === "Roles" && (
                <RolesMatrixTab />
            )}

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
                            <Label className="text-xs font-semibold text-gray-700">Dashboard Role</Label>
                            <Select value={inviteRole} onValueChange={setInviteRole}>
                                <SelectTrigger className="h-9 text-sm bg-white cursor-pointer">
                                    <SelectValue placeholder="Select role" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="admin">Admin — Full access, manage team and settings</SelectItem>
                                    <SelectItem value="manager">Office Manager — Manage employees and bookings</SelectItem>
                                    <SelectItem value="supervisor">Field Supervisor — Shift check-ins and approve hours</SelectItem>
                                    <SelectItem value="worker">Field Worker — Personal dashboard and time clock</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => setIsInviteModalOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" size="sm" disabled={isInviting || !inviteEmail}>
                                {isInviting ? "Sending..." : "Send Invitation"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
