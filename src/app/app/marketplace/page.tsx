"use client";

import { useState, useEffect, useCallback, useRef, forwardRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import { useDebounce } from "@/lib/hooks/use-debounce";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
    Search, BadgeCheck, Loader2, Users, Bookmark, Clock, Star, Filter,
    LayoutGrid, List, X, Heart, MessageSquare,
    Shield, ShieldCheck, MapPin, Briefcase, Save, ArrowUpDown, CheckCircle2,
    AlertCircle, FileText, Zap, Building2, Calendar, ChevronDown, ShoppingCart, MoreVertical, Trash2, User, ArrowRight
} from "lucide-react";
import { TablePagination } from "@/components/ui/table-pagination";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCart } from "@/lib/contexts/CartContext";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import {
    Dialog, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ViewReviewsDialog } from "@/components/employees/view-employee-reviews-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PixelatedImage } from "@/components/ui/pixelated-image";
import { MarketplaceWorkerCard, WorkerData as ModularWorkerData, WorkerRole as ModularWorkerRole } from "@/components/marketplace/marketplace-worker-card";
import { WorkerProfileModal } from "@/components/marketplace/worker-profile-modal";

// ─── Types ───────────────────────────────────────────────────────────────────
interface WorkerRole {
    id: string;
    trade_id?: string;
    trade_name: string;
    role_id?: string;
    role_name: string;
    years_of_experience: number;
    average_rating: number | null;
    sectors?: string[];
    project_types?: string[];
    specialties?: { id: string; name: string }[];
}

interface WorkerData {
    id: string;
    user_id: string;
    display_name: string;
    photo_url: string | null;
    home_zip_code: string | null;
    primary_role: WorkerRole | null;
    secondary_roles: WorkerRole[];
    certifications: { id: string; name: string; expiration_date: string | null; document_url: string | null }[];
    trade: string | null;
    skills: string[] | null;
    tools_equipment: string | null;
    languages: { code: string; level: string }[] | null;
    hourly_rate: number;
    overtime_rate: number | null;
    shifts_worked: number;
    on_time_pct: number | null;
    overall_rating: string | null;
    review_count: number;
    long_term_eligible: boolean;
    same_day_opt_in: boolean;
    reliability_score: number;
    avg_response_time_minutes: number | null;
    conflict_dates: string[];  // pre-booked dates for long-term workers (v3.0 spec §6.1)
    minimum_shift_length_hours: number | null;
    start_date: string | null;
    end_date: string | null;
    distance: number | null;
    lender_company_id: string | null;
    lender_break_policy: string | null;
    lender_break_duration_minutes?: number | null;
    lender_break_required_after_hours?: number | null;
    lender_lunch_policy: string | null;
    lender_lunch_duration_minutes?: number | null;
    lender_lunch_required_after_hours?: number | null;
    lender_break_policy_details?: string | null;
    lender_insurances: any;
    fulfillment_score: number | null;
    reliable_partner: boolean;
    earliest_start_time?: string | null;
    latest_end_time?: string | null;
    overtime_available?: boolean | null;
    travel_radius_miles?: number | null;
    lender_business_hours_start?: string | null;
    lender_business_hours_end?: string | null;
    lender_timezone?: string | null;
    same_day_notice_hours?: number | null;
}

type SavedSearch = {
    id: string; name: string; search_criteria: any;
    alert_preference: string; is_active: boolean; created_at: string;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
const getInitials = (name: string) =>
    name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

const formatPrivacyName = (name: string) => {
    if (!name) return "";
    const parts = name.trim().split(" ");
    if (parts.length <= 1) return name;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

const formatRate = (rate: number) => `$${(rate * 1.30).toFixed(0)} / hr`;

function OnTimeBadge({ pct }: { pct: number | null }) {
    if (pct === null || pct === undefined) return (
        <span className="text-xs text-text-tertiary font-medium">New</span>
    );
    const n = Math.round(pct);
    const color = n >= 90 ? "text-green-600" : n >= 75 ? "text-amber-500" : "text-red-500";
    return <span className={`text-sm font-bold ${color}`}>{n}%</span>;
}

function Avatar({ photoUrl, name, size = "md" }: { photoUrl: string | null; name: string; size?: "sm" | "md" | "lg" }) {
    const dim = size === "lg" ? "h-16 w-16" : size === "sm" ? "h-9 w-9" : "h-14 w-14";
    const text = size === "lg" ? "text-xl" : "text-sm";
    return (
        <div className={`${dim} rounded-full bg-gray-800 text-white font-bold ${text} border-2 border-white shadow-sm overflow-hidden shrink-0 relative`}>
            {photoUrl
                ? <PixelatedImage src={photoUrl} alt={name} sampleSize={12} className="w-full h-full" />
                : <div className="w-full h-full flex items-center justify-center">{getInitials(name)}</div>}
        </div>
    );
}

function SecondaryRolesList({ roles, maxVisible = 3 }: { roles: WorkerRole[], maxVisible?: number }) {
    // Only use structured role names
    const rolesToDisplay = (roles || []).map(r => r.role_name).filter(Boolean);

    if (rolesToDisplay.length === 0) return <span className="text-text-tertiary text-sm">—</span>;
    const visibleRoles = rolesToDisplay.slice(0, maxVisible);
    const hiddenRoles = rolesToDisplay.slice(maxVisible);

    return (
        <TooltipProvider>
            <div className="flex flex-wrap gap-1.5 items-center">
                {visibleRoles.map((roleName, idx) => (
                    <span key={idx} className="bg-gray-100 text-text-secondary border border-card-border text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
                        {roleName}
                    </span>
                ))}
                {hiddenRoles.length > 0 && (
                    <Tooltip delayDuration={200}>
                        <TooltipTrigger asChild>
                            <span className="bg-primary/5 text-primary border border-primary/20 text-[10px] font-bold px-2 py-0.5 rounded-full cursor-help whitespace-nowrap">
                                +{hiddenRoles.length} More
                            </span>
                        </TooltipTrigger>
                        <TooltipContent className="bg-slate-800 text-white p-2.5 text-xs space-y-1.5 rounded-lg shadow-xl max-w-[250px]" side="bottom">
                            {hiddenRoles.map((hr, idx) => (
                                <div key={idx} className="border-b border-slate-700 pb-1.5 mb-1.5 last:border-0 last:pb-0 font-medium text-slate-200">
                                    {hr}
                                </div>
                            ))}
                        </TooltipContent>
                    </Tooltip>
                )}
            </div>
        </TooltipProvider>
    );
}

function VerifiedCredentialsRow({ certs, maxVisible = 3 }: { certs: any[], maxVisible?: number }) {
    if (!certs || certs.length === 0) return null;

    const visibleCerts = certs.slice(0, maxVisible);
    const hiddenCerts = certs.slice(maxVisible);

    const getIcon = (type?: string) => {
        switch (type) {
            case "license": return "🏛️";
            case "trade_cert": return "📜";
            case "training_cert": return "🎓";
            case "equipment": return "🚜";
            case "designation": return "🔰";
            default: return "🛡️";
        }
    };

    return (
        <TooltipProvider>
            <div className="flex flex-wrap gap-1.5 items-center">
                {visibleCerts.map((c, idx) => {
                    const isDesignation = c.credential_type === "designation";
                    return (
                        <span
                            key={idx}
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                isDesignation
                                    ? "bg-amber-50 text-amber-900 border-amber-200"
                                    : "bg-blue-50/70 text-blue-900 border-blue-200/70"
                            }`}
                        >
                            <span>{getIcon(c.credential_type)}</span>
                            <span className="truncate max-w-[130px]">{c.name}</span>
                            {isDesignation && (
                                <Tooltip delayDuration={200}>
                                    <TooltipTrigger asChild>
                                        <span className="cursor-help text-amber-600 font-bold ml-0.5">⚠️</span>
                                    </TooltipTrigger>
                                    <TooltipContent className="bg-slate-900 text-white text-[11px] p-2 rounded-md max-w-[200px] leading-tight">
                                        Experience indicator only — not a portable certification. Re-designation by employer required.
                                    </TooltipContent>
                                </Tooltip>
                            )}
                        </span>
                    );
                })}
                {hiddenCerts.length > 0 && (
                    <Tooltip delayDuration={200}>
                        <TooltipTrigger asChild>
                            <span className="bg-primary/5 text-primary border border-primary/20 text-[9.5px] font-bold px-1.5 py-0.5 rounded-full cursor-help whitespace-nowrap">
                                +{hiddenCerts.length} More
                            </span>
                        </TooltipTrigger>
                        <TooltipContent className="bg-slate-900 text-white p-2.5 text-xs space-y-1.5 rounded-lg shadow-xl max-w-[250px]" side="bottom">
                            {hiddenCerts.map((hc, idx) => (
                                <div key={idx} className="flex items-center gap-1.5 border-b border-slate-700 pb-1 last:border-0 last:pb-0 text-slate-200 text-[11px]">
                                    <span>{getIcon(hc.credential_type)}</span>
                                    <span>{hc.name}</span>
                                    {hc.credential_type === "designation" && <span className="text-amber-400 font-bold">⚠️</span>}
                                </div>
                            ))}
                        </TooltipContent>
                    </Tooltip>
                )}
            </div>
        </TooltipProvider>
    );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function MarketplacePage() {
    const { toast } = useToast();
    const router = useRouter();
    const { refreshCart, cartItems } = useCart();
    const { user, companyId } = useAuth();

    // UI state
    const [view, setView] = useState<"card" | "table">("card");
    const [activeTab, setActiveTab] = useState<"search" | "saved_workers" | "saved">("search");
    const [selectedWorker, setSelectedWorker] = useState<WorkerData | null>(null);
    const [reviewTarget, setReviewTarget] = useState<WorkerData | null>(null);
    const [addingToCart, setAddingToCart] = useState<string | null>(null);
    const [favorites, setFavorites] = useState<Set<string>>(new Set());
    const [dmTarget, setDmTarget] = useState<WorkerData | null>(null);
    const [dmMessage, setDmMessage] = useState("");
    const [sendingDm, setSendingDm] = useState(false);
    const [dmError, setDmError] = useState("");

    // Filter state
    const [searchTerm, setSearchTerm] = useState("");
    const debouncedSearch = useDebounce(searchTerm, 400);
    const [selectedProjectId, setSelectedProjectId] = useState("All");
    const [selectedTradeId, setSelectedTradeId] = useState<string>("All");
    const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
    const [selectedSpecialtyId, setSelectedSpecialtyId] = useState("All");
    const [selectedCertId, setSelectedCertId] = useState("All");
    const [selectedCertIds, setSelectedCertIds] = useState<string[]>([]);
    const [longTermOnly, setLongTermOnly] = useState(false);
    const [shiftHours, setShiftHours] = useState(8);
    const [startTimes, setStartTimes] = useState<string[]>(["Any"]);
    const [filterStartDate, setFilterStartDate] = useState<Date | undefined>(undefined);
    const [filterEndDate, setFilterEndDate] = useState<Date | undefined>(undefined);
    const [sortBy, setSortBy] = useState("best_match");
    const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
    const [selectedProjectTypes, setSelectedProjectTypes] = useState<string[]>([]);

    // Experience filters (Years of Experience per entity)
    const [roleYearsExp, setRoleYearsExp] = useState<Record<string, string>>({});
    const [specialtyYearsExp, setSpecialtyYearsExp] = useState<Record<string, string>>({});
    const [sectorYearsExp, setSectorYearsExp] = useState<Record<string, string>>({});
    const [projectTypeYearsExp, setProjectTypeYearsExp] = useState<Record<string, string>>({});

    // Specialty & Credential Search and "+ See All" states
    const [tradeSearchText, setTradeSearchText] = useState("");
    const [roleSearchText, setRoleSearchText] = useState("");
    const [specialtySearchText, setSpecialtySearchText] = useState("");
    const [seeAllSpecialties, setSeeAllSpecialties] = useState(false);
    const [certSearchText, setCertSearchText] = useState("");
    const [seeAllCerts, setSeeAllCerts] = useState(false);

    // Hourly Rate slider filter [min, max]
    const [hourlyRateRange, setHourlyRateRange] = useState<[number, number]>([20, 80]);

    // Languages filter
    const [selectedEnglishProficiency, setSelectedEnglishProficiency] = useState("Any");
    const [selectedOtherLanguage, setSelectedOtherLanguage] = useState("Any");

    // Trial Period filter
    const [selectedTrialPeriods, setSelectedTrialPeriods] = useState<string[]>([]);

    // Overtime, Fallback Mode, Primary Role Only
    const [overtimeAllowed, setOvertimeAllowed] = useState("all");
    const [primaryRoleOnly, setPrimaryRoleOnly] = useState(false);
    const [fallbackMode, setFallbackMode] = useState("any");

    // Booking
    const [employeeToBook, setEmployeeToBook] = useState<WorkerData | null>(null);
    const [bookingStartDate, setBookingStartDate] = useState<Date>(new Date());
    const [bookingEndDate, setBookingEndDate] = useState<Date>(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    const [bookingMode, setBookingMode] = useState<"short" | "long">("short");

    // Save search
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [newSearchName, setNewSearchName] = useState("");
    const [alertPref, setAlertPref] = useState("daily");
    const [isSaving, setIsSaving] = useState(false);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [zipInputValue, setZipInputValue] = useState("");
    const [appliedZip, setAppliedZip] = useState("");

    // Dropdown open states for auto-close on selection
    const [isTradeDropdownOpen, setIsTradeDropdownOpen] = useState(false);
    const [isDrawerTradeOpen, setIsDrawerTradeOpen] = useState(false);
    const [isZipPillOpen, setIsZipPillOpen] = useState(false);
    const [isZipCardOpen, setIsZipCardOpen] = useState(false);
    const [isZipDrawerOpen, setIsZipDrawerOpen] = useState(false);
    const [tableCurrentPage, setTableCurrentPage] = useState(1);
    const TABLE_PAGE_SIZE = 15;

    useEffect(() => {
        const saved = localStorage.getItem("marketplace_view_preference");
        if (saved === "card" || saved === "table") setView(saved);
    }, []);



    const { data: catalogData } = useSWR("/api/catalog", fetcher);
    const { data: buyerComplianceData } = useSWR("/api/company/buyer-compliance", fetcher);
    const { data: savedSearchesData, mutate: mutateSaved } = useSWR(
        companyId ? `/api/marketplace/saved-searches?companyId=${companyId}` : null, fetcher
    );
    const { data: projectsData } = useSWR(
        companyId ? `/api/projects/list?companyId=${companyId}` : null, fetcher
    );
    const { data: favoritesData } = useSWR(
        user?.id ? "/api/marketplace/favorites" : null, fetcher
    );

    useEffect(() => {
        if (favoritesData?.favorites) {
            setFavorites(new Set(favoritesData.favorites));
        }
    }, [favoritesData]);

    const savedSearches: SavedSearch[] = savedSearchesData || [];
    const companyProjects: any[] = projectsData || [];

    // Parse min years helper (e.g. "3 +" -> 3, "Any" -> 0)
    const parseMinYears = (val?: string): number => {
        if (!val || val === "Any") return 0;
        const num = parseInt(val.replace(/[^\d]/g, ""), 10);
        return isNaN(num) ? 0 : num;
    };

    // Determine active zip from committed zip or selected project
    const activeZip = appliedZip.trim() || (selectedProjectId !== "All" ? (() => {
        const p = companyProjects.find(x => x.id === selectedProjectId);
        if (!p) return "";
        if (p.zip) return String(p.zip).match(/\b\d{5}\b/)?.[0] || String(p.zip).replace(/\D/g, "").slice(0, 5);
        if (p.address) return String(p.address).match(/\b\d{5}\b/)?.[0] || "";
        return "";
    })() : "");

    // Build SWR key
    const draftParams = new URLSearchParams();
    if (debouncedSearch) draftParams.set("q", debouncedSearch);
    if (selectedTradeId !== "All") draftParams.set("trade_id", selectedTradeId);
    if (selectedRoleIds.length > 0) draftParams.set("role_id", selectedRoleIds.join(","));
    if (selectedSpecialtyId !== "All") draftParams.set("specialty_id", selectedSpecialtyId);
    if (selectedCertIds.length > 0) draftParams.set("certification_id", selectedCertIds.join(","));
    else if (selectedCertId !== "All") draftParams.set("certification_id", selectedCertId);
    if (longTermOnly) draftParams.set("long_term_only", "true");
    if (selectedProjectId !== "All") draftParams.set("projectId", selectedProjectId);
    if (activeZip) draftParams.set("zip", activeZip);
    if (shiftHours < 8) draftParams.set("shift_hours", shiftHours.toString());
    // Format local Date object as YYYY-MM-DD to avoid timezone shifting
    const formatLocalDateStr = (d: Date) => {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    if (filterStartDate) draftParams.set("start_date", formatLocalDateStr(filterStartDate));
    if (filterEndDate) draftParams.set("end_date", formatLocalDateStr(filterEndDate));
    if (selectedSectors.length > 0) draftParams.set("sectors", selectedSectors.join(","));
    if (selectedProjectTypes.length > 0) draftParams.set("project_types", selectedProjectTypes.join(","));
    if (primaryRoleOnly) draftParams.set("primary_role_only", "true");

    // Serialize years of experience filters into API parameters
    const roleExpEntries = Object.entries(roleYearsExp).filter(([rId, val]) => selectedRoleIds.includes(rId) && parseMinYears(val) > 0);
    if (roleExpEntries.length > 0) {
        draftParams.set("role_exp", roleExpEntries.map(([rId, val]) => `${rId}:${parseMinYears(val)}`).join(","));
    }

    const specExpEntries = Object.entries(specialtyYearsExp).filter(([sId, val]) => (selectedSpecialtyId === sId || selectedSpecialtyId === "All") && parseMinYears(val) > 0);
    if (specExpEntries.length > 0) {
        draftParams.set("specialty_exp", specExpEntries.map(([sId, val]) => `${sId}:${parseMinYears(val)}`).join(","));
    }

    const sectorExpEntries = Object.entries(sectorYearsExp).filter(([sec, val]) => selectedSectors.includes(sec) && parseMinYears(val) > 0);
    if (sectorExpEntries.length > 0) {
        draftParams.set("sector_exp", sectorExpEntries.map(([sec, val]) => `${sec}:${parseMinYears(val)}`).join(","));
    }

    const ptExpEntries = Object.entries(projectTypeYearsExp).filter(([pt, val]) => selectedProjectTypes.includes(pt) && parseMinYears(val) > 0);
    if (ptExpEntries.length > 0) {
        draftParams.set("project_type_exp", ptExpEntries.map(([pt, val]) => `${pt}:${parseMinYears(val)}`).join(","));
    }

    draftParams.set("sort", sortBy);

    const [appliedQueryParams, setAppliedQueryParams] = useState(draftParams.toString());
    const hasFilterChanges = appliedQueryParams !== draftParams.toString();

    useEffect(() => {
        if (!isFilterOpen) {
            setAppliedQueryParams(draftParams.toString());
        }
    }, [draftParams.toString(), isFilterOpen]);

    const hasLocation = !!activeZip;
    const shouldFetch = activeTab === "saved_workers" || hasLocation;

    const { data: searchData, isLoading } = useSWR(
        shouldFetch ? `/api/employees/available?${appliedQueryParams}` : null, fetcher,
        { revalidateOnFocus: true, dedupingInterval: 2000 }
    );

    const workers: WorkerData[] = searchData?.workers || [];

    const baseDisplayedWorkers = activeTab === "saved_workers" 
        ? workers.filter(w => favorites.has(w.user_id)) 
        : (!hasLocation ? [] : workers);

    const displayedWorkers = baseDisplayedWorkers.filter(w => {
        // Hourly rate filter
        if (hourlyRateRange[0] > 20 || hourlyRateRange[1] < 80) {
            const rateWithFee = Math.round(w.hourly_rate * 1.30);
            if (rateWithFee < hourlyRateRange[0] || rateWithFee > hourlyRateRange[1]) return false;
        }

        // Active zip filter: distance & travel radius enforcement
        if (activeZip && w.distance != null) {
            const workerRadius = w.travel_radius_miles || 50;
            if (w.distance > workerRadius) return false;
        }

        // Helper to collect roles to evaluate
        const rolesToEval = primaryRoleOnly
            ? (w.primary_role ? [w.primary_role] : [])
            : [w.primary_role, ...(w.secondary_roles || [])].filter(Boolean) as WorkerRole[];

        // Years of experience: Roles
        for (const [rId, val] of Object.entries(roleYearsExp)) {
            if (!selectedRoleIds.includes(rId)) continue;
            const minYears = parseMinYears(val);
            if (minYears <= 0) continue;
            const matchingRole = rolesToEval.find(r => r.role_id === rId);
            if (!matchingRole || (matchingRole.years_of_experience || 0) < minYears) {
                return false;
            }
        }

        // Years of experience: Specialties
        for (const [sId, val] of Object.entries(specialtyYearsExp)) {
            if (selectedSpecialtyId !== "All" && selectedSpecialtyId !== sId) continue;
            const minYears = parseMinYears(val);
            if (minYears <= 0) continue;
            const hasSpecWithExp = rolesToEval.some(r => {
                const hasSpec = (r.specialties || []).some(s => s.id === sId);
                return hasSpec && (r.years_of_experience || 0) >= minYears;
            });
            if (!hasSpecWithExp) return false;
        }

        // Years of experience: Sectors
        for (const [sec, val] of Object.entries(sectorYearsExp)) {
            if (!selectedSectors.includes(sec)) continue;
            const minYears = parseMinYears(val);
            if (minYears <= 0) continue;
            const hasSecWithExp = rolesToEval.some(r => {
                const hasSec = (r.sectors || []).includes(sec);
                return hasSec && (r.years_of_experience || 0) >= minYears;
            });
            if (!hasSecWithExp) return false;
        }

        // Years of experience: Project Types
        for (const [pt, val] of Object.entries(projectTypeYearsExp)) {
            if (!selectedProjectTypes.includes(pt)) continue;
            const minYears = parseMinYears(val);
            if (minYears <= 0) continue;
            const hasPtWithExp = rolesToEval.some(r => {
                const hasPt = (r.project_types || []).includes(pt);
                return hasPt && (r.years_of_experience || 0) >= minYears;
            });
            if (!hasPtWithExp) return false;
        }

        // Overtime filter
        if (overtimeAllowed === "willing") {
            const willingToOT = Boolean(w.overtime_rate && Number(w.overtime_rate) > 0);
            if (!willingToOT) return false;
        }

        return true;
    });

    // Cascading catalog
    const allTrades = catalogData?.trades || [];
    const allRoles = catalogData?.roles || [];
    const allSpecialties = catalogData?.specialties || [];
    const allCerts = catalogData?.certifications || [];
    const roleCertifications: Array<{ role_id: string; system_certification_id: string }> = catalogData?.roleCertifications || [];
    
    // Popular trades: prioritized HVAC, Plumbing, Electrical, Carpentry, plus any marked is_favorite in DB
    const POPULAR_TRADE_NAMES = ["HVAC", "Plumbing", "Electrical", "Carpentry"];
    const popularTrades = allTrades.filter((t: any) => 
        POPULAR_TRADE_NAMES.some(p => p.toLowerCase() === t.name?.toLowerCase()) || Boolean(t.is_favorite)
    ).sort((a: any, b: any) => {
        const idxA = POPULAR_TRADE_NAMES.findIndex(p => p.toLowerCase() === a.name?.toLowerCase());
        const idxB = POPULAR_TRADE_NAMES.findIndex(p => p.toLowerCase() === b.name?.toLowerCase());
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.name.localeCompare(b.name);
    });

    const popularTradeIds = new Set(popularTrades.map((t: any) => t.id));
    const otherTrades = allTrades.filter((t: any) => !popularTradeIds.has(t.id));

    const searchedPopularTrades = popularTrades.filter((t: any) => 
        !tradeSearchText.trim() || t.name.toLowerCase().includes(tradeSearchText.trim().toLowerCase())
    );
    const searchedOtherTrades = otherTrades.filter((t: any) => 
        !tradeSearchText.trim() || t.name.toLowerCase().includes(tradeSearchText.trim().toLowerCase())
    );

    const filteredRoles = selectedTradeId === "All"
        ? allRoles
        : allRoles.filter((r: any) => r.trade_id === selectedTradeId);

    const searchedRoles = filteredRoles.filter((r: any) =>
        !roleSearchText.trim() || r.name.toLowerCase().includes(roleSearchText.trim().toLowerCase())
    );

    const filteredSpecialties = selectedRoleIds.length === 0
        ? (selectedTradeId === "All" ? allSpecialties : allSpecialties.filter((s: any) => s.trade_id === selectedTradeId))
        : allSpecialties.filter((s: any) => selectedRoleIds.includes(s.role_id));

    // Favorites toggle
    const toggleFavorite = useCallback(async (workerId: string, e?: React.MouseEvent | Event) => {
        if (e && typeof e.stopPropagation === 'function') {
            e.stopPropagation();
        }
        const isFav = favorites.has(workerId);
        setFavorites(prev => {
            const next = new Set(prev);
            isFav ? next.delete(workerId) : next.add(workerId);
            return next;
        });
        await fetch("/api/marketplace/favorites", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ worker_id: workerId, action: isFav ? "remove" : "add" }),
        });
    }, [favorites]);

    // DM send
    const handleSendDm = async () => {
        if (!dmTarget) return;
        if (!dmMessage.trim()) {
            setDmError("Missing required fields");
            return;
        }
        setDmError("");
        setSendingDm(true);
        try {
            const res = await fetch("/api/marketplace/dm", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    worker_id: dmTarget.user_id,
                    recipient_company_id: dmTarget.lender_company_id || undefined,
                    message: dmMessage,
                }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            toast({ title: "Message Sent", description: "Your inquiry has been sent to the lending company." });
            setDmTarget(null);
            setDmMessage("");
        } catch (err: any) {
            setDmError(err.message || "Failed to send message. Please try again.");
        } finally {
            setSendingDm(false);
        }
    };

    // Add to cart
    const handleAddToCartClick = (worker: WorkerData) => {
        setEmployeeToBook(worker);
        setBookingStartDate(new Date());
        setBookingEndDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    };

    const confirmAddToCart = async () => {
        if (!employeeToBook) return;
        setAddingToCart(employeeToBook.user_id);
        try {
            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    employee_id: employeeToBook.user_id,
                    hourly_rate: employeeToBook.hourly_rate,
                    start_date: bookingStartDate.toISOString(),
                    end_date: bookingMode === "long" ? null : bookingEndDate.toISOString(),
                    booking_type: bookingMode === "long" ? "Long-Term" : "Short-Term",
                }),
            });
            if (!res.ok) throw new Error((await res.json()).error || "Failed to add to cart");
            await refreshCart();
            toast({
                title: "Added to cart",
                description: `${employeeToBook.display_name} has been added to your cart.`,
                variant: "success",
                action: <ToastAction altText="Go to cart" onClick={() => router.push('/app/cart')}>Go to cart</ToastAction>
            });
            setEmployeeToBook(null);
        } catch (f) {
            toast({ title: "Error", description: f instanceof Error ? f.message : "Could not add to cart", variant: "destructive" });
        } finally {
            setAddingToCart(null);
        }
    };

    // Save search
    const handleSaveSearch = async () => {
        if (!newSearchName.trim()) {
            toast({ title: "Name required", variant: "destructive" });
            return;
        }
        setIsSaving(true);
        try {
            const criteria = {
                trade_id: selectedTradeId !== "All" ? selectedTradeId : null,
                role_ids: selectedRoleIds.length > 0 ? selectedRoleIds : null,
                specialty_id: selectedSpecialtyId !== "All" ? selectedSpecialtyId : null,
                certification_id: selectedCertId !== "All" ? selectedCertId : null,
                long_term_only: longTermOnly || null,
                searchTerm: searchTerm || null,
                start_date: filterStartDate ? filterStartDate.toISOString() : null,
                end_date: filterEndDate ? filterEndDate.toISOString() : null,
                shift_hours: shiftHours < 8 ? shiftHours : null,
                start_times: startTimes.length > 0 && !startTimes.includes("Any") ? startTimes : null,
                project_id: selectedProjectId !== "All" ? selectedProjectId : null,
            };
            const res = await fetch("/api/marketplace/saved-searches", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    borrower_company_id: companyId,
                    name: newSearchName,
                    search_criteria: criteria,
                    alert_preference: alertPref === "daily" ? "Daily_Digest" : "Instant",
                }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            await mutateSaved();
            setIsSaveModalOpen(false);
            setNewSearchName("");
            toast({ title: "Search Saved", variant: "success" });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteSavedSearch = async (id: string) => {
        try {
            const res = await fetch(`/api/marketplace/saved-searches?id=${id}`, { method: "DELETE" });
            if (!res.ok) throw new Error((await res.json()).error);
            await mutateSaved();
            toast({ title: "Saved Search deleted", variant: "success" });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
    };

    const isInCart = (workerId: string) => cartItems.some(item => item.employee_id === workerId);

    const renderZipCodeDropdown = (mode: "card" | "pill" | "drawer" | boolean = "pill") => {
        const isCard = mode === true || mode === "card";
        const isDrawer = mode === "drawer";
        const isOpen = isCard ? isZipCardOpen : isDrawer ? isZipDrawerOpen : isZipPillOpen;
        const setIsOpen = isCard ? setIsZipCardOpen : isDrawer ? setIsZipDrawerOpen : setIsZipPillOpen;

        return (
            <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className={isCard
                            ? "h-10 px-4 rounded-lg border border-gray-300 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-400 flex items-center justify-between gap-3 min-w-[180px]"
                            : "h-9 w-full px-3 rounded-lg border border-gray-300 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-400 flex items-center justify-between gap-1.5"
                        }
                    >
                        <span className="truncate">
                            {selectedProjectId !== "All"
                                ? (() => {
                                    const p = companyProjects.find((x: any) => x.id === selectedProjectId);
                                    return p?.zip ? `${p.zip}` : (p?.name || "Project");
                                })()
                                : (appliedZip.trim()
                                    ? `Zip: ${appliedZip.trim()}`
                                    : (zipInputValue.trim() ? `Zip: ${zipInputValue.trim()}` : "Zip Code"))}
                        </span>
                        <ChevronDown size={14} className="text-gray-400 shrink-0" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align={isCard ? "center" : "start"} className="w-72 p-2 bg-white rounded-lg shadow-lg border border-gray-200">
                    <div className="mb-2">
                        <div className="relative flex items-center gap-1.5">
                            <div className="relative flex-1">
                                <MapPin size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                <Input
                                    placeholder="Enter Zip Code..."
                                    value={zipInputValue}
                                    onChange={(e) => {
                                        const val = e.target.value.replace(/[^\d]/g, "").slice(0, 5);
                                        setZipInputValue(val);
                                        if (val.length === 5) {
                                            setAppliedZip(val);
                                            if (selectedProjectId !== "All") setSelectedProjectId("All");
                                            setIsOpen(false);
                                        } else if (val.length === 0) {
                                            setAppliedZip("");
                                        }
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            if (zipInputValue.trim()) {
                                                setAppliedZip(zipInputValue.trim());
                                                if (selectedProjectId !== "All") setSelectedProjectId("All");
                                                setIsOpen(false);
                                            }
                                        }
                                    }}
                                    className="h-8 pl-8 pr-2 text-xs"
                                    autoFocus={isCard}
                                    maxLength={5}
                                />
                            </div>
                            {zipInputValue.trim().length > 0 && zipInputValue.trim().length < 5 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAppliedZip(zipInputValue.trim());
                                        if (selectedProjectId !== "All") setSelectedProjectId("All");
                                        setIsOpen(false);
                                    }}
                                    className="h-8 px-2.5 text-xs font-medium bg-primary text-white rounded-md hover:bg-primary/90 shrink-0"
                                >
                                    Apply
                                </button>
                            )}
                        </div>
                    </div>
                    {companyProjects.length > 0 && (
                        <div className="space-y-1 max-h-48 overflow-y-auto pt-1 border-t border-gray-100">
                            <div className="text-[10px] font-semibold text-gray-400 px-2 uppercase tracking-wider">
                                Or Choose Project
                            </div>
                            {companyProjects.map((p: any) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                        setSelectedProjectId(p.id);
                                        const pZip = p.zip || "";
                                        setZipInputValue(pZip);
                                        setAppliedZip(pZip);
                                        setIsOpen(false);
                                    }}
                                    className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate ${selectedProjectId === p.id ? "font-bold text-primary" : "text-gray-700"}`}
                                >
                                    {p.name} {p.zip ? `(${p.zip})` : ""}
                                </button>
                            ))}
                        </div>
                    )}
                    {(selectedProjectId !== "All" || zipInputValue || appliedZip) && (
                        <div className="pt-2 mt-1 border-t border-gray-100">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedProjectId("All");
                                    setZipInputValue("");
                                    setAppliedZip("");
                                    setIsOpen(false);
                                }}
                                className="w-full text-center text-[11px] text-red-600 hover:text-red-700 font-medium py-1"
                            >
                                Clear Location
                            </button>
                        </div>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        );
    };

    // ─── Render ───────────────────────────────────────────────────────────────
    return (
        <div className="space-y-dynamic">
            {/* Reviews dialog */}
            {reviewTarget && (
                <ViewReviewsDialog
                    open={!!reviewTarget}
                    onOpenChange={open => !open && setReviewTarget(null)}
                    workerId={reviewTarget.user_id}
                    workerName={reviewTarget.display_name}
                />
            )}

            {/* DM Modal */}
            <Dialog open={!!dmTarget} onOpenChange={open => {
                if (!open) {
                    setDmTarget(null);
                    setDmError("");
                }
            }}>
                <DialogContent className="sm:max-w-[440px]">
                    <DialogHeader>
                        <DialogTitle>Send Inquiry</DialogTitle>
                        <DialogDescription>
                            Your message will be sent to the lending company admin for {dmTarget?.display_name || "SmartBench"}.
                        </DialogDescription>
                    </DialogHeader>

                    {dmError && (
                        <div className="bg-[#ff3b41] text-white p-[16px] rounded-[6px]">
                            <div className="font-semibold text-[15px] mb-[4px]">Error</div>
                            <div className="text-[14px]">{dmError}</div>
                        </div>
                    )}

                    <textarea
                        value={dmMessage}
                        onChange={e => {
                            setDmMessage(e.target.value);
                            if (dmError) setDmError("");
                        }}
                        placeholder="Hi, I'm interested in booking this worker for a 3-week project starting May 1st..."
                        className="w-full border border-card-border rounded-lg p-3 text-sm min-h-[120px] resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDmTarget(null)}>Cancel</Button>
                        <Button onClick={handleSendDm} disabled={sendingDm} >
                            {sendingDm ? <><Loader2 size={14} className="mr-2 animate-spin" />Sending...</> : "Send Message"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Booking Modal */}
            {employeeToBook && (
                <Dialog open={!!employeeToBook} onOpenChange={open => { if (!open) { setEmployeeToBook(null); setBookingMode("short"); } }}>
                    <DialogContent className="sm:max-w-[440px]">
                        <DialogHeader>
                            <DialogTitle>Add to Cart — {employeeToBook.display_name}</DialogTitle>
                            <DialogDescription>Select your booking type and dates.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-dynamic py-2">
                            {/* Booking type toggle */}
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    onClick={() => setBookingMode("short")}
                                    className={`py-2.5 px-3 rounded-lg border text-sm font-semibold transition-all ${bookingMode === "short"
                                            ? "bg-primary text-primary-foreground border-primary"
                                            : "bg-white text-text-tertiary border-card-border hover:border-table-border"
                                        }`}
                                >
                                    📅 Short-Term
                                    <p className="text-[10px] font-normal mt-0.5 opacity-75">Specific start &amp; end dates</p>
                                </button>
                                <button
                                    onClick={() => setBookingMode("long")}
                                    disabled={!employeeToBook.long_term_eligible}
                                    className={`py-2.5 px-3 rounded-lg border text-sm font-bold transition-all ${bookingMode === "long"
                                            ? "bg-green-700 text-white border-green-700"
                                            : employeeToBook.long_term_eligible
                                                ? "bg-white text-text-tertiary border-card-border hover:border-table-border"
                                                : "bg-gray-100 text-gray-950 border-gray-400 cursor-not-allowed"
                                        }`}
                                >
                                    🔄 Long-Term
                                    <p className={`text-[10px] font-bold mt-0.5 ${!employeeToBook.long_term_eligible ? "text-gray-800" : "opacity-75"}`}>
                                        {employeeToBook.long_term_eligible ? "Open-ended, recall-based" : "Not eligible"}
                                    </p>
                                </button>
                            </div>

                            <div className="space-y-2">
                                <Label>Start Date</Label>
                                <DatePicker value={bookingStartDate} onChange={(d) => d && setBookingStartDate(d)} />
                            </div>

                            {bookingMode === "short" && (
                                <div className="space-y-2">
                                    <Label>End Date</Label>
                                    <DatePicker value={bookingEndDate} onChange={(d) => d && setBookingEndDate(d)} />
                                </div>
                            )}

                            {bookingMode === "long" && (
                                <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-xs text-green-800">
                                    <strong>Long-Term Booking:</strong> No end date required. The lending company will provide recall notice when the assignment ends.
                                </div>
                            )}
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => { setEmployeeToBook(null); setBookingMode("short"); }}>Cancel</Button>
                            <Button onClick={confirmAddToCart} disabled={!!addingToCart} >
                                {addingToCart ? <><Loader2 size={14} className="mr-2 animate-spin" />Adding...</> : "Add to Cart"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}




            {/* Filter Drawer */}
            {isFilterOpen && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    <div className="flex-1 bg-black/20 transition-opacity" onClick={() => setIsFilterOpen(false)} />
                    <div className="w-full max-w-[380px] bg-white shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-200 border-l border-gray-200">
                        {/* Drawer Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 bg-white shrink-0">
                            <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                                <Filter size={17} className="text-gray-700" /> Filters
                            </h3>
                            <div className="flex items-center gap-4">
                                <button
                                    onClick={() => {
                                        setSearchTerm("");
                                        setSelectedProjectId("All");
                                        setSelectedTradeId("All");
                                        setSelectedRoleIds([]);
                                        setSelectedSpecialtyId("All");
                                        setSelectedCertId("All");
                                        setSelectedCertIds([]);
                                        setLongTermOnly(false);
                                        setShiftHours(8);
                                        setStartTimes(["Any"]);
                                        setFilterStartDate(undefined);
                                        setFilterEndDate(undefined);
                                        setZipInputValue("");
                                        setSelectedSectors([]);
                                        setSelectedProjectTypes([]);
                                        setRoleYearsExp({});
                                        setSpecialtyYearsExp({});
                                        setSectorYearsExp({});
                                        setProjectTypeYearsExp({});
                                        setHourlyRateRange([20, 80]);
                                        setSelectedEnglishProficiency("Any");
                                        setSelectedOtherLanguage("Any");
                                        setSelectedTrialPeriods([]);
                                        setOvertimeAllowed("all");
                                        setPrimaryRoleOnly(false);
                                        setFallbackMode("any");
                                        setSpecialtySearchText("");
                                        setCertSearchText("");
                                    }}
                                    className="text-xs font-semibold text-[#1e40af] hover:underline transition-colors"
                                >
                                    Clear All
                                </button>
                                <button
                                    onClick={() => setIsFilterOpen(false)}
                                    className="text-gray-400 hover:text-gray-700 transition-colors p-1 rounded-full hover:bg-gray-100"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Drawer Body */}
                        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-white">
                            {/* Zip Code Filter (Top) */}
                            <div>
                                {renderZipCodeDropdown("drawer")}
                            </div>

                            {/* Date Range Filter (Top) */}
                            <div className="flex items-center gap-2">
                                <div className="flex-1">
                                    <DatePicker
                                        placeholder="Start Date"
                                        dateFormat="MM/dd/yy"
                                        value={filterStartDate}
                                        onChange={setFilterStartDate}
                                        className="h-10 w-full px-3 rounded-xl border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-300"
                                    />
                                </div>
                                <div className="flex-1">
                                    <DatePicker
                                        placeholder="End Date"
                                        dateFormat="MM/dd/yy"
                                        value={filterEndDate}
                                        onChange={setFilterEndDate}
                                        className="h-10 w-full px-3 rounded-xl border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-300"
                                    />
                                </div>
                            </div>

                            {/* Accordion Sections in Exact Requested Order */}
                            <Accordion type="multiple" defaultValue={[]} className="w-full divide-y divide-gray-200 border-t border-b border-gray-200">
                                
                                {/* 1. Trade & Role */}
                                <AccordionItem value="trade-role" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Trade &amp; Role</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-2.5">
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Trade</label>
                                            <DropdownMenu
                                                open={isDrawerTradeOpen}
                                                onOpenChange={(open) => {
                                                    setIsDrawerTradeOpen(open);
                                                    if (!open) setTradeSearchText("");
                                                }}
                                            >
                                                <DropdownMenuTrigger asChild>
                                                    <button
                                                        type="button"
                                                        className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs flex items-center justify-between"
                                                    >
                                                        <span className="truncate">
                                                            {selectedTradeId === "All"
                                                                ? "All Trades"
                                                                : (allTrades.find((t: any) => t.id === selectedTradeId)?.name || "Trade")}
                                                        </span>
                                                        <ChevronDown size={14} className="text-gray-400 shrink-0" />
                                                    </button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="start" className="w-64 p-2 bg-white rounded-lg shadow-lg border border-gray-200">
                                                    <div className="relative mb-2">
                                                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                                        <Input
                                                            placeholder="Search All"
                                                            value={tradeSearchText}
                                                            onChange={(e) => setTradeSearchText(e.target.value)}
                                                            className="h-8 pl-8 pr-2 text-xs"
                                                        />
                                                    </div>
                                                    <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                                                        {searchedPopularTrades.length > 0 && (
                                                            <div>
                                                                <div className="text-[11px] font-bold text-[#1e3a8a] px-2 py-1">
                                                                    Popular
                                                                </div>
                                                                <div className="space-y-0.5">
                                                                    {searchedPopularTrades.map((t: any) => (
                                                                        <button
                                                                            key={t.id}
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setSelectedTradeId(t.id);
                                                                                setSelectedRoleIds([]);
                                                                                setSelectedSpecialtyId("All");
                                                                                setIsDrawerTradeOpen(false);
                                                                            }}
                                                                            className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate ${selectedTradeId === t.id ? "font-bold text-primary bg-blue-50" : "text-gray-700"}`}
                                                                        >
                                                                            {t.name}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                        <div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedTradeId("All");
                                                                    setSelectedRoleIds([]);
                                                                    setSelectedSpecialtyId("All");
                                                                    setIsDrawerTradeOpen(false);
                                                                }}
                                                                className={`w-full text-left px-2 py-1.5 rounded text-[11px] font-bold border-t border-gray-100 hover:bg-blue-50 truncate transition-colors ${selectedTradeId === "All" ? "text-primary bg-blue-50 font-extrabold" : "text-[#1e3a8a]"}`}
                                                            >
                                                                All Trades
                                                            </button>
                                                            <div className="space-y-0.5">
                                                                {searchedOtherTrades.map((t: any) => (
                                                                    <button
                                                                        key={t.id}
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setSelectedTradeId(t.id);
                                                                            setSelectedRoleIds([]);
                                                                            setSelectedSpecialtyId("All");
                                                                            setIsDrawerTradeOpen(false);
                                                                        }}
                                                                        className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate ${selectedTradeId === t.id ? "font-bold text-primary bg-blue-50" : "text-gray-700"}`}
                                                                    >
                                                                        {t.name}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>

                                        <div className="space-y-1">
                                            <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Role</label>
                                            <DropdownMenu onOpenChange={(open) => { if (!open) setRoleSearchText(""); }}>
                                                <DropdownMenuTrigger asChild>
                                                    <button
                                                        type="button"
                                                        className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs flex items-center justify-between"
                                                    >
                                                        <span className="truncate">
                                                            {selectedRoleIds.length === 0
                                                                ? "Role"
                                                                : selectedRoleIds.length === 1
                                                                    ? (allRoles.find((r: any) => r.id === selectedRoleIds[0])?.name || "1 Role")
                                                                    : `${selectedRoleIds.length} Roles Selected`}
                                                        </span>
                                                        <ChevronDown size={14} className="text-gray-400 shrink-0" />
                                                    </button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="start" className="w-80 p-2 bg-white rounded-lg shadow-lg border border-gray-200">
                                                    <div className="relative mb-2">
                                                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                                        <Input
                                                            placeholder="Search roles..."
                                                            value={roleSearchText}
                                                            onChange={(e) => setRoleSearchText(e.target.value)}
                                                            className="h-8 pl-8 pr-2 text-xs"
                                                        />
                                                    </div>
                                                    <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                                                        {searchedRoles.length === 0 ? (
                                                            <div className="p-2 text-xs text-gray-500 text-center">
                                                                {selectedTradeId === "All" && filteredRoles.length === 0 ? "Select a trade to see roles" : "No roles found"}
                                                            </div>
                                                        ) : (
                                                            searchedRoles.map((r: any) => {
                                                                const isSelected = selectedRoleIds.includes(r.id);
                                                                const yrs = roleYearsExp[r.id] || "Any";
                                                                return (
                                                                    <div key={r.id} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-gray-100 text-xs text-gray-700">
                                                                        <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                                                            <Checkbox
                                                                                checked={isSelected}
                                                                                onCheckedChange={(checked) => {
                                                                                    if (checked) {
                                                                                        setSelectedRoleIds([...selectedRoleIds, r.id]);
                                                                                    } else {
                                                                                        setSelectedRoleIds(selectedRoleIds.filter((id) => id !== r.id));
                                                                                    }
                                                                                    setSelectedSpecialtyId("All");
                                                                                }}
                                                                            />
                                                                            <span className="truncate">{r.name}</span>
                                                                        </label>
                                                                        {isSelected && (
                                                                            <div className="flex items-center gap-1 shrink-0">
                                                                                <span className="text-[10px] text-gray-500 font-medium">Yrs:</span>
                                                                                <Select
                                                                                    value={yrs}
                                                                                    onValueChange={(val) => setRoleYearsExp(prev => ({ ...prev, [r.id]: val }))}
                                                                                >
                                                                                    <SelectTrigger className="h-6 px-1.5 text-[10px] rounded-full border border-gray-200 bg-white min-w-[50px] gap-0.5 shadow-2xs">
                                                                                        <SelectValue />
                                                                                    </SelectTrigger>
                                                                                    <SelectContent align="end">
                                                                                        {["Any", "1 +", "2 +", "3 +", "5 +", "8 +", "10 +", "15 +", "20 +", "30 +"].map(opt => (
                                                                                            <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
                                                                                        ))}
                                                                                    </SelectContent>
                                                                                </Select>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })
                                                        )}
                                                    </div>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 2. Specialties / Skills */}
                                <AccordionItem value="specialties" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Specialties / Skills</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-3 px-1">
                                        {/* Search Input */}
                                        <div className="relative pt-0.5">
                                            <Input
                                                placeholder="Search All"
                                                value={specialtySearchText}
                                                onChange={e => setSpecialtySearchText(e.target.value)}
                                                className="h-8 pr-8 pl-3 text-xs bg-white rounded-lg border-gray-200 focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-offset-0"
                                            />
                                            <Search size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                        </div>

                                        {/* Specialties List */}
                                        {(() => {
                                            const filteredBySearch = filteredSpecialties.filter((s: any) =>
                                                !specialtySearchText.trim() || s.name.toLowerCase().includes(specialtySearchText.trim().toLowerCase())
                                            );
                                            const itemsToDisplay = (seeAllSpecialties || specialtySearchText.trim())
                                                ? filteredBySearch
                                                : filteredBySearch.slice(0, 6);

                                            if (filteredBySearch.length === 0) {
                                                return (
                                                    <p className="text-xs text-gray-500 py-1">
                                                        {selectedTradeId === "All" ? "Select a trade/role to see specialties" : "No specialties found"}
                                                    </p>
                                                );
                                            }

                                            return (
                                                <div className="space-y-2">
                                                    {itemsToDisplay.map((s: any) => {
                                                        const isChecked = selectedSpecialtyId === s.id;
                                                        const yrs = specialtyYearsExp[s.id] || "Any";
                                                        return (
                                                            <div key={s.id} className="flex items-center justify-between text-xs py-0.5">
                                                                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 pr-2">
                                                                    <Checkbox
                                                                        checked={isChecked}
                                                                        onCheckedChange={(checked) => {
                                                                            if (checked) {
                                                                                setSelectedSpecialtyId(s.id);
                                                                            } else {
                                                                                setSelectedSpecialtyId("All");
                                                                            }
                                                                        }}
                                                                    />
                                                                    <span className="truncate text-gray-700 text-xs font-normal">{s.name}</span>
                                                                </label>
                                                                {isChecked && (
                                                                    <div className="flex items-center gap-1 shrink-0 animate-in fade-in duration-150">
                                                                        <span className="text-[11px] text-gray-500 font-medium">Yrs:</span>
                                                                        <Select
                                                                            value={yrs}
                                                                            onValueChange={(val) => setSpecialtyYearsExp(prev => ({ ...prev, [s.id]: val }))}
                                                                        >
                                                                            <SelectTrigger className="h-6 px-1.5 text-[10px] rounded-full border border-gray-200 bg-white min-w-[50px] gap-0.5 shadow-2xs">
                                                                                <SelectValue />
                                                                            </SelectTrigger>
                                                                            <SelectContent align="end">
                                                                                {["Any", "1 +", "2 +", "3 +", "5 +", "8 +", "10 +", "15 +", "20 +", "30 +"].map(opt => (
                                                                                    <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
                                                                                ))}
                                                                            </SelectContent>
                                                                        </Select>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                    {!seeAllSpecialties && !specialtySearchText.trim() && filteredBySearch.length > 6 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSeeAllSpecialties(true)}
                                                            className="text-xs font-semibold text-[#1e40af] hover:underline flex items-center gap-1 pt-1"
                                                        >
                                                            + See All ({filteredBySearch.length})
                                                        </button>
                                                    )}
                                                    {seeAllSpecialties && !specialtySearchText.trim() && filteredBySearch.length > 6 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSeeAllSpecialties(false)}
                                                            className="text-xs font-semibold text-gray-500 hover:underline pt-1"
                                                        >
                                                            - Show Less
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 3. Credentials */}
                                <AccordionItem value="credentials" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Credentials</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-3 px-1">
                                        {/* Search Input */}
                                        <div className="relative pt-0.5">
                                            <Input
                                                placeholder="Search All"
                                                value={certSearchText}
                                                onChange={e => setCertSearchText(e.target.value)}
                                                className="h-8 pr-8 pl-3 text-xs bg-white rounded-lg border-gray-200 focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-offset-0"
                                            />
                                            <Search size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                        </div>

                                        {/* Credentials List (Prioritized by Selected Role/Trade if not seeing all) */}
                                        {(() => {
                                            // Relevant credentials commonly held by selected roles
                                            const linkedCertIdSet = new Set<string>();
                                            if (selectedRoleIds.length > 0) {
                                                roleCertifications
                                                    .filter(rc => selectedRoleIds.includes(rc.role_id))
                                                    .forEach(rc => linkedCertIdSet.add(rc.system_certification_id));
                                            }

                                            let certsPool = allCerts;
                                            // If roles are selected and "+ See All" is false, prioritize linked role certs (same as suggestion banner)
                                            if (!seeAllCerts && linkedCertIdSet.size > 0 && !certSearchText.trim()) {
                                                const commonlyHeld = allCerts.filter((c: any) => linkedCertIdSet.has(c.id));
                                                if (commonlyHeld.length > 0) {
                                                    certsPool = commonlyHeld;
                                                }
                                            } else if (!seeAllCerts && selectedTradeId !== "All" && !certSearchText.trim()) {
                                                const tradeCerts = allCerts.filter((c: any) => c.trade_id === selectedTradeId || !c.trade_id);
                                                if (tradeCerts.length > 0) {
                                                    certsPool = tradeCerts;
                                                }
                                            }

                                            const filteredBySearch = certsPool.filter((c: any) =>
                                                !certSearchText.trim() || c.name.toLowerCase().includes(certSearchText.trim().toLowerCase())
                                            );
                                            const itemsToDisplay = (seeAllCerts || certSearchText.trim())
                                                ? filteredBySearch
                                                : filteredBySearch.slice(0, 7);

                                            if (filteredBySearch.length === 0) {
                                                return <p className="text-xs text-gray-500 py-1">No credentials found</p>;
                                            }

                                            return (
                                                <div className="space-y-2">
                                                    {itemsToDisplay.map((c: any) => {
                                                        const isChecked = selectedCertIds.includes(c.id);
                                                        return (
                                                            <div key={c.id} className="flex items-center justify-between text-xs py-0.5">
                                                                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 pr-2">
                                                                    <Checkbox
                                                                        checked={isChecked}
                                                                        onCheckedChange={(checked) => {
                                                                            if (checked) {
                                                                                setSelectedCertIds([...selectedCertIds, c.id]);
                                                                            } else {
                                                                                setSelectedCertIds(selectedCertIds.filter(id => id !== c.id));
                                                                            }
                                                                        }}
                                                                    />
                                                                    <span className="truncate text-gray-700 text-xs font-normal">{c.name}</span>
                                                                </label>
                                                            </div>
                                                        );
                                                    })}

                                                    {!seeAllCerts && !certSearchText.trim() && allCerts.length > itemsToDisplay.length && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSeeAllCerts(true)}
                                                            className="text-xs font-semibold text-[#1e40af] hover:underline flex items-center gap-1 pt-1"
                                                        >
                                                            + See All ({allCerts.length})
                                                        </button>
                                                    )}
                                                    {seeAllCerts && !certSearchText.trim() && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSeeAllCerts(false)}
                                                            className="text-xs font-semibold text-gray-500 hover:underline pt-1"
                                                        >
                                                            - Show Less
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 4. Sector */}
                                <AccordionItem value="sector" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Sector</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-2">
                                        {[
                                            { value: "residential", label: "Residential" },
                                            { value: "commercial", label: "Commercial" },
                                            { value: "industrial", label: "Industrial" }
                                        ].map(sec => {
                                            const isChecked = selectedSectors.includes(sec.value);
                                            const yrs = sectorYearsExp[sec.value] || "Any";
                                            return (
                                                <div key={sec.value} className="flex items-center justify-between text-xs py-0.5">
                                                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 pr-2">
                                                        <Checkbox
                                                            checked={isChecked}
                                                            onCheckedChange={(checked) => {
                                                                setSelectedSectors(prev =>
                                                                    checked ? [...prev, sec.value] : prev.filter(v => v !== sec.value)
                                                                );
                                                            }}
                                                        />
                                                        <span className="truncate text-gray-700 text-xs font-normal">{sec.label}</span>
                                                    </label>
                                                    {isChecked && (
                                                        <div className="flex items-center gap-1 shrink-0 animate-in fade-in duration-150">
                                                            <span className="text-[11px] text-gray-500 font-medium">Yrs:</span>
                                                            <Select
                                                                value={yrs}
                                                                onValueChange={(val) => setSectorYearsExp(prev => ({ ...prev, [sec.value]: val }))}
                                                            >
                                                                <SelectTrigger className="h-6 px-2 text-[11px] rounded-full border border-gray-200 bg-white min-w-[58px] gap-1 shadow-2xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent align="end">
                                                                    {["Any", "1 +", "2 +", "3 +", "5 +", "8 +", "10 +", "15 +", "20 +", "30 +"].map(opt => (
                                                                        <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 5. Project Type */}
                                <AccordionItem value="project-type" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Project Type</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-2">
                                        {[
                                            { value: "new_construction", label: "New Construction" },
                                            { value: "renovation", label: "Renovation" },
                                            { value: "service_repair", label: "Service & Repair" }
                                        ].map(pt => {
                                            const isChecked = selectedProjectTypes.includes(pt.value);
                                            const yrs = projectTypeYearsExp[pt.value] || "Any";
                                            return (
                                                <div key={pt.value} className="flex items-center justify-between text-xs py-0.5">
                                                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 pr-2">
                                                        <Checkbox
                                                            checked={isChecked}
                                                            onCheckedChange={(checked) => {
                                                                setSelectedProjectTypes(prev =>
                                                                    checked ? [...prev, pt.value] : prev.filter(v => v !== pt.value)
                                                                );
                                                            }}
                                                        />
                                                        <span className="truncate text-gray-700 text-xs font-normal">{pt.label}</span>
                                                    </label>
                                                    {isChecked && (
                                                        <div className="flex items-center gap-1 shrink-0 animate-in fade-in duration-150">
                                                            <span className="text-[11px] text-gray-500 font-medium">Yrs:</span>
                                                            <Select
                                                                value={yrs}
                                                                onValueChange={(val) => setProjectTypeYearsExp(prev => ({ ...prev, [pt.value]: val }))}
                                                            >
                                                                <SelectTrigger className="h-6 px-2 text-[11px] rounded-full border border-gray-200 bg-white min-w-[58px] gap-1 shadow-2xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent align="end">
                                                                    {["Any", "1 +", "2 +", "3 +", "5 +", "8 +", "10 +", "15 +", "20 +", "30 +"].map(opt => (
                                                                        <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 6. Hourly Rate */}
                                <AccordionItem value="hourly-rate" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Hourly Rate</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-4 space-y-3">
                                        <div className="text-center font-bold text-sm text-[#1e40af]">
                                            ${hourlyRateRange[0]} - ${hourlyRateRange[1]}
                                        </div>
                                        <div className="px-2">
                                            <Slider
                                                value={[hourlyRateRange[0], hourlyRateRange[1]]}
                                                onValueChange={(val) => {
                                                    if (val && val.length >= 2) {
                                                        setHourlyRateRange([val[0], val[1]]);
                                                    }
                                                }}
                                                min={20}
                                                max={80}
                                                step={1}
                                                className="w-full"
                                            />
                                        </div>
                                        <div className="flex justify-between text-[11px] text-gray-400 font-medium px-1">
                                            <span>20</span>
                                            <span>30</span>
                                            <span>40</span>
                                            <span>50</span>
                                            <span>60</span>
                                            <span>70</span>
                                            <span>80</span>
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 7. Shift Details */}
                                <AccordionItem value="shift-details" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Shift Details</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-2.5">
                                        {/* Start Time Select */}
                                        <div>
                                            <Select
                                                value={startTimes[0] || "Any"}
                                                onValueChange={(val) => setStartTimes([val])}
                                            >
                                                <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs flex items-center justify-between">
                                                    <span className="truncate">
                                                        {startTimes.includes("Any") || startTimes.length === 0 ? "Start Time" : startTimes.join(", ")}
                                                    </span>
                                                    <Clock size={14} className="text-gray-400 shrink-0" />
                                                </SelectTrigger>
                                                <SelectContent className="max-h-60 overflow-y-auto">
                                                    <SelectItem value="Any">Any Start Time</SelectItem>
                                                    {Array.from({ length: 48 }, (_, i) => {
                                                        const totalMinutes = i * 30;
                                                        const h24 = Math.floor(totalMinutes / 60);
                                                        const m = totalMinutes % 60;
                                                        const ampm = h24 >= 12 ? "PM" : "AM";
                                                        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                                                        return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
                                                    }).map((t) => (
                                                        <SelectItem key={t} value={t} className="text-xs font-medium cursor-pointer">
                                                            {t}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        {/* Shift Length Select */}
                                        <div>
                                            <Select
                                                value={shiftHours.toString()}
                                                onValueChange={(val) => setShiftHours(parseInt(val))}
                                            >
                                                <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs flex items-center justify-between">
                                                    <span className="truncate">
                                                        {shiftHours === 8 ? "Shift Length" : `${shiftHours} Hours Min`}
                                                    </span>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="8">Shift Length (Any)</SelectItem>
                                                    <SelectItem value="2">2+ Hours</SelectItem>
                                                    <SelectItem value="4">4+ Hours</SelectItem>
                                                    <SelectItem value="6">6+ Hours</SelectItem>
                                                    <SelectItem value="8">8+ Hours</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 8. Languages */}
                                <AccordionItem value="languages" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Languages</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-2.5">
                                        <Select value={selectedEnglishProficiency} onValueChange={setSelectedEnglishProficiency}>
                                            <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs">
                                                <SelectValue placeholder="English Proficiency" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Any">English Proficiency (Any)</SelectItem>
                                                <SelectItem value="Fluent">Fluent / Native</SelectItem>
                                                <SelectItem value="Professional">Professional Working</SelectItem>
                                                <SelectItem value="Basic">Basic Conversational</SelectItem>
                                            </SelectContent>
                                        </Select>

                                        <Select value={selectedOtherLanguage} onValueChange={setSelectedOtherLanguage}>
                                            <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs">
                                                <SelectValue placeholder="Select Other Language" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Any">Select Other Language</SelectItem>
                                                <SelectItem value="Spanish">Spanish</SelectItem>
                                                <SelectItem value="Polish">Polish</SelectItem>
                                                <SelectItem value="Ukrainian">Ukrainian</SelectItem>
                                                <SelectItem value="Russian">Russian</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 9. Trial Period */}
                                <AccordionItem value="trial-period" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Trial Period</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3 space-y-2">
                                        {[
                                            { id: "none", label: "No Trial Period" },
                                            { id: "30m", label: "30 Minutes" },
                                            { id: "1h", label: "1 Hour" },
                                            { id: "1.5h", label: "1.5 Hours" },
                                            { id: "2h", label: "2 Hours" },
                                            { id: "3h", label: "3 Hours" },
                                            { id: "4h", label: "4 Hours" }
                                        ].map(item => (
                                            <label key={item.id} className="flex items-center gap-2 cursor-pointer text-xs text-gray-700 py-0.5">
                                                <Checkbox
                                                    checked={selectedTrialPeriods.includes(item.id)}
                                                    onCheckedChange={(checked) => {
                                                        setSelectedTrialPeriods(prev =>
                                                            checked ? [...prev, item.id] : prev.filter(v => v !== item.id)
                                                        );
                                                    }}
                                                />
                                                <span className="truncate">{item.label}</span>
                                            </label>
                                        ))}
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 10. Overtime */}
                                <AccordionItem value="overtime" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Overtime</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3">
                                        <Select value={overtimeAllowed} onValueChange={setOvertimeAllowed}>
                                            <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs">
                                                <SelectValue placeholder="Show All Workers" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">Show All Workers</SelectItem>
                                                <SelectItem value="willing">Only Workers Willing To Consider Overtime</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 11. Primary Role Only */}
                                <AccordionItem value="primary-role-only" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Primary Role Only</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3">
                                        <Select
                                            value={primaryRoleOnly ? "yes" : "no"}
                                            onValueChange={(val) => setPrimaryRoleOnly(val === "yes")}
                                        >
                                            <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs">
                                                <SelectValue placeholder="Primary Role Only" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="no">No</SelectItem>
                                                <SelectItem value="yes">Yes</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 12. Long-Term Only */}
                                <AccordionItem value="long-term-only" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Long-Term Only</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3">
                                        <Select
                                            value={longTermOnly ? "long_term" : "all"}
                                            onValueChange={(val) => setLongTermOnly(val === "long_term")}
                                        >
                                            <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs">
                                                <SelectValue placeholder="Only Show Long-Term Bookings" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">Show All Bookings</SelectItem>
                                                <SelectItem value="long_term">Only Show Long-Term Bookings</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </AccordionContent>
                                </AccordionItem>

                                {/* 12. Fallback Mode */}
                                <AccordionItem value="fallback-mode" className="border-b border-gray-200 py-1">
                                    <AccordionTrigger className="hover:no-underline py-2.5 text-[15px] font-bold text-[#1e293b]">
                                        <span>Fallback Mode</span>
                                    </AccordionTrigger>
                                    <AccordionContent className="pt-1 pb-3">
                                        <Select value={fallbackMode} onValueChange={setFallbackMode}>
                                            <SelectTrigger className="h-9 w-full px-3 rounded-lg border border-gray-200 bg-white text-xs font-normal text-gray-700 shadow-xs">
                                                <SelectValue placeholder="Allow Fallback Mode" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="any">Allow Fallback Mode (Any)</SelectItem>
                                                <SelectItem value="enabled">Enabled Only</SelectItem>
                                                <SelectItem value="disabled">Disabled</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </AccordionContent>
                                </AccordionItem>

                            </Accordion>
                        </div>

                        {/* Drawer Footer */}
                        <div className="p-4 border-t border-gray-200 bg-white shrink-0">
                            <Button
                                className="w-full bg-[#cbd5e1] hover:bg-[#94a3b8] text-gray-700 font-semibold h-10 rounded-xl transition-colors"
                                onClick={() => setIsFilterOpen(false)}
                            >
                                Close Filters
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Prominent, Friendly Readiness Checklist Banner ── */}
            {buyerComplianceData && !buyerComplianceData.isCompliant && (
                <div className="bg-gradient-to-r from-blue-50 via-indigo-50/50 to-blue-50/80 border border-blue-200/90 rounded-2xl p-5 shadow-xs">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 bg-[#1e3a8a] text-white rounded-lg">
                                    <ShieldCheck className="h-4 w-4" />
                                </div>
                                <h3 className="text-base font-extrabold text-[#1e293b] tracking-tight">
                                    Company Booking Readiness Checklist
                                </h3>
                                <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold px-2 py-0.5 rounded-full">
                                    Action Needed
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                                Complete your company profile settings to unlock instant hiring and payment authorization.
                            </p>
                            
                            {/* Readiness Pills */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                                    buyerComplianceData.missingTypes.includes("General Liability")
                                        ? "bg-red-50 text-red-800 border-red-200"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                }`}>
                                    {buyerComplianceData.missingTypes.includes("General Liability") ? "⚠️ Missing General Liability" : "✓ General Liability Active"}
                                </span>
                                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                                    buyerComplianceData.missingTypes.includes("Workers' Compensation")
                                        ? "bg-red-50 text-red-800 border-red-200"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                }`}>
                                    {buyerComplianceData.missingTypes.includes("Workers' Compensation") ? "⚠️ Missing Workers' Comp" : "✓ Workers' Comp Active"}
                                </span>
                                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                                    buyerComplianceData.missingTypes.includes("Automobile Liability")
                                        ? "bg-red-50 text-red-800 border-red-200"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                }`}>
                                    {buyerComplianceData.missingTypes.includes("Automobile Liability") ? "⚠️ Missing Auto Liability" : "✓ Auto Liability Active"}
                                </span>
                            </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                            <Link
                                href="/app/settings?tab=insurance"
                                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1e3a8a] hover:bg-[#172554] text-white text-xs font-bold transition-all shadow-sm"
                            >
                                <span>Complete Insurance Setup</span>
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Tabs ── */}
            <div className="flex border-b border-card-border gap-dynamic">
                {[
                    { id: "search", label: "Find Professionals", icon: <Search size={14} /> },
                    { id: "saved_workers", label: "Saved Professionals", icon: <Heart size={14} /> },
                    { id: "saved", label: "Saved Searches", icon: <Bookmark size={14} /> },
                ].map(tab => (
                    <button key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`pb-3 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${activeTab === tab.id ? "border-primary text-primary" : "border-transparent text-text-secondary hover:text-text-secondary"}`}
                    >
                        {tab.icon}{tab.label}
                    </button>
                ))}
            </div>

            {activeTab === "search" || activeTab === "saved_workers" ? (
                <div className="mt-4">
                    {/* ── Results Area ── */}
                    <div className="flex-1 min-w-0">
                        {/* ── Results Header & Quick Filters (Screenshot Layout) ── */}
                        <div className="space-y-3.5 mb-2">
                            {/* Row 1: Title & Result Count (Left) | Sort, View Toggle, Save Search (Right) */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    {isLoading ? (
                                        <h2 className="text-[20px] font-bold text-[#1e293b] tracking-tight leading-none">
                                            Loading...
                                        </h2>
                                    ) : (
                                        <h2 className="flex items-baseline text-[20px] font-bold text-[#1e293b] tracking-tight leading-none">
                                            <span>{activeTab === "saved_workers" ? "Saved Professionals" : "Available Talent"}</span>
                                            {(hasLocation || activeTab === "saved_workers") && (
                                                <span className="text-[15px] font-normal text-gray-500 ml-1.5 tracking-normal">
                                                    ({displayedWorkers.length} {displayedWorkers.length === 1 ? "results" : "results"})
                                                </span>
                                            )}
                                        </h2>
                                    )}
                                </div>

                                <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                                    {/* Sort Dropdown */}
                                    <Select value={sortBy} onValueChange={setSortBy}>
                                        <SelectTrigger className="h-9 px-3 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 shadow-xs hover:border-gray-400 focus:ring-1 focus:ring-primary w-[185px]">
                                            <div className="flex items-center gap-1.5 truncate">
                                                <span className="text-gray-500 shrink-0">Sort:</span>
                                                <SelectValue />
                                            </div>
                                        </SelectTrigger>
                                        <SelectContent align="end" className="min-w-[185px]">
                                            <SelectItem value="best_match">Best Match</SelectItem>
                                            <SelectItem value="top_rated">Top Rated</SelectItem>
                                            <SelectItem value="lowest_price">Lowest Price</SelectItem>
                                            <SelectItem value="experience">Most Experience</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    {/* View Toggle (Grid / List) */}
                                    <div className="flex items-center bg-white border border-gray-300 rounded-lg p-0.5 shadow-xs">
                                        <button
                                            type="button"
                                            onClick={() => { setView("card"); localStorage.setItem("marketplace_view_preference", "card"); }}
                                            className={`p-1.5 rounded-md transition-colors ${view === "card" ? "bg-gray-100 text-gray-900 font-semibold" : "text-gray-400 hover:text-gray-700"}`}
                                            title="Grid View"
                                        >
                                            <LayoutGrid size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setView("table"); localStorage.setItem("marketplace_view_preference", "table"); }}
                                            className={`p-1.5 rounded-md transition-colors ${view === "table" ? "bg-gray-100 text-gray-900 font-semibold" : "text-gray-400 hover:text-gray-700"}`}
                                            title="List View"
                                        >
                                            <List size={15} />
                                        </button>
                                    </div>

                                    {/* Save Search Button */}
                                    <Dialog open={isSaveModalOpen} onOpenChange={setIsSaveModalOpen}>
                                        <DialogTrigger asChild>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-9 px-3.5 border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 shadow-xs flex items-center gap-1.5"
                                            >
                                                <Save size={14} className="text-gray-500" />
                                                Save Search
                                            </Button>
                                        </DialogTrigger>
                                        <DialogContent className="sm:max-w-[425px]">
                                            <DialogHeader>
                                                <DialogTitle>Save Search Criteria</DialogTitle>
                                                <DialogDescription>Save these filters and get alerts when new matching workers are listed.</DialogDescription>
                                            </DialogHeader>
                                            <div className="grid gap-4 py-4">
                                                <div className="space-y-2">
                                                    <Label>Search Name *</Label>
                                                    <Input placeholder="e.g. Senior Plumbers – Minneapolis" value={newSearchName} onChange={e => setNewSearchName(e.target.value)} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label className="font-semibold">Alert Preferences</Label>
                                                    <RadioGroup value={alertPref} onValueChange={setAlertPref} className="gap-0">
                                                        <div className="flex items-center gap-2 py-2">
                                                            <RadioGroupItem value="instant" id="a-instant" />
                                                            <Label htmlFor="a-instant" className="font-normal cursor-pointer">Instant Alerts</Label>
                                                        </div>
                                                        <div className="flex items-center gap-2 py-2">
                                                            <RadioGroupItem value="daily" id="a-daily" />
                                                            <Label htmlFor="a-daily" className="font-normal cursor-pointer">Daily Digest (5:00 AM)</Label>
                                                        </div>
                                                    </RadioGroup>
                                                </div>
                                            </div>
                                            <DialogFooter>
                                                <Button variant="outline" onClick={() => setIsSaveModalOpen(false)}>Cancel</Button>
                                                <Button onClick={handleSaveSearch} disabled={isSaving}>
                                                    {isSaving ? <><Loader2 size={14} className="mr-2 animate-spin" />Saving...</> : "Save Search"}
                                                </Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            </div>

                            {/* Row 2: Filter Pills (Custom proportional widths: compact Zip & Dates, larger Trade, longest Role) */}
                            <div className="flex items-center gap-2.5 w-full">
                                {/* Zip Code Dropdown Pill - Limited width (First on the left) */}
                                <div className="w-[125px] shrink-0">
                                    {renderZipCodeDropdown("pill")}
                                </div>

                                {/* Start Date Pill - Compact */}
                                <div className="w-[115px] shrink-0">
                                    <DatePicker
                                        placeholder="Start Date"
                                        dateFormat="MM/dd/yy"
                                        value={filterStartDate}
                                        onChange={setFilterStartDate}
                                        className="h-9 w-full px-2.5 rounded-lg border border-gray-300 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-400"
                                    />
                                </div>

                                {/* End Date Pill - Compact */}
                                <div className="w-[115px] shrink-0">
                                    <DatePicker
                                        placeholder="End Date"
                                        dateFormat="MM/dd/yy"
                                        value={filterEndDate}
                                        onChange={setFilterEndDate}
                                        className="h-9 w-full px-2.5 rounded-lg border border-gray-300 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-400"
                                    />
                                </div>

                                {/* Trade Dropdown Pill - Searchable, Scrollable, with Popular Trades */}
                                <div className="flex-[1.2] min-w-[140px]">
                                    <DropdownMenu
                                        open={isTradeDropdownOpen}
                                        onOpenChange={(open) => {
                                            setIsTradeDropdownOpen(open);
                                            if (!open) setTradeSearchText("");
                                        }}
                                    >
                                        <DropdownMenuTrigger asChild>
                                            <button
                                                type="button"
                                                className="h-9 w-full px-3 rounded-lg border border-gray-300 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-400 flex items-center justify-between gap-2"
                                            >
                                                <span className="truncate">
                                                    {selectedTradeId === "All"
                                                        ? "Trade"
                                                        : (allTrades.find((t: any) => t.id === selectedTradeId)?.name || "Trade")}
                                                </span>
                                                <ChevronDown size={14} className="text-gray-400 shrink-0" />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="start" className="w-64 p-2 bg-white rounded-lg shadow-lg border border-gray-200">
                                            {/* Search All input */}
                                            <div className="relative mb-2">
                                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                                <Input
                                                    placeholder="Search All"
                                                    value={tradeSearchText}
                                                    onChange={(e) => setTradeSearchText(e.target.value)}
                                                    className="h-8 pl-8 pr-2 text-xs"
                                                />
                                            </div>

                                            {/* Scrollable list */}
                                            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                                                {/* Popular Trades */}
                                                {searchedPopularTrades.length > 0 && (
                                                    <div>
                                                        <div className="text-[11px] font-bold text-[#1e3a8a] px-2 py-1">
                                                            Popular
                                                        </div>
                                                        <div className="space-y-0.5">
                                                            {searchedPopularTrades.map((t: any) => (
                                                                <button
                                                                    key={t.id}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setSelectedTradeId(t.id);
                                                                        setSelectedRoleIds([]);
                                                                        setSelectedSpecialtyId("All");
                                                                        setIsTradeDropdownOpen(false);
                                                                    }}
                                                                    className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate ${selectedTradeId === t.id ? "font-bold text-primary bg-blue-50" : "text-gray-700"}`}
                                                                >
                                                                    {t.name}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* All Trades */}
                                                <div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedTradeId("All");
                                                            setSelectedRoleIds([]);
                                                            setSelectedSpecialtyId("All");
                                                            setIsTradeDropdownOpen(false);
                                                        }}
                                                        className={`w-full text-left px-2 py-1.5 rounded text-[11px] font-bold border-t border-gray-100 hover:bg-blue-50 truncate transition-colors ${selectedTradeId === "All" ? "text-primary bg-blue-50 font-extrabold" : "text-[#1e3a8a]"}`}
                                                    >
                                                        All Trades
                                                    </button>
                                                    <div className="space-y-0.5">
                                                        {searchedOtherTrades.map((t: any) => (
                                                            <button
                                                                key={t.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedTradeId(t.id);
                                                                    setSelectedRoleIds([]);
                                                                    setSelectedSpecialtyId("All");
                                                                    setIsTradeDropdownOpen(false);
                                                                }}
                                                                className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate ${selectedTradeId === t.id ? "font-bold text-primary bg-blue-50" : "text-gray-700"}`}
                                                            >
                                                                {t.name}
                                                            </button>
                                                        ))}
                                                        {searchedPopularTrades.length === 0 && searchedOtherTrades.length === 0 && (
                                                            <div className="p-2 text-xs text-gray-500 text-center">
                                                                No trades match &ldquo;{tradeSearchText}&rdquo;
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>

                                {/* Role Dropdown Pill - Longest width, Searchable, Wider, with Experience (Yrs) */}
                                <div className="flex-[1.8] min-w-[180px]">
                                    <DropdownMenu onOpenChange={(open) => { if (!open) setRoleSearchText(""); }}>
                                        <DropdownMenuTrigger asChild>
                                            <button
                                                type="button"
                                                className="h-9 w-full px-3 rounded-lg border border-gray-300 bg-white text-xs font-normal text-gray-700 shadow-xs hover:border-gray-400 flex items-center justify-between gap-2"
                                            >
                                                <span className="truncate">
                                                    {selectedRoleIds.length === 0
                                                        ? "Role"
                                                        : selectedRoleIds.length === 1
                                                            ? (allRoles.find((r: any) => r.id === selectedRoleIds[0])?.name || "1 Role")
                                                            : `${selectedRoleIds.length} Roles`}
                                                </span>
                                                <ChevronDown size={14} className="text-gray-400 shrink-0" />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="start" className="w-80 p-2 bg-white rounded-lg shadow-lg border border-gray-200">
                                            {/* Search Roles Input */}
                                            <div className="relative mb-2">
                                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                                <Input
                                                    placeholder="Search roles..."
                                                    value={roleSearchText}
                                                    onChange={(e) => setRoleSearchText(e.target.value)}
                                                    className="h-8 pl-8 pr-2 text-xs"
                                                />
                                            </div>

                                            <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                                                {searchedRoles.length === 0 ? (
                                                    <div className="p-2 text-xs text-gray-500 text-center">
                                                        {selectedTradeId === "All" && filteredRoles.length === 0
                                                            ? "Select a trade to see roles"
                                                            : "No roles found"}
                                                    </div>
                                                ) : (
                                                    searchedRoles.map((r: any) => {
                                                        const isSelected = selectedRoleIds.includes(r.id);
                                                        const yrs = roleYearsExp[r.id] || "Any";
                                                        return (
                                                            <div
                                                                key={r.id}
                                                                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-gray-100 text-xs text-gray-700"
                                                            >
                                                                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                                                    <Checkbox
                                                                        checked={isSelected}
                                                                        onCheckedChange={(checked) => {
                                                                            if (checked) {
                                                                                setSelectedRoleIds([...selectedRoleIds, r.id]);
                                                                            } else {
                                                                                setSelectedRoleIds(selectedRoleIds.filter((id) => id !== r.id));
                                                                            }
                                                                            setSelectedSpecialtyId("All");
                                                                        }}
                                                                    />
                                                                    <span className="truncate">{r.name}</span>
                                                                </label>
                                                                {isSelected && (
                                                                    <div className="flex items-center gap-1 shrink-0">
                                                                        <span className="text-[10px] text-gray-500 font-medium">Yrs:</span>
                                                                        <Select
                                                                            value={yrs}
                                                                            onValueChange={(val) => setRoleYearsExp(prev => ({ ...prev, [r.id]: val }))}
                                                                        >
                                                                            <SelectTrigger className="h-6 px-1.5 text-[10px] rounded-full border border-gray-200 bg-white min-w-[50px] gap-0.5 shadow-2xs">
                                                                                <SelectValue />
                                                                            </SelectTrigger>
                                                                            <SelectContent align="end">
                                                                                {["Any", "1 +", "2 +", "3 +", "5 +", "8 +", "10 +", "15 +", "20 +", "30 +"].map(opt => (
                                                                                    <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
                                                                                ))}
                                                                            </SelectContent>
                                                                        </Select>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })
                                                )}
                                                {selectedRoleIds.length > 0 && (
                                                    <div className="pt-2 mt-1 border-t border-gray-100">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedRoleIds([])}
                                                            className="w-full text-center text-[11px] text-red-600 hover:text-red-700 font-medium py-1"
                                                        >
                                                            Clear Selected Roles
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>

                                {/* All Filters Button */}
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsFilterOpen(true)}
                                    className="h-9 px-4 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 shadow-xs hover:border-gray-400 hover:bg-gray-50 flex items-center justify-center gap-1.5 shrink-0"
                                >
                                    <Filter size={14} className="text-gray-500" />
                                    <span>All Filters</span>
                                    {hasFilterChanges && (
                                        <span className="h-2 w-2 rounded-full bg-primary ml-0.5" />
                                    )}
                                </Button>
                            </div>
                        </div>

                        {/* ── Loading ── */}
                        {isLoading && (
                            <div className="flex items-center justify-center py-16">
                                <Loader2 className="h-7 w-7 animate-spin text-text-tertiary mr-3" />
                                <span className="text-text-secondary">Finding available talent...</span>
                            </div>
                        )}

                        {/* ── Empty State: Company Compliance Blocker or No Zip Code Provided ── */}
                        {!isLoading && !activeZip && activeTab !== "saved_workers" && (
                            <div className="w-full flex items-center justify-center py-16 px-4">
                                <Card className="w-full max-w-lg shadow-sm border-card-border">
                                    <CardContent className="pt-dynamic py-10 px-6 sm:px-8">
                                        {buyerComplianceData && !buyerComplianceData.isCompliant ? (
                                            <div className="flex flex-col items-center justify-center text-center">
                                                <div className="h-16 w-16 rounded-full bg-amber-100 flex items-center justify-center mb-4 text-amber-800">
                                                    <Shield size={32} />
                                                </div>
                                                <h2 className="text-xl font-bold text-gray-900 mb-2">
                                                    Company Insurance Required to Book
                                                </h2>
                                                <p className="text-sm text-gray-600 mb-6 max-w-sm">
                                                    Your company must have active <strong>{buyerComplianceData.missingTypes.join(" & ")}</strong> insurance coverage before booking workers on the marketplace.
                                                </p>
                                                <div className="flex flex-col sm:flex-row items-center gap-3 w-full justify-center">
                                                    <Link
                                                        href="/app/settings?tab=insurance"
                                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1e3a8a] hover:bg-[#172554] text-white text-sm font-bold transition-colors shadow-sm"
                                                    >
                                                        <span>Update Insurance Settings</span>
                                                        <ArrowRight size={15} />
                                                    </Link>
                                                </div>
                                                <div className="mt-6 pt-6 border-t border-gray-100 w-full flex flex-col items-center">
                                                    <span className="text-xs text-gray-400 mb-2 font-medium">Or enter a Zip Code to browse talent while updating:</span>
                                                    {renderZipCodeDropdown("card")}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center text-center">
                                                <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                                                    <MapPin size={32} className="text-text-tertiary" />
                                                </div>
                                                <h2 className="text-xl font-bold text-gray-900 mb-6">Enter a Zip Code to get started.</h2>
                                                {renderZipCodeDropdown("card")}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        )}

                        {/* ── Empty State: Filtered to 0 or No Saved Workers ── */}
                        {!isLoading && (activeZip || activeTab === "saved_workers") && displayedWorkers.length === 0 && (
                            <div className="text-center py-16 bg-gray-50 rounded-xl border border-dashed border-card-border">
                                {activeTab === "saved_workers" ? (
                                    <>
                                        <Users className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                                        <p className="text-text-tertiary font-medium mb-1">
                                            No saved professionals found
                                        </p>
                                        <p className="text-text-tertiary text-sm">
                                            Try adjusting your filters or saving a professional first.
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <MapPin className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                                        <p className="text-text-tertiary font-medium mb-1">
                                            No workers found in this area
                                        </p>
                                        <p className="text-text-tertiary text-sm">
                                            Try adjusting your filters or searching a different Zip Code.
                                        </p>
                                    </>
                                )}
                            </div>
                        )}

                        {/* ── Card View ── */}
                        {!isLoading && displayedWorkers.length > 0 && (view === "card" || typeof window !== 'undefined' && window.innerWidth < 1024) && (
                            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 relative mt-4">
                                {displayedWorkers.map((worker) => (
                                    <MarketplaceWorkerCard
                                        key={worker.user_id}
                                        worker={worker as any}
                                        isFav={favorites.has(worker.user_id)}
                                        isInCart={isInCart(worker.user_id)}
                                        searchQuery={searchTerm}
                                        selectedSectors={selectedSectors}
                                        selectedProjectTypes={selectedProjectTypes}
                                        selectedSpecialties={
                                            selectedSpecialtyId !== "All"
                                                ? [selectedSpecialtyId, allSpecialties.find((s: any) => s.id === selectedSpecialtyId)?.name].filter(Boolean) as string[]
                                                : []
                                        }
                                        selectedCertifications={
                                            selectedCertIds.length > 0
                                                ? [...selectedCertIds, ...allCerts.filter((c: any) => selectedCertIds.includes(c.id)).map((c: any) => c.name)]
                                                : selectedCertId !== "All"
                                                ? [selectedCertId, allCerts.find((c: any) => c.id === selectedCertId)?.name].filter(Boolean) as string[]
                                                : []
                                        }
                                        selectedRoleIds={selectedRoleIds}
                                        selectedRoles={allRoles.filter((r: any) => selectedRoleIds.includes(r.id)).map((r: any) => r.name)}
                                        onFavorite={(e) => toggleFavorite(worker.user_id, e)}
                                        onDm={(e) => { e.stopPropagation(); setDmTarget(worker as any); }}
                                        onViewProfile={(e) => { e.stopPropagation(); setSelectedWorker(worker as any); }}
                                    />
                                ))}
                            </div>
                        )}

                        {/* ── Table View ── */}
                        {!isLoading && displayedWorkers.length > 0 && view === "table" && (() => {
                            const tableTotalPages = Math.max(1, Math.ceil(displayedWorkers.length / TABLE_PAGE_SIZE));
                            const safeTablePage = Math.min(tableCurrentPage, tableTotalPages);
                            const paginatedTableWorkers = displayedWorkers.slice((safeTablePage - 1) * TABLE_PAGE_SIZE, safeTablePage * TABLE_PAGE_SIZE);
                            return (
                            <Card noPadding={true} className="border-card-border shadow-sm overflow-hidden mt-dynamic">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-table-header border-b border-card-border text-xs text-text-secondary font-semibold">
                                            <tr>
                                                <th className="p-5">Professional</th>
                                                <th className="p-5">Primary Role</th>
                                                <th className="p-5">Secondary Roles</th>
                                                <th className="p-5 text-center">Rate</th>
                                                <th className="p-5 text-center">Total Shifts</th>
                                                <th className="p-5 text-center">On Time %</th>
                                                <th className="p-5 text-center w-12">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-table-border bg-white">
                                            {paginatedTableWorkers.map(worker => (
                                                <tr key={worker.user_id}
                                                    className="hover:bg-blue-50/30 cursor-pointer transition-colors"
                                                    onClick={() => router.push(`/app/marketplace/worker/${worker.user_id}`)}>
                                                    <td className="p-5">
                                                        <div className="flex items-center gap-3">
                                                            <Avatar photoUrl={worker.photo_url} name={formatPrivacyName(worker.display_name)} size="sm" />
                                                            <div>
                                                                <p className="font-bold text-gray-900">{formatPrivacyName(worker.display_name)}</p>
                                                                {worker.distance !== null && worker.distance !== undefined && (
                                                                    <span className="text-xs text-slate-500 font-normal block">{worker.distance} mi away</span>
                                                                )}
                                                                {worker.long_term_eligible && (
                                                                    <span className="text-xs text-green-700 font-semibold">Long-Term Eligible</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-5">
                                                        {worker.primary_role ? (
                                                            <div>
                                                                <p className="font-semibold text-gray-900">{worker.primary_role.role_name}</p>
                                                                <p className="text-xs text-text-secondary">{worker.primary_role.trade_name}</p>
                                                            </div>
                                                        ) : worker.trade ? (
                                                            <div>
                                                                <p className="font-semibold text-gray-900">{worker.trade}</p>
                                                            </div>
                                                        ) : <span className="text-text-tertiary">—</span>}
                                                    </td>
                                                    <td className="p-5">
                                                        <SecondaryRolesList roles={worker.secondary_roles} />
                                                    </td>
                                                    <td className="p-5 text-center">
                                                        <p className="font-bold text-gray-900">{formatRate(worker.hourly_rate)}</p>
                                                    </td>
                                                    <td className="p-5 text-center">
                                                        <div className="flex flex-col items-center gap-0.5">
                                                            <span className="font-semibold text-gray-800 text-sm">{worker.shifts_worked}</span>
                                                            {worker.reliability_score < 100 && (
                                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                                                    worker.reliability_score >= 90 ? "bg-green-50 text-green-700" :
                                                                    worker.reliability_score >= 75 ? "bg-yellow-50 text-yellow-700" :
                                                                    "bg-red-50 text-red-700"
                                                                }`}>{worker.reliability_score.toFixed(0)}% reliable</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="p-5 text-center">
                                                        <div className="flex items-center justify-center gap-2">
                                                            <OnTimeBadge pct={worker.on_time_pct} />
                                                            <Button variant="outline" size="icon" className={`border-primary/20 h-8 w-8 flex-shrink-0 ${isInCart(worker.user_id) ? "text-green-600 bg-green-50" : "text-primary hover:/5"}`} onClick={e => { e.stopPropagation(); handleAddToCartClick(worker); }}
                                                                disabled={isInCart(worker.user_id)}
                                                                title={isInCart(worker.user_id) ? "In Cart" : "Add to Cart"}>
                                                                {isInCart(worker.user_id) ? <CheckCircle2 size={16} /> : <ShoppingCart size={16} />}
                                                            </Button>
                                                        </div>
                                                    </td>
                                                    <td className="p-5 text-center" onClick={(e) => e.stopPropagation()}>
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <button
                                                                    type="button"
                                                                    className="p-1 text-slate-600 hover:text-slate-900 transition-colors focus:outline-none cursor-pointer"
                                                                    aria-label="Worker options"
                                                                >
                                                                    <MoreVertical size={20} />
                                                                </button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem
                                                                    onSelect={(e) => {
                                                                        e.preventDefault();
                                                                        toggleFavorite(worker.user_id, e as any);
                                                                    }}
                                                                    className="cursor-pointer"
                                                                >
                                                                    <Heart className={`mr-2 h-4 w-4 ${favorites.has(worker.user_id) ? "fill-red-500 text-red-500" : ""}`} />
                                                                    {favorites.has(worker.user_id) ? "Unsave Worker" : "Save Worker"}
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onSelect={(e) => {
                                                                        e.preventDefault();
                                                                        setDmTarget(worker as any);
                                                                    }}
                                                                    className="cursor-pointer"
                                                                >
                                                                    <MessageSquare className="mr-2 h-4 w-4" /> Message Lender
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {/* Pagination footer */}
                                {tableTotalPages > 1 && (
                                    <div className="border-t border-table-border p-5">
                                        <TablePagination
                                            currentPage={safeTablePage}
                                            totalPages={tableTotalPages}
                                            totalItems={displayedWorkers.length}
                                            itemsPerPage={TABLE_PAGE_SIZE}
                                            itemLabel="results"
                                            onPageChange={setTableCurrentPage}
                                        />
                                    </div>
                                )}
                            </Card>
                            );
                        })()}
                    </div>
                </div>
            ) : (
                /* ── Saved Searches Tab ── */
                <div className="space-y-3">
                    {savedSearches.length === 0 ? (
                        <div className="text-center py-16 bg-gray-50 rounded-xl border border-dashed">
                            <Bookmark className="mx-auto h-10 w-10 text-gray-300 mb-3" />
                            <p className="text-text-secondary">No saved searches yet.</p>
                            <p className="text-sm text-text-tertiary mt-1">Save a search to get alerts for new matching workers.</p>
                        </div>
                    ) : savedSearches.map(s => {
                        const c = s.search_criteria;
                        const tags = [];
                        
                        // Trade
                        if (c.trade_ids && c.trade_ids.length > 0) {
                            const t = allTrades.find((x: any) => x.id === c.trade_ids[0]);
                            if (t) tags.push(t.name);
                        } else if (c.trade_id) {
                            const t = allTrades.find((x: any) => x.id === c.trade_id);
                            if (t) tags.push(t.name);
                        }

                        // Roles
                        if (c.role_ids && c.role_ids.length > 0) {
                            const roles = allRoles.filter((x: any) => c.role_ids.includes(x.id));
                            if (roles.length > 0) tags.push(...roles.map((r: any) => r.name));
                        } else if (c.role_id) {
                            const r = allRoles.find((x: any) => x.id === c.role_id);
                            if (r) tags.push(r.name);
                        }

                        // Specialty
                        if (c.specialty_id) {
                            const sp = allSpecialties.find((x: any) => x.id === c.specialty_id);
                            if (sp) tags.push(sp.name);
                        }

                        // Cert
                        if (c.certification_id) {
                            const cert = allCerts.find((x: any) => x.id === c.certification_id);
                            if (cert) tags.push(cert.name);
                        }

                        // Long Term
                        if (c.long_term_only) tags.push("Long Term");

                        // Search Term
                        if (c.searchTerm) tags.push(`"${c.searchTerm}"`);

                        // Date Range
                        if (c.start_date || c.end_date) {
                            const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
                            const from = c.start_date ? fmt(c.start_date) : "Any";
                            const to = c.end_date ? fmt(c.end_date) : "Any";
                            tags.push(`${from} → ${to}`);
                        }

                        // Shift Hours
                        if (c.shift_hours) tags.push(`${c.shift_hours}h shift`);

                        // Start Times
                        if (c.start_times && c.start_times.length > 0) tags.push(`Start: ${c.start_times.join(", ")}`);

                        // Project / Zip Code
                        if (c.project_id) {
                            const p = companyProjects.find((x: any) => x.id === c.project_id);
                            if (p) tags.push(`Project: ${p.name || p.address}`);
                            else tags.push("Project Selected");
                        }

                        return (
                            <Card key={s.id} noPadding={true} className="p-5 border-card-border shadow-sm">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
                                    <div className="space-y-1">
                                        <p className="font-bold text-gray-900 text-base">{s.name}</p>
                                        <p className="text-xs text-text-secondary">
                                            Alert: {s.alert_preference === "Daily_Digest" ? "Daily Digest" : "Instant"} · Created {new Date(s.created_at).toLocaleDateString()}
                                        </p>
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {tags.length > 0 ? tags.map((tag, i) => (
                                                <span key={i} className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                                    {tag}
                                                </span>
                                            )) : (
                                                <span className="text-[11px] text-text-tertiary italic">No specific filters</span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex gap-2.5 items-center shrink-0 self-end sm:self-center">
                                        <Button variant="outline" size="sm" className="h-9 px-4 font-semibold text-xs border-card-border" onClick={() => {
                                            const c = s.search_criteria;
                                            
                                            // Reset or set Trade
                                            if (c.trade_ids && c.trade_ids.length > 0) setSelectedTradeId(c.trade_ids[0]);
                                            else if (c.trade_id) setSelectedTradeId(c.trade_id);
                                            else setSelectedTradeId("All");

                                            // Reset or set Roles
                                            if (c.role_ids) setSelectedRoleIds(c.role_ids);
                                            else if (c.role_id) setSelectedRoleIds([c.role_id]);
                                            else setSelectedRoleIds([]);

                                            // Reset or set Specialty
                                            if (c.specialty_id) setSelectedSpecialtyId(c.specialty_id);
                                            else setSelectedSpecialtyId("All");

                                            // Reset or set Certifications
                                            if (c.certification_id) setSelectedCertId(c.certification_id);
                                            else setSelectedCertId("All");

                                            // Reset or set Long Term
                                            setLongTermOnly(!!c.long_term_only);

                                            // Reset or set Search Term
                                            setSearchTerm(c.searchTerm || "");

                                            // Reset or set Date Range
                                            setFilterStartDate(c.start_date ? new Date(c.start_date) : undefined);
                                            setFilterEndDate(c.end_date ? new Date(c.end_date) : undefined);

                                            // Reset or set Shift Hours
                                            setShiftHours(c.shift_hours ?? 8);

                                            // Reset or set Start Times
                                            setStartTimes(c.start_times ?? ["Any"]);

                                            // Reset or set Project
                                            setSelectedProjectId(c.project_id || "All");

                                            // Switch to search tab
                                            setActiveTab("search");
                                        }}>
                                            Search
                                        </Button>
                                        <Button variant="outline" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-50 border-card-border h-9 w-9 p-0 flex items-center justify-center shrink-0 cursor-pointer" onClick={() => handleDeleteSavedSearch(s.id)}>
                                            <Trash2 size={16} />
                                        </Button>
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Split-Pane Worker Profile & Dynamic Booking Modal (§5.3 / §5.4) */}
            {selectedWorker && (
                <WorkerProfileModal
                    worker={selectedWorker as any}
                    isOpen={Boolean(selectedWorker)}
                    onClose={() => setSelectedWorker(null)}
                    searchQuery={debouncedSearch}
                    selectedSectors={selectedSectors}
                    selectedProjectTypes={selectedProjectTypes}
                    selectedSpecialties={
                        selectedSpecialtyId !== "All"
                            ? [selectedSpecialtyId, allSpecialties.find((s: any) => s.id === selectedSpecialtyId)?.name].filter(Boolean) as string[]
                            : []
                    }
                    selectedCertifications={
                        selectedCertIds.length > 0
                            ? [...selectedCertIds, ...allCerts.filter((c: any) => selectedCertIds.includes(c.id)).map((c: any) => c.name)]
                            : selectedCertId !== "All"
                            ? [selectedCertId, allCerts.find((c: any) => c.id === selectedCertId)?.name].filter(Boolean) as string[]
                            : []
                    }
                    selectedRoleIds={selectedRoleIds}
                    selectedRoles={allRoles.filter((r: any) => selectedRoleIds.includes(r.id)).map((r: any) => r.name)}
                    onDm={(w) => {
                        setSelectedWorker(null);
                        setDmTarget(w as any);
                    }}
                    onFavorite={(w) => toggleFavorite(w.user_id)}
                    isFavorite={selectedWorker ? favorites.has(selectedWorker.user_id) : false}
                />
            )}
        </div>
    );
}

// ─── Worker Card ──────────────────────────────────────────────────────────────
const WorkerCard = forwardRef<HTMLDivElement, {
    worker: WorkerData;
    isFav: boolean; isInCart: boolean; isAdding: boolean;
    onOpen: () => void; onFavorite: (e: React.MouseEvent) => void;
    onDm: (e: React.MouseEvent) => void; onAddToCart: (e: React.MouseEvent) => void;
    onViewProfile: (e: React.MouseEvent) => void;
}>(({ worker, isFav, isInCart, isAdding, onOpen, onFavorite, onDm, onAddToCart, onViewProfile }, ref) => {
    return (
        <Card
            ref={ref}
            noPadding={true}
            className="p-dynamic border-card-border shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 ease-out cursor-pointer hover:border-primary/50 group relative bg-white rounded-xl flex flex-col"
            onClick={e => onViewProfile(e as any)}
        >
            {/* Action Menu (Top Right) */}
            <div className="absolute top-4 right-4 z-30" onClick={e => e.stopPropagation()}>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors focus:outline-none cursor-pointer">
                            <MoreVertical className="h-4 w-4" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); onFavorite(e as any); }} className="cursor-pointer">
                            <Heart className={`mr-2 h-4 w-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} /> {isFav ? "Unsave" : "Save"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); onDm(e as any); }} className="cursor-pointer">
                            <MessageSquare className="mr-2 h-4 w-4" /> Message
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Header row */}
            <div className="flex items-start gap-3 mb-2 pr-8">
                <Avatar photoUrl={worker.photo_url} name={formatPrivacyName(worker.display_name)} size="md" />
                <div className="pt-0.5 space-y-0.5">
                    <h3 className="font-bold text-[16px] text-gray-900 group-hover:text-primary transition-colors leading-none">{formatPrivacyName(worker.display_name)}</h3>
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-primary">{formatRate(worker.hourly_rate)}</span>
                        {worker.long_term_eligible && (
                            <span className="inline-flex items-center px-1.5 py-0.5 bg-[#0a6c42] text-white text-[9px] font-bold rounded-full tracking-widest">
                                Long-Term
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* Primary Role */}
            {(worker.primary_role || worker.trade) && (
                <div className="mb-3">
                    <p className="text-[14px] font-bold text-gray-900 mb-0.5 leading-snug">{worker.primary_role?.role_name || worker.trade}</p>
                    {worker.primary_role?.specialties && worker.primary_role.specialties.length > 0 && (
                        <p className="text-[12px] text-text-secondary mb-1 leading-snug truncate">
                            {worker.primary_role.specialties.map(s => s.name).join(", ")}
                        </p>
                    )}
                    {(worker.primary_role?.years_of_experience !== undefined) && (
                        <p className="text-[11px] font-medium text-text-secondary">{worker.primary_role.years_of_experience} Yrs Exp</p>
                    )}
                </div>
            )}

            {/* Secondary Roles */}
            <div className="border-t border-gray-100 pt-2 mt-2">
                <p className="text-[10px] text-text-secondary font-bold mb-1 tracking-wider">Secondary Roles</p>
                <SecondaryRolesList roles={worker.secondary_roles} maxVisible={2} />
            </div>

            {/* Verified Credentials (5-Section Taxonomy) */}
            {worker.certifications && worker.certifications.length > 0 && (
                <div className="border-t border-gray-100 pt-2 mt-2">
                    <p className="text-[10px] text-text-secondary font-bold mb-1 tracking-wider flex items-center gap-1">
                        <span>Verified Credentials</span>
                    </p>
                    <VerifiedCredentialsRow certs={worker.certifications} maxVisible={3} />
                </div>
            )}

            {/* Schedule Commitment Warning — v3.0 spec §6.1 */}
            {worker.long_term_eligible && worker.conflict_dates && worker.conflict_dates.length > 0 && (
                <div className="border-t border-amber-100 pt-2 mt-2">
                    <div className="flex items-start gap-2 px-3 py-2.5 bg-amber-50 rounded-lg border border-amber-200">
                        <span className="text-amber-500 text-sm mt-0.5 flex-shrink-0">📅</span>
                        <div>
                            <p className="text-[10px] font-bold text-amber-800 tracking-wide">SCHEDULE COMMITMENT NOTICE</p>
                            <p className="text-[10px] text-amber-700 mt-0.5">
                                This worker has existing confirmed bookings on {worker.conflict_dates.length} date{worker.conflict_dates.length !== 1 ? 's' : ''}.
                                Verify availability before placing a long-term booking.
                            </p>
                            <p className="text-[10px] text-amber-600 mt-1 font-medium">
                                Booked: {worker.conflict_dates.slice(0, 5).join(', ')}{worker.conflict_dates.length > 5 ? ` +${worker.conflict_dates.length - 5} more` : ''}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Metrics row */}
            <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-gray-100 items-start">
                <div>
                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">Shifts</p>
                    <p className="font-bold text-gray-900 text-base leading-none">{worker.shifts_worked}</p>
                </div>
                <div>
                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">On-Time</p>
                    <p className="text-base leading-none flex items-center">
                        {worker.on_time_pct != null ? (
                            <span className={`font-bold ${Math.round(worker.on_time_pct) >= 90 ? "text-[#0a6c42]" : Math.round(worker.on_time_pct) >= 75 ? "text-amber-500" : "text-red-500"}`}>{Math.round(worker.on_time_pct)}%</span>
                        ) : (
                            <span className="text-text-tertiary font-medium">New</span>
                        )}
                    </p>
                </div>
                <div>
                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">Rating</p>
                    <p className="flex items-center gap-1 font-bold text-gray-900 text-base leading-none">
                        {worker.overall_rating ? (
                            <>
                                <Star size={12} className="fill-yellow-400 text-yellow-400 relative" />
                                {worker.overall_rating}
                            </>
                        ) : (
                            <span className="text-text-tertiary font-medium">New</span>
                        )}
                    </p>
                </div>
                <div>
                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">🎯 Reliability</p>
                    <p className={`font-bold text-base leading-none ${
                        worker.reliability_score >= 90 ? "text-green-600" :
                        worker.reliability_score >= 75 ? "text-amber-500" : "text-red-500"
                    }`}>{worker.reliability_score.toFixed(0)}%</p>
                </div>
                <div>
                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">⚡ Avg Response</p>
                    <p className="font-bold text-gray-900 text-base leading-none">
                        {worker.avg_response_time_minutes != null
                            ? `${worker.avg_response_time_minutes.toFixed(0)} min`
                            : <span className="text-text-tertiary font-medium text-sm">New</span>}
                    </p>
                </div>
            </div>

            {/* CTA row */}
            <div className="flex flex-wrap gap-2 mt-auto pt-4" onClick={e => e.stopPropagation()}>
                <Button variant="outline" className="flex-1 min-w-[100px] font-semibold h-9 rounded-lg text-xs flex items-center justify-center" onClick={onViewProfile}>
                    <User size={13} className="mr-1.5" /> View Profile
                </Button>
                <Button className="flex-1 min-w-[100px] font-semibold h-9 rounded-lg shadow-sm text-xs flex items-center justify-center" onClick={onAddToCart} disabled={isAdding || isInCart}>
                    {isAdding ? <Loader2 size={13} className="mr-1.5 animate-spin" /> : <ShoppingCart size={13} className="mr-1.5" />}
                    {isInCart ? (
                        <>In Cart</>
                    ) : (
                        <>Add to Cart</>
                    )}
                </Button>
            </div>
        </Card>
    );
});
WorkerCard.displayName = "WorkerCard";

