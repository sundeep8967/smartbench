"use client";

import { useState, useEffect } from "react";
import { Loader2, UserCircle, Clock, Bell } from "lucide-react";
import { WorkerProfileForm } from "@/app/app/settings/worker-profile-form";
import { WorkerSkillsForm } from "@/app/app/settings/worker-skills-form";
import { NotificationPreferencesForm } from "@/app/app/settings/notification-preferences";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams, useRouter } from "next/navigation";

export default function ProfilePage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const tabParam = searchParams.get("tab");

    const [activeTab, setActiveTab] = useState(tabParam || "My Profile");
    const [profile, setProfile] = useState<any>(null);
    const [userPrefs, setUserPrefs] = useState<any>(null);
    const [loadingPage, setLoadingPage] = useState(true);

    const tabs = [
        { name: "My Profile", icon: UserCircle },
        { name: "Work Preferences", icon: Clock },
        { name: "Notifications", icon: Bell },
    ];

    const handleTabChange = (tabName: string) => {
        setActiveTab(tabName);
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", tabName);
        router.push(`?${params.toString()}`, { scroll: false });
    };

    useEffect(() => {
        const fetchAll = async () => {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setLoadingPage(false); return; }

            const [profileRes, prefsRes] = await Promise.all([
                supabase.from("worker_profiles").select("*").eq("user_id", user.id).single(),
                supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
            ]);

            if (profileRes.data) setProfile(profileRes.data);
            if (prefsRes.data) setUserPrefs(prefsRes.data);
            setLoadingPage(false);
        };
        fetchAll();
    }, []);

    // Sync tab from URL on browser navigation
    useEffect(() => {
        if (tabParam && tabParam !== activeTab) setActiveTab(tabParam);
    }, [tabParam]);

    if (loadingPage) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
                <span className="ml-3 text-text-secondary">Loading profile...</span>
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

            {/* ─── Notifications Tab ─── */}
            {activeTab === "Notifications" && (
                <NotificationPreferencesForm initialData={userPrefs} />
            )}
        </div>
    );
}
