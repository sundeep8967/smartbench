"use client";

import { useState, useEffect } from "react";
import { Loader2, UserCircle, Briefcase, Navigation, Bell, X, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import { NotificationPreferencesForm } from "@/app/app/settings/notification-preferences";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams, useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";

export default function ProfilePage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");

    const [activeTab, setActiveTab] = useState(tabParam || "General");
    const { toast } = useToast();
    const [userData, setUserData] = useState<any>(null);
    const [workerProfile, setWorkerProfile] = useState<any>(null);
    const [userPrefs, setUserPrefs] = useState<any>(null);
    const [loadingPage, setLoadingPage] = useState(true);
    const [approvalBannerDismissed, setApprovalBannerDismissed] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("approval_banner_dismissed") === "true";
    });
    const [rejectionNote, setRejectionNote] = useState<string | null>(null);

    const tabs = [
        { name: "General", icon: UserCircle },
        { name: "My Job", icon: Briefcase },
        { name: "Marketplace Preferences", icon: Navigation },
        { name: "Notifications", icon: Bell },
    ];

    const handleTabChange = (tabName: string) => {
        setActiveTab(tabName);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
        }
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", tabName);
        router.push(`?${params.toString()}`, { scroll: false });
    };

    const fetchAll = async () => {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { setLoadingPage(false); return; }

        const [userRes, profileRes, prefsRes, memberRes, rolesRes, rejectionRes] = await Promise.all([
            (supabase.from("users") as any).select("id, email, full_name, mobile_number, avatar_url, user_state").eq("id", user.id).maybeSingle(),
            supabase.from("worker_profiles").select("*").eq("user_id", user.id).maybeSingle(),
            supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
            supabase.from("company_members").select("roles, status, company_id").eq("user_id", user.id).eq("status", "Active").order("is_primary_company", { ascending: false }).limit(1).maybeSingle(),
            supabase.from("worker_roles").select("id, trade_id, role_id, years_of_experience, role_type").eq("worker_id", user.id),
            (supabase.from("notifications") as any).select("message, created_at").eq("user_id", user.id).eq("title", "Profile Needs Revision").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        ]);

        const currentAvatar = profileRes.data?.photo_url || (userRes.data as any)?.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || "";

        const memberRoles: string[] = Array.isArray(memberRes.data?.roles)
            ? (memberRes.data.roles as any[]).map((r: any) => String(r).toLowerCase())
            : [];

        const mergedUser = {
            id: user.id,
            email: user.email || (userRes.data as any)?.email || "",
            full_name: (userRes.data as any)?.full_name || user.user_metadata?.full_name || "",
            phone: (userRes.data as any)?.phone || (userRes.data as any)?.mobile_number || user.user_metadata?.phone || "",
            avatar_url: currentAvatar,
            roles: memberRoles,
            user_state: (userRes.data as any)?.user_state || "Pending_Profile",
            isManagerOrAdmin: memberRoles.some((r: string) => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r)),
            hasPrimaryRole: (rolesRes.data || []).some((r: any) => r.role_type === "primary" && r.trade_id && r.role_id),
        };

        setUserData(mergedUser);
        if (profileRes.data) setWorkerProfile(profileRes.data);
        if (prefsRes.data) setUserPrefs(prefsRes.data);
        if (rejectionRes.data?.message) setRejectionNote(rejectionRes.data.message);
        setLoadingPage(false);
    };

    useEffect(() => {
        fetchAll();

        const handleVisibility = () => {
            if (document.visibilityState === "visible") fetchAll();
        };
        document.addEventListener("visibilitychange", handleVisibility);
        return () => document.removeEventListener("visibilitychange", handleVisibility);
    }, []);

    // Sync tab from URL on browser navigation
    useEffect(() => {
        if (tabParam && tabParam !== activeTab) setActiveTab(tabParam);
    }, [tabParam]);

    // Check completion criteria across all required profile fields
    const isProfileComplete = Boolean(
        userData?.full_name?.trim() &&
        userData?.phone?.trim() &&
        (workerProfile?.home_zip_code?.trim() || workerProfile?.home_city?.trim()) &&
        userData?.hasPrimaryRole
    );

    const missingFields: string[] = [];
    if (!userData?.full_name?.trim()) missingFields.push("Full Name");
    if (!userData?.phone?.trim()) missingFields.push("Phone Number");
    if (!workerProfile?.home_zip_code?.trim() && !workerProfile?.home_city?.trim()) missingFields.push("Home Address / City & State");
    if (!userData?.hasPrimaryRole) missingFields.push("Primary Trade & Role (My Job)");

    const activeFormId = 
        (activeTab === "General" || activeTab === "My Profile") ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        (activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") ? "profile-preferences-form" :
        "profile-notifications-form";

    // Listen to global header Save Changes button clicks
    useEffect(() => {
        const handleSave = () => {
            const activeForm = document.getElementById(activeFormId) as HTMLFormElement;
            if (activeForm) {
                activeForm.requestSubmit();
            }
        };
        window.addEventListener("triggerProfileSave", handleSave);
        return () => window.removeEventListener("triggerProfileSave", handleSave);
    }, [activeFormId]);

    const [submittingOnboarding, setSubmittingOnboarding] = useState(false);
    const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);

    const handleSubmitOnboarding = async () => {
        if (!isProfileComplete) return;
        setSubmittingOnboarding(true);
        try {
            const { submitWorkerOnboardingAction } = await import("@/app/app/settings/actions");
            const res = await submitWorkerOnboardingAction();
            if (res && 'error' in res && res.error) {
                toast({
                    title: "Cannot Submit",
                    description: res.error,
                    variant: "destructive"
                });
                return;
            }
            setUserData((prev: any) => ({ ...prev, user_state: "Pending_Review" }));
            setSubmitSuccessMessage("Your profile has been submitted for company approval! Your manager will review your trade skills and set your lending rates.");
            toast({
                title: "Submitted for Approval",
                description: "Your profile has been sent to your administrator."
            });
            await fetchAll();
        } catch (err: any) {
            toast({
                title: "Submission Failed",
                description: err.message || "Failed to submit onboarding profile",
                variant: "destructive"
            });
        } finally {
            setSubmittingOnboarding(false);
        }
    };

    if (loadingPage) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="ml-3 text-text-secondary font-medium">Loading profile...</span>
            </div>
        );
    }

    return (
        <div className="w-full space-y-6 pt-2 max-w-4xl mx-auto pb-16">
            {/* Rejection banner — always shown when rejected, even for admin/manager dual-role users */}
            {userData?.user_state === "Profile_Rejected" && (
                <div className="rounded-xl border p-4 bg-white shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1.5 flex-1">
                            <div className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-red-500"></span>
                                <h2 className="text-sm font-bold text-gray-900">Profile Returned for Revision</h2>
                            </div>
                            <p className="text-xs text-text-secondary">
                                Your administrator has reviewed your profile and requested changes. Please update and resubmit.
                            </p>
                            {rejectionNote && (
                                <div className="mt-2 p-3 bg-red-50 border border-red-100 rounded-lg">
                                    <p className="text-xs font-semibold text-red-700 mb-0.5">Note from your administrator:</p>
                                    <p className="text-xs text-red-700 whitespace-pre-wrap">{rejectionNote.replace("Your company administrator has reviewed your profile and requires some changes before approval.\n\nNote from your administrator: ", "")}</p>
                                </div>
                            )}
                            {!isProfileComplete && missingFields.length > 0 && (
                                <p className="text-[11px] text-amber-700 font-medium">
                                    ⚠️ Required to submit: <span className="font-semibold">{missingFields.join(", ")}</span>
                                </p>
                            )}
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSubmitOnboarding}
                            disabled={submittingOnboarding || !isProfileComplete}
                            className={`font-bold shadow-xs shrink-0 ${
                                isProfileComplete
                                    ? "bg-primary text-white hover:bg-primary/90 cursor-pointer"
                                    : "bg-gray-200 text-gray-400 cursor-not-allowed hover:bg-gray-200"
                            }`}
                        >
                            {submittingOnboarding ? (
                                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4 mr-1.5" />
                            )}
                            Resubmit for Approval
                        </Button>
                    </div>
                    {submitSuccessMessage && (
                        <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-900">
                            {submitSuccessMessage}
                        </div>
                    )}
                </div>
            )}

            {/* Worker Onboarding Status & Submission Banner — hidden for pure admins/managers */}
            {!userData?.isManagerOrAdmin && userData?.user_state !== "Profile_Rejected" && !(approvalBannerDismissed && (userData?.user_state === "Profile_Complete" || userData?.user_state === "Listed")) && (
                <div className="rounded-xl border p-4 bg-white shadow-xs">
                    {userData?.user_state === "Pending_Review" ? (
                        <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse"></span>
                                    <h2 className="text-sm font-bold text-gray-900">Profile Submitted: Pending Review</h2>
                                </div>
                                <p className="text-xs text-text-secondary">
                                    Your company administrator has been notified.
                                </p>
                            </div>
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                Pending Approval
                            </span>
                        </div>
                    ) : userData?.user_state === "Profile_Complete" || userData?.user_state === "Listed" ? (
                        !approvalBannerDismissed ? (
                            <div className="flex items-center justify-between gap-4">
                                <div className="flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
                                    <h2 className="text-sm font-bold text-gray-900">Profile Approved</h2>
                                </div>
                                <button
                                    onClick={() => {
                                        localStorage.setItem("approval_banner_dismissed", "true");
                                        setApprovalBannerDismissed(true);
                                    }}
                                    className="ml-auto text-gray-400 hover:text-gray-600 transition-colors shrink-0"
                                    aria-label="Dismiss"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                        ) : null
                    ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-sm font-bold text-gray-900">Complete Your Worker Onboarding</h2>
                                    {isProfileComplete ? (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            Ready to Submit
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                            Incomplete
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-text-secondary">
                                    Review your general information, trade skills, and work preferences below. When you're ready, submit your profile for manager approval.
                                </p>
                                {!isProfileComplete && missingFields.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        <span className="text-[11px] font-medium text-amber-800">Missing required:</span>
                                        {missingFields.map((field) => (
                                            <span key={field} className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-amber-100/80 text-amber-900 border border-amber-200">
                                                {field}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-emerald-700 font-medium pt-0.5">
                                        ✓ All required information completed. Click submit to send to your manager for approval.
                                    </p>
                                )}
                            </div>
                            <Button
                                size="sm"
                                onClick={handleSubmitOnboarding}
                                disabled={submittingOnboarding || !isProfileComplete}
                                className={`font-bold shadow-xs shrink-0 ${
                                    isProfileComplete 
                                        ? "bg-primary text-white hover:bg-primary/90 cursor-pointer" 
                                        : "bg-gray-200 text-gray-400 cursor-not-allowed hover:bg-gray-200"
                                }`}
                            >
                                {submittingOnboarding ? (
                                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4 mr-1.5" />
                                )}
                                Submit for Approval
                            </Button>
                        </div>
                    )}

                    {submitSuccessMessage && userData?.user_state === "Pending_Review" && (
                        <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-900">
                            {submitSuccessMessage}
                        </div>
                    )}
                </div>
            )}

            {/* Tab Navigation */}
            <div className="border-b border-card-border overflow-x-auto">
                <nav className="flex space-x-2 min-w-max">
                    {tabs.map((tab) => {
                        const isActive = activeTab.toLowerCase() === tab.name.toLowerCase();
                        return (
                            <button
                                key={tab.name}
                                onClick={() => handleTabChange(tab.name)}
                                className={`pb-3 px-3 flex items-center text-sm font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                                    isActive
                                        ? "border-primary text-primary"
                                        : "border-transparent text-text-secondary hover:text-gray-900 hover:border-gray-300"
                                }`}
                            >
                                <tab.icon size={16} className={`mr-2 ${isActive ? "text-primary" : "text-gray-400"}`} />
                                {tab.name}
                            </button>
                        );
                    })}
                </nav>
            </div>

            {/* ─── TAB 1: General ─── */}
            {(activeTab === "General" || activeTab === "My Profile") && (
                <GeneralProfileTab
                    initialData={{
                        id: userData?.id || "",
                        email: userData?.email || "",
                        full_name: userData?.full_name || "",
                        phone: userData?.phone || "",
                        avatar_url: userData?.avatar_url || workerProfile?.photo_url || "",
                        home_city: workerProfile?.home_city || "",
                        home_state: workerProfile?.home_state || "",
                        home_zip_code: workerProfile?.home_zip_code || "",
                        lat: workerProfile?.lat,
                        lng: workerProfile?.lng,
                        languages: workerProfile?.languages || [{ name: "English", proficiency: "Fluent" }],
                    }}
                />
            )}

            {/* ─── TAB 2: My Job ─── */}
            {activeTab === "My Job" && (
                <JobProfileTab
                    userId={userData?.id || ""}
                    initialData={{
                        trade: workerProfile?.trade || "",
                        // skills is no longer passed — loaded internally via getWorkerRolesAction
                        // certifications are loaded internally via getWorkerRolesAction (from worker_certifications table)
                    }}
                />
            )}

            {/* ─── TAB 3: Marketplace Preferences ─── */}
            {(activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") && (
                <div className="space-y-6">
                    <MarketplacePreferencesTab
                        initialData={{
                            travel_radius_miles: workerProfile?.travel_radius_miles || 50,
                            earliest_start_time: workerProfile?.earliest_start_time || "06:00",
                            latest_end_time: workerProfile?.latest_end_time || "17:00",
                            tools_equipment: workerProfile?.tools_equipment || "",
                        }}
                    />
                </div>
            )}

            {/* ─── TAB 4: Notifications ─── */}
            {activeTab === "Notifications" && (
                <NotificationPreferencesForm initialData={userPrefs} />
            )}
        </div>
    );
}
