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
import { Briefcase, Award, Plus, X, Loader2, Trash2, ChevronDown } from "lucide-react";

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
}

interface JobProfileTabProps {
    userId?: string;
    initialData: {
        trade?: string | null;
        // skills is intentionally excluded — loaded from worker_roles via getWorkerRolesAction
        certifications?: Certification[];
    };
}

function RoleEditorCard({
    title,
    badgeText,
    role,
    trades,
    rolesForTrade,
    specialtiesForRole,
    onChange,
    onDelete,
    showDelete,
}: {
    title: string;
    badgeText?: string;
    role: WorkerRoleState;
    trades: TradeItem[];
    rolesForTrade: (tradeId: string) => RoleItem[];
    specialtiesForRole: (tradeId: string, roleId: string) => SpecialtyItem[];
    onChange: (updated: WorkerRoleState) => void;
    onDelete?: () => void;
    showDelete?: boolean;
}) {
    const availableRoles = rolesForTrade(role.trade_id);
    const availableSpecialties = specialtiesForRole(role.trade_id, role.role_id);

    return (
        <Card className="border border-card-border shadow-sm">
            <CardHeader className="pb-3 border-b border-gray-100 bg-gray-50/50">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Briefcase className="h-5 w-5 text-primary" />
                        <CardTitle className="text-base font-bold text-gray-900">{title}</CardTitle>
                        {badgeText && (
                            <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-wider bg-primary/10 text-primary border-primary/30">
                                {badgeText}
                            </Badge>
                        )}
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
                        <Label className="text-xs font-bold text-gray-700">Trade</Label>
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
                        <Label className="text-xs font-bold text-gray-700">Role</Label>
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

export function JobProfileTab({ userId, initialData }: JobProfileTabProps) {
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
    const [certSearch, setCertSearch] = useState("");
    const [showCertDropdown, setShowCertDropdown] = useState(false);
    const certInputRef = useRef<HTMLDivElement>(null);
    const inputElementRef = useRef<HTMLInputElement>(null);
    const [initialSnapshot, setInitialSnapshot] = useState("");
    const [isLoaded, setIsLoaded] = useState(false);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (certInputRef.current && !certInputRef.current.contains(event.target as Node)) {
                setShowCertDropdown(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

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

    // Add certification — from catalog or custom
    const handleAddCert = (overrideName?: string) => {
        const nameToAdd = (overrideName ?? certSearch).trim();
        if (!nameToAdd) return;
        if (certifications.some((c) => c.name.toLowerCase() === nameToAdd.toLowerCase())) {
            toast({ title: "Already added", description: `"${nameToAdd}" is already in your list.`, variant: "destructive" });
            setCertSearch("");
            setShowCertDropdown(false);
            return;
        }

        const matchedSystem = systemCerts.find(
            (sc) => sc.name.toLowerCase() === nameToAdd.toLowerCase()
        );

        if (matchedSystem) {
            setCertifications([
                ...certifications,
                { name: matchedSystem.name, system_certification_id: matchedSystem.id, custom_name: null },
            ]);
        }
        setCertSearch("");
        setShowCertDropdown(false);
    };

    // Filtered system certs based on current search input
    const filteredSystemCerts = certSearch.trim().length > 0
        ? systemCerts.filter(
            (sc) =>
                sc.name.toLowerCase().includes(certSearch.toLowerCase()) &&
                !certifications.some((c) => c.name.toLowerCase() === sc.name.toLowerCase())
          )
        : systemCerts.filter(
            (sc) => !certifications.some((c) => c.name.toLowerCase() === sc.name.toLowerCase())
          );

    const showCustomAdd =
        certSearch.trim().length > 0 &&
        !systemCerts.some((sc) => sc.name.toLowerCase() === certSearch.trim().toLowerCase()) &&
        !certifications.some((c) => c.name.toLowerCase() === certSearch.trim().toLowerCase());

    // Remove certification
    const handleRemoveCert = (name: string) => {
        setCertifications(certifications.filter((c) => c.name !== name));
    };

    // Determine dirty state
    const currentSnapshot = JSON.stringify({ primaryRole, secondaryRoles, certifications });
    const isDirty = isLoaded && initialSnapshot !== "" && currentSnapshot !== initialSnapshot;

    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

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

            setInitialSnapshot(currentSnapshot);
            toast({ title: "Job profile updated", description: "Your primary role, secondary roles, and certifications have been saved.", variant: "success" });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        } catch (err: any) {
            toast({ title: "Save failed", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    const canAddCert = !!certSearch.trim();

    if (!isLoaded) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span className="ml-2.5 text-xs text-text-secondary font-medium">Loading job profile...</span>
            </div>
        );
    }

    return (
        <form id="profile-job-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Primary Role Card */}
            <RoleEditorCard
                title="Primary Role"
                badgeText="Primary"
                role={primaryRole}
                trades={trades}
                rolesForTrade={rolesForTrade}
                specialtiesForRole={specialtiesForRole}
                onChange={setPrimaryRole}
            />

            {/* Secondary Roles Section */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <Briefcase className="h-5 w-5 text-text-secondary" />
                            Secondary Roles
                        </h2>
                        <p className="text-xs text-text-secondary mt-0.5">
                            Add secondary trades, roles, and specialties to qualify for additional marketplace roles.
                        </p>
                    </div>
                    {secondaryRoles.length < 3 && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleAddSecondaryRole}
                            className="font-semibold text-xs border-dashed border-gray-300 hover:border-primary hover:text-primary cursor-pointer"
                        >
                            <Plus size={14} className="mr-1" />
                            Add Secondary Role
                        </Button>
                    )}
                </div>

                {secondaryRoles.map((role, idx) => (
                    <RoleEditorCard
                        key={role.id || `sec-role-${idx}`}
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

            {/* Certifications Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Award className="h-5 w-5 text-primary" />
                        Certifications & Licenses
                    </CardTitle>
                    <CardDescription>
                        Search and select verified credentials from the master catalog.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Cert Combobox */}
                    <div className="space-y-1.5 w-full relative" ref={certInputRef}>
                        <Label className="text-xs font-bold text-gray-700">Search Certifications & Licenses</Label>
                        <div className="relative">
                            <Input
                                ref={inputElementRef}
                                value={certSearch}
                                onChange={(e) => { setCertSearch(e.target.value); setShowCertDropdown(true); }}
                                onFocus={() => setShowCertDropdown(true)}
                                onClick={() => setShowCertDropdown(true)}
                                placeholder={systemCerts.length > 0 ? "Search or select from catalog (e.g. OSHA 10, Journeyman License)..." : "Loading catalog..."}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        if (filteredSystemCerts.length > 0) {
                                            handleAddCert(filteredSystemCerts[0].name);
                                        }
                                    }
                                    if (e.key === "Escape") {
                                        setShowCertDropdown(false);
                                        inputElementRef.current?.blur();
                                    }
                                }}
                                autoComplete="off"
                                className="pr-9 cursor-pointer"
                            />
                            <button
                                type="button"
                                tabIndex={-1}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowCertDropdown((prev) => {
                                        if (prev) {
                                            inputElementRef.current?.blur();
                                            return false;
                                        } else {
                                            inputElementRef.current?.focus();
                                            return true;
                                        }
                                    });
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5 rounded cursor-pointer"
                                aria-label="Toggle certification picklist"
                            >
                                <ChevronDown size={16} className={`transition-transform duration-200 ${showCertDropdown ? "rotate-180" : ""}`} />
                            </button>
                        </div>
                        {/* Dropdown */}
                        {showCertDropdown && (
                            <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
                                <div className="max-h-52 overflow-y-auto">
                                    {filteredSystemCerts.map((sc) => (
                                        <button
                                            key={sc.id}
                                            type="button"
                                            onMouseDown={(e) => { e.preventDefault(); handleAddCert(sc.name); }}
                                            className="w-full text-left px-3 py-2 text-sm hover:bg-primary/5 hover:text-primary transition-colors flex items-center gap-2 cursor-pointer"
                                        >
                                            <Award size={13} className="text-amber-500 flex-shrink-0" />
                                            {sc.name}
                                        </button>
                                    ))}
                                    {filteredSystemCerts.length === 0 && (
                                        <div className="px-3 py-3 text-xs text-text-tertiary text-center italic">
                                            No matching catalog certifications found.
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Certification Badges */}
                    <div className="pt-2 border-t border-gray-100">
                        <p className="text-xs font-semibold text-gray-600 mb-2">Selected Certifications:</p>
                        <div className="flex flex-wrap gap-2">
                            {certifications.map((cert) => (
                                <Badge
                                    key={cert.name}
                                    variant="secondary"
                                    className="px-3 py-1.5 text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 flex items-center gap-2 rounded-lg shadow-sm"
                                >
                                    <span>{cert.name}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveCert(cert.name)}
                                        className="text-amber-500 hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                                        aria-label={`Remove ${cert.name}`}
                                    >
                                        <X size={13} />
                                    </button>
                                </Badge>
                            ))}
                            {certifications.length === 0 && (
                                <p className="text-xs text-text-tertiary italic">
                                    No certifications selected yet. Search or select from the master catalog above.
                                </p>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>
        </form>
    );
}
