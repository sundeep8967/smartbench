"use client";

import { useState, useEffect } from "react";
import { Loader2, UserCircle, Briefcase, Award, Navigation, Bell, X, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { CredentialsProfileTab } from "@/components/profile/credentials-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import { NotificationPreferencesForm } from "@/app/app/settings/notification-preferences";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams, useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";
import { checkWorkerDelegateStatusAction, acknowledgeWorkerDelegateAction } from "@/app/app/settings/actions";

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
    const [isDelegate, setIsDelegate] = useState(false);
    const [hasAcknowledgedDelegate, setHasAcknowledgedDelegate] = useState(false);
    const [acknowledgingDelegate, setAcknowledgingDelegate] = useState(false);

    const tabs = [
        { name: "General", icon: UserCircle },
        { name: "My Job", icon: Briefcase },
        { name: "Credentials", icon: Award },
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
            supabase.from("company_members").select("roles, status, company_id").eq("user_id", user.id).eq("status", "Active"),
            supabase.from("worker_roles").select("id, trade_id, role_id, years_of_experience, role_type").eq("worker_id", user.id),
            (supabase.from("notifications") as any).select("message, created_at").eq("user_id", user.id).eq("title", "Profile Needs Revision").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        ]);

        const currentAvatar = profileRes.data?.photo_url || (userRes.data as any)?.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || "";

        const membersList = (memberRes.data as any[]) || [];
        const primaryMember = membersList.find((m: any) => {
            const r = ((m.roles || []) as string[]).map((x: string) => String(x).toLowerCase());
            return r.includes('superadmin') || r.includes('admin') || r.includes('manager');
        }) || membersList[0];

        const memberRoles: string[] = Array.isArray(primaryMember?.roles)
            ? (primaryMember.roles as any[]).map((r: any) => String(r).toLowerCase())
            : [];

        const mergedUser = {
            id: user.id,
            email: user.email || (userRes.data as any)?.email || "",
            full_name: (userRes.data as any)?.full_name || user.user_metadata?.full_name || "",
            phone: (userRes.data as any)?.phone || (userRes.data as any)?.mobile_number || user.user_metadata?.phone || "",
            avatar_url: currentAvatar,
            roles: memberRoles,
            hasCompany: Boolean(primaryMember?.company_id),
            user_state: (userRes.data as any)?.user_state || "Pending_Profile",
            isManagerOrAdmin: memberRoles.some((r: string) => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r)),
            hasPrimaryRole: (rolesRes.data || []).some((r: any) => r.role_type === "primary" && r.trade_id && r.role_id),
        };

        setUserData(mergedUser);
        if (profileRes.data) setWorkerProfile(profileRes.data);
        if (prefsRes.data) setUserPrefs(prefsRes.data);
        if (rejectionRes.data?.message) setRejectionNote(rejectionRes.data.message);

        // Check if user is a designated representative and needs to acknowledge
        try {
            const delegateStatus = await checkWorkerDelegateStatusAction();
            setIsDelegate(delegateStatus.isDelegate);
            setHasAcknowledgedDelegate(delegateStatus.hasAcknowledged);
        } catch (err) {
            console.error("Failed to check delegate status:", err);
        }

        setLoadingPage(false);

        // Broadcast user_state and role info to the global header
        // so it can show/hide the Submit/Resubmit buttons without its own stale fetch
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileWorkerState", {
                detail: {
                    userState: mergedUser.user_state,
                    isWorkerOnly: !mergedUser.isManagerOrAdmin && mergedUser.roles.length > 0
                }
            }));
        }
    };

    const handleAcknowledgeDelegate = async () => {
        setAcknowledgingDelegate(true);
        try {
            await acknowledgeWorkerDelegateAction();
            setHasAcknowledgedDelegate(true);
            toast({
                title: "Acknowledgment Recorded ✓",
                description: "Your Company Representative authorization acknowledgment has been recorded.",
                variant: "success"
            });
        } catch (err: any) {
            toast({
                title: "Failed to Save Acknowledgment",
                description: err.message,
                variant: "destructive"
            });
        } finally {
            setAcknowledgingDelegate(false);
        }
    };

    useEffect(() => {
        fetchAll();

        const handleVisibility = () => {
            if (document.visibilityState === "visible") fetchAll();
        };
        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            document.removeEventListener("visibilitychange", handleVisibility);
            // Clear header approval buttons when leaving this page
            window.dispatchEvent(new CustomEvent("profileWorkerState", { detail: { userState: null, isWorkerOnly: false } }));
        };
    }, []);

    // Sync tab from URL on browser navigation
    useEffect(() => {
        if (tabParam && tabParam !== activeTab) setActiveTab(tabParam);
    }, [tabParam]);

    const hasEnglishProficiency = Array.isArray(workerProfile?.languages) 
        ? workerProfile.languages.some((l: any) => l.name === 'English' && l.proficiency)
        : false;

    // Check completion criteria across all required profile fields
    const isProfileComplete = Boolean(
        userData?.full_name?.trim() &&
        userData?.phone?.trim() &&
        (workerProfile?.home_zip_code?.trim() || workerProfile?.home_city?.trim()) &&
        hasEnglishProficiency &&
        userData?.hasPrimaryRole
    );

    const activeFormId = 
        (activeTab === "General" || activeTab === "My Profile") ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        activeTab === "Credentials" ? "profile-credentials-form" :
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

    // Listen for header button click to trigger approval submission
    useEffect(() => {
        const handleTrigger = () => handleSubmitOnboarding();
        window.addEventListener('triggerApprovalSubmit', handleTrigger);
        return () => window.removeEventListener('triggerApprovalSubmit', handleTrigger);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isProfileComplete]);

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
                window.dispatchEvent(new Event('approvalSubmitDone'));
                return;
            }
            setUserData((prev: any) => ({ ...prev, user_state: "Pending_Review" }));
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
            window.dispatchEvent(new Event('approvalSubmitDone'));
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
            {/* Worker Delegate Acknowledgment Banner (Section 3.1 Item 3) */}
            {isDelegate && !hasAcknowledgedDelegate && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4.5 shadow-xs space-y-3">
                    <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-blue-100 text-blue-700 shrink-0 mt-0.5">
                            <Crown size={20} />
                        </div>
                        <div className="space-y-1 flex-1">
                            <h3 className="text-sm font-bold text-blue-900">
                                Designated Company Representative Notice
                            </h3>
                            <p className="text-xs text-blue-800 leading-relaxed italic">
                                &ldquo;Your company has authorized you to review and confirm bookings on their behalf. Please make sure to ask for training and instruction on what to look for at each booking.&rdquo;
                            </p>
                        </div>
                    </div>
                    <div className="flex justify-end pt-1">
                        <Button
                            type="button"
                            size="sm"
                            disabled={acknowledgingDelegate}
                            onClick={handleAcknowledgeDelegate}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer font-semibold shadow-xs"
                        >
                            {acknowledgingDelegate ? "Saving..." : "I Understand & Acknowledge"}
                        </Button>
                    </div>
                </div>
            )}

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
                            {!isProfileComplete && (
                                <p className="text-[11px] text-amber-700 font-medium mt-2">
                                    ⚠️ Make sure to complete all fields marked with a red asterisk in the tabs below before resubmitting.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Worker Onboarding Status & Submission Banner */}
            {userData?.user_state !== "Profile_Rejected" && !(approvalBannerDismissed && ((userData?.user_state === "Profile_Complete" || userData?.user_state === "Listed") && isProfileComplete)) && (
                <div className="rounded-xl border p-4 bg-white shadow-xs">
                    {userData?.user_state === "Pending_Review" ? (
                        <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse"></span>
                                    <h2 className="text-sm font-bold text-gray-900">Profile Submitted</h2>
                                </div>
                            </div>
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                Pending Approval
                            </span>
                        </div>
                    ) : (userData?.user_state === "Profile_Complete" || userData?.user_state === "Listed") && isProfileComplete ? (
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
                                {isProfileComplete ? (
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-sm font-bold text-gray-900">
                                                {userData?.isManagerOrAdmin 
                                                    ? "Your Profile is Complete." 
                                                    : !userData?.hasCompany
                                                    ? "Your Profile is Complete."
                                                    : "Your Profile is Complete. Please Submit for Approval."}
                                            </h2>
                                        </div>
                                        {!userData?.hasCompany && (
                                            <p className="text-xs text-text-secondary">
                                                You are not currently part of a company. When you accept an invitation to join a team, you can submit your profile for approval.
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-sm font-bold text-gray-900">Complete Your Onboarding</h2>
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                                Incomplete
                                            </span>
                                        </div>
                                        <p className="text-xs text-text-secondary">
                                            Make sure to complete all fields marked with a red asterisk in the tabs below.
                                        </p>
                                    </>
                                )}
                            </div>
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
                    onSaveSuccess={fetchAll}
                    hasCompany={Boolean(userData?.hasCompany)}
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
                        languages: workerProfile?.languages || [],
                    }}
                />
            )}

            {/* ─── TAB 2: My Job ─── */}
            {activeTab === "My Job" && (
                <JobProfileTab
                    userId={userData?.id || ""}
                    initialData={{
                        trade: workerProfile?.trade || "",
                    }}
                />
            )}

            {/* ─── TAB 3: Credentials ─── */}
            {activeTab === "Credentials" && (
                <CredentialsProfileTab
                    onSaveSuccess={fetchAll}
                />
            )}

            {/* ─── TAB 4: Marketplace Preferences ─── */}
            {(activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") && (
                <div className="space-y-6">
                    <MarketplacePreferencesTab
                        targetUserId={userData?.id}
                        onSaveSuccess={fetchAll}
                        initialData={{
                            travel_radius_miles: workerProfile?.travel_radius_miles ?? null,
                            earliest_start_time: workerProfile?.earliest_start_time ?? null,
                            latest_end_time: workerProfile?.latest_end_time ?? null,
                            tools_equipment: workerProfile?.tools_equipment || "",
                            same_day_opt_in: workerProfile?.same_day_opt_in ?? false,
                            same_day_notice_hours: workerProfile?.same_day_notice_hours ? Number(workerProfile.same_day_notice_hours) : 1.5,
                            long_term_eligible: workerProfile?.long_term_eligible ?? false,
                        }}
                    />
                </div>
            )}

            {/* ─── TAB 5: Notifications ─── */}
            {activeTab === "Notifications" && (
                <NotificationPreferencesForm initialData={userPrefs} />
            )}
        </div>
    );
}
