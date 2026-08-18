"use client";

import { useParams, useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
    Dialog, DialogContent, DialogTrigger, DialogTitle
} from "@/components/ui/dialog";
import {
    ChevronLeft, Loader2, Camera, Shield, Star, Clock, Briefcase,
    Trash2, Plus, FileText, X, AlertCircle, CheckCircle2,
    ZoomIn, ZoomOut, User, CalendarDays
} from "lucide-react";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";
import { useState, useRef, useEffect } from "react";
import useSWR, { mutate } from "swr";
import { motion } from "framer-motion";
import { fetcher } from "@/lib/swr-fetcher";
import { useToast } from "@/components/ui/use-toast";
import Cropper from "react-easy-crop";
import { getCroppedImg } from "@/lib/cropImage";

// ---- Types ----
interface TradeItem { id: string; name: string; }
interface RoleItem { id: string; name: string; trade_id: string; }
interface SpecialtyItem { id: string; name: string; role_id: string; trade_id: string; }
interface WorkerRoleData {
    id: string; role_type: "primary" | "secondary";
    years_of_experience: number; average_rating: number | null; review_count: number;
    trade_id: string; role_id: string;
    trades: { id: string; name: string };
    roles: { id: string; name: string };
    specialties: { id: string; name: string }[];
}
interface CertData {
    id: string; name: string; is_system: boolean;
    system_certification_id: string | null;
    expiration_date: string | null; document_url: string | null;
}

export default function WorkerProfilePage() {
    const params = useParams();
    const router = useRouter();
    const { toast } = useToast();
    const userId = typeof params.id === "string" ? params.id : "";

    const { data, isLoading, error } = useSWR(
        userId ? `/api/employees/${userId}` : null, fetcher
    );
    const { data: catalogData } = useSWR("/api/admin/trades", fetcher);

    const employee = data?.employee;
    const trades: TradeItem[] = catalogData?.trades?.filter((t: any) => t.is_active) || [];
    const allRoles: RoleItem[] = catalogData?.roles?.filter((r: any) => r.is_active) || [];
    const allSpecialties: SpecialtyItem[] = catalogData?.specialties?.filter((s: any) => s.is_active) || [];
    const systemCerts: { id: string; name: string; credential_type: string }[] = catalogData?.certifications?.filter((c: any) => c.is_active) || [];

    // ---- UI State ----
    const [isDragging, setIsDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    
    // ---- Cropper State ----
    const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
    const [isCropModalOpen, setIsCropModalOpen] = useState(false);
    
    const photoInputRef = useRef<HTMLInputElement>(null);
    const [globalDragCounter, setGlobalDragCounter] = useState(0);
    const initialSnapshotRef = useRef<string>("");
    const formInitialized = useRef(false);

    // ---- Form State (synced from employee on load) ----
    const [formData, setFormData] = useState({
        firstName: "", lastName: "",
        home_zip_code: "", max_travel_distance_miles: 50,
        earliest_start_time: "07:00", latest_end_time: "17:00",
        tools_equipment: "",
    });
    const [hourlyRate, setHourlyRate] = useState("");
    const [longTermEligible, setLongTermEligible] = useState(false);
    const [shiftsWorked, setShiftsWorked] = useState("");
    const [onTimeRating, setOnTimeRating] = useState("");
    const [overallRating, setOverallRating] = useState("");

    // ---- Roles State ----
    const [primaryRole, setPrimaryRole] = useState<{
        id?: string; trade_id: string; role_id: string;
        years_of_experience: number; specialty_ids: string[];
    } | null>(null);
    const [secondaryRoles, setSecondaryRoles] = useState<{
        id?: string; trade_id: string; role_id: string;
        years_of_experience: number; specialty_ids: string[];
    }[]>([]);

    // ---- Certs State ----
    const [certifications, setCertifications] = useState<{
        id?: string; system_certification_id: string | null;
        custom_name: string; expiration_date: string; document_url: string;
        isNew?: boolean;
    }[]>([]);

    // Populate form state when employee loads — only on first load
    useEffect(() => {
        if (!employee) return;
        if (formInitialized.current) return; // don't overwrite local edits after save
        formInitialized.current = true;
        const nameParts = (employee.name || "").split(" ");
        setFormData({
            firstName: nameParts[0] || "",
            lastName: nameParts.slice(1).join(" ") || "",
            home_zip_code: employee.home_zip_code || "",
            max_travel_distance_miles: employee.max_travel_distance_miles || 50,
            earliest_start_time: employee.earliest_start_time?.slice(0, 5) || "07:00",
            latest_end_time: employee.latest_end_time?.slice(0, 5) || "17:00",
            tools_equipment: employee.tools_equipment || "",
        });
        setHourlyRate(employee.hourly_rate ? String(employee.hourly_rate) : "");
        setLongTermEligible(employee.long_term_eligible || false);
        setShiftsWorked(employee.shifts_worked != null ? String(employee.shifts_worked) : "");
        setOnTimeRating(employee.on_time_rating != null ? String(employee.on_time_rating) : "");
        setOverallRating(employee.overall_rating != null ? String(employee.overall_rating) : "");

        if (employee.primary_role) {
            setPrimaryRole({
                id: employee.primary_role.id,
                trade_id: employee.primary_role.trade_id,
                role_id: employee.primary_role.role_id,
                years_of_experience: employee.primary_role.years_of_experience || 0,
                specialty_ids: (employee.primary_role.specialties || []).map((s: any) => s.id),
            });
        }
        if (employee.secondary_roles) {
            setSecondaryRoles(employee.secondary_roles.map((r: WorkerRoleData) => ({
                id: r.id,
                trade_id: r.trade_id,
                role_id: r.role_id,
                years_of_experience: r.years_of_experience || 0,
                specialty_ids: (r.specialties || []).map((s: any) => s.id),
            })));
        }
        if (employee.certifications) {
            setCertifications(employee.certifications.map((c: CertData) => ({
                id: c.id,
                system_certification_id: c.system_certification_id,
                custom_name: c.name,
                expiration_date: c.expiration_date || "",
                document_url: c.document_url || "",
            })));
        }
    }, [employee]);

    // Capture initial snapshot after first data sync
    const hasSnapshotted = useRef(false);
    useEffect(() => {
        if (employee && !hasSnapshotted.current && formData.firstName) {
            hasSnapshotted.current = true;
            initialSnapshotRef.current = JSON.stringify({
                formData, hourlyRate, longTermEligible, shiftsWorked, onTimeRating, overallRating,
                primaryRole, secondaryRoles, certifications,
            });
        }
    }, [employee, formData, hourlyRate, longTermEligible, shiftsWorked, onTimeRating, overallRating, primaryRole, secondaryRoles, certifications]);

    // Compute dirty state
    const currentSnapshot = JSON.stringify({
        formData, hourlyRate, longTermEligible, shiftsWorked, onTimeRating, overallRating,
        primaryRole, secondaryRoles, certifications,
    });
    const isDirty = initialSnapshotRef.current !== "" && currentSnapshot !== initialSnapshotRef.current;

    // Notify header about dirty state
    useEffect(() => {
        window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", {
            detail: { isDirty }
        }));
    }, [isDirty]);

    const getInitials = (name: string) =>
        name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);

    const rolesForTrade = (tradeId: string) => allRoles.filter(r => r.trade_id === tradeId);
    const specialtiesForRole = (tradeId: string, roleId: string) =>
        allSpecialties.filter(s => s.trade_id === tradeId && s.role_id === roleId);

    // ---- Event Bridge for Header Buttons ----
    useEffect(() => {
        const onSave = () => handleSave();
        const onCancel = () => router.back();
        
        window.addEventListener("triggerEmployeeProfileSave", onSave);
        window.addEventListener("triggerEmployeeProfileCancel", onCancel);
        
        return () => {
            window.removeEventListener("triggerEmployeeProfileSave", onSave);
            window.removeEventListener("triggerEmployeeProfileCancel", onCancel);
        };
    }, [
        // Re-bind when state dependencies change to capture latest state
        formData, hourlyRate, longTermEligible, shiftsWorked, onTimeRating, overallRating,
        primaryRole, secondaryRoles, certifications, userId, router
    ]);

    useEffect(() => {
        window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", {
            detail: { isSaving: saving }
        }));
    }, [saving]);

    // ---- Save all sections ----
    const handleSave = async () => {
        setSaving(true);
        try {
            // 1. Save basic profile (worker_profiles table via employee edit API)
            const profileRes = await fetch(`/api/employees/edit`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    workerId: userId,
                    hourly_rate: parseFloat(hourlyRate) || null,
                    long_term_eligible: longTermEligible,
                    home_zip_code: formData.home_zip_code,
                    max_travel_distance_miles: formData.max_travel_distance_miles,
                    earliest_start_time: formData.earliest_start_time,
                    latest_end_time: formData.latest_end_time,
                    tools_equipment: formData.tools_equipment,
                    shifts_worked: shiftsWorked === "" ? null : parseInt(shiftsWorked, 10),
                    on_time_rating: onTimeRating === "" ? null : parseFloat(onTimeRating),
                    overall_rating: overallRating === "" ? null : parseFloat(overallRating),
                }),
            });
            if (!profileRes.ok) throw new Error((await profileRes.json()).error);

            // 2. Save primary role
            if (primaryRole && primaryRole.trade_id && primaryRole.role_id) {
                const prRes = await fetch(`/api/employees/${userId}/roles`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        action: "add",
                        role_type: "primary",
                        trade_id: primaryRole.trade_id,
                        role_id: primaryRole.role_id,
                        years_of_experience: primaryRole.years_of_experience,
                        specialty_ids: primaryRole.specialty_ids,
                    }),
                });
                if (!prRes.ok) throw new Error("Failed to save primary role");
            }

            // 3. Save secondary roles
            for (const role of secondaryRoles) {
                if (!role.trade_id || !role.role_id) continue;
                const srRes = await fetch(`/api/employees/${userId}/roles`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        action: role.id ? "update" : "add",
                        worker_role_id: role.id,
                        role_type: "secondary",
                        trade_id: role.trade_id,
                        role_id: role.role_id,
                        years_of_experience: role.years_of_experience,
                        specialty_ids: role.specialty_ids,
                    }),
                });
                if (!srRes.ok) throw new Error("Failed to save secondary role");
            }

            // 4. Save certifications (both new and updates)
            for (const cert of certifications) {
                if (cert.isNew) {
                    const cRes = await fetch(`/api/employees/${userId}/certifications`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            action: "add",
                            system_certification_id: cert.system_certification_id || null,
                            custom_name: cert.system_certification_id ? null : cert.custom_name,
                            expiration_date: cert.expiration_date || null,
                            document_url: cert.document_url || null,
                        }),
                    });
                    if (!cRes.ok) throw new Error((await cRes.json()).error || "Failed to save certification");
                } else if (cert.id) {
                    const cRes = await fetch(`/api/employees/${userId}/certifications`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            action: "update",
                            certification_id: cert.id,
                            expiration_date: cert.expiration_date || null,
                            document_url: cert.document_url || null,
                            custom_name: cert.custom_name,
                        }),
                    });
                    if (!cRes.ok) throw new Error((await cRes.json()).error || "Failed to update certification");
                }
            }

            await mutate(`/api/employees/${userId}`);
            
            // Update snapshot to clear dirty state
            initialSnapshotRef.current = JSON.stringify({
                formData, hourlyRate, longTermEligible, shiftsWorked, onTimeRating, overallRating,
                primaryRole, secondaryRoles, certifications,
            });

            toast({ title: "Profile Saved", description: "All changes have been saved successfully.", variant: "success" });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handlePhotoSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const url = URL.createObjectURL(file);
        setSelectedPhotoUrl(url);
        setIsCropModalOpen(true);
        
        if (e.target) e.target.value = "";
    };

    const confirmCrop = async () => {
        if (!selectedPhotoUrl || !croppedAreaPixels) return;
        
        setUploadingPhoto(true);
        try {
            const croppedFile = await getCroppedImg(selectedPhotoUrl, croppedAreaPixels, "profile.jpg");
            
            const uploadData = new FormData();
            uploadData.append("file", croppedFile);
            uploadData.append("worker_id", userId as string);
            uploadData.append("update_profile", "true");

            const res = await fetch("/api/upload/photo", {
                method: "POST",
                body: uploadData,
            });

            const json = await res.json();
            
            // Instantly update the sidebar if the logged-in user uploaded their own photo
            window.dispatchEvent(new CustomEvent('profilePhotoUpdated', {
                detail: { url: json.url }
            }));
            
            await mutate(`/api/employees/${userId}`);
            toast({ title: "Photo Updated", variant: "success" });
            setIsCropModalOpen(false);
        } catch (error: any) {
            toast({ title: "Upload Failed", description: error.message, variant: "destructive" });
        } finally {
            setUploadingPhoto(false);
        }
    };

    const handleDeleteRole = async (roleId: string, index: number, isPrimary: boolean) => {
        try {
            await fetch(`/api/employees/${userId}/roles`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "delete", worker_role_id: roleId }),
            });
            if (isPrimary) {
                setPrimaryRole(null);
            } else {
                setSecondaryRoles(prev => prev.filter((_, i) => i !== index));
            }
            toast({ title: "Role removed", variant: "success" });
        } catch {
            toast({ title: "Error removing role", variant: "destructive" });
        }
    };

    const handleDeleteCert = async (certId: string | undefined, index: number) => {
        if (certId) {
            await fetch(`/api/employees/${userId}/certifications`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "delete", certification_id: certId }),
            });
        }
        setCertifications(prev => prev.filter((_, i) => i !== index));
    };

    const addSecondaryRole = () => {
        setSecondaryRoles(prev => [...prev, {
            trade_id: "", role_id: "", years_of_experience: 0, specialty_ids: []
        }]);
    };

    const addCertification = () => {
        setCertifications(prev => [...prev, {
            system_certification_id: null,
            custom_name: "", expiration_date: "", document_url: "", isNew: true
        }]);
    };

    // ---- Loading / Error States ----
    if (isLoading) return (
        <div className="flex items-center justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
            <span className="ml-3 text-text-secondary">Loading profile...</span>
        </div>
    );

    if (error || !employee) return (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
            <p className="text-text-secondary">Employee not found.</p>
            <Button variant="outline" onClick={() => router.back()}>Go Back</Button>
        </div>
    );

    const isAdmin = (employee.roles as string[]).some(r =>
        ["Admin", "Manager", "SuperAdmin"].includes(r)
    );

    const [activeTab, setActiveTab] = useState<"General" | "My Job" | "Marketplace Preferences" | "Availability">("General");

    const tabs = [
        { name: "General", icon: User },
        { name: "My Job", icon: Briefcase },
        { name: "Marketplace Preferences", icon: Clock },
        { name: "Availability", icon: CalendarDays },
    ];

    return (
        <motion.div 
            initial={{ opacity: 0, y: 15, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="w-full flex flex-col space-y-6 max-w-4xl mx-auto pb-16"
            onDragEnter={(e) => { e.preventDefault(); setGlobalDragCounter(prev => prev + 1); }}
            onDragLeave={(e) => { e.preventDefault(); setGlobalDragCounter(prev => Math.max(0, prev - 1)); }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { setGlobalDragCounter(0); }}
        >
            {/* Top Bar: Back Button & Header */}
            <div className="flex items-center justify-between">
                <button onClick={() => router.back()}
                    className="flex items-center text-sm font-semibold text-text-secondary hover:text-gray-900 transition-colors">
                    <ChevronLeft size={16} className="mr-1" />
                    Back to Employees
                </button>
            </div>

            {/* Tab Navigation */}
            <div className="border-b border-card-border overflow-x-auto">
                <nav className="flex space-x-2 min-w-max">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.name;
                        return (
                            <button
                                key={tab.name}
                                onClick={() => setActiveTab(tab.name as any)}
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
            {activeTab === "General" && (
                <div className="space-y-6">
                    <Card>
                        <div className="flex flex-col sm:flex-row gap-6 p-dynamic">
                            {/* Photo Upload */}
                            <div className="flex flex-col items-center gap-2 shrink-0">
                                <div className="relative h-24 w-24">
                                    <div className="h-24 w-24 rounded-full bg-gray-800 text-white flex items-center justify-center font-bold text-2xl border-4 border-white shadow-lg overflow-hidden">
                                        {employee.photo_url ? (
                                            <img src={employee.photo_url} alt={employee.name} className="h-full w-full object-cover" />
                                        ) : getInitials(employee.name)}
                                    </div>
                                    <button
                                        onClick={() => photoInputRef.current?.click()}
                                        disabled={uploadingPhoto}
                                        className="absolute bottom-0 right-0 h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md hover:bg-primary/90 transition-colors cursor-pointer"
                                    >
                                        {uploadingPhoto ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
                                    </button>
                                    <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoSelection} />
                                </div>
                                <span className="text-xs text-text-secondary font-medium">Upload Photo</span>
                            </div>

                            {/* Name + Fields */}
                            <div className="flex-1 space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-text-secondary tracking-wide">First Name</Label>
                                        <Input value={formData.firstName}
                                            onChange={e => setFormData(p => ({ ...p, firstName: e.target.value }))}
                                            className="bg-white" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-text-secondary tracking-wide">Last Name</Label>
                                        <Input value={formData.lastName}
                                            onChange={e => setFormData(p => ({ ...p, lastName: e.target.value }))}
                                            className="bg-white" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-text-secondary tracking-wide">Home Zip Code</Label>
                                        <Input value={formData.home_zip_code}
                                            onChange={e => setFormData(p => ({ ...p, home_zip_code: e.target.value }))}
                                            placeholder="e.g. 55401" className="bg-white" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-text-secondary tracking-wide">Max Travel Distance</Label>
                                        <div className="flex items-center gap-2">
                                            <Input type="number" min={1} max={250}
                                                value={formData.max_travel_distance_miles}
                                                onChange={e => setFormData(p => ({ ...p, max_travel_distance_miles: parseInt(e.target.value) || 50 }))}
                                                className="bg-white" />
                                            <span className="text-sm text-text-secondary shrink-0 font-medium">miles</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* Admin Financial & Metric Controls */}
                    <div className="bg-[#f4f7fb] border border-primary/20 border-l-4 border-l-blue-700 rounded-xl p-dynamic shadow-sm flex flex-col md:flex-row gap-dynamic">
                        <div className="flex-1 space-y-6">
                            <div className="flex items-center gap-1.5 mt-1">
                                <Shield size={14} className="text-primary" />
                                <span className="text-xs font-bold text-primary tracking-wider uppercase">Lending Rates &amp; Eligibility</span>
                            </div>

                            <div className="space-y-2 max-w-[240px]">
                                <Label className="text-[11px] text-text-secondary font-semibold tracking-wider">Hourly Lending Rate</Label>
                                <div className="relative">
                                    <span className="absolute left-3 top-2.5 text-primary text-sm font-bold">$</span>
                                    <Input
                                        type="number" min="0.01" step="0.01"
                                        value={hourlyRate}
                                        onChange={e => setHourlyRate(e.target.value)}
                                        placeholder="45.00"
                                        className="pl-7 bg-white font-bold h-10 border-white shadow-sm text-gray-900"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-between max-w-[240px] pt-2">
                                <span className="text-xs font-bold text-gray-800">Long-Term Booking Eligible</span>
                                <Switch checked={longTermEligible} onCheckedChange={setLongTermEligible} className="data-[state=checked]:bg-[#107c41]" />
                            </div>
                        </div>

                        <div className="md:w-[380px] grid grid-cols-3 gap-3">
                            <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl shadow-sm border border-gray-100">
                                <Input
                                    type="number" min="0" step="1"
                                    value={shiftsWorked}
                                    onChange={e => setShiftsWorked(e.target.value)}
                                    placeholder="42"
                                    className="text-3xl font-black text-primary text-center border-none p-0 h-auto w-full focus-visible:ring-0 shadow-none bg-transparent"
                                />
                                <span className="text-[9px] font-bold text-text-secondary tracking-wider mt-2 text-center">Shifts Worked</span>
                            </div>

                            <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl shadow-sm border border-gray-100">
                                <div className="flex items-center justify-center w-full relative">
                                    <Input
                                        type="number" min="0" max="100" step="1"
                                        value={onTimeRating}
                                        onChange={e => setOnTimeRating(e.target.value)}
                                        placeholder="98"
                                        className="text-3xl font-black text-[#107c41] text-center border-none p-0 h-auto w-full [&::-webkit-inner-spin-button]:appearance-none focus-visible:ring-0 shadow-none bg-transparent pr-4"
                                    />
                                    <span className="text-xl font-black text-[#107c41] absolute right-[10%] top-1">%</span>
                                </div>
                                <span className="text-[9px] font-bold text-text-secondary tracking-wider mt-2 text-center">On-Time Rating</span>
                            </div>

                            <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl shadow-sm border border-gray-100">
                                <div className="flex items-center justify-center w-full gap-1">
                                    <Input
                                        type="number" min="1" max="5" step="0.1"
                                        value={overallRating}
                                        onChange={e => setOverallRating(e.target.value)}
                                        placeholder="4.8"
                                        className="text-3xl font-black text-primary text-center border-none p-0 h-auto w-20 [&::-webkit-inner-spin-button]:appearance-none focus-visible:ring-0 shadow-none bg-transparent"
                                    />
                                    <Star className="w-5 h-5 shrink-0 text-primary fill-blue-900 pb-1" />
                                </div>
                                <span className="text-[9px] font-bold text-text-secondary tracking-wider mt-2 text-center">User Rating</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── TAB 2: My Job ─── */}
            {activeTab === "My Job" && (
                <div className="space-y-6">
                    <div className="space-y-4">
                        <h2 className="text-[13px] font-bold text-gray-900 tracking-wide">PRIMARY ROLE</h2>
                        <Card className="relative">
                            <RoleEditor
                                role={primaryRole || { trade_id: "", role_id: "", years_of_experience: 0, specialty_ids: [] }}
                                trades={trades}
                                rolesForTrade={rolesForTrade}
                                specialtiesForRole={specialtiesForRole}
                                onChange={r => setPrimaryRole(r)}
                                onDelete={primaryRole?.id ? () => handleDeleteRole(primaryRole.id!, 0, true) : undefined}
                                showDelete={!!primaryRole?.id}
                                isPrimaryRole={true}
                            />
                        </Card>

                        <h2 className="text-[13px] font-bold text-gray-900 tracking-wide mt-8">SECONDARY ROLES</h2>
                        <div className="space-y-3">
                            {secondaryRoles.map((role, idx) => (
                                <Card key={role.id || `new-${idx}`}>
                                    <RoleEditor
                                        role={role}
                                        trades={trades}
                                        rolesForTrade={rolesForTrade}
                                        specialtiesForRole={specialtiesForRole}
                                        onChange={updated => {
                                            setSecondaryRoles(prev => {
                                                const newRoles = [...prev];
                                                newRoles[idx] = updated;
                                                return newRoles;
                                            });
                                        }}
                                        showDelete={true}
                                        onDelete={() => {
                                            if (role.id) {
                                                handleDeleteRole(role.id as string, idx, false);
                                            } else {
                                                setSecondaryRoles(prev => prev.filter((_, i) => i !== idx));
                                            }
                                        }}
                                    />
                                </Card>
                            ))}

                            <button
                                onClick={addSecondaryRole}
                                className="w-full flex flex-col items-center justify-center p-dynamic bg-white border-2 border-dashed border-card-border rounded-xl hover:border-table-border hover:bg-slate-50 transition-colors group cursor-pointer"
                            >
                                <div className="h-10 w-10 min-h-10 rounded-full border-2 border-slate-400 text-slate-500 group-hover:bg-slate-100 flex items-center justify-center mb-3 transition-colors">
                                    <Plus size={20} className="stroke-[2.5]" />
                                </div>
                                <span className="text-sm font-semibold text-slate-600">Add a Secondary Role</span>
                            </button>
                        </div>
                    </div>

                    {/* Certifications */}
                    <div className="space-y-4 pt-4 border-t border-gray-100">
                        <h2 className="text-[13px] font-bold text-gray-900 tracking-wide">CERTIFICATIONS &amp; CREDENTIALS</h2>
                        <div className="space-y-3">
                            {certifications.filter(c => !c.isNew).map((cert) => (
                                <Card key={cert.id}>
                                    <CertificationRow
                                        cert={cert}
                                        systemCerts={systemCerts}
                                        workerId={userId}
                                        isGlobalDragging={globalDragCounter > 0}
                                        onChange={updated => setCertifications(prev => {
                                            const next = [...prev];
                                            const certIdx = next.findIndex(c => c.id === cert.id);
                                            if(certIdx >= 0) next[certIdx] = updated;
                                            return next;
                                        })}
                                        onDelete={() => handleDeleteCert(cert.id, certifications.findIndex(c => c.id === cert.id))}
                                    />
                                </Card>
                            ))}

                            {certifications.filter(c => c.isNew).map((cert, idx) => (
                                <Card key={`new-cert-${idx}`}>
                                    <CertificationRow
                                        cert={cert}
                                        systemCerts={systemCerts}
                                        workerId={userId}
                                        isGlobalDragging={globalDragCounter > 0}
                                        onChange={updated => setCertifications(prev => {
                                            const next = [...prev];
                                            const certIdx = next.findIndex(c => c.isNew && c === cert);
                                            if(certIdx >= 0) next[certIdx] = updated;
                                            return next;
                                        })}
                                        onDelete={() => setCertifications(prev => prev.filter(c => c !== cert))}
                                    />
                                </Card>
                            ))}

                            <button
                                onClick={addCertification}
                                className="w-full flex flex-col items-center justify-center p-dynamic bg-white border-2 border-dashed border-card-border rounded-xl hover:border-table-border hover:bg-slate-50 transition-colors group cursor-pointer"
                            >
                                <div className="h-10 w-10 min-h-10 rounded-full border-2 border-slate-400 text-slate-500 group-hover:bg-slate-100 flex items-center justify-center mb-3 transition-colors">
                                    <Plus size={20} className="stroke-[2.5]" />
                                </div>
                                <span className="text-sm font-semibold text-slate-600">Add a Certification</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── TAB 3: Marketplace Preferences ─── */}
            {activeTab === "Marketplace Preferences" && (
                <div className="space-y-6">
                    <Card>
                        <div className="p-dynamic space-y-5">
                            <div className="space-y-1.5">
                                <Label className="text-xs text-text-secondary tracking-wide">Tools &amp; Equipment Provided</Label>
                                <Input value={formData.tools_equipment}
                                    onChange={e => setFormData(p => ({ ...p, tools_equipment: e.target.value }))}
                                    placeholder="e.g. Basic hand tools, PPE, cordless drills" className="bg-white" />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-text-secondary tracking-wide">Earliest Start Time</Label>
                                    <Select value={formData.earliest_start_time}
                                        onValueChange={v => setFormData(p => ({ ...p, earliest_start_time: v }))}>
                                        <SelectTrigger className="bg-white">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {["04:00","05:00","06:00","07:00","08:00","09:00","10:00","11:00","12:00"].map(t => (
                                                <SelectItem key={t} value={t}>
                                                    {new Date(`2000-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-text-secondary tracking-wide">Latest End Time</Label>
                                    <Select value={formData.latest_end_time}
                                        onValueChange={v => setFormData(p => ({ ...p, latest_end_time: v }))}>
                                        <SelectTrigger className="bg-white">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {["13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00","21:00","22:00"].map(t => (
                                                <SelectItem key={t} value={t}>
                                                    {new Date(`2000-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>
                    </Card>
                </div>
            )}

            {/* ─── TAB 4: Availability (Calendar Editor) ─── */}
            {activeTab === "Availability" && (
                <div className="space-y-6">
                    <WorkerAvailabilityCalendar workerId={userId} />
                </div>
            )}

            {/* Crop Dialog */}
            <Dialog open={isCropModalOpen} onOpenChange={(open) => {
                setIsCropModalOpen(open);
                if (!open) {
                    setCrop({ x: 0, y: 0 });
                    setZoom(1);
                    if (selectedPhotoUrl) {
                        URL.revokeObjectURL(selectedPhotoUrl);
                        setSelectedPhotoUrl(null);
                    }
                }
            }}>
                <DialogContent className="sm:max-w-md">
                    <DialogTitle>Adjust Profile Photo</DialogTitle>
                    <div className="relative w-full h-64 bg-gray-900 rounded-md overflow-hidden my-4">
                        {selectedPhotoUrl && (
                            <Cropper
                                image={selectedPhotoUrl}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                cropShape="round"
                                showGrid={false}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={(croppedArea, croppedPixels) => setCroppedAreaPixels(croppedPixels)}
                            />
                        )}
                    </div>
                    <div className="flex justify-between items-center px-2 mb-4">
                        <ZoomOut className="w-4 h-4 text-text-secondary" />
                        <input 
                            type="range" 
                            value={zoom} 
                            min={1} 
                            max={3} 
                            step={0.1} 
                            aria-labelledby="Zoom" 
                            onChange={(e) => setZoom(Number(e.target.value))} 
                            className="w-full mx-4" 
                        />
                        <ZoomIn className="w-4 h-4 text-text-secondary" />
                    </div>
                    <div className="flex justify-end space-x-2">
                        <Button variant="outline" onClick={() => setIsCropModalOpen(false)}>Cancel</Button>
                        <Button onClick={confirmCrop} disabled={uploadingPhoto}>
                            {uploadingPhoto ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                            Save Photo
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </motion.div>
    );
}

// ──────────────────────────────────────────────
// Sub-Components
// ──────────────────────────────────────────────

function MetricCard({ value, label, icon, highlight }: {
    value: string | number; label: string; icon?: React.ReactNode; highlight?: boolean;
}) {
    return (
        <div className="flex flex-col items-center justify-center bg-gray-50 rounded-xl p-4 border border-gray-100 text-center">
            <span className={`text-2xl font-bold ${highlight ? "text-green-600" : "text-gray-900"}`}>{value}</span>
            <span className="text-xs text-text-secondary mt-1">{label}</span>
        </div>
    );
}

function RoleEditor({ role, trades, rolesForTrade, specialtiesForRole, onChange, onDelete, showDelete, isPrimaryRole }: {
    role: { id?: string; trade_id: string; role_id: string; years_of_experience: number; specialty_ids: string[] };
    trades: TradeItem[];
    rolesForTrade: (tradeId: string) => RoleItem[];
    specialtiesForRole: (tradeId: string, roleId: string) => SpecialtyItem[];
    onChange: (r: any) => void;
    onDelete?: () => void;
    showDelete?: boolean;
    isPrimaryRole?: boolean;
}) {
    const availableRoles = rolesForTrade(role.trade_id);
    const availableSpecialties = specialtiesForRole(role.trade_id, role.role_id);

    return (
        <div className="space-y-4 p-dynamic">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                    <Label className="text-xs text-text-secondary">Trade</Label>
                    <Select value={role.trade_id || ""}
                        onValueChange={v => onChange({ ...role, trade_id: v, role_id: "", specialty_ids: [] })}>
                        <SelectTrigger className="bg-white">
                            <SelectValue placeholder="Select trade..." />
                        </SelectTrigger>
                        <SelectContent>
                            {trades.map(t => (
                                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    <Label className="text-xs text-text-secondary">Role</Label>
                    <Select value={role.role_id || ""} disabled={!role.trade_id}
                        onValueChange={v => onChange({ ...role, role_id: v, specialty_ids: [] })}>
                        <SelectTrigger className="bg-white">
                            <SelectValue placeholder={role.trade_id ? "Select role..." : "Select trade first"} />
                        </SelectTrigger>
                        <SelectContent>
                            {availableRoles.map(r => (
                                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {role.role_id && (
                    <div className="space-y-1.5">
                        <Label className="text-xs text-text-secondary">Specialties</Label>
                        <div className="flex flex-wrap items-center gap-1.5 border border-input rounded-md p-2 min-h-[40px] bg-white">
                            {/* Selected Specialties pills */}
                            {role.specialty_ids.map(id => {
                                const s = availableSpecialties.find(x => x.id === id);
                                if (!s) return null;
                                return (
                                    <span key={s.id} className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-[11px] font-semibold bg-primary/5 text-primary border border-primary/20">
                                        {s.name}
                                        <button 
                                            type="button" 
                                            onClick={() => onChange({ ...role, specialty_ids: role.specialty_ids.filter(x => x !== s.id) })} 
                                            className="hover:bg-primary/20 text-primary hover:text-primary rounded-full h-4 w-4 flex items-center justify-center transition-colors"
                                        >
                                            <X size={10} strokeWidth={3} />
                                        </button>
                                    </span>
                                );
                            })}
                            
                            {/* Add Specialty Dropdown — only shown when catalog has options */}
                            {availableSpecialties.length > 0 && role.specialty_ids.length < availableSpecialties.length && (
                                <Select value="" onValueChange={v => {
                                    if (v && !role.specialty_ids.includes(v)) {
                                        onChange({ ...role, specialty_ids: [...role.specialty_ids, v] });
                                    }
                                }}>
                                    <SelectTrigger className="w-auto h-7 text-xs border border-dashed border-table-border text-text-secondary py-0 px-3 rounded-full hover:border-primary hover:text-primary focus:ring-0 shadow-none transition-colors">
                                        <div className="flex items-center gap-1">
                                            <Plus size={12} strokeWidth={2.5} />
                                            <span>Add Specialty</span>
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableSpecialties.filter(s => !role.specialty_ids.includes(s.id)).map(s => (
                                            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}

                            {/* Empty state when no catalog specialties exist for this role */}
                            {availableSpecialties.length === 0 && role.specialty_ids.length === 0 && (
                                <span className="text-xs text-text-tertiary italic">No specialties for this role</span>
                            )}
                        </div>
                    </div>
                )}
            </div>
            <div className="flex items-end gap-4">
                <div className="space-y-1.5 w-40">
                    <Label className="text-xs text-text-secondary">Years of Experience</Label>
                    <Input
                        type="number"
                        min={0}
                        max={50}
                        value={role.years_of_experience === 0 ? "" : role.years_of_experience}
                        placeholder="0"
                        onChange={e => {
                            const raw = e.target.value;
                            const parsed = raw === "" ? 0 : parseInt(raw, 10);
                            onChange({ ...role, years_of_experience: isNaN(parsed) ? 0 : parsed });
                        }}
                        className="bg-white"
                    />
                </div>
                {showDelete && onDelete && (
                    <Button variant="ghost" size="sm" onClick={onDelete} className="text-red-400 hover:text-red-600 hover:bg-red-50 mb-0.5 ml-auto">
                        <Trash2 size={16} className="mr-1" /> Remove
                    </Button>
                )}
            </div>
        </div>
    );
}

function SecondaryRoleRow({ tradeName, roleName, yearsExp, onDelete, onEdit }: {
    tradeName: string; roleName: string; yearsExp: number;
    onDelete: () => void; onEdit: () => void;
}) {
    return (
        <div className="flex items-center justify-between bg-gray-50 border border-card-border rounded-lg px-4 py-3">
            <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Briefcase size={14} className="text-primary" />
                </div>
                <div>
                    <p className="text-sm font-medium text-gray-900">{roleName || "(Select role)"}</p>
                    <p className="text-xs text-text-secondary">
                        {tradeName ? `${tradeName}` : ""}
                        {yearsExp > 0 ? ` · ${yearsExp} YRS EXP` : ""}
                    </p>
                </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onDelete} className=" hover:text-red-500 hover:bg-red-50 h-8 w-8 p-0">
                <Trash2 size={14} />
            </Button>
        </div>
    );
}

function CertificationRow({ cert, systemCerts, workerId, onChange, onDelete, isGlobalDragging }: {
    cert: { id?: string; system_certification_id: string | null; custom_name: string; expiration_date: string; document_url: string; isNew?: boolean };
    systemCerts: { id: string; name: string }[];
    workerId: string;
    onChange: (c: any) => void;
    onDelete: () => void;
    isGlobalDragging?: boolean;
}) {
    const isExpired = cert.expiration_date && new Date(cert.expiration_date) < new Date();
    const [uploading, setUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [imageZoom, setImageZoom] = useState(1);
    const fileRef = useRef<HTMLInputElement>(null);

    const handleDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
    const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
    const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFileUpload(f);
    };

    const handleFileUpload = async (file: File) => {
        setUploading(true);
        try {
            const extension = file.name.split('.').pop() || 'pdf';
            const baseName = (cert.custom_name || "Certification_Document").replace(/[^a-zA-Z0-9_\- ]/g, "").replace(/\s+/g, "_");
            const newFileName = `${baseName}.${extension}`;

            const formData = new FormData();
            formData.append("file", file, newFileName);
            formData.append("worker_id", workerId);
            const res = await fetch("/api/upload/certification", {
                method: "POST",
                body: formData,
            });
            if (!res.ok) throw new Error((await res.json()).error || "Upload failed");
            const { url } = await res.json();
            onChange({ ...cert, document_url: url });
        } catch (e: any) {
            alert(e.message);
        } finally {
            setUploading(false);
        }
    };
    const isExpiringSoon = cert.expiration_date && !isExpired &&
        new Date(cert.expiration_date) < new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

    const isGlobalHighlight = isGlobalDragging && !cert.document_url;

    const documentExtension = cert.document_url?.split('.').pop()?.split('?')[0].toLowerCase() || 'pdf';
    const documentBaseName = cert.custom_name ? cert.custom_name.replace(/[^a-zA-Z0-9_\- ]/g, "").replace(/\s+/g, "_") : "Certification_Document";
    const documentDisplayName = `${documentBaseName}.${documentExtension}`;
    
    const isImage = ["jpg", "jpeg", "png", "gif", "webp"].includes(documentExtension);

    return (
        <div 
            className={`grid grid-cols-1 sm:grid-cols-[2fr_1.5fr_2fr_auto] gap-3 items-end p-dynamic rounded-lg relative transition-all duration-200 ${
                isDragging ? "border border-primary ring-2 ring-blue-400 bg-blue-50/50 scale-[1.01]" : 
                isGlobalHighlight ? "animate-marching-ants bg-blue-50/20" : 
                "border border-gray-100 bg-gray-50/50"
            }`}
            onDragEnter={cert.document_url ? undefined : handleDragEnter}
            onDragOver={cert.document_url ? undefined : handleDragOver}
            onDragLeave={cert.document_url ? undefined : handleDragLeave}
            onDrop={cert.document_url ? undefined : handleDrop}
        >
            {/* Overlay to prevent child pointer events from blocking drop */}
            {isDragging && <div className="absolute inset-0 z-10 rounded-lg" />}
            {/* Cert Name */}
            <div className="space-y-1">
                {cert.isNew ? (
                    <div>
                        <Label className="text-xs text-text-secondary">Certification Name</Label>
                        <Select
                            value={cert.system_certification_id || "__custom__"}
                            onValueChange={v => {
                                if (v === "__custom__") {
                                    onChange({ ...cert, system_certification_id: null, custom_name: "" });
                                } else {
                                    const sc = systemCerts.find(c => c.id === v);
                                    onChange({ ...cert, system_certification_id: v, custom_name: sc?.name || "" });
                                }
                            }}
                        >
                            <SelectTrigger className="bg-white h-9">
                                <SelectValue placeholder="Select or type..." />
                            </SelectTrigger>
                            <SelectContent>
                                {systemCerts.map(sc => (
                                    <SelectItem key={sc.id} value={sc.id}>{sc.name}</SelectItem>
                                ))}
                                <SelectItem value="__custom__">Custom...</SelectItem>
                            </SelectContent>
                        </Select>
                        {cert.system_certification_id === null && (
                            <Input
                                placeholder="Enter certification name"
                                value={cert.custom_name}
                                onChange={e => onChange({ ...cert, custom_name: e.target.value })}
                                className="bg-white mt-1.5 h-9 text-sm"
                            />
                        )}
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        {isExpired ? (
                            <AlertCircle size={14} className="text-red-500 shrink-0" />
                        ) : isExpiringSoon ? (
                            <AlertCircle size={14} className="text-amber-500 shrink-0" />
                        ) : (
                            <CheckCircle2 size={14} className="text-green-500 shrink-0" />
                        )}
                        <span className="text-sm font-medium text-gray-800">{cert.custom_name}</span>
                    </div>
                )}
            </div>

            {/* Expiration */}
            <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Expiration Date</Label>
                <Input type="date"
                    value={cert.expiration_date}
                    onChange={e => onChange({ ...cert, expiration_date: e.target.value })}
                    className={`bg-white h-9 text-sm ${isExpired ? "border-red-300 text-red-600" : ""}`} />
            </div>

            {/* Document Upload */}
            <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Certification Document</Label>
                {cert.document_url ? (
                    <div className="flex items-center gap-2 border border-green-200 bg-green-50 rounded-md px-3 py-1.5">
                        <FileText size={14} className="text-green-600 shrink-0" />
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-xs text-green-700 truncate hover:underline flex-1 text-left">
                                    {documentDisplayName}
                                </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-6xl h-[90vh] p-0 flex flex-col gap-0 border-none bg-transparent shadow-none" onCloseAutoFocus={() => setImageZoom(1)}>
                                <DialogTitle className="sr-only">View Document</DialogTitle>
                                <div className="flex-1 w-full bg-black/90 backdrop-blur-xl rounded-2xl overflow-hidden relative shadow-2xl border border-white/20 flex flex-col">
                                    {isImage ? (
                                        <>
                                            <div className="absolute bottom-6 right-6 z-50 flex items-center gap-1 bg-black/70 border border-white/10 backdrop-blur-md rounded-xl p-1.5 shadow-xl">
                                                <Button type="button" variant="ghost" size="icon" className="h-10 w-10 hover:bg-white/20 rounded-lg" onClick={() => setImageZoom(z => Math.max(0.5, z - 0.25))}>
                                                    <ZoomOut size={18} />
                                                </Button>
                                                <div className="flex items-center text-sm font-mono text-white/90 px-3 min-w-[70px] justify-center select-none">
                                                    {Math.round(imageZoom * 100)}%
                                                </div>
                                                <Button type="button" variant="ghost" size="icon" className="h-10 w-10 hover:bg-white/20 rounded-lg" onClick={() => setImageZoom(z => Math.min(5, z + 0.25))}>
                                                    <ZoomIn size={18} />
                                                </Button>
                                            </div>
                                            <div className="flex-1 overflow-auto flex items-center justify-center p-6 relative">
                                                <div
                                                    style={{ transform: `scale(${imageZoom})`, transformOrigin: 'center center', transition: 'transform 0.15s cubic-bezier(0.4, 0, 0.2, 1)' }} 
                                                    className="flex items-center justify-center min-w-full min-h-full"
                                                >
                                                    <img 
                                                        src={cert.document_url} 
                                                        alt={documentDisplayName}
                                                        className="max-w-full max-h-full object-contain pointer-events-none drop-shadow-2xl"
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <iframe 
                                            src={cert.document_url} 
                                            className="absolute inset-0 w-full h-full border-0 bg-white"
                                            title={documentDisplayName}
                                        />
                                    )}
                                </div>
                            </DialogContent>
                        </Dialog>
                        <button onClick={() => onChange({ ...cert, document_url: "" })} className="ml-auto shrink-0">
                            <X size={12} className="text-green-600 hover:text-red-500" />
                        </button>
                    </div>
                ) : (
                    <div className="flex gap-2 relative">
                        <input
                            ref={fileRef}
                            type="file"
                            accept="application/pdf,image/*"
                            className="hidden"
                            onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
                        />
                        <Button type="button" variant="outline" size="sm" className={`h-9 flex-1 border-dashed transition-colors ${isDragging ? "border-primary text-primary bg-blue-50/50" : "border-table-border hover:border-primary hover:text-primary "}`} onClick={() => fileRef.current?.click()}
                            disabled={uploading}
                        >
                            {uploading
                                ? <><Loader2 size={13} className="mr-1.5 animate-spin" />Uploading...</>
                                : <><FileText size={13} className="mr-1.5" />{isDragging ? "Drop here!" : "Upload PDF (Drag & Drop)"}</>}
                        </Button>
                    </div>
                )}
            </div>

            {/* Delete */}
            <Button variant="ghost" size="sm" onClick={onDelete} className=" hover:text-red-500 hover:bg-red-50 h-9 w-9 p-0 shrink-0">
                <Trash2 size={15} />
            </Button>
        </div>
    );
}
