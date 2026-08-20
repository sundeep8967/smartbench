"use client";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { getWorkerRolesAction, saveWorkerRolesAction } from "@/app/app/settings/actions";
import { Briefcase, Award, Plus, X, Loader2, Trash2, ChevronDown, Landmark, ScrollText, GraduationCap, Tractor, ShieldAlert, Info, Save } from "lucide-react";
import { CredentialSection } from "./credential-section";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

function InfoTooltip({ text, side = "top" }: { text: string; side?: "top" | "bottom" | "left" | "right" }) {
    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 cursor-default shrink-0" aria-label="More info">
                        <Info size={10} strokeWidth={2.5} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side={side} className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0">
                    {text}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

interface TradeItem {
    id: string;
    name: string;
}

interface RoleItem {
    id: string;
    name: string;
    trade_id: string;
}

interface SpecialtyItem {
    id: string;
    name: string;
    trade_id: string;
    role_id?: string;
}

interface WorkerRoleState {
    id?: string;
    trade_id: string;
    role_id: string;
    years_of_experience: number;
    specialty_ids: string[];
}

interface Certification {
    id?: string;
    name: string;
    system_certification_id?: string | null;
    custom_name?: string | null;
    credential_type?: string;
    cert_number?: string;
    issuing_org?: string;
    issue_date?: string | null;
    expiration_date?: string | null;
    document_url?: string;
    years_experience?: number | null;
    appointing_employer?: string;
}

interface JobProfileTabProps {
    userId?: string;
    initialData: {
        trade?: string | null;
        // skills is intentionally excluded — loaded from worker_roles via getWorkerRolesAction
        certifications?: Certification[];
    };
    onDirtyChange?: (isDirty: boolean) => void;
    onSaveSuccess?: () => void;
}

function RoleEditorCard({
    title,
    tooltipText,
    role,
    trades,
    rolesForTrade,
    specialtiesForRole,
    onChange,
    onDelete,
    showDelete,
    isRequired,
}: {
    title: string;
    tooltipText?: string;
    role: WorkerRoleState;
    trades: TradeItem[];
    rolesForTrade: (tradeId: string) => RoleItem[];
    specialtiesForRole: (tradeId: string, roleId: string) => SpecialtyItem[];
    onChange: (updated: WorkerRoleState) => void;
    onDelete?: () => void;
    showDelete?: boolean;
    isRequired?: boolean;
}) {
    const availableRoles = rolesForTrade(role.trade_id);
    const availableSpecialties = specialtiesForRole(role.trade_id, role.role_id);

    return (
        <Card className="border border-card-border shadow-sm">
            <CardHeader className="pb-3 border-b border-gray-100 bg-gray-50/50">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Briefcase className="h-5 w-5 text-primary" />
                        <CardTitle className="text-base font-bold text-gray-900">
                            {title} {isRequired && <span className="text-red-500">*</span>}
                        </CardTitle>
                        {tooltipText && <InfoTooltip text={tooltipText} />}
                    </div>
                    {showDelete && onDelete && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onDelete}
                            className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                        >
                            <Trash2 size={13} className="mr-1" />
                            Remove Role
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                    {/* Trade Selector */}
                    <div className="sm:col-span-4 space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">Trade {isRequired && <span className="text-red-500">*</span>}</Label>
                        <Select
                            value={role.trade_id || ""}
                            onValueChange={(val) => onChange({ ...role, trade_id: val, role_id: "", specialty_ids: [] })}
                        >
                            <SelectTrigger className="w-full bg-white">
                                <SelectValue placeholder="Select trade..." />
                            </SelectTrigger>
                            <SelectContent>
                                {trades.map((t) => (
                                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Role Selector */}
                    <div className="sm:col-span-4 space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">Role {isRequired && <span className="text-red-500">*</span>}</Label>
                        <Select
                            value={role.role_id || ""}
                            disabled={!role.trade_id}
                            onValueChange={(val) => onChange({ ...role, role_id: val, specialty_ids: [] })}
                        >
                            <SelectTrigger className="w-full bg-white">
                                <SelectValue placeholder={role.trade_id ? "Select role..." : "Select trade first"} />
                            </SelectTrigger>
                            <SelectContent>
                                {availableRoles.map((r) => (
                                    <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Years of Experience */}
                    <div className="sm:col-span-4 space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">Years of Experience</Label>
                        <Input
                            type="number"
                            min={0}
                            max={50}
                            value={role.years_of_experience === 0 ? "" : role.years_of_experience}
                            placeholder="e.g. 5"
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                onChange({ ...role, years_of_experience: isNaN(val) ? 0 : val });
                            }}
                            className="bg-white"
                        />
                    </div>
                </div>

                {/* Specialties Selector */}
                {role.role_id && (
                    <div className="pt-2 border-t border-gray-100 space-y-2">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold text-gray-700">Specialties</Label>
                            {availableSpecialties.length > 0 && role.specialty_ids.length < availableSpecialties.length && (
                                <Select
                                    value=""
                                    onValueChange={(val) => {
                                        if (val && !role.specialty_ids.includes(val)) {
                                            onChange({ ...role, specialty_ids: [...role.specialty_ids, val] });
                                        }
                                    }}
                                >
                                    <SelectTrigger className="w-auto h-7 text-xs border border-dashed border-gray-300 text-gray-600 py-0 px-3 rounded-full hover:border-primary hover:text-primary focus:ring-0 shadow-none cursor-pointer">
                                        <div className="flex items-center gap-1">
                                            <Plus size={12} strokeWidth={2.5} />
                                            <span>Add Specialty</span>
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableSpecialties.filter((s) => !role.specialty_ids.includes(s.id)).map((s) => (
                                            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>

                        {/* Selected Specialties Pills */}
                        <div className="flex flex-wrap items-center gap-1.5 min-h-[36px]">
                            {role.specialty_ids.map((id) => {
                                const s = availableSpecialties.find((x) => x.id === id);
                                if (!s) return null;
                                return (
                                    <span
                                        key={s.id}
                                        className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-sm"
                                    >
                                        {s.name}
                                        <button
                                            type="button"
                                            onClick={() => onChange({ ...role, specialty_ids: role.specialty_ids.filter((x) => x !== s.id) })}
                                            className="text-emerald-500 hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                                            aria-label={`Remove ${s.name}`}
                                        >
                                            <X size={12} strokeWidth={2.5} />
                                        </button>
                                    </span>
                                );
                            })}
                            {role.specialty_ids.length === 0 && (
                                <span className="text-xs text-text-tertiary italic">
                                    {availableSpecialties.length > 0 ? "No specialties selected yet. Click 'Add Specialty' to select." : "No specialties cataloged for this role."}
                                </span>
                            )}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export function JobProfileTab({ userId, initialData, onDirtyChange, onSaveSuccess }: JobProfileTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const [trades, setTrades] = useState<TradeItem[]>([]);
    const [allRoles, setAllRoles] = useState<RoleItem[]>([]);
    const [allSpecialties, setAllSpecialties] = useState<SpecialtyItem[]>([]);

    // Form state
    const [primaryRole, setPrimaryRole] = useState<WorkerRoleState>({
        trade_id: "",
        role_id: "",
        years_of_experience: 0,
        specialty_ids: [],
    });
    const [secondaryRoles, setSecondaryRoles] = useState<WorkerRoleState[]>([]);
    const [certifications, setCertifications] = useState<Certification[]>([]);
    const [systemCerts, setSystemCerts] = useState<Array<{ id: string; name: string; credential_type: string }>>([]);
    const [initialSnapshot, setInitialSnapshot] = useState("");
    const [isLoaded, setIsLoaded] = useState(false);

    // Helper functions to filter catalog options
    const rolesForTrade = (tradeId: string) => allRoles.filter((r) => r.trade_id === tradeId);
    const specialtiesForRole = (tradeId: string, roleId: string) => {
        return allSpecialties.filter((s) => s.trade_id === tradeId && (!s.role_id || s.role_id === roleId));
    };

    // Single unified fetch on mount
    useEffect(() => {
        let mounted = true;
        async function initialize() {
            try {
                // 1. Load Catalog
                const catRes = await fetch("/api/catalog").then((r) => r.json()).catch(() => ({}));
                const loadedTrades: TradeItem[] = catRes.trades || [];
                const loadedRoles: RoleItem[] = catRes.roles || [];
                const loadedSpecs: SpecialtyItem[] = catRes.specialties || [];
                const loadedSystemCerts: any[] = catRes.certifications || [];
 
                if (mounted) {
                    setTrades(loadedTrades);
                    setAllRoles(loadedRoles);
                    setAllSpecialties(loadedSpecs);
                    setSystemCerts(loadedSystemCerts);
                }

                // 2. Load Existing Roles from Database
                const rolesRes = await getWorkerRolesAction().catch(() => ({ primaryRole: null, secondaryRoles: [], certifications: [] }));
                if (!mounted) return;

                let pr: WorkerRoleState = {
                    trade_id: "",
                    role_id: "",
                    years_of_experience: 0,
                    specialty_ids: [],
                };

                if (rolesRes.primaryRole) {
                    pr = {
                        id: rolesRes.primaryRole.id,
                        trade_id: rolesRes.primaryRole.trade_id || "",
                        role_id: rolesRes.primaryRole.role_id || "",
                        years_of_experience: rolesRes.primaryRole.years_of_experience || 0,
                        specialty_ids: (rolesRes.primaryRole.specialties || []).map((s: any) => s.id || s.specialty_id || s),
                    };
                } else if (initialData.trade && loadedTrades.length > 0) {
                    const matchedTrade = loadedTrades.find(
                        (t) => t.name.toLowerCase() === initialData.trade?.toLowerCase()
                    );
                    if (matchedTrade) {
                        pr.trade_id = matchedTrade.id;
                    }
                }

                const secRoles: WorkerRoleState[] = (rolesRes.secondaryRoles || []).map((r: any) => ({
                    id: r.id,
                    trade_id: r.trade_id || "",
                    role_id: r.role_id || "",
                    years_of_experience: r.years_of_experience || 0,
                    specialty_ids: (r.specialties || []).map((s: any) => s.id || s.specialty_id || s),
                }));
 
                // 3. Load Relational Certifications from server action
                const loadedUserCerts: Certification[] = rolesRes.certifications || [];
 
                setPrimaryRole(pr);
                setSecondaryRoles(secRoles);
                setCertifications(loadedUserCerts);
                setInitialSnapshot(JSON.stringify({ primaryRole: pr, secondaryRoles: secRoles, certifications: loadedUserCerts }));
                setIsLoaded(true);
            } catch (err) {
                console.error("Failed to initialize job profile tab", err);
            }
        }

        initialize();
        return () => { mounted = false; };
    }, []);

    // Handle Adding a Secondary Role (max 3)
    const handleAddSecondaryRole = () => {
        if (secondaryRoles.length >= 3) {
            toast({ title: "Maximum reached", description: "You can add up to 3 secondary roles.", variant: "destructive" });
            return;
        }
        setSecondaryRoles((prev) => [
            ...prev,
            { trade_id: "", role_id: "", years_of_experience: 0, specialty_ids: [] },
        ]);
    };

    // Handle Removing a Secondary Role
    const handleDeleteSecondaryRole = (index: number) => {
        setSecondaryRoles((prev) => prev.filter((_, i) => i !== index));
    };

    // 5-Section Credential Handlers
    const handleAddCredential = (item: Certification) => {
        if (certifications.some((c) => c.name.toLowerCase() === item.name.toLowerCase())) {
            toast({ title: "Already added", description: `"${item.name}" is already in your list.`, variant: "destructive" });
            return;
        }
        setCertifications((prev) => [...prev, item]);
    };

    const handleUpdateCredential = (type: string, typeIdx: number, updatedItem: Certification) => {
        setCertifications((prev) => {
            const matchingIndices: number[] = [];
            prev.forEach((c, idx) => {
                const cType = c.credential_type || "training_cert";
                if (cType === type) matchingIndices.push(idx);
            });
            const globalIdx = matchingIndices[typeIdx];
            if (globalIdx === undefined) return prev;
            const next = [...prev];
            next[globalIdx] = updatedItem;
            return next;
        });
    };

    const handleRemoveCredential = (type: string, typeIdx: number) => {
        setCertifications((prev) => {
            const matchingIndices: number[] = [];
            prev.forEach((c, idx) => {
                const cType = c.credential_type || "training_cert";
                if (cType === type) matchingIndices.push(idx);
            });
            const globalIdx = matchingIndices[typeIdx];
            if (globalIdx === undefined) return prev;
            return prev.filter((_, idx) => idx !== globalIdx);
        });
    };

    // Filter items per category
    const licenses = certifications.filter((c) => (c.credential_type || "") === "license");
    const tradeCerts = certifications.filter((c) => (c.credential_type || "") === "trade_cert");
    const trainingCerts = certifications.filter((c) => (c.credential_type || "") === "training_cert" || !c.credential_type);
    const equipmentItems = certifications.filter((c) => (c.credential_type || "") === "equipment");
    const designationItems = certifications.filter((c) => (c.credential_type || "") === "designation");

    // Determine dirty state
    const currentSnapshot = JSON.stringify({ primaryRole, secondaryRoles, certifications });
    const isDirty = isLoaded && initialSnapshot !== "" && currentSnapshot !== initialSnapshot;

    const lastDispatchedDirty = useRef<boolean | null>(null);
    useEffect(() => {
        if (lastDispatchedDirty.current !== isDirty) {
            lastDispatchedDirty.current = isDirty;
            onDirtyChange?.(isDirty);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
            }
        }
    }, [isDirty, onDirtyChange]);

    // Save job profile
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            await saveWorkerRolesAction({
                primaryRole,
                secondaryRoles,
                certifications,
            });
            setInitialSnapshot(JSON.stringify({ primaryRole, secondaryRoles, certifications }));
            lastDispatchedDirty.current = false;
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: false } }));
            }
            toast({
                title: "Job Profile Updated",
                description: "Your roles, specialties, and credentials have been saved.",
                variant: "success" as any,
            });
            onSaveSuccess?.();
        } catch (error: any) {
            toast({
                title: "Error saving profile",
                description: error.message || "Failed to update profile.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    if (!isLoaded) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-primary mr-2" />
                <span className="text-sm text-text-tertiary">Loading job profile...</span>
            </div>
        );
    }

    return (
        <form id="profile-job-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Primary Role Card */}
            <RoleEditorCard
                title="Primary Role"
                tooltipText="Please choose the Role (job title) that best describes your current position. Then, add Specialties to further define your skill set."
                role={primaryRole}
                trades={trades}
                rolesForTrade={rolesForTrade}
                specialtiesForRole={specialtiesForRole}
                onChange={setPrimaryRole}
                isRequired={true}
            />

            {/* Secondary Roles Section */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Briefcase className="h-5 w-5 text-primary" />
                        <h4 className="text-base font-bold text-gray-900">Secondary Roles</h4>
                        <InfoTooltip text="Add Secondary Roles if you have other skills that you would like to be considered for. For example, if your Primary Role is Finish Carpenter, but you would like to be considered for painting work as well, choose a role from the Painting trade and then add Specialties to further define your skill set." />
                    </div>
                    {secondaryRoles.length < 3 && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleAddSecondaryRole}
                            className="font-bold border-gray-200 hover:bg-gray-50 text-gray-700"
                        >
                            <Plus className="h-4 w-4 mr-1 text-primary" />
                            Add Secondary Role
                        </Button>
                    )}
                </div>

                {secondaryRoles.map((role, idx) => (
                    <RoleEditorCard
                        key={role.id || idx}
                        title={`Secondary Role ${idx + 1}`}
                        role={role}
                        trades={trades}
                        rolesForTrade={rolesForTrade}
                        specialtiesForRole={specialtiesForRole}
                        showDelete={true}
                        onDelete={() => handleDeleteSecondaryRole(idx)}
                        onChange={(updated) => {
                            setSecondaryRoles((prev) => {
                                const next = [...prev];
                                next[idx] = updated;
                                return next;
                            });
                        }}
                    />
                ))}

                {secondaryRoles.length === 0 && (
                    <div className="p-6 text-center border-2 border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                        <p className="text-xs text-text-tertiary">
                            No secondary roles added. Click <strong>"Add Secondary Role"</strong> to add auxiliary skills and trade certifications.
                        </p>
                    </div>
                )}
            </div>

            {/* ════ 5-SECTION CREDENTIAL TAXONOMY ════ */}
            <div className="space-y-6 pt-2">
                <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Award className="h-5 w-5 text-primary" />
                        Credentials & Experience
                        <InfoTooltip side="right" text="List your professional credentials (e.g. OSHA 30, Master Electrician, Forklift Certified). Each section below uses a master catalog — search for your credential or add a custom one if it's not listed." />
                    </h3>
                    <p className="text-xs text-text-tertiary mt-0.5">
                        Manage your state licenses, trade certifications, safety training, machine experience, and employer designations.
                    </p>
                </div>

                {/* Section 1: State & Municipal Licenses */}
                <CredentialSection
                    title="State & Municipal Licenses"
                    description="Formal state, city, or county trade licenses (e.g. Journeyman, Master, Abatement)."
                    icon={Landmark}
                    credentialType="license"
                    systemOptions={systemCerts}
                    selectedItems={licenses}
                    onAddItem={handleAddCredential}
                    onUpdateItem={(idx, item) => handleUpdateCredential("license", idx, item)}
                    onRemoveItem={(idx) => handleRemoveCredential("license", idx)}
                />

                {/* Section 2: Trade Certifications */}
                <CredentialSection
                    title="Trade Certifications"
                    description="Industry-recognized certifications awarded by accredited national or trade bodies."
                    icon={ScrollText}
                    credentialType="trade_cert"
                    systemOptions={systemCerts}
                    selectedItems={tradeCerts}
                    onAddItem={handleAddCredential}
                    onUpdateItem={(idx, item) => handleUpdateCredential("trade_cert", idx, item)}
                    onRemoveItem={(idx) => handleRemoveCredential("trade_cert", idx)}
                />

                {/* Section 3: Training Certificates */}
                <CredentialSection
                    title="Training Certificates"
                    description="Safety and operational training completion cards (e.g. OSHA 10/30, First Aid, Flagger)."
                    icon={GraduationCap}
                    credentialType="training_cert"
                    systemOptions={systemCerts}
                    selectedItems={trainingCerts}
                    onAddItem={handleAddCredential}
                    onUpdateItem={(idx, item) => handleUpdateCredential("training_cert", idx, item)}
                    onRemoveItem={(idx) => handleRemoveCredential("training_cert", idx)}
                />

                {/* Section 4: Equipment Experience */}
                <CredentialSection
                    title="Equipment Experience"
                    description="Operating seat time and experience across heavy machinery and lifts."
                    icon={Tractor}
                    credentialType="equipment"
                    systemOptions={systemCerts}
                    selectedItems={equipmentItems}
                    onAddItem={handleAddCredential}
                    onUpdateItem={(idx, item) => handleUpdateCredential("equipment", idx, item)}
                    onRemoveItem={(idx) => handleRemoveCredential("equipment", idx)}
                />

                {/* Section 5: Employer Designations */}
                <CredentialSection
                    title="Employer Designations"
                    description="Specific safety authority designations appointed by an employer on active jobsites."
                    icon={ShieldAlert}
                    credentialType="designation"
                    disclaimer="These designations are experience indicators and not portable credentials. Borrowing contractors must designate independently."
                    systemOptions={systemCerts}
                    selectedItems={designationItems}
                    onAddItem={handleAddCredential}
                    onUpdateItem={(idx, item) => handleUpdateCredential("designation", idx, item)}
                    onRemoveItem={(idx) => handleRemoveCredential("designation", idx)}
                />
            </div>
        </form>
    );
}
