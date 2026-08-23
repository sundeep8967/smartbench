"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, UserCircle, Briefcase, Navigation, CalendarDays } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import WorkerProfileLoading from "./loading";
import { AdminRateControlsCard, AdminRateControlsRef } from "@/components/employees/admin-rate-controls-card";
import useSWR, { mutate } from "swr";
import { motion } from "framer-motion";
import { fetcher } from "@/lib/swr-fetcher";

type TabType = "General" | "My Job" | "Marketplace Preferences" | "Availability" | "Hourly Rate";

export default function EmployeeProfileUnifiedPage() {
    const router = useRouter();
    const params = useParams();
    const searchParams = useSearchParams();
    const userId = (params?.id as string) || "";

    const tabParam = searchParams.get("tab");
    const [activeTab, setActiveTab] = useState<TabType>(() => {
        if (tabParam === "job") return "My Job";
        if (tabParam === "preferences" || tabParam === "marketplace") return "Marketplace Preferences";
        if (tabParam === "availability") return "Availability";
        if (tabParam === "rates" || tabParam === "hourly_rate") return "Hourly Rate";
        return "General";
    });

    const adminControlsRef = useRef<AdminRateControlsRef>(null);
    const [isTabDirty, setIsTabDirty] = useState(false);
    const [isAdminControlsDirty, setIsAdminControlsDirty] = useState(false);

    // Fetch employee data
    const { data, error, isLoading } = useSWR(
        userId ? `/api/employees/${userId}` : null,
        fetcher,
        { revalidateOnFocus: false, dedupingInterval: 5000 }
    );
    const employee = data?.employee || data;

    const handleTabChange = (tabName: TabType) => {
        setActiveTab(tabName);
        const urlParams = new URLSearchParams(searchParams.toString());
        urlParams.set("tab", tabName);
        router.push(`?${urlParams.toString()}`, { scroll: false });
    };

    // Listen to dirty state emitted by the active child tab
    useEffect(() => {
        const handleTabDirty = (e: any) => {
            setIsTabDirty(Boolean(e.detail?.isDirty));
        };
        window.addEventListener("profileDirtyStatus", handleTabDirty);
        return () => window.removeEventListener("profileDirtyStatus", handleTabDirty);
    }, []);

    // Combine tab dirty state + admin rate controls dirty state
    const isOverallDirty = isTabDirty || isAdminControlsDirty;
    const lastDispatchedDirty = useRef<boolean | null>(null);

    useEffect(() => {
        if (employee && typeof window !== "undefined" && lastDispatchedDirty.current !== isOverallDirty) {
            lastDispatchedDirty.current = isOverallDirty;
            window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: isOverallDirty } }));
        }
    }, [isOverallDirty, employee]);

    const activeFormId = 
        activeTab === "General" ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        activeTab === "Marketplace Preferences" ? "profile-preferences-form" :
        "";

    // Handle global Save Profile and Cancel actions from header
    useEffect(() => {
        const handleSave = async () => {
            if (activeTab === "Hourly Rate" && adminControlsRef.current?.isDirty) {
                await adminControlsRef.current.save(Boolean(activeFormId));
            }
            if (activeFormId) {
                const activeForm = document.getElementById(activeFormId) as HTMLFormElement;
                if (activeForm) {
                    activeForm.requestSubmit();
                }
            } else {
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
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
    }, [activeFormId, activeTab, router]);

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
    const currentRoles = Array.isArray(employee.roles) ? employee.roles : [];
    const canonicalRole = currentRoles.find((r: string) => ['admin', 'manager', 'supervisor', 'worker'].includes(r.toLowerCase())) || 'worker';

    const tabs = [
        { name: "General" as TabType, icon: UserCircle },
        { name: "My Job" as TabType, icon: Briefcase },
        { name: "Marketplace Preferences" as TabType, icon: Navigation },
        { name: "Availability" as TabType, icon: CalendarDays },
        { name: "Hourly Rate" as TabType, icon: Briefcase }, // Can use DollarSign if imported, falling back to Briefcase
    ];

    return (
        <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6 max-w-5xl pb-16"
        >
            {/* Top Navigation & Status Bar */}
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
                        {canonicalRole} Role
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

            {/* ─── TAB 1: General (GeneralProfileTab UI + Admin Financials) ─── */}
            {activeTab === "General" && (
                <div className="space-y-6">
                    <GeneralProfileTab
                        targetUserId={userId}
                        onDirtyChange={setIsTabDirty}
                        onSaveSuccess={() => mutate(`/api/employees/${userId}`)}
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
                    />
                </div>
            )}

            {/* ─── TAB 2: My Job ─── */}
            {activeTab === "My Job" && (
                <div className="space-y-6">
                    <JobProfileTab
                        userId={userId}
                        onDirtyChange={setIsTabDirty}
                        onSaveSuccess={() => mutate(`/api/employees/${userId}`)}
                        initialData={{
                            trade: employee.trade || "",
                            certifications: employee.certifications || [],
                        }}
                    />
                </div>
            )}

            {/* ─── TAB 3: Marketplace Preferences ─── */}
            {activeTab === "Marketplace Preferences" && (
                <div className="space-y-6">
                    <MarketplacePreferencesTab
                        targetUserId={userId}
                        onDirtyChange={setIsTabDirty}
                        initialData={{
                            travel_radius_miles: employee.max_travel_distance_miles ?? employee.travel_radius_miles,
                            earliest_start_time: employee.earliest_start_time,
                            latest_end_time: employee.latest_end_time,
                            tools_equipment: Array.isArray(employee.tools_equipment)
                                ? employee.tools_equipment.join(", ")
                                : (employee.tools_equipment || ""),
                        }}
                    />
                </div>
            )}

            {/* ─── TAB 4: Availability Calendar ─── */}
            {activeTab === "Availability" && (
                <div className="space-y-6">
                    <WorkerAvailabilityCalendar workerId={userId} />
                </div>
            )}

            {/* ─── TAB 5: Hourly Rate ─── */}
            {activeTab === "Hourly Rate" && (
                <div className="space-y-6">
                    <AdminRateControlsCard
                        ref={adminControlsRef}
                        workerId={userId}
                        initialRole={canonicalRole}
                        initialBasePay={employee.base_pay_rate}
                        initialLaborBurden={employee.labor_burden_rate}
                        initialMarkup={employee.markup_rate}
                        initialHourlyRate={employee.hourly_rate}
                        initialLongTermEligible={employee.long_term_eligible}
                        initialMinShiftLength={employee.minimum_shift_length_hours?.toString()}
                        onDirtyChange={setIsAdminControlsDirty}
                    />
                </div>
            )}
        </motion.div>
    );
}
