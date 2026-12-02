"use client";

import { useState, useEffect, useRef } from "react";
import { Loader2, UserCircle, Briefcase, Award, Navigation, Bell, X, Crown, Building2, CalendarDays, DollarSign, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { AddressInput, AddressComponents } from "@/components/ui/address-input";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { CredentialsProfileTab } from "@/components/profile/credentials-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import { NotificationPreferencesForm } from "@/app/app/settings/notification-preferences";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import { AdminRateControlsCard, AdminRateControlsRef } from "@/components/employees/admin-rate-controls-card";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams, useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";
import { checkWorkerDelegateStatusAction, acknowledgeWorkerDelegateAction } from "@/app/app/settings/actions";

export default function ProfilePage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");

    const [activeTab, setActiveTab] = useState(() => {
        if (tabParam === "marketplace" || tabParam === "Marketplace" || tabParam === "Marketplace Preferences") return "Marketplace";
        return tabParam || "General";
    });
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

    // Start My Own Company modal state
    const [showStartCompanyModal, setShowStartCompanyModal] = useState(false);
    const [startingCompany, setStartingCompany] = useState(false);
    const [companyForm, setCompanyForm] = useState({
        companyName: "",
        address: "",
        city: "",
        state: "",
        zipCode: "",
        contactPhone: "",
        lat: undefined as number | undefined,
        lng: undefined as number | undefined,
    });

    const [workerRates, setWorkerRates] = useState<any>(null);
    const [workerCertsCount, setWorkerCertsCount] = useState<number>(0);
    const adminControlsRef = useRef<AdminRateControlsRef>(null);

    // Compute whether current user is Company Admin (or manager/superadmin)
    const isCompanyAdmin = Boolean(
        userData?.hasCompany &&
        userData?.roles?.some((r: string) => ['admin', 'manager', 'superadmin'].includes(r.toLowerCase()))
    );

    const tabs = [
        { name: "General", icon: UserCircle },
        { name: "My Job", icon: Briefcase },
        { name: "Credentials", icon: Award },
        { name: "Marketplace", icon: Navigation },
        ...(isCompanyAdmin ? [
            { name: "Availability", icon: CalendarDays },
            { name: "Hourly Rate", icon: DollarSign },
        ] : []),
        { name: "Notifications", icon: Bell },
    ];

    const handleTabChange = (tabName: string) => {
        setActiveTab(tabName);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            const params = new URLSearchParams(window.location.search);
            params.set("tab", tabName);
            window.history.replaceState(null, "", `?${params.toString()}`);
        }
    };

    const fetchAll = async () => {
        try {
            const supabase = createClient();
            const { data: { user }, error: userError } = await supabase.auth.getUser();
            if (userError || !user) { setLoadingPage(false); return; }

            const [userRes, profileRes, prefsRes, memberRes, rolesRes, rejectionRes, ratesRes, certsRes] = await Promise.all([
                (supabase.from("users") as any).select("id, email, full_name, mobile_number, avatar_url, user_state").eq("id", user.id).maybeSingle(),
                supabase.from("worker_profiles").select("*").eq("user_id", user.id).maybeSingle(),
                supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
                supabase.from("company_members").select("roles, status, company_id").eq("user_id", user.id).eq("status", "Active"),
                supabase.from("worker_roles").select("id, trade_id, role_id, years_of_experience, role_type").eq("worker_id", user.id),
                (supabase.from("notifications") as any).select("message, created_at").eq("user_id", user.id).eq("title", "Profile Needs Revision").order("created_at", { ascending: false }).limit(1).maybeSingle(),
                (supabase.from("worker_rates") as any).select("*").eq("worker_id", user.id).maybeSingle(),
                supabase.from("worker_certifications").select("id").eq("worker_id", user.id),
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
                isSuperAdmin: memberRoles.includes('superadmin'),
                hasPrimaryRole: (rolesRes.data || []).some((r: any) => r.role_type === "primary" && r.trade_id && r.role_id),
            };

            setUserData(mergedUser);
            if (profileRes.data) setWorkerProfile(profileRes.data);
            if (prefsRes.data) setUserPrefs(prefsRes.data);
            if (ratesRes.data) setWorkerRates(ratesRes.data);
            if (rejectionRes.data?.message) setRejectionNote(rejectionRes.data.message);

            // Check if user is a designated representative and needs to acknowledge
            try {
                const delegateStatus = await checkWorkerDelegateStatusAction();
                setIsDelegate(delegateStatus.isDelegate);
                setHasAcknowledgedDelegate(delegateStatus.hasAcknowledged);
            } catch (err) {
                console.error("Failed to check delegate status:", err);
            }

            const certCount = Array.isArray(certsRes.data) ? certsRes.data.length : 0;
            setWorkerCertsCount(certCount);

            const workerSkills = (profileRes.data?.skills && typeof profileRes.data.skills === 'object' && !Array.isArray(profileRes.data.skills))
                ? profileRes.data.skills
                : {};
            const holdsRecommended = workerSkills.holds_recommended_credentials !== false;
            const meetsCredentials = !holdsRecommended || certCount > 0;

            const loadedHasEnglish = Array.isArray(profileRes.data?.languages)
                ? profileRes.data.languages.some((l: any) => l.name === 'English' && l.proficiency)
                : false;

            const loadedTravelRadius = profileRes.data?.travel_radius_miles ?? profileRes.data?.max_travel_distance_miles;
            const hasTravelRadius = typeof loadedTravelRadius === 'number' && loadedTravelRadius > 0;
            const hasTimes = Boolean(profileRes.data?.earliest_start_time && profileRes.data?.latest_end_time);
            const hasTools = Boolean((profileRes.data as any)?.tools_equipment?.trim());
            const hasAboutMe = Boolean(
                ((profileRes.data as any)?.about_me && typeof (profileRes.data as any).about_me === "string" && (profileRes.data as any).about_me.trim()) ||
                (workerSkills?.about_me && typeof workerSkills.about_me === "string" && workerSkills.about_me.trim())
            );

            const initialComplete = Boolean(
                mergedUser.full_name?.trim() &&
                mergedUser.phone?.trim() &&
                (profileRes.data?.home_zip_code?.trim() || profileRes.data?.home_city?.trim()) &&
                loadedHasEnglish &&
                mergedUser.hasPrimaryRole &&
                meetsCredentials &&
                hasTravelRadius &&
                hasTimes &&
                hasTools &&
                hasAboutMe
            );

            // Broadcast user_state and role info to the global header
            // so it can show/hide the Submit/Resubmit buttons without its own stale fetch
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileWorkerState", {
                    detail: {
                        userState: mergedUser.user_state,
                        isWorkerOnly: !mergedUser.isManagerOrAdmin && mergedUser.roles.length > 0,
                        isProfileComplete: initialComplete
                    }
                }));
            }
        } catch (error) {
            console.error("Profile page fetchAll error:", error);
        } finally {
            setLoadingPage(false);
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

    const handleCompanyFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let value = e.target.value;
        if (e.target.name === "zipCode") {
            value = value.replace(/\D/g, "").slice(0, 5);
        } else if (e.target.name === "contactPhone") {
            value = value.replace(/\D/g, "").slice(0, 10);
            if (value.length > 6) {
                value = `(${value.slice(0, 3)}) ${value.slice(3, 6)}-${value.slice(6)}`;
            } else if (value.length > 3) {
                value = `(${value.slice(0, 3)}) ${value.slice(3)}`;
            } else if (value.length > 0) {
                value = `(${value}`;
            }
        }
        setCompanyForm((prev) => ({ ...prev, [e.target.name]: value }));
    };

    const handleCompanyAddressChange = (address: string, components?: AddressComponents) => {
        if (components) {
            const stateVal = (components.state || "").toLowerCase();
            if (stateVal && stateVal !== "minnesota" && stateVal !== "mn") {
                toast({
                    title: "Location Not Supported",
                    description: "SmartBench is currently available in Minnesota only. We're expanding soon!",
                    variant: "destructive",
                });
                setCompanyForm((prev) => ({ ...prev, address: "", lat: undefined, lng: undefined }));
                return;
            }
            setCompanyForm((prev) => ({
                ...prev,
                address: components.street || address,
                city: components.city || prev.city,
                state: components.state || prev.state,
                zipCode: (components.zipCode || prev.zipCode).replace(/\D/g, "").slice(0, 5),
                lat: components.lat,
                lng: components.lng,
            }));
        } else {
            setCompanyForm((prev) => ({ ...prev, address }));
        }
    };

    const resetCompanyForm = () => {
        setCompanyForm({
            companyName: "",
            address: "",
            city: "",
            state: "",
            zipCode: "",
            contactPhone: "",
            lat: undefined,
            lng: undefined,
        });
    };

    const handleStartCompany = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!companyForm.companyName.trim()) {
            toast({ title: "Company name is required", variant: "destructive" });
            return;
        }
        setStartingCompany(true);
        try {
            const supabase = createClient();
            const res = await fetch("/api/company/create", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(companyForm),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to create company");

            // Force a session refresh so the proxy immediately sees is_onboarded=true.
            // Without this the browser still holds the old JWT, causing the proxy to
            // redirect back to /onboarding on the first navigation attempt.
            await supabase.auth.refreshSession();

            toast({
                title: "Company Created ✓",
                description: `${companyForm.companyName} has been created. Redirecting to your dashboard…`,
                variant: "success",
            });
            setShowStartCompanyModal(false);
            resetCompanyForm();
            window.location.replace("/app");
        } catch (err: any) {
            toast({ title: "Failed to Create Company", description: err.message, variant: "destructive" });
        } finally {
            setStartingCompany(false);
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

    const workerSkills = (workerProfile?.skills && typeof workerProfile.skills === 'object' && !Array.isArray(workerProfile.skills))
        ? workerProfile.skills
        : {};
    const holdsRecommended = workerSkills.holds_recommended_credentials !== false;
    const meetsCredentials = !holdsRecommended || workerCertsCount > 0;

    const travelRadius = workerProfile?.travel_radius_miles ?? workerProfile?.max_travel_distance_miles;
    const hasTravelRadius = typeof travelRadius === 'number' && travelRadius > 0;
    const hasShiftTimes = Boolean(workerProfile?.earliest_start_time && workerProfile?.latest_end_time);
    const hasTools = Boolean(workerProfile?.tools_equipment?.trim());
    const hasAboutMe = Boolean(
        (workerSkills?.about_me && typeof workerSkills.about_me === "string" && workerSkills.about_me.trim())
    );

    // Check completion criteria across all required profile fields
    const missingFields: string[] = [];
    if (!userData?.full_name?.trim()) missingFields.push("Full Name (General tab)");
    if (!userData?.phone?.trim()) missingFields.push("Phone Number (General tab)");
    if (!workerProfile?.home_zip_code?.trim() && !workerProfile?.home_city?.trim()) missingFields.push("Home Address / City / Zip (General tab)");
    if (!hasEnglishProficiency) missingFields.push("English Proficiency (General tab)");
    if (!userData?.hasPrimaryRole) missingFields.push("Primary Trade & Role (My Job tab)");
    if (!meetsCredentials) missingFields.push("Credentials (Credentials tab)");
    if (!hasTravelRadius) missingFields.push("Travel Radius (Marketplace tab)");
    if (!hasShiftTimes) missingFields.push("Start & End Times (Marketplace tab)");
    if (!hasTools) missingFields.push("Tools & Equipment (Marketplace tab)");
    if (!hasAboutMe) missingFields.push("About Me (Marketplace tab)");

    const isProfileComplete = missingFields.length === 0;

    const activeFormId = 
        (activeTab === "General" || activeTab === "My Profile") ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        activeTab === "Credentials" ? "profile-credentials-form" :
        (activeTab === "Marketplace" || activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") ? "profile-preferences-form" :
        "profile-notifications-form";

    // Re-broadcast isProfileComplete and user_state to header whenever it changes
    useEffect(() => {
        if (typeof window === "undefined") return;
        window.dispatchEvent(new CustomEvent("profileWorkerState", {
            detail: {
                isProfileComplete,
                userState: userData?.user_state,
                isWorkerOnly: !userData?.isManagerOrAdmin && userData?.roles && userData.roles.length > 0,
            }
        }));
    }, [isProfileComplete, userData?.user_state, userData?.isManagerOrAdmin, userData?.roles]);

    // Listen to global header Save Changes button clicks
    useEffect(() => {
        const handleSave = async () => {
            if (activeTab === "Hourly Rate" && adminControlsRef.current?.isDirty) {
                await adminControlsRef.current.save(Boolean(activeFormId));
            }
            if (activeFormId) {
                const activeForm = document.getElementById(activeFormId) as HTMLFormElement;
                if (activeForm) {
                    if (typeof activeForm.checkValidity === "function" && !activeForm.checkValidity()) {
                        window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                        activeForm.reportValidity();
                        return;
                    }
                    if (typeof activeForm.requestSubmit === "function") {
                        try {
                            activeForm.requestSubmit();
                        } catch {
                            // Fallback if browser blocks requestSubmit due to validation constraint
                            activeForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
                        }
                    } else {
                        activeForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
                    }
                } else {
                    window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                }
            } else {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        };
        window.addEventListener("triggerProfileSave", handleSave);
        return () => window.removeEventListener("triggerProfileSave", handleSave);
    }, [activeFormId, activeTab]);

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
            {userData?.user_state !== "Profile_Rejected" && 
             !(approvalBannerDismissed && (
                 ((userData?.user_state === "Profile_Complete" || userData?.user_state === "Listed") && isProfileComplete) ||
                 (userData?.isManagerOrAdmin && isProfileComplete)
             )) && (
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
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
                            <div className="space-y-1.5 w-full">
                                {isProfileComplete ? (
                                    <div className="flex items-center justify-between gap-4 w-full">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                {userData?.isManagerOrAdmin ? (
                                                    <>
                                                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
                                                        <h2 className="text-sm font-bold text-gray-900">
                                                            Profile Approved
                                                        </h2>
                                                    </>
                                                ) : (
                                                    <h2 className="text-sm font-bold text-gray-900">
                                                        {!userData?.hasCompany
                                                            ? "Your Profile is Complete."
                                                            : "Your Profile is Complete. Please Submit for Approval."}
                                                    </h2>
                                                )}
                                            </div>
                                            {!userData?.isManagerOrAdmin && userData?.hasCompany && (
                                                <div className="pt-1">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        disabled={submittingOnboarding}
                                                        onClick={handleSubmitOnboarding}
                                                        className="h-8 text-xs font-semibold bg-primary text-white hover:bg-primary/90 flex items-center gap-1.5 cursor-pointer shadow-xs"
                                                    >
                                                        {submittingOnboarding ? (
                                                            <Loader2 size={14} className="animate-spin" />
                                                        ) : (
                                                            <BadgeCheck size={14} />
                                                        )}
                                                        Submit for Approval
                                                    </Button>
                                                </div>
                                            )}
                                            {!userData?.hasCompany && (
                                                <div className="space-y-2 pt-0.5">
                                                    <p className="text-xs text-text-secondary">
                                                        You are not currently part of a company. Accept an invitation to join a team, or start your own company below.
                                                    </p>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        onClick={() => setShowStartCompanyModal(true)}
                                                        className="h-8 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                                    >
                                                        <Building2 size={14} />
                                                        Start My Own Company
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                        {userData?.isManagerOrAdmin && (
                                            <button
                                                onClick={() => {
                                                    localStorage.setItem("approval_banner_dismissed", "true");
                                                    setApprovalBannerDismissed(true);
                                                }}
                                                className="ml-auto text-gray-400 hover:text-gray-600 transition-colors shrink-0 p-1"
                                                aria-label="Dismiss"
                                            >
                                                <X size={16} />
                                            </button>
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
                                            Make sure to complete and save all required fields marked with an asterisk:
                                        </p>
                                        {missingFields.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5 pt-1">
                                                {missingFields.map((field) => (
                                                    <span
                                                        key={field}
                                                        className="inline-flex items-center text-[11px] font-medium text-amber-900 bg-amber-100/70 border border-amber-200/80 px-2 py-0.5 rounded"
                                                    >
                                                        • {field}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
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
                    isSuperAdmin={Boolean(userData?.isSuperAdmin)}
                    isCompanyAdmin={isCompanyAdmin}
                    initialData={{
                        id: userData?.id || "",
                        email: userData?.email || "",
                        full_name: userData?.full_name || "",
                        phone: userData?.phone || "",
                        avatar_url: userData?.avatar_url || workerProfile?.photo_url || "",
                        home_city: workerProfile?.home_city || "",
                        home_state: workerProfile?.home_state || "",
                        home_zip_code: workerProfile?.home_zip_code || "",
                        home_street_address: (workerProfile as any)?.home_street_address || "",
                        home_formatted_address: (workerProfile as any)?.home_formatted_address || "",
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
                    onSaveSuccess={fetchAll}
                />
            )}

            {/* ─── TAB 3: Credentials ─── */}
            {activeTab === "Credentials" && (
                <CredentialsProfileTab
                    onSaveSuccess={fetchAll}
                />
            )}

            {/* ─── TAB 4: Marketplace ─── */}
            {(activeTab === "Marketplace" || activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") && (
                <div className="space-y-6">
                    <MarketplacePreferencesTab
                        targetUserId={userData?.id}
                        onSaveSuccess={fetchAll}
                        initialData={{
                            travel_radius_miles: workerProfile?.travel_radius_miles ?? workerProfile?.max_travel_distance_miles ?? null,
                            earliest_start_time: workerProfile?.earliest_start_time ?? null,
                            latest_end_time: workerProfile?.latest_end_time ?? null,
                            tools_equipment: workerProfile?.tools_equipment || "",
                            about_me: (workerProfile?.about_me || (typeof workerSkills?.about_me === "string" ? workerSkills.about_me : "")) || "",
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

            {/* ─── TAB: Availability Calendar (Company Admin) ─── */}
            {activeTab === "Availability" && isCompanyAdmin && (
                <div className="space-y-6">
                    <WorkerAvailabilityCalendar workerId={userData?.id || ""} />
                </div>
            )}

            {/* ─── TAB: Hourly Rate (Company Admin) ─── */}
            {activeTab === "Hourly Rate" && isCompanyAdmin && (
                <div className="space-y-6">
                    <AdminRateControlsCard
                        ref={adminControlsRef}
                        workerId={userData?.id || ""}
                        initialRole="worker"
                        initialBasePay={workerRates?.base_pay_rate}
                        initialLaborBurden={workerRates?.labor_burden_rate}
                        initialMarkup={workerRates?.markup_rate}
                        initialHourlyRate={workerRates?.hourly_rate}
                        initialOvertimeRate={workerRates?.overtime_rate}
                        initialOtBasePay={workerRates?.ot_base_pay_rate}
                        initialOtLaborBurden={workerRates?.ot_labor_burden_rate}
                        initialOtMarkup={workerRates?.ot_markup_rate}
                        companyOtRateType={workerRates?.ot_rate_type}
                        initialLongTermEligible={workerProfile?.long_term_eligible}
                        initialMinShiftLength={workerProfile?.minimum_shift_length_hours?.toString()}
                        onDirtyChange={(dirty) => {
                            if (typeof window !== "undefined") {
                                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: dirty } }));
                            }
                        }}
                    />
                </div>
            )}

            {/* ─── Start My Own Company Modal ─── */}
            <Dialog open={showStartCompanyModal} onOpenChange={(open) => { if (!startingCompany) { setShowStartCompanyModal(open); if (!open) resetCompanyForm(); } }}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <div className="flex items-center gap-2 mb-1">
                            <div className="h-9 w-9 bg-primary/10 rounded-lg flex items-center justify-center">
                                <Building2 size={18} className="text-primary" />
                            </div>
                            <DialogTitle className="text-base font-bold text-gray-900">Start Your Own Company</DialogTitle>
                        </div>
                        <DialogDescription className="text-xs text-text-secondary">
                            Create a new company on SmartBench. You&apos;ll be set up as the admin.
                        </DialogDescription>
                    </DialogHeader>

                    <form id="start-company-form" onSubmit={handleStartCompany} className="space-y-4 pt-1">
                        {/* Company Name */}
                        <div className="space-y-1.5">
                            <Label htmlFor="sc-name" className="text-xs font-semibold text-gray-700">
                                Company Name <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="sc-name"
                                name="companyName"
                                placeholder="Acme Construction LLC"
                                value={companyForm.companyName}
                                onChange={handleCompanyFormChange}
                                className="h-9 text-sm"
                                required
                                disabled={startingCompany}
                            />
                        </div>

                        {/* Address */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Address (Minnesota only)</Label>
                            <AddressInput
                                value={companyForm.address}
                                onChange={handleCompanyAddressChange}
                                placeholder="123 Main St, Minneapolis, MN"
                            />
                        </div>

                        {/* City / State / Zip row */}
                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="sc-city" className="text-xs font-semibold text-gray-700">City</Label>
                                <Input
                                    id="sc-city"
                                    name="city"
                                    placeholder="Minneapolis"
                                    value={companyForm.city}
                                    onChange={handleCompanyFormChange}
                                    className="h-9 text-sm"
                                    disabled={startingCompany}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="sc-state" className="text-xs font-semibold text-gray-700">State</Label>
                                <Input
                                    id="sc-state"
                                    name="state"
                                    placeholder="MN"
                                    value={companyForm.state}
                                    onChange={handleCompanyFormChange}
                                    className="h-9 text-sm"
                                    disabled={startingCompany}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="sc-zip" className="text-xs font-semibold text-gray-700">ZIP</Label>
                                <Input
                                    id="sc-zip"
                                    name="zipCode"
                                    placeholder="55401"
                                    value={companyForm.zipCode}
                                    onChange={handleCompanyFormChange}
                                    className="h-9 text-sm"
                                    disabled={startingCompany}
                                />
                            </div>
                        </div>

                        {/* Phone */}
                        <div className="space-y-1.5">
                            <Label htmlFor="sc-phone" className="text-xs font-semibold text-gray-700">Contact Phone</Label>
                            <Input
                                id="sc-phone"
                                name="contactPhone"
                                placeholder="(612) 555-1234"
                                value={companyForm.contactPhone}
                                onChange={handleCompanyFormChange}
                                className="h-9 text-sm"
                                disabled={startingCompany}
                            />
                        </div>
                    </form>

                    <DialogFooter className="mt-2 gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowStartCompanyModal(false)}
                            disabled={startingCompany}
                            className="text-xs font-medium"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            form="start-company-form"
                            disabled={startingCompany || !companyForm.companyName.trim()}
                            className="text-xs font-semibold flex items-center gap-1.5"
                        >
                            {startingCompany ? (
                                <><Loader2 size={14} className="animate-spin" /> Creating…</>
                            ) : (
                                <><Building2 size={14} /> Create Company</>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
