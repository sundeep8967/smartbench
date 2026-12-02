"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, UserCircle, Briefcase, Award, Navigation, CalendarDays, CheckCircle2, XCircle, AlertCircle, Loader2, DollarSign, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { GeneralProfileTab } from "@/components/profile/general-profile-tab";
import { JobProfileTab } from "@/components/profile/job-profile-tab";
import { CredentialsProfileTab } from "@/components/profile/credentials-profile-tab";
import { MarketplacePreferencesTab } from "@/components/profile/marketplace-preferences-tab";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import WorkerProfileLoading from "./loading";
import { AdminRateControlsCard, AdminRateControlsRef } from "@/components/employees/admin-rate-controls-card";
import { DeleteEmployeeButton } from "@/components/employees/delete-employee-button";
import { createClient } from "@/lib/supabase/client";
import useSWR, { mutate } from "swr";
import { motion } from "framer-motion";
import { fetcher } from "@/lib/swr-fetcher";

type TabType = "General" | "My Job" | "Credentials" | "Marketplace" | "Availability" | "Hourly Rate";

export default function EmployeeProfileUnifiedPage() {
    const router = useRouter();
    const params = useParams();
    const searchParams = useSearchParams();
    const userId = (params?.id as string) || "";
    const { toast } = useToast();

    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [isCurrentAdmin, setIsCurrentAdmin] = useState(false);

    useEffect(() => {
        const fetchCurrentViewer = async () => {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setCurrentUserId(user.id);

            const { data: member } = await supabase
                .from("company_members")
                .select("roles")
                .eq("user_id", user.id)
                .eq("status", "Active")
                .maybeSingle();

            const roles: string[] = Array.isArray(member?.roles)
                ? member.roles.map((r: any) => String(r).toLowerCase())
                : [];

            setIsCurrentAdmin(roles.some((r) => ["admin", "manager", "superadmin"].includes(r)));
        };
        fetchCurrentViewer();
    }, []);

    const tabParam = searchParams.get("tab");
    const [activeTab, setActiveTab] = useState<TabType>(() => {
        if (tabParam === "job") return "My Job";
        if (tabParam === "preferences" || tabParam === "marketplace" || tabParam === "Marketplace Preferences") return "Marketplace";
        if (tabParam === "availability") return "Availability";
        if (tabParam === "rates" || tabParam === "hourly_rate") return "Hourly Rate";
        return "General";
    });

    const adminControlsRef = useRef<AdminRateControlsRef>(null);
    const [isTabDirty, setIsTabDirty] = useState(false);
    const [isAdminControlsDirty, setIsAdminControlsDirty] = useState(false);
    const [isApproving, setIsApproving] = useState(false);
    const [isRejecting, setIsRejecting] = useState(false);
    const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
    const [rejectNote, setRejectNote] = useState("");

    // Fetch employee data
    const { data, error, isLoading } = useSWR(
        userId ? `/api/employees/${userId}` : null,
        fetcher,
        { revalidateOnFocus: false, dedupingInterval: 5000 }
    );
    const employee = data?.employee || data;

    const handleTabChange = (tabName: TabType) => {
        setActiveTab(tabName);
        if (typeof window !== "undefined") {
            const urlParams = new URLSearchParams(window.location.search);
            urlParams.set("tab", tabName);
            window.history.replaceState(null, "", `?${urlParams.toString()}`);
        }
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

    const missingApprovalFields = useMemo(() => {
        if (!employee) return [] as string[];

        // Calculate completeness according to required profile + admin rate rules
        const hasName = Boolean(employee.name?.trim() && employee.name !== "Unknown");
        const hasPhone = Boolean(employee.phone?.trim());
        const hasAddress = Boolean(employee.home_zip_code?.trim() || employee.home_city?.trim());
        const hasPrimaryRole = Boolean(employee.primary_role?.trade_id && employee.primary_role?.role_id) || Boolean(employee.trade);
        const hasEnglishProficiency = Array.isArray(employee.languages)
            ? employee.languages.some((l: any) => l.name === 'English' && l.proficiency)
            : false;

        const workerSkills = (employee.skills && typeof employee.skills === 'object' && !Array.isArray(employee.skills))
            ? employee.skills
            : {};
        const holdsRecommended = workerSkills.holds_recommended_credentials !== false;
        const certsCount = Array.isArray(employee.certifications) ? employee.certifications.length : 0;
        const hasCredentialsRequirement = !holdsRecommended || certsCount > 0;

        const travelRadius = employee.travel_radius_miles ?? employee.max_travel_distance_miles;
        const hasTravelRadius = typeof travelRadius === 'number' && travelRadius > 0;
        const hasShiftTimes = Boolean(employee.earliest_start_time && employee.latest_end_time);
        const hasTools = Boolean(employee.tools_equipment?.trim());
        const hasAboutMe = Boolean(
            (employee.about_me && typeof employee.about_me === 'string' && employee.about_me.trim()) ||
            (employee.skills?.about_me && typeof employee.skills.about_me === 'string' && employee.skills.about_me.trim())
        );
        const hasStandardRate = Number(employee.hourly_rate) > 0;
        const isCustomOvertime =
            employee.ot_rate_type?.toLowerCase() === 'custom_rate' ||
            employee.ot_rate_type?.toLowerCase() === 'custom rate';
        const hasOvertimeRate = !isCustomOvertime || Number(employee.overtime_rate) > 0;

        const missingFields: string[] = [];
        if (!hasPrimaryRole) missingFields.push("Primary Trade & Role");
        if (!hasName) missingFields.push("Full Name");
        if (!hasPhone) missingFields.push("Phone Number");
        if (!hasAddress) missingFields.push("Home Address / Zip");
        if (!hasEnglishProficiency) missingFields.push("English Proficiency");
        if (!hasCredentialsRequirement) missingFields.push("Credentials (or toggle No)");
        if (!hasTravelRadius) missingFields.push("Travel Radius");
        if (!hasShiftTimes) missingFields.push("Shift Start & End Times");
        if (!hasTools) missingFields.push("Tools & Equipment");
        if (!hasAboutMe) missingFields.push("About Me");
        if (!hasStandardRate) missingFields.push("Standard Lending Rate (Hourly Rate tab)");
        if (!hasOvertimeRate) missingFields.push("Overtime Lending Rate (Hourly Rate tab)");
        return missingFields;
    }, [employee]);

    // Tell header whether this employee has a pending approval so it can show Reject/Approve buttons
    useEffect(() => {
        if (!employee) return;
        const pending = employee.user_state === "Pending_Review" || employee.deployment_status === "Pending Approval";
        const isComplete = missingApprovalFields.length === 0;

        window.dispatchEvent(new CustomEvent("employeePendingApproval", {
            detail: {
                isPending: pending,
                employeeId: userId,
                isComplete,
                missingFields: missingApprovalFields,
            }
        }));
    }, [employee, userId, missingApprovalFields]);

    // Cleanup on unmount — hide approval buttons in header
    useEffect(() => {
        return () => {
            window.dispatchEvent(new CustomEvent("employeePendingApproval", {
                detail: {
                    isPending: false,
                    employeeId: null,
                    isComplete: false,
                    missingFields: [],
                }
            }));
        };
    }, []);

    const activeFormId = 
        activeTab === "General" ? "profile-general-form" :
        activeTab === "My Job" ? "profile-job-form" :
        activeTab === "Credentials" ? "profile-credentials-form" :
        activeTab === "Marketplace" ? "profile-preferences-form" :
        "";

    const handleApprove = async () => {
        setIsApproving(true);
        try {
            // NOTE: Intentionally do NOT call requestSubmit() here.
            // Approval is a pure state transition (Pending_Review → Profile_Complete).
            // Auto-saving the active form tab would dispatch profileSaveStatus events
            // that bleed into the Save Profile spinner. Admin must save manually first.

            const res = await fetch("/api/employees/edit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    workerId: userId,
                    approve: true,
                }),
            });

            const resData = await res.json();
            if (!res.ok) {
                throw new Error(resData.error || "Failed to approve profile");
            }

            toast({
                title: "Profile Approved",
                description: `${employee?.name || 'Employee'}'s profile has been approved and marked as complete.`,
                variant: "success",
            });

            await mutate(`/api/employees/${userId}`);
            await mutate("/api/employees");
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Approval Failed",
                description: err.message || "Failed to approve profile.",
                variant: "destructive",
            });
        } finally {
            setIsApproving(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("employeeApprovalActionDone"));
            }
        }
    };

    const handleReject = async () => {
        setIsRejecting(true);
        try {
            const res = await fetch("/api/employees/edit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    workerId: userId,
                    reject: true,
                    rejectNote: rejectNote.trim() || undefined,
                }),
            });

            const resData = await res.json();
            if (!res.ok) {
                throw new Error(resData.error || "Failed to reject profile");
            }

            toast({
                title: "Profile Rejected",
                description: `${employee?.name || 'Employee'} has been notified to revise their profile.`,
                variant: "success",
            });

            setRejectDialogOpen(false);
            setRejectNote("");
            await mutate(`/api/employees/${userId}`);
            await mutate("/api/employees");
            router.refresh();
        } catch (err: any) {
            toast({
                title: "Rejection Failed",
                description: err.message || "Failed to reject profile.",
                variant: "destructive",
            });
        } finally {
            setIsRejecting(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("employeeApprovalActionDone"));
            }
        }
    };

    // Handle global Save Profile and Cancel actions from header
    useEffect(() => {
        const handleSave = async () => {
            if (activeTab === "Hourly Rate" && adminControlsRef.current?.isDirty) {
                await adminControlsRef.current.save(Boolean(activeFormId));
            }
            if (activeFormId) {
                const activeForm = document.getElementById(activeFormId) as HTMLFormElement;
                if (activeForm) {
                    if (typeof activeForm.requestSubmit === "function") {
                        try {
                            activeForm.requestSubmit();
                        } catch {
                            activeForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
                        }
                    } else {
                        activeForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
                    }
                }
            } else {
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        };

        const handleCancel = () => {
            router.push("/app/employees");
        };

        const handleHeaderReject = () => {
            // Open the reject feedback modal instead of directly triggering rejection
            setRejectDialogOpen(true);
        };

        window.addEventListener("triggerEmployeeProfileSave", handleSave);
        window.addEventListener("triggerEmployeeProfileCancel", handleCancel);

        // Header approval action events — use latest handleApprove via direct ref
        window.addEventListener("triggerEmployeeApprove", handleApprove);
        window.addEventListener("triggerEmployeeReject", handleHeaderReject);

        return () => {
            window.removeEventListener("triggerEmployeeProfileSave", handleSave);
            window.removeEventListener("triggerEmployeeProfileCancel", handleCancel);
            window.removeEventListener("triggerEmployeeApprove", handleApprove);
            window.removeEventListener("triggerEmployeeReject", handleHeaderReject);
        };
    }, [activeFormId, activeTab, router, handleApprove, handleReject]);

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
    const isPendingApproval = employee.user_state === "Pending_Review" || employee.deployment_status === "Pending Approval";
    const currentRoles = Array.isArray(employee.roles) ? employee.roles : [];
    const canonicalRole = currentRoles.find((r: string) => ['admin', 'manager', 'supervisor', 'worker'].includes(r.toLowerCase())) || 'worker';

    const tabs = [
        { name: "General" as TabType, icon: UserCircle },
        { name: "My Job" as TabType, icon: Briefcase },
        { name: "Credentials" as TabType, icon: Award },
        { name: "Marketplace" as TabType, icon: Navigation },
        { name: "Availability" as TabType, icon: CalendarDays },
        { name: "Hourly Rate" as TabType, icon: DollarSign },
    ];

    return (
        <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="w-full space-y-6 max-w-4xl mx-auto pb-16"
        >
            {/* Top Navigation */}
            <div className="flex items-center justify-between">
                <Link 
                    href="/app/employees"
                    prefetch={true}
                    className="flex items-center text-sm font-semibold text-text-secondary hover:text-gray-900 transition-colors w-fit cursor-pointer"
                >
                    <ChevronLeft size={16} className="mr-1" />
                    Back to Employees
                </Link>
            </div>

            {/* Pending Approval Admin Banner — buttons moved to global header */}
            {isPendingApproval && (
                <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-700 shrink-0 mt-0.5">
                            <AlertCircle className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-bold text-gray-900 text-base">Pending Profile Approval</h3>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    Review Required
                                </span>
                            </div>
                            <p className="text-xs text-text-secondary mt-1 max-w-xl leading-relaxed">
                                {missingApprovalFields.length > 0
                                    ? "Complete all required fields below (including Hourly Rate) so the Approve Profile button appears."
                                    : <>This employee has submitted their profile for admin review. Verify their details, set their marketplace rates, and click <strong>Approve Profile</strong> to mark them ready.</>}
                            </p>
                            {missingApprovalFields.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {missingApprovalFields.map((field) => (
                                        <span key={field} className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/80 text-amber-900 border border-amber-300/70">
                                            • {field}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Reject Profile Feedback Modal */}
            <Dialog
                open={rejectDialogOpen}
                onOpenChange={(open) => {
                    setRejectDialogOpen(open);
                    if (!open && typeof window !== "undefined") {
                        // Dispatch action done to reset any pending reject button spinners in header
                        window.dispatchEvent(new CustomEvent("employeeApprovalActionDone"));
                    }
                }}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2 text-red-600">
                            <XCircle className="h-5 w-5" /> Reject Profile Revision
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Provide optional feedback to {employee?.name} on what needs to be changed before their profile can be approved.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                        <Textarea
                            placeholder="e.g. Please update your home zip code and select a primary trade..."
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            rows={4}
                            className="text-sm"
                        />
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                setRejectDialogOpen(false);
                                if (typeof window !== "undefined") {
                                    window.dispatchEvent(new CustomEvent("employeeApprovalActionDone"));
                                }
                            }}
                            disabled={isRejecting}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            size="sm"
                            onClick={handleReject}
                            disabled={isRejecting}
                            className="bg-red-600 hover:bg-red-700 text-white font-bold"
                        >
                            {isRejecting ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : null}
                            Confirm Rejection
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Tab Navigation (Underline style matching Avatar / My Profile) */}
            <div className="border-b border-card-border overflow-x-auto">
                <nav className="flex space-x-2 min-w-max">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.name;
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
                            home_street_address: (employee as any).home_street_address || "",
                            home_formatted_address: (employee as any).home_formatted_address || "",
                            lat: employee.lat,
                            lng: employee.lng,
                            languages: employee.languages || [],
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
                        }}
                    />
                </div>
            )}

            {/* ─── TAB 3: Credentials ─── */}
            {activeTab === "Credentials" && (
                <div className="space-y-6">
                    <CredentialsProfileTab
                        targetUserId={userId}
                        onDirtyChange={setIsTabDirty}
                        onSaveSuccess={() => mutate(`/api/employees/${userId}`)}
                    />
                </div>
            )}

            {/* ─── TAB 3: Marketplace ─── */}
            {activeTab === "Marketplace" && (
                <div className="space-y-6">
                    <MarketplacePreferencesTab
                        targetUserId={userId}
                        onDirtyChange={setIsTabDirty}
                        onSaveSuccess={() => {
                            mutate(`/api/employees/${userId}`);
                            mutate("/api/employees");
                        }}
                        initialData={{
                            travel_radius_miles: employee.max_travel_distance_miles ?? employee.travel_radius_miles,
                            earliest_start_time: employee.earliest_start_time,
                            latest_end_time: employee.latest_end_time,
                            tools_equipment: Array.isArray(employee.tools_equipment)
                                ? employee.tools_equipment.join(", ")
                                : (employee.tools_equipment || ""),
                            about_me: employee.about_me || "",
                            same_day_opt_in: employee.same_day_opt_in ?? false,
                            same_day_notice_hours: employee.same_day_notice_hours ? Number(employee.same_day_notice_hours) : 1.5,
                            long_term_eligible: employee.long_term_eligible ?? false,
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
                        initialOvertimeRate={employee.overtime_rate}
                        initialOtBasePay={employee.ot_base_pay_rate}
                        initialOtLaborBurden={employee.ot_labor_burden_rate}
                        initialOtMarkup={employee.ot_markup_rate}
                        companyOtRateType={employee.ot_rate_type}
                        initialLongTermEligible={employee.long_term_eligible}
                        initialMinShiftLength={employee.minimum_shift_length_hours?.toString()}
                        onDirtyChange={setIsAdminControlsDirty}
                    />
                </div>
            )}
        </motion.div>
    );
}
