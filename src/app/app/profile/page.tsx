"use client";

import { useState, useEffect } from "react";
import { Loader2, UserCircle, Briefcase, Navigation, Bell, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import { NotificationPreferencesForm } from "@/app/app/settings/notification-preferences";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams, useRouter } from "next/navigation";

export default function ProfilePage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");

    const [activeTab, setActiveTab] = useState(tabParam || "General");
    const [userData, setUserData] = useState<any>(null);
    const [workerProfile, setWorkerProfile] = useState<any>(null);
    const [userPrefs, setUserPrefs] = useState<any>(null);
    const [loadingPage, setLoadingPage] = useState(true);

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

        const [userRes, profileRes, prefsRes, memberRes] = await Promise.all([
            (supabase.from("users") as any).select("id, email, full_name, mobile_number, avatar_url").eq("id", user.id).maybeSingle(),
            supabase.from("worker_profiles").select("*").eq("user_id", user.id).maybeSingle(),
            supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
            supabase.from("company_members").select("roles, status, company_id").eq("user_id", user.id).eq("status", "Active").maybeSingle(),
        ]);

        const currentAvatar = profileRes.data?.photo_url || (userRes.data as any)?.avatar_url || user.user_metadata?.avatar_url || "";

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
            isManagerOrAdmin: memberRoles.some((r: string) => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r)),
        };

        setUserData(mergedUser);
        if (profileRes.data) setWorkerProfile(profileRes.data);
        if (prefsRes.data) setUserPrefs(prefsRes.data);
        setLoadingPage(false);
    };

    useEffect(() => {
        fetchAll();
    }, []);

    // Sync tab from URL on browser navigation
    useEffect(() => {
        if (tabParam && tabParam !== activeTab) setActiveTab(tabParam);
    }, [tabParam]);

    const activeFormId = 
        (activeTab === "General" || activeTab === "My Profile") ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        (activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") ? "profile-marketplace-form" :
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

    if (loadingPage) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="ml-3 text-text-secondary font-medium">Loading profile...</span>
            </div>
        );
    }

    const activeSaveLabel = 
        (activeTab === "General" || activeTab === "My Profile") ? "Save Changes" :
        activeTab === "My Job" ? "Save Job Profile" :
        (activeTab === "Marketplace Preferences" || activeTab === "Work Preferences") ? "Save Preferences" :
        "Save Notifications";

    return (
        <div className="w-full space-y-6 pt-2 max-w-4xl pb-16">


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
                        skills: workerProfile?.skills || [],
                        certifications: workerProfile?.certifications || [],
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
                    {userData?.isManagerOrAdmin ? (
                        <WorkerAvailabilityCalendar />
                    ) : (
                        <div className="p-5 bg-gray-50 border border-card-border rounded-xl text-xs text-text-secondary leading-relaxed flex items-center justify-between">
                            <div>
                                <span className="font-bold text-gray-900 block mb-0.5">Marketplace Availability & Schedule</span>
                                Availability calendar and marketplace deployment schedules are managed by your company manager/admin during the worker listing process.
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ─── TAB 4: Notifications ─── */}
            {activeTab === "Notifications" && (
                <NotificationPreferencesForm initialData={userPrefs} />
            )}
        </div>
    );
}
