"use client";

import { useState, useEffect, useRef } from "react";
import { useToast } from "@/components/ui/use-toast";
import { getWorkerRolesAction, saveWorkerRolesAction } from "@/app/app/settings/actions";
import { Button } from "@/components/ui/button";
import { Award, Landmark, ScrollText, GraduationCap, Tractor, ShieldAlert, Loader2, X, Info, Plus, Sparkles } from "lucide-react";
import { CredentialSection } from "./credential-section";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

// ── Types ────────────────────────────────────────────────────────────────────

interface WorkerRoleState {
    id?: string;
    trade_id: string;
    role_id: string;
    years_of_experience: number;
    specialty_ids: string[];
    sectors: string[];
    project_types: string[];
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
    issuing_state?: string;
    does_not_expire?: boolean;
    last_operated?: string;
    verification_type?: string;
    supporting_course?: string;
}

interface CredentialsProfileTabProps {
    /** The worker whose credentials are being edited.
     *  - On the worker's own profile page this is undefined (server action uses auth session).
     *  - On the admin employee view this is the target worker's user_id. */
    targetUserId?: string;
    onDirtyChange?: (isDirty: boolean) => void;
    onSaveSuccess?: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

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

const TYPE_LABELS: Record<string, string> = {
    license: "License",
    trade_cert: "Trade Cert",
    training_cert: "Training Cert",
    equipment: "Equipment",
    designation: "Designation",
};

// ── Component ─────────────────────────────────────────────────────────────────

export function CredentialsProfileTab({ targetUserId, onDirtyChange, onSaveSuccess }: CredentialsProfileTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);

    // Certifications the worker currently holds
    const [certifications, setCertifications] = useState<Certification[]>([]);
    // System catalog for typeahead
    const [systemCerts, setSystemCerts] = useState<Array<{ id: string; name: string; credential_type: string; trade_id?: string | null; role_id?: string | null }>>([]);
    // role_certifications join — for the suggestion banner (includes tier since API update)
    const [roleCertifications, setRoleCertifications] = useState<Array<{ role_id: string; system_certification_id: string; tier?: string }>>([]);
    // All roles catalog (for banner label lookup)
    const [allRoles, setAllRoles] = useState<Array<{ id: string; name: string; trade_id: string }>>([]);

    // Stored primary + secondary roles (read-only here — needed to pass back on save without clobbering)
    const [savedPrimaryRole, setSavedPrimaryRole] = useState<WorkerRoleState>({
        trade_id: "", role_id: "", years_of_experience: 0, specialty_ids: [], sectors: [], project_types: [],
    });
    const [savedSecondaryRoles, setSavedSecondaryRoles] = useState<WorkerRoleState[]>([]);

    // Snapshot for dirty-detection
    const [initialSnapshot, setInitialSnapshot] = useState("");
    const [companyName, setCompanyName] = useState("");

    // Toggle: Do you hold any of the Recommended Credentials shown below? (Default: true / Yes)
    const [holdsRecommendedCredentials, setHoldsRecommendedCredentials] = useState<boolean>(true);
    const [initialHoldsRecommended, setInitialHoldsRecommended] = useState<boolean>(true);

    // ── Suggestion banner ────────────────────────────────────────────────────
    const [bannerSuggestions, setBannerSuggestions] = useState<Array<{ id: string; name: string; credential_type: string }>>([]);
    const [bannerDismissed, setBannerDismissed] = useState(false);
    const [lastBannerRoleId, setLastBannerRoleId] = useState("");

    // ── Load data on mount ───────────────────────────────────────────────────
    useEffect(() => {
        let mounted = true;
        async function initialize() {
            try {
                // 1. Catalog (trades/roles/certs/roleCertifications — single request)
                const catRes = await fetch("/api/catalog").then((r) => r.json()).catch(() => ({}));
                const loadedSystemCerts: Array<{ id: string; name: string; credential_type: string }> = catRes.certifications || [];
                const loadedRoleCerts: Array<{ role_id: string; system_certification_id: string }> = catRes.roleCertifications || [];
                const loadedAllRoles: Array<{ id: string; name: string; trade_id: string }> = catRes.roles || [];

                if (!mounted) return;
                setSystemCerts(loadedSystemCerts);
                setRoleCertifications(loadedRoleCerts);
                setAllRoles(loadedAllRoles);

                // 2. Worker data — getWorkerRolesAction uses auth session for self-view;
                //    for admin view, pass targetUserId so the action fetches the right worker.
                const rolesRes = await getWorkerRolesAction(targetUserId).catch(() => ({
                    primaryRole: null,
                    secondaryRoles: [],
                    certifications: [],
                }));
                if (!mounted) return;

                // Store roles (read-only) so we can pass them back on save
                const pr: WorkerRoleState = rolesRes.primaryRole
                    ? {
                          id: rolesRes.primaryRole.id,
                          trade_id: rolesRes.primaryRole.trade_id || "",
                          role_id: rolesRes.primaryRole.role_id || "",
                          years_of_experience: rolesRes.primaryRole.years_of_experience || 0,
                          specialty_ids: (rolesRes.primaryRole.specialties || []).map((s: any) => s.id || s.specialty_id || s),
                          sectors: rolesRes.primaryRole.sectors || [],
                          project_types: rolesRes.primaryRole.project_types || [],
                      }
                    : { trade_id: "", role_id: "", years_of_experience: 0, specialty_ids: [], sectors: [], project_types: [] };

                const secRoles: WorkerRoleState[] = (rolesRes.secondaryRoles || []).map((r: any) => ({
                    id: r.id,
                    trade_id: r.trade_id || "",
                    role_id: r.role_id || "",
                    years_of_experience: r.years_of_experience || 0,
                    specialty_ids: (r.specialties || []).map((s: any) => s.id || s.specialty_id || s),
                    sectors: r.sectors || [],
                    project_types: r.project_types || [],
                }));

                const loadedCerts: Certification[] = rolesRes.certifications || [];
                const loadedHoldsRec = (rolesRes as any).holdsRecommendedCredentials !== false;

                setSavedPrimaryRole(pr);
                setSavedSecondaryRoles(secRoles);
                setCertifications(loadedCerts);
                setHoldsRecommendedCredentials(loadedHoldsRec);
                setInitialHoldsRecommended(loadedHoldsRec);
                setCompanyName((rolesRes as any).companyName || "");
                setInitialSnapshot(JSON.stringify(loadedCerts));
                setIsLoaded(true);
            } catch (err) {
                console.error("CredentialsProfileTab: failed to initialize", err);
            }
        }
        initialize();
        return () => { mounted = false; };
    }, [targetUserId]);

    // ── Suggestion banner logic ───────────────────────────────────────────────
    useEffect(() => {
        if (!isLoaded || !savedPrimaryRole.role_id) {
            setBannerSuggestions([]);
            return;
        }

        // Collect all role IDs (primary + secondary)
        const allUserRoleIds = [savedPrimaryRole.role_id, ...(savedSecondaryRoles || []).map((r) => r.role_id)].filter(Boolean);
        const compositeKey = `cred_banner_dismissed_${allUserRoleIds.slice().sort().join("_")}`;

        // Check if banner was dismissed under composite key or legacy primary key
        const wasDismissed = typeof window !== "undefined" && typeof window.localStorage !== "undefined" && (
            window.localStorage?.getItem?.(compositeKey) === "true" ||
            window.localStorage?.getItem?.(`cred_banner_dismissed_${savedPrimaryRole.role_id}`) === "true"
        );
        setBannerDismissed(wasDismissed);
        setLastBannerRoleId(savedPrimaryRole.role_id);

        const allRoleIdsSet = new Set(allUserRoleIds);
        const linkedCertIds = new Set(
            roleCertifications
                .filter((rc) => allRoleIdsSet.has(rc.role_id))
                .map((rc) => rc.system_certification_id)
        );
        if (linkedCertIds.size === 0) { setBannerSuggestions([]); return; }

        const suggestions = systemCerts.filter((sc) => linkedCertIds.has(sc.id));
        setBannerSuggestions(suggestions);
    }, [savedPrimaryRole.role_id, savedSecondaryRoles, isLoaded, roleCertifications, systemCerts, certifications]);

    // ── Listen for job profile saved event (resets banner even if tab is already mounted) ──
    useEffect(() => {
        if (typeof window === "undefined") return;
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            const currentIds = new Set([savedPrimaryRole.role_id, ...(savedSecondaryRoles || []).map((r) => r.role_id)].filter(Boolean));
            if (detail?.role_id && currentIds.has(detail.role_id)) {
                setBannerDismissed(false);
            } else if (Array.isArray(detail?.role_ids) && detail.role_ids.some((id: string) => currentIds.has(id))) {
                setBannerDismissed(false);
            }
        };
        window.addEventListener("jobProfileSaved", handler);
        return () => window.removeEventListener("jobProfileSaved", handler);
    }, [savedPrimaryRole.role_id, savedSecondaryRoles]);

    // ── Dirty-state tracking ─────────────────────────────────────────────────
    const currentSnapshot = JSON.stringify(certifications);
    const isDirty = isLoaded && initialSnapshot !== "" && (currentSnapshot !== initialSnapshot || holdsRecommendedCredentials !== initialHoldsRecommended);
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

    // ── Credential handlers ──────────────────────────────────────────────────
    const handleAddCredential = (item: Certification) => {
        if (!holdsRecommendedCredentials) {
            toast({
                title: "Action Disabled",
                description: "Cannot add credentials when 'No' is selected for holding recommended credentials.",
                variant: "destructive",
            });
            return;
        }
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
                if ((c.credential_type || "training_cert") === type) matchingIndices.push(idx);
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
                if ((c.credential_type || "training_cert") === type) matchingIndices.push(idx);
            });
            const globalIdx = matchingIndices[typeIdx];
            if (globalIdx === undefined) return prev;
            return prev.filter((_, idx) => idx !== globalIdx);
        });
    };

    // ── Scope Credential Search Options to User's Selected Trades & Roles ───
    // Collect all trade IDs and role IDs that this user holds
    const userRoleIds = new Set<string>();
    const userTradeIds = new Set<string>();

    if (savedPrimaryRole.role_id) userRoleIds.add(savedPrimaryRole.role_id);
    if (savedPrimaryRole.trade_id) userTradeIds.add(savedPrimaryRole.trade_id);

    (savedSecondaryRoles || []).forEach((sr) => {
        if (sr.role_id) userRoleIds.add(sr.role_id);
        if (sr.trade_id) userTradeIds.add(sr.trade_id);
    });

    // All certification IDs linked to any of the user's roles in role_certifications
    const roleLinkedCertIds = new Set(
        roleCertifications
            .filter((rc) => userRoleIds.has(rc.role_id))
            .map((rc) => rc.system_certification_id)
    );

    // Filter system options to:
    // 1. Explicitly mapped to one of the user's roles in role_certifications
    // 2. Or have role_id matching one of the user's roles
    // 3. Or have trade_id matching one of the user's trades
    // 4. Or general / cross-trade certs (trade_id and role_id are null/empty, e.g. OSHA 10/30, First Aid)
    // If the user has not selected any trade or role yet, fall back to all system options.
    const scopedSystemCerts = (userTradeIds.size === 0 && userRoleIds.size === 0)
        ? systemCerts
        : systemCerts.filter((sc) => {
            const isRoleLinked = roleLinkedCertIds.has(sc.id);
            const matchesRole = sc.role_id ? userRoleIds.has(sc.role_id) : false;
            const matchesTrade = sc.trade_id ? userTradeIds.has(sc.trade_id) : false;
            const isGeneral = !sc.trade_id && !sc.role_id && !roleCertifications.some((rc) => rc.system_certification_id === sc.id);
            return isRoleLinked || matchesRole || matchesTrade || isGeneral;
        });

    // ── Per-section arrays ───────────────────────────────────────────────────
    const licenses       = certifications.filter((c) => (c.credential_type || "") === "license");
    const tradeCerts     = certifications.filter((c) => (c.credential_type || "") === "trade_cert");
    const trainingCerts  = certifications.filter((c) => (c.credential_type || "") === "training_cert" || !c.credential_type);
    const equipmentItems = certifications.filter((c) => (c.credential_type || "") === "equipment");
    const designations   = certifications.filter((c) => (c.credential_type || "") === "designation");

    // ── Save ────────────────────────────────────────────────────────────────
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            // Pass saved roles back unchanged — only certifications & holdsRecommendedCredentials are editable in this tab
            await saveWorkerRolesAction({
                primaryRole: savedPrimaryRole,
                secondaryRoles: savedSecondaryRoles,
                certifications,
                holdsRecommendedCredentials,
                targetUserId,
            });
            setInitialSnapshot(JSON.stringify(certifications));
            setInitialHoldsRecommended(holdsRecommendedCredentials);
            lastDispatchedDirty.current = false;
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: false } }));
            }
            toast({
                title: "Credentials Saved",
                description: "Your credentials and experience have been updated.",
                variant: "success" as any,
            });
            onSaveSuccess?.();
        } catch (error: any) {
            toast({
                title: "Error saving credentials",
                description: error.message || "Failed to save credentials.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    // ── Loading state ────────────────────────────────────────────────────────
    if (!isLoaded) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-primary mr-2" />
                <span className="text-sm text-text-tertiary">Loading credentials...</span>
            </div>
        );
    }

    const roleName = allRoles.find((r) => r.id === savedPrimaryRole.role_id)?.name || "";
    const allUserRoleIds = Array.from(userRoleIds);

    return (
        <form id="profile-credentials-form" onSubmit={handleSubmit} className="space-y-6">

            {/* ── Smart Suggestion Banner ─────────────────────────────────── */}
            {allUserRoleIds.length > 0 && !bannerDismissed && (
                (() => {
                    const unaddedSuggestions = bannerSuggestions.filter(
                        (cert) => !certifications.some((c) => c.name.toLowerCase() === cert.name.toLowerCase())
                    );
                    if (unaddedSuggestions.length === 0) return null;

                    // Split into Required (mandatory) vs Optional (recommended) by tier across any assigned role
                    const allRoleIdsSet = new Set(allUserRoleIds);
                    const isRequired = (cert: { id: string }) => {
                        const link = roleCertifications.find(
                            (rc) => allRoleIdsSet.has(rc.role_id) && rc.system_certification_id === cert.id
                        );
                        return link?.tier === 'required' || link?.tier === 'regulatory';
                    };

                    const requiredSuggestions = unaddedSuggestions.filter((c) => isRequired(c));
                    const optionalSuggestions = unaddedSuggestions.filter((c) => !isRequired(c));

                    const dismissBanner = () => {
                        setBannerDismissed(true);
                        if (typeof window !== "undefined") {
                            const compKey = `cred_banner_dismissed_${allUserRoleIds.slice().sort().join("_")}`;
                            localStorage.setItem(compKey, "true");
                            if (savedPrimaryRole.role_id) {
                                localStorage.setItem(`cred_banner_dismissed_${savedPrimaryRole.role_id}`, "true");
                            }
                        }
                    };

                    const renderSuggestionItem = (cert: { id: string; name: string; credential_type: string }, isReq: boolean) => (
                        <div
                            key={cert.id}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-all shadow-xs ${
                                isReq
                                    ? 'border-red-200 bg-white text-gray-900'
                                    : 'border-blue-200 bg-white text-gray-900'
                            }`}
                        >
                            <span className="font-semibold">{cert.name}</span>
                            <Button
                                type="button"
                                size="sm"
                                disabled={!holdsRecommendedCredentials}
                                onClick={() => {
                                    if (!holdsRecommendedCredentials) return;
                                    handleAddCredential({
                                        name: cert.name,
                                        system_certification_id: cert.id,
                                        credential_type: cert.credential_type,
                                        cert_number: "",
                                        issuing_org: "",
                                        issue_date: "",
                                        expiration_date: "",
                                        document_url: "",
                                        years_experience: cert.credential_type === "equipment" ? 1 : null,
                                        appointing_employer: "",
                                    });
                                    toast({
                                        title: "Credential Added",
                                        description: `Added "${cert.name}" to your credentials. Fill in details below.`,
                                        variant: "success" as any,
                                    });
                                }}
                                className="h-6 px-2.5 text-[11px] font-semibold flex items-center gap-1 shadow-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <Plus size={12} strokeWidth={2.5} />
                                Add
                            </Button>
                        </div>
                    );

                    return (
                        <div className="space-y-4">
                            {/* Toggle: Do you hold any of the Recommended Credentials shown below? */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 pb-1">
                                <span className="text-sm font-bold text-gray-900">
                                    Do you hold any of the Recommended Credentials shown below?
                                </span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={holdsRecommendedCredentials}
                                    onClick={() => {
                                        setHoldsRecommendedCredentials((prev) => !prev);
                                    }}
                                    className={`relative inline-flex h-7 w-16 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                                        holdsRecommendedCredentials ? "bg-slate-400" : "bg-slate-300"
                                    }`}
                                >
                                    {/* Text embedded in toggle track */}
                                    <span
                                        aria-hidden="true"
                                        className={`absolute text-[11px] font-bold tracking-wider select-none uppercase transition-opacity duration-200 ${
                                            holdsRecommendedCredentials
                                                ? "left-2 text-white opacity-100"
                                                : "right-2 text-slate-600 opacity-100"
                                        }`}
                                    >
                                        {holdsRecommendedCredentials ? "Yes" : "No"}
                                    </span>
                                    {/* White knob */}
                                    <span
                                        aria-hidden="true"
                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition-transform duration-200 ease-in-out ${
                                            holdsRecommendedCredentials ? "translate-x-10" : "translate-x-1"
                                        }`}
                                    />
                                </button>
                            </div>

                            {/* Required group — mandatory for defined roles */}
                            {requiredSuggestions.length > 0 && (
                                <div className={`relative rounded-xl border border-red-200 bg-red-50 p-4 pr-10 transition-opacity duration-200 ${
                                    !holdsRecommendedCredentials ? "opacity-50 pointer-events-none select-none" : ""
                                }`}>
                                    {optionalSuggestions.length === 0 && (
                                        <button
                                            type="button"
                                            aria-label="Dismiss credential suggestions"
                                            onClick={dismissBanner}
                                            className="absolute top-3.5 right-3.5 text-red-400 hover:text-red-600 transition-colors cursor-pointer p-1 rounded-md hover:bg-red-100/60"
                                        >
                                            <X size={16} />
                                        </button>
                                    )}
                                    <p className="text-sm font-semibold text-red-900 mb-2.5 flex items-center gap-2">
                                        🔴 <span>Required Credentials — mandatory to qualify</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2.5">
                                        {requiredSuggestions.map((cert) => renderSuggestionItem(cert, true))}
                                    </div>
                                </div>
                            )}

                            {/* Optional / Recommended group */}
                            {optionalSuggestions.length > 0 && (
                                <div className={`relative rounded-xl border border-blue-200 bg-blue-50 p-4 pr-10 transition-opacity duration-200 ${
                                    !holdsRecommendedCredentials ? "opacity-50 pointer-events-none select-none" : ""
                                }`}>
                                    <button
                                        type="button"
                                        aria-label="Dismiss credential suggestions"
                                        onClick={dismissBanner}
                                        className="absolute top-3.5 right-3.5 text-blue-400 hover:text-blue-600 transition-colors cursor-pointer p-1 rounded-md hover:bg-blue-100/60"
                                    >
                                        <X size={16} />
                                    </button>
                                    <p className="text-sm font-semibold text-blue-900 mb-2.5">
                                        💡 Recommended Credentials
                                    </p>
                                    <div className="flex flex-wrap gap-2.5">
                                        {optionalSuggestions.map((cert) => renderSuggestionItem(cert, false))}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })()
            )}

            {/* ── Section header ──────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
                <div className="space-y-0.5">
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Award className="h-5 w-5 text-primary" />
                        Credentials &amp; Experience
                        <InfoTooltip side="right" text="Manage your state licenses, trade certifications, safety training, machine experience, and employer designations below. You can search for a credential or add a custom one if it's not listed." />
                    </h3>
                    {!holdsRecommendedCredentials && (
                        <p className="text-xs text-amber-700 font-medium">
                            ⚠️ Credential sections are disabled because &ldquo;No&rdquo; is selected above. Switch the toggle back to &ldquo;Yes&rdquo; to add credentials.
                        </p>
                    )}
                </div>

                {allUserRoleIds.length > 0 && bannerSuggestions.length > 0 && bannerDismissed && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setBannerDismissed(false);
                            if (typeof window !== "undefined") {
                                const compKey = `cred_banner_dismissed_${allUserRoleIds.slice().sort().join("_")}`;
                                localStorage.removeItem(compKey);
                                if (savedPrimaryRole.role_id) {
                                    localStorage.removeItem(`cred_banner_dismissed_${savedPrimaryRole.role_id}`);
                                }
                            }
                        }}
                        className="text-xs font-semibold text-primary border-primary/30 hover:bg-primary/5 hover:border-primary shrink-0 self-start sm:self-auto h-8 px-3 cursor-pointer shadow-xs"
                    >
                        <Sparkles size={13} className="mr-1.5 text-primary" />
                        Show Common Credentials
                    </Button>
                )}
            </div>

            {/* Section 1: State & Municipal Licenses */}
            <CredentialSection
                title="State & Municipal Licenses"
                description="Formal state, city, or county trade licenses (e.g. Journeyman, Master, Abatement)."
                icon={Landmark}
                credentialType="license"
                systemOptions={scopedSystemCerts}
                selectedItems={licenses}
                disabled={!holdsRecommendedCredentials}
                workerId={targetUserId}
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
                systemOptions={scopedSystemCerts}
                selectedItems={tradeCerts}
                disabled={!holdsRecommendedCredentials}
                workerId={targetUserId}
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
                systemOptions={scopedSystemCerts}
                selectedItems={trainingCerts}
                disabled={!holdsRecommendedCredentials}
                workerId={targetUserId}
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
                systemOptions={scopedSystemCerts}
                selectedItems={equipmentItems}
                disabled={!holdsRecommendedCredentials}
                workerId={targetUserId}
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
                disclaimer="Competent Person designations are employer-specific and non-portable per OSHA 1926.32. Borrowing contractors must re-designate independently."
                systemOptions={scopedSystemCerts}
                selectedItems={designations}
                disabled={!holdsRecommendedCredentials}
                workerId={targetUserId}
                defaultEmployerName={companyName}
                onAddItem={handleAddCredential}
                onUpdateItem={(idx, item) => handleUpdateCredential("designation", idx, item)}
                onRemoveItem={(idx) => handleRemoveCredential("designation", idx)}
            />
        </form>
    );
}
