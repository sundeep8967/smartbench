"use client";

import { useState, useEffect, useCallback, useRef, forwardRef } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { useDebounce } from "@/lib/hooks/use-debounce";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
    Search, BadgeCheck, Loader2, Users, Bookmark, Clock, Star, Filter,
    LayoutGrid, List, X, Heart, MessageSquare,
    Shield, MapPin, Briefcase, Save, ArrowUpDown, CheckCircle2,
    AlertCircle, FileText, Zap, Building2, Calendar, ChevronDown, ShoppingCart, MoreVertical, Trash2, User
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
    lender_lunch_policy: string | null;
    lender_insurances: any;
    fulfillment_score: number | null;
    reliable_partner: boolean;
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
    const [sortBy, setSortBy] = useState("top_rated");
    const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
    const [selectedProjectTypes, setSelectedProjectTypes] = useState<string[]>([]);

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
    const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
    const [zipInputValue, setZipInputValue] = useState("");
    const [tableCurrentPage, setTableCurrentPage] = useState(1);
    const TABLE_PAGE_SIZE = 15;

    useEffect(() => {
        const saved = localStorage.getItem("marketplace_view_preference");
        if (saved === "card" || saved === "table") setView(saved);
    }, []);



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
    if (shiftHours < 8) draftParams.set("shift_hours", shiftHours.toString());
    if (startTimes.length > 0 && !startTimes.includes("Any")) draftParams.set("start_time", startTimes.join(","));
    if (filterStartDate) draftParams.set("start_date", filterStartDate.toISOString());
    if (filterEndDate) draftParams.set("end_date", filterEndDate.toISOString());
    if (selectedSectors.length > 0) draftParams.set("sectors", selectedSectors.join(","));
    if (selectedProjectTypes.length > 0) draftParams.set("project_types", selectedProjectTypes.join(","));
    draftParams.set("sort", sortBy);

    const [appliedQueryParams, setAppliedQueryParams] = useState(draftParams.toString());
    const hasFilterChanges = appliedQueryParams !== draftParams.toString();

    useEffect(() => {
        if (!isFilterOpen) {
            setAppliedQueryParams(draftParams.toString());
        }
    }, [draftParams.toString(), isFilterOpen]);

    const { data: searchData, isLoading } = useSWR(
        `/api/employees/available?${appliedQueryParams}`, fetcher,
        { revalidateOnFocus: true, dedupingInterval: 2000 }
    );

    const { data: catalogData } = useSWR("/api/admin/trades", fetcher);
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

    const workers: WorkerData[] = searchData?.workers || [];
    const savedSearches: SavedSearch[] = savedSearchesData || [];
    const companyProjects: any[] = projectsData || [];

    const displayedWorkers = activeTab === "saved_workers" 
        ? workers.filter(w => favorites.has(w.user_id)) 
        : workers;

    // Cascading catalog
    const allTrades = catalogData?.trades?.filter((t: any) => t.is_active) || [];
    const allRoles = catalogData?.roles?.filter((r: any) => r.is_active) || [];
    const allSpecialties = catalogData?.specialties?.filter((s: any) => s.is_active) || [];
    const allCerts = catalogData?.certifications?.filter((c: any) => c.is_active) || [];
    const filteredRoles = selectedTradeId === "All"
        ? allRoles
        : allRoles.filter((r: any) => r.trade_id === selectedTradeId);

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
                body: JSON.stringify({ worker_id: dmTarget.user_id, message: dmMessage }),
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

            {/* Worker Profile Drawer */}
            {selectedWorker && (
                <WorkerDrawer
                    worker={selectedWorker}
                    isFav={favorites.has(selectedWorker.user_id)}
                    isInCart={isInCart(selectedWorker.user_id)}
                    onClose={() => setSelectedWorker(null)}
                    onFavorite={e => toggleFavorite(selectedWorker.user_id, e)}
                    onDm={() => { setSelectedWorker(null); setDmTarget(selectedWorker); }}
                    onAddToCart={() => { setSelectedWorker(null); handleAddToCartClick(selectedWorker); }}
                    onViewReviews={() => { setSelectedWorker(null); setReviewTarget(selectedWorker); }}
                />
            )}


            {/* Filter Drawer */}
            {isFilterOpen && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    <div className="flex-1 bg-transparent" onClick={() => setIsFilterOpen(false)} />
                    <div className="w-full max-w-sm bg-white shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-200 border-l border-card-border">
                        <div className="flex items-center justify-between p-dynamic border-b border-card-border bg-white shrink-0">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                <Filter size={16} /> Filters
                            </h3>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => {
                                        setSearchTerm("");
                                        setSelectedProjectId("All");
                                        setSelectedTradeId("All");
                                        setSelectedRoleIds([]);
                                        setSelectedSpecialtyId("All");
                                        setSelectedCertId("All");
                                        setLongTermOnly(false);
                                        setShiftHours(8);
                                        setStartTimes(["Any"]);
                                        setFilterStartDate(undefined);
                                        setFilterEndDate(undefined);
                                        setZipInputValue("");
                                        setSelectedSectors([]);
                                        setSelectedProjectTypes([]);
                                    }}
                                    className="text-xs font-semibold text-primary hover:text-primary transition-colors"
                                >
                                    Clear All
                                </button>
                                <button onClick={() => setIsFilterOpen(false)} className="text-text-tertiary hover:text-text-secondary transition-colors p-1 rounded-full hover:bg-gray-100">
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-dynamic space-y-dynamic bg-[#f4f7fb]">
                            {/* Project / Location */}
                            <div className="space-y-1.5">
                                <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Project Zip Code</Label>
                                <div className="relative">
                                    {/* When a project is selected, show chip with name + zip */}
                                    {selectedProjectId !== "All" ? (
                                        <div
                                            className="bg-primary/5 rounded-lg shadow-sm min-h-[40px] flex items-center px-3 gap-2 border border-primary/20 cursor-pointer hover:bg-blue-100/50 transition-colors"
                                            onClick={() => {
                                                setSelectedProjectId("All");
                                                setZipInputValue("");
                                                setIsProjectDropdownOpen(true);
                                            }}
                                        >
                                            <MapPin size={16} className="text-primary shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-semibold text-primary truncate">
                                                    {(() => {
                                                        const proj = companyProjects.find((p: any) => p.id === selectedProjectId);
                                                        if (!proj) return "Selected Project";
                                                        return proj.zip ? `${proj.zip} (${proj.name})` : proj.name;
                                                    })()}
                                                </p>
                                            </div>
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setZipInputValue("");
                                                    setSelectedProjectId("All");
                                                }}
                                                className="p-0.5 hover:bg-primary/20 rounded outline-none transition-colors text-primary hover:text-primary shrink-0"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="bg-white rounded-lg shadow-sm h-10 flex items-center px-3 gap-2 border border-card-border">
                                            <MapPin size={16} className="text-text-tertiary shrink-0" />
                                            <input
                                                type="text"
                                                placeholder="Enter zip or select project..."
                                                className="flex-1 text-sm bg-transparent outline-none text-text-secondary min-w-0"
                                                value={zipInputValue}
                                                onChange={e => {
                                                    setZipInputValue(e.target.value);
                                                }}
                                                onFocus={() => setIsProjectDropdownOpen(true)}
                                                onBlur={() => setTimeout(() => setIsProjectDropdownOpen(false), 200)}
                                            />
                                            <button onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)} className="p-0.5 hover:bg-gray-100 rounded outline-none transition-colors">
                                                <ChevronDown size={16} className={`text-text-tertiary shrink-0 transition-transform ${isProjectDropdownOpen ? "rotate-180" : ""}`} />
                                            </button>
                                        </div>
                                    )}

                                    {isProjectDropdownOpen && selectedProjectId === "All" && (() => {
                                        const trimmed = zipInputValue.trim().toLowerCase();
                                        const filtered = trimmed
                                            ? companyProjects.filter((p: any) =>
                                                (p.zip && p.zip.toLowerCase().includes(trimmed)) ||
                                                (p.name && p.name.toLowerCase().includes(trimmed))
                                            )
                                            : companyProjects;
                                        return (
                                            <div className="absolute top-11 left-0 z-50 w-full bg-white border border-gray-100 rounded-lg shadow-xl overflow-hidden py-1 max-h-56 overflow-y-auto">
                                                {filtered.length === 0 ? (
                                                    <p className="px-3 py-3 text-sm text-text-tertiary text-center">No matching projects</p>
                                                ) : (
                                                    filtered.map((p: any) => (
                                                        <div
                                                            key={p.id}
                                                            className="px-3 py-2.5 hover:bg-gray-50 cursor-pointer"
                                                            onClick={() => {
                                                                setSelectedProjectId(p.id);
                                                                setZipInputValue("");
                                                                setIsProjectDropdownOpen(false);
                                                            }}
                                                        >
                                                            <p className="text-sm font-medium text-gray-900">{p.name}</p>
                                                            <p className="text-[11px] text-text-tertiary mt-0.5">
                                                                {p.zip ? `Zip: ${p.zip}` : p.address || "No address on file"}
                                                            </p>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>


                            {/* DATE RANGE */}
                            <div className="space-y-1.5">
                                <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Date Range</Label>
                                <div className="flex flex-col gap-2">
                                    <DatePicker
                                        placeholder="Start Date"
                                        value={filterStartDate}
                                        onChange={setFilterStartDate}
                                        className="h-10 bg-white border-card-border rounded-lg text-sm shadow-sm"
                                    />
                                    <DatePicker
                                        placeholder="End Date"
                                        value={filterEndDate}
                                        onChange={setFilterEndDate}
                                        className="h-10 bg-white border-card-border rounded-lg text-sm shadow-sm"
                                    />
                                </div>
                            </div>

                            {/* TRADE MASTER SWITCH */}
                            <div className="space-y-1.5 mt-5">
                                <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Category / Trade</Label>
                                <Select value={selectedTradeId} onValueChange={(val) => {
                                    setSelectedTradeId(val);
                                    setSelectedRoleIds([]);
                                    setSelectedSpecialtyId("All");
                                }}>
                                    <SelectTrigger className="h-10 bg-primary text-primary-foreground border-0 shadow-md rounded-lg w-full font-medium">
                                        <SelectValue placeholder="All Categories" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="All">All Categories</SelectItem>
                                        {allTrades.length === 0 ? <SelectItem value="loading" disabled>Loading...</SelectItem> : allTrades.map((t: any) => (
                                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* HYBRID ACCORDION FILTERS */}
                            <Accordion type="multiple" className="w-full space-y-dynamic mt-dynamic">

                                {/* Role */}
                                {selectedTradeId !== "All" && (
                                    <AccordionItem value="role" className="border-0 bg-white shadow-sm rounded-lg overflow-hidden animate-in fade-in slide-in-from-top-2 duration-300">
                                        <AccordionTrigger className="hover:no-underline px-4 py-3">
                                            <div className="flex items-center justify-between w-full">
                                                <span className="text-[11px] font-bold text-text-secondary tracking-wide">Roles</span>
                                                {selectedRoleIds.length > 0 && <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">{selectedRoleIds.length} Selected</span>}
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-4 pb-4">
                                            <div className="space-y-3 pt-1 max-h-[200px] overflow-y-auto">
                                                {filteredRoles.length === 0 ? <p className="text-xs text-text-tertiary">No roles available</p> : filteredRoles.map((r: any) => (
                                                    <div key={r.id} className="flex items-center space-x-3">
                                                        <Checkbox
                                                            id={`role-${r.id}`}
                                                            checked={selectedRoleIds.includes(r.id)}
                                                            onCheckedChange={(checked) => {
                                                                if (checked) setSelectedRoleIds([...selectedRoleIds, r.id]);
                                                                else setSelectedRoleIds(selectedRoleIds.filter(id => id !== r.id));
                                                                setSelectedSpecialtyId("All");
                                                            }}
                                                        />
                                                        <label htmlFor={`role-${r.id}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-text-secondary cursor-pointer">
                                                            {r.name}
                                                        </label>
                                                    </div>
                                                ))}
                                            </div>
                                        </AccordionContent>
                                    </AccordionItem>
                                )}

                            </Accordion>

                            {/* Specialty */}
                            {selectedTradeId !== "All" && (
                                <div className="space-y-1.5 mt-4 animate-in fade-in slide-in-from-top-4 duration-300">
                                    <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Specialty</Label>
                                    <Select value={selectedSpecialtyId} onValueChange={setSelectedSpecialtyId} disabled={filteredSpecialties.length === 0}>
                                        <SelectTrigger className="h-10 bg-white border-0 shadow-sm text-text-secondary rounded-lg w-full">
                                            <SelectValue placeholder="All Specialties" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="All">All Specialties</SelectItem>
                                            {filteredSpecialties.map((s: any) => (
                                                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            {/* ════ 5-SECTION CREDENTIAL TAXONOMY FILTERS ════ */}
                            <div className="space-y-2 mt-4">
                                <div className="flex items-center justify-between">
                                    <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Credentials & Certifications</Label>
                                    {selectedCertIds.length > 0 && (
                                        <button
                                            onClick={() => setSelectedCertIds([])}
                                            className="text-[10px] font-bold text-primary hover:underline"
                                        >
                                            Reset ({selectedCertIds.length})
                                        </button>
                                    )}
                                </div>
                                <Accordion type="multiple" className="w-full space-y-2">
                                    {/* 1. State & Municipal Licenses */}
                                    <AccordionItem value="licenses" className="border-0 bg-white shadow-xs rounded-lg overflow-hidden">
                                        <AccordionTrigger className="hover:no-underline px-3.5 py-2.5">
                                            <div className="flex items-center justify-between w-full pr-2">
                                                <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5">
                                                    🏛️ State & Municipal Licenses
                                                </span>
                                                {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "license")).length > 0 && (
                                                    <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "license")).length}
                                                    </span>
                                                )}
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-3.5 pb-3">
                                            <div className="space-y-2 pt-1 max-h-[160px] overflow-y-auto">
                                                {allCerts.filter((c: any) => c.credential_type === "license").length === 0 ? (
                                                    <p className="text-[11px] text-text-tertiary">No state licenses in catalog</p>
                                                ) : (
                                                    allCerts.filter((c: any) => c.credential_type === "license").map((c: any) => (
                                                        <div key={c.id} className="flex items-center space-x-2.5">
                                                            <Checkbox
                                                                id={`cert-${c.id}`}
                                                                checked={selectedCertIds.includes(c.id)}
                                                                onCheckedChange={(checked) => {
                                                                    if (checked) setSelectedCertIds([...selectedCertIds, c.id]);
                                                                    else setSelectedCertIds(selectedCertIds.filter(id => id !== c.id));
                                                                }}
                                                            />
                                                            <label htmlFor={`cert-${c.id}`} className="text-xs font-medium text-text-secondary cursor-pointer leading-tight">
                                                                {c.name}
                                                            </label>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </AccordionContent>
                                    </AccordionItem>

                                    {/* 2. Trade Certifications */}
                                    <AccordionItem value="trade_certs" className="border-0 bg-white shadow-xs rounded-lg overflow-hidden">
                                        <AccordionTrigger className="hover:no-underline px-3.5 py-2.5">
                                            <div className="flex items-center justify-between w-full pr-2">
                                                <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5">
                                                    📜 Trade Certifications
                                                </span>
                                                {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "trade_cert")).length > 0 && (
                                                    <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "trade_cert")).length}
                                                    </span>
                                                )}
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-3.5 pb-3">
                                            <div className="space-y-2 pt-1 max-h-[160px] overflow-y-auto">
                                                {allCerts.filter((c: any) => c.credential_type === "trade_cert").length === 0 ? (
                                                    <p className="text-[11px] text-text-tertiary">No trade certs in catalog</p>
                                                ) : (
                                                    allCerts.filter((c: any) => c.credential_type === "trade_cert").map((c: any) => (
                                                        <div key={c.id} className="flex items-center space-x-2.5">
                                                            <Checkbox
                                                                id={`cert-${c.id}`}
                                                                checked={selectedCertIds.includes(c.id)}
                                                                onCheckedChange={(checked) => {
                                                                    if (checked) setSelectedCertIds([...selectedCertIds, c.id]);
                                                                    else setSelectedCertIds(selectedCertIds.filter(id => id !== c.id));
                                                                }}
                                                            />
                                                            <label htmlFor={`cert-${c.id}`} className="text-xs font-medium text-text-secondary cursor-pointer leading-tight">
                                                                {c.name}
                                                            </label>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </AccordionContent>
                                    </AccordionItem>

                                    {/* 3. Training Certificates */}
                                    <AccordionItem value="training_certs" className="border-0 bg-white shadow-xs rounded-lg overflow-hidden">
                                        <AccordionTrigger className="hover:no-underline px-3.5 py-2.5">
                                            <div className="flex items-center justify-between w-full pr-2">
                                                <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5">
                                                    🎓 Training Certificates
                                                </span>
                                                {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && (c.credential_type === "training_cert" || !c.credential_type))).length > 0 && (
                                                    <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && (c.credential_type === "training_cert" || !c.credential_type))).length}
                                                    </span>
                                                )}
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-3.5 pb-3">
                                            <div className="space-y-2 pt-1 max-h-[160px] overflow-y-auto">
                                                {allCerts.filter((c: any) => c.credential_type === "training_cert" || !c.credential_type).length === 0 ? (
                                                    <p className="text-[11px] text-text-tertiary">No training certs in catalog</p>
                                                ) : (
                                                    allCerts.filter((c: any) => c.credential_type === "training_cert" || !c.credential_type).map((c: any) => (
                                                        <div key={c.id} className="flex items-center space-x-2.5">
                                                            <Checkbox
                                                                id={`cert-${c.id}`}
                                                                checked={selectedCertIds.includes(c.id)}
                                                                onCheckedChange={(checked) => {
                                                                    if (checked) setSelectedCertIds([...selectedCertIds, c.id]);
                                                                    else setSelectedCertIds(selectedCertIds.filter(id => id !== c.id));
                                                                }}
                                                            />
                                                            <label htmlFor={`cert-${c.id}`} className="text-xs font-medium text-text-secondary cursor-pointer leading-tight">
                                                                {c.name}
                                                            </label>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </AccordionContent>
                                    </AccordionItem>

                                    {/* 4. Equipment Experience */}
                                    <AccordionItem value="equipment" className="border-0 bg-white shadow-xs rounded-lg overflow-hidden">
                                        <AccordionTrigger className="hover:no-underline px-3.5 py-2.5">
                                            <div className="flex items-center justify-between w-full pr-2">
                                                <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5">
                                                    🚜 Equipment Experience
                                                </span>
                                                {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "equipment")).length > 0 && (
                                                    <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "equipment")).length}
                                                    </span>
                                                )}
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-3.5 pb-3">
                                            <div className="space-y-2 pt-1 max-h-[160px] overflow-y-auto">
                                                {allCerts.filter((c: any) => c.credential_type === "equipment").length === 0 ? (
                                                    <p className="text-[11px] text-text-tertiary">No equipment in catalog</p>
                                                ) : (
                                                    allCerts.filter((c: any) => c.credential_type === "equipment").map((c: any) => (
                                                        <div key={c.id} className="flex items-center space-x-2.5">
                                                            <Checkbox
                                                                id={`cert-${c.id}`}
                                                                checked={selectedCertIds.includes(c.id)}
                                                                onCheckedChange={(checked) => {
                                                                    if (checked) setSelectedCertIds([...selectedCertIds, c.id]);
                                                                    else setSelectedCertIds(selectedCertIds.filter(id => id !== c.id));
                                                                }}
                                                            />
                                                            <label htmlFor={`cert-${c.id}`} className="text-xs font-medium text-text-secondary cursor-pointer leading-tight">
                                                                {c.name}
                                                            </label>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </AccordionContent>
                                    </AccordionItem>

                                    {/* 5. Employer Designations */}
                                    <AccordionItem value="designations" className="border-0 bg-white shadow-xs rounded-lg overflow-hidden">
                                        <AccordionTrigger className="hover:no-underline px-3.5 py-2.5">
                                            <div className="flex items-center justify-between w-full pr-2">
                                                <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1.5">
                                                    🔰 Employer Designations
                                                </span>
                                                {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "designation")).length > 0 && (
                                                    <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {selectedCertIds.filter(id => allCerts.find((c: any) => c.id === id && c.credential_type === "designation")).length}
                                                    </span>
                                                )}
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-3.5 pb-3">
                                            <div className="p-2 mb-2 bg-amber-50 border border-amber-200 rounded-md text-[10px] text-amber-800 leading-snug">
                                                ⚠️ <strong>Note:</strong> Employer designations are experience indicators and must be re-authorized by the borrowing employer.
                                            </div>
                                            <div className="space-y-2 pt-1 max-h-[160px] overflow-y-auto">
                                                {allCerts.filter((c: any) => c.credential_type === "designation").length === 0 ? (
                                                    <p className="text-[11px] text-text-tertiary">No designations in catalog</p>
                                                ) : (
                                                    allCerts.filter((c: any) => c.credential_type === "designation").map((c: any) => (
                                                        <div key={c.id} className="flex items-center space-x-2.5">
                                                            <Checkbox
                                                                id={`cert-${c.id}`}
                                                                checked={selectedCertIds.includes(c.id)}
                                                                onCheckedChange={(checked) => {
                                                                    if (checked) setSelectedCertIds([...selectedCertIds, c.id]);
                                                                    else setSelectedCertIds(selectedCertIds.filter(id => id !== c.id));
                                                                }}
                                                            />
                                                            <label htmlFor={`cert-${c.id}`} className="text-xs font-medium text-text-secondary cursor-pointer leading-tight">
                                                                {c.name}
                                                            </label>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </AccordionContent>
                                    </AccordionItem>
                                </Accordion>
                            </div>

                            {/* ── SECTOR & PROJECT TYPE ── */}
                            <div className="space-y-3 mt-4">
                                <div className="w-full h-px bg-gray-100" />

                                {/* Sector */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Sector</Label>
                                        {selectedSectors.length > 0 && (
                                            <button onClick={() => setSelectedSectors([])} className="text-[10px] font-bold text-primary hover:underline">
                                                Reset ({selectedSectors.length})
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {([
                                            { value: 'commercial',  label: '🏗️ Commercial' },
                                            { value: 'residential', label: '🏠 Residential' },
                                            { value: 'industrial',  label: '🏭 Industrial' },
                                        ]).map(({ value, label }) => {
                                            const active = selectedSectors.includes(value);
                                            return (
                                                <button
                                                    key={value}
                                                    type="button"
                                                    onClick={() => setSelectedSectors(prev =>
                                                        prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]
                                                    )}
                                                    className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-primary text-white border-primary shadow-sm'
                                                            : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary'
                                                    }`}
                                                >
                                                    {label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Project Type */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Project Type</Label>
                                        {selectedProjectTypes.length > 0 && (
                                            <button onClick={() => setSelectedProjectTypes([])} className="text-[10px] font-bold text-primary hover:underline">
                                                Reset ({selectedProjectTypes.length})
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {([
                                            { value: 'new_construction', label: '🏗️ New Construction' },
                                            { value: 'renovation',       label: '🔨 Renovation' },
                                            { value: 'service_repair',   label: '🔧 Service & Repair' },
                                        ]).map(({ value, label }) => {
                                            const active = selectedProjectTypes.includes(value);
                                            return (
                                                <button
                                                    key={value}
                                                    type="button"
                                                    onClick={() => setSelectedProjectTypes(prev =>
                                                        prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]
                                                    )}
                                                    className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-primary text-white border-primary shadow-sm'
                                                            : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary'
                                                    }`}
                                                >
                                                    {label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            <div className="w-full h-px bg-gray-100 my-4" />
                            <Label className="text-[11px] font-bold text-text-secondary tracking-wide mb-2 block">Schedule Constraints</Label>

                            {/* Schedule Accordion */}
                            <Accordion type="multiple" className="w-full space-y-dynamic mt-1">
                                {/* Start Time */}
                                <AccordionItem value="start-time" className="border-0 bg-white shadow-sm rounded-lg overflow-hidden">
                                    <AccordionTrigger className="hover:no-underline px-4 py-3">
                                        <div className="flex items-center justify-between w-full">
                                            <span className="text-[11px] font-bold text-text-secondary tracking-wide">Start Time</span>
                                            {!startTimes.includes("Any") && startTimes.length > 0 && <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">{startTimes.length} Selected</span>}
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="px-4 pb-4">
                                        <div className="grid grid-cols-2 gap-2 mt-1">
                                            {["Any", "7:00 AM", "8:00 AM", "9:00 AM"].map(time => {
                                                const isSelected = startTimes.includes(time);
                                                return (
                                                    <button
                                                        key={time}
                                                        onClick={() => {
                                                            if (time === "Any") {
                                                                setStartTimes(["Any"]);
                                                            } else {
                                                                const withoutAny = startTimes.filter(t => t !== "Any");
                                                                if (isSelected) {
                                                                    const updated = withoutAny.filter(t => t !== time);
                                                                    setStartTimes(updated.length === 0 ? ["Any"] : updated);
                                                                } else {
                                                                    setStartTimes([...withoutAny, time]);
                                                                }
                                                            }
                                                        }}
                                                        className={`py-2 px-3 rounded-lg border text-sm font-semibold transition-all ${isSelected ? "bg-primary text-primary-foreground border-primary" : "bg-white text-text-secondary border-card-border hover:bg-gray-50"}`}
                                                    >
                                                        {time}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            </Accordion>

                            {/* Shift Length */}
                            <div className="bg-white shadow-sm rounded-lg p-dynamic space-y-dynamic mt-dynamic">
                                <div className="flex justify-between items-center">
                                    <Label className="text-[11px] font-bold text-text-secondary tracking-wide">Shift Length</Label>
                                    <span className="text-sm font-bold text-primary">{shiftHours === 8 ? "8+ hrs" : `${shiftHours} hrs`}</span>
                                </div>
                                <div className="px-2">
                                    <Slider
                                        value={[shiftHours]}
                                        onValueChange={(val) => setShiftHours(val[0])}
                                        min={2}
                                        max={8}
                                        step={1}
                                        className="w-full"
                                    />
                                </div>
                                <div className="flex justify-between text-xs text-text-tertiary font-medium px-1">
                                    <span>2h</span>
                                    <span>4h</span>
                                    <span>6h</span>
                                    <span>8h</span>
                                </div>
                            </div>


                            {/* Long-Term Only toggle */}
                            <div className="flex items-center gap-2 h-10 px-4 bg-white rounded-lg shadow-sm border-0 w-full mt-2">
                                <input
                                    type="checkbox"
                                    id="lt-only"
                                    checked={longTermOnly}
                                    onChange={e => setLongTermOnly(e.target.checked)}
                                    className="h-4 w-4 accent-primary cursor-pointer shrink-0"
                                />
                                <label htmlFor="lt-only" className="text-sm font-semibold text-text-secondary cursor-pointer flex-1">Long-Term Only</label>
                            </div>
                        </div>
                        <div className="p-dynamic border-t border-gray-100 bg-white shrink-0">
                            <Button className={`w-full transition-colors ${hasFilterChanges ? " shadow-md" : "bg-gray-300 hover:bg-gray-400 cursor-default"}`} onClick={() => setIsFilterOpen(false)}
                            >
                                {hasFilterChanges ? "Show Results" : "Close Filters"}
                            </Button>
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
                        {/* ── Results Header ── */}
                        <div className="flex flex-col lg:block relative mb-0">
                            <div className="inline-block">
                                {isLoading ? (
                                    <h2 className="flex items-baseline text-[22px] font-bold text-primary tracking-tight leading-none">
                                        Loading...
                                    </h2>
                                ) : (
                                    <h2 className="flex items-baseline text-[22px] font-bold text-primary tracking-tight leading-none">
                                        <span>{activeTab === "saved_workers" ? "Saved Professionals" : "Available Talent"}</span>
                                        <span className="text-[17px] font-medium text-text-secondary ml-1.5 tracking-normal">({displayedWorkers.length} results)</span>
                                    </h2>
                                )}
                            </div>

                            <div className="flex items-center gap-dynamic w-full lg:w-auto overflow-x-auto pb-2 lg:pb-0 lg:absolute lg:right-0 lg:bottom-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                                {/* Filter Button */}
                                <Button variant="outline" size="sm" className="flex-shrink-0 flex items-center h-9 " onClick={() => setIsFilterOpen(true)}>
                                    <Filter size={14} className="mr-2" /> Filter Results
                                </Button>
                                {/* View toggle — desktop only */}
                                <div className="hidden lg:flex flex-shrink-0 bg-[#f4f7fb] rounded-lg p-1 border border-gray-100">
                                    <button onClick={() => { setView("card"); localStorage.setItem("marketplace_view_preference", "card"); }}
                                        className={`p-1.5 rounded-md transition-shadow ${view === "card" ? "bg-white text-gray-900 shadow-sm" : "text-text-tertiary hover:text-text-tertiary"}`}>
                                        <LayoutGrid size={16} />
                                    </button>
                                    <button onClick={() => { setView("table"); localStorage.setItem("marketplace_view_preference", "table"); }}
                                        className={`p-1.5 rounded-md transition-shadow ${view === "table" ? "bg-white text-gray-900 shadow-sm" : "text-text-tertiary hover:text-text-tertiary"}`}>
                                        <List size={16} />
                                    </button>
                                </div>

                                {/* Sort */}
                                <div className="flex-shrink-0 flex items-center">
                                    <span className="text-sm font-bold text-text-secondary mr-2">Sort By:</span>
                                    <Select value={sortBy} onValueChange={setSortBy}>
                                        <SelectTrigger className="border-0 shadow-none bg-transparent hover:bg-gray-50 focus:ring-0 text-sm font-semibold text-gray-900 px-2 w-auto h-auto min-w-0">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent align="end">
                                            <SelectItem value="best_match">Best Match</SelectItem>
                                            <SelectItem value="top_rated">Top Rated</SelectItem>
                                            <SelectItem value="lowest_price">Lowest Price</SelectItem>
                                            <SelectItem value="experience">Most Experience</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Save search */}
                                <Dialog open={isSaveModalOpen} onOpenChange={setIsSaveModalOpen}>
                                    <DialogTrigger asChild>
                                        <Button variant="outline" size="sm" className="flex-shrink-0 h-9">
                                            <Save size={14} className="mr-2" /> Save Search
                                        </Button>
                                    </DialogTrigger>
                                    {/* Modal content keeps functioning but button is mostly replaced by auto-saves or removed from view as per mockup */}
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
                                            <Button onClick={handleSaveSearch} disabled={isSaving} >
                                                {isSaving ? <><Loader2 size={14} className="mr-2 animate-spin" />Saving...</> : "Save Search"}
                                            </Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </div>
                        </div>

                        {/* ── Loading ── */}
                        {isLoading && (
                            <div className="flex items-center justify-center py-16">
                                <Loader2 className="h-7 w-7 animate-spin text-text-tertiary mr-3" />
                                <span className="text-text-secondary">Finding available talent...</span>
                            </div>
                        )}

                        {/* ── Empty ── */}
                        {!isLoading && displayedWorkers.length === 0 && (
                            <div className="text-center py-16 bg-gray-50 rounded-xl border border-dashed border-card-border">
                                <Users className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                                <p className="text-text-tertiary font-medium mb-1">
                                    {activeTab === "saved_workers" ? "No saved professionals found" : "No workers found"}
                                </p>
                                <p className="text-text-tertiary text-sm">
                                    {activeTab === "saved_workers" ? "Try adjusting your filters or saving a professional first." : "Try adjusting your search filters."}
                                </p>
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
                                        selectedSpecialties={selectedSpecialtyId !== "All" ? [selectedSpecialtyId] : []}
                                        selectedCertifications={selectedCertIds.length > 0 ? selectedCertIds : selectedCertId !== "All" ? [selectedCertId] : []}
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
                                                <th className="px-dynamic py-3">Professional</th>
                                                <th className="px-dynamic py-3">Primary Role</th>
                                                <th className="px-dynamic py-3">Secondary Roles</th>
                                                <th className="px-dynamic py-3 text-center">Rate</th>
                                                <th className="px-dynamic py-3 text-center">Total Shifts</th>
                                                <th className="px-dynamic py-3 text-center">On Time %</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-table-border bg-white">
                                            {paginatedTableWorkers.map(worker => (
                                                <tr key={worker.user_id}
                                                    className="hover:bg-blue-50/30 cursor-pointer transition-colors"
                                                    onClick={() => router.push(`/app/marketplace/worker/${worker.user_id}`)}>
                                                    <td className="px-dynamic py-3">
                                                        <div className="flex items-center gap-3">
                                                            <Avatar photoUrl={worker.photo_url} name={formatPrivacyName(worker.display_name)} size="sm" />
                                                            <div>
                                                                <p className="font-bold text-gray-900">{formatPrivacyName(worker.display_name)}</p>
                                                                {worker.long_term_eligible && (
                                                                    <span className="text-xs text-green-700 font-semibold">Long-Term Eligible</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-dynamic py-3">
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
                                                    <td className="px-dynamic py-3">
                                                        <SecondaryRolesList roles={worker.secondary_roles} />
                                                    </td>
                                                    <td className="px-dynamic py-3 text-center">
                                                        <p className="font-bold text-gray-900">{formatRate(worker.hourly_rate)}</p>
                                                    </td>
                                                    <td className="px-dynamic py-3 text-center">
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
                                                    <td className="px-dynamic py-3 text-center">
                                                        <div className="flex items-center justify-center gap-2">
                                                            <OnTimeBadge pct={worker.on_time_pct} />
                                                            <Button variant="outline" size="icon" className={`border-primary/20 h-8 w-8 flex-shrink-0 ${isInCart(worker.user_id) ? "text-green-600 bg-green-50" : "text-primary hover:/5"}`} onClick={e => { e.stopPropagation(); handleAddToCartClick(worker); }}
                                                                disabled={isInCart(worker.user_id)}
                                                                title={isInCart(worker.user_id) ? "In Cart" : "Add to Cart"}>
                                                                {isInCart(worker.user_id) ? <CheckCircle2 size={16} /> : <ShoppingCart size={16} />}
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {/* Pagination footer */}
                                {tableTotalPages > 1 && (
                                    <div className="border-t border-table-border p-dynamic">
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
                            <Card key={s.id}>
                                <div className="flex flex-row items-center justify-between gap-4 w-full">
                                    <div>
                                    <p className="font-semibold text-gray-900">{s.name}</p>
                                    <p className="text-xs text-text-secondary mt-0.5">
                                        Alert: {s.alert_preference === "Daily_Digest" ? "Daily Digest" : "Instant"} ·
                                        Created {new Date(s.created_at).toLocaleDateString()}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                                        {tags.length > 0 ? tags.map((tag, i) => (
                                            <span key={i} className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                                {tag}
                                            </span>
                                        )) : (
                                            <span className="text-[11px] text-text-tertiary italic">No specific filters</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex gap-2 items-center shrink-0">
                                    <Button variant="outline" size="sm" onClick={() => {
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
                                    <Button variant="outline" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-50 p-2 h-9 w-9 flex items-center justify-center shrink-0" onClick={() => handleDeleteSavedSearch(s.id)}>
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
            <WorkerProfileModal
                worker={selectedWorker as any}
                isOpen={Boolean(selectedWorker)}
                onClose={() => setSelectedWorker(null)}
                searchQuery={debouncedSearch}
                onDm={(w) => {
                    setSelectedWorker(null);
                    setDmTarget(w as any);
                }}
                onFavorite={(w) => toggleFavorite(w.user_id)}
                isFavorite={selectedWorker ? favorites.has(selectedWorker.user_id) : false}
            />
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

// ─── Worker Drawer ────────────────────────────────────────────────────────────
function WorkerDrawer({ worker, isFav, isInCart, onClose, onFavorite, onDm, onAddToCart, onViewReviews }: {
    worker: WorkerData; isFav: boolean; isInCart: boolean;
    onClose: () => void; onFavorite: (e: React.MouseEvent) => void;
    onDm: () => void; onAddToCart: () => void; onViewReviews: () => void;
}) {
    return (
        <div className="fixed inset-0 z-50 flex">
            <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={onClose} />
            <div className="w-full max-w-sm bg-white shadow-2xl flex flex-col overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between p-dynamic border-b border-card-border sticky top-0 bg-white z-10">
                    <button onClick={onClose} className="text-text-tertiary hover:text-text-secondary transition-colors p-1">
                        <X size={20} />
                    </button>
                    <div className="flex items-center gap-2">
                        <button onClick={onDm} className="p-2 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors">
                            <MessageSquare size={18} />
                        </button>
                        <button onClick={onFavorite} className={`p-2 rounded-lg transition-colors ${isFav ? "text-red-500" : "text-gray-300 hover:text-red-400"}`}>
                            <Heart size={18} className={isFav ? "fill-red-500" : ""} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto">
                    {/* Identity + Quick Stats */}
                    <div className="p-dynamic border-b border-card-border">
                        <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                                <Avatar photoUrl={worker.photo_url} name={worker.display_name} size="lg" />
                                <div>
                                    <h2 className="text-xl font-bold text-gray-900">{formatPrivacyName(worker.display_name)}</h2>
                                    <p className="text-sm text-text-secondary">Hourly Rate</p>
                                    <p className="text-2xl font-bold text-primary">{formatRate(worker.hourly_rate)}<span className="text-sm font-normal text-text-secondary">/hr</span></p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-text-tertiary tracking-wide">Total Shifts</p>
                                <p className="text-2xl font-bold text-gray-900">{worker.shifts_worked}</p>
                                <p className="text-xs text-text-tertiary tracking-wide mt-1">On-Time</p>
                                <OnTimeBadge pct={worker.on_time_pct} />
                            </div>
                        </div>
                        {worker.long_term_eligible && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full">
                                <Zap size={11} /> Long-Term Eligible
                            </span>
                        )}
                        <Button className="w-full mt-3 h-10" onClick={onAddToCart} disabled={isInCart}>
                            {isInCart ? <><BadgeCheck size={15} className="mr-2" />Already in Cart</> : <><ShoppingCart size={16} className="mr-2" />Add to Cart</>}
                        </Button>
                    </div>

                    {/* Primary Role */}
                    {worker.primary_role && (
                        <div className="p-dynamic border-b border-card-border">
                            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="text-base font-bold text-gray-900">{worker.primary_role.role_name}</p>
                                        {worker.primary_role.specialties && worker.primary_role.specialties.length > 0 && (
                                            <p className="text-sm text-text-secondary">{worker.primary_role.specialties.map(s => s.name).join(", ")}</p>
                                        )}
                                        <p className="text-xs text-text-tertiary mt-1">{worker.primary_role.years_of_experience} Years Experience</p>
                                    </div>
                                    {worker.primary_role.average_rating && (
                                        <div className="text-right">
                                            <p className="text-xs text-text-tertiary">User Rating:</p>
                                            <p className="font-bold text-gray-900">{Number(worker.primary_role.average_rating).toFixed(1)}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Secondary Roles */}
                    {worker.secondary_roles.length > 0 && (
                        <div className="p-dynamic border-b border-card-border">
                            <p className="text-xs font-semibold text-text-tertiary tracking-wide mb-3">Secondary Roles</p>
                            <div className="space-y-2">
                                {worker.secondary_roles.map((role, i) => (
                                    <div key={i} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                                        <div>
                                            <p className="text-sm font-semibold text-gray-800">{role.role_name}</p>
                                            {role.specialties && role.specialties.length > 0 && (
                                                <p className="text-[11px] text-text-secondary">{role.specialties.map(s => s.name).join(", ")}</p>
                                            )}
                                            <p className="text-xs text-text-tertiary mt-0.5">{role.years_of_experience} Years Experience</p>
                                        </div>
                                        {role.average_rating && (
                                            <div className="text-right">
                                                <p className="text-[10px] text-text-tertiary">User Rating:</p>
                                                <p className="text-sm font-bold text-gray-800">{Number(role.average_rating).toFixed(1)}</p>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Verified Credentials (5-Section Taxonomy) */}
                    {worker.certifications && worker.certifications.length > 0 && (
                        <div className="p-dynamic border-b border-card-border">
                            <p className="text-xs font-semibold text-text-tertiary tracking-wide mb-3">Verified Credentials</p>
                            <div className="space-y-2">
                                {worker.certifications.map((cert, i) => {
                                    const isExpired = cert.expiration_date && new Date(cert.expiration_date) < new Date();
                                    const isDesignation = (cert as any).credential_type === "designation";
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
                                        <div key={i} className="flex flex-col gap-1 p-2.5 rounded-lg border border-gray-100 bg-gray-50/60">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900">
                                                    <span>{getIcon((cert as any).credential_type)}</span>
                                                    <span>{cert.name}</span>
                                                    {isDesignation && <span className="text-amber-500 font-bold">⚠️</span>}
                                                </div>
                                                {isExpired ? (
                                                    <span className="text-[10px] text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full font-bold">Expired</span>
                                                ) : cert.expiration_date ? (
                                                    <span className="text-[10px] text-text-tertiary">Exp: {new Date(cert.expiration_date).toLocaleDateString()}</span>
                                                ) : (
                                                    <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">Verified</span>
                                                )}
                                            </div>
                                            {isDesignation && (
                                                <p className="text-[10px] text-amber-700 bg-amber-50/80 p-1.5 rounded border border-amber-200/60 mt-1">
                                                    ⚠️ <strong>Employer Designation:</strong> Non-portable. Re-authorization by borrowing employer required upon assignment.
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Tools */}
                    {worker.tools_equipment && (
                        <div className="p-dynamic border-b border-card-border">
                            <p className="text-xs font-semibold text-text-tertiary tracking-wide mb-2">Tools</p>
                            <p className="text-sm text-text-secondary bg-gray-50 p-3 rounded-lg border border-gray-100">{worker.tools_equipment}</p>
                        </div>
                    )}

                    {/* Distance + Rating */}
                    <div className="p-dynamic border-b border-card-border">
                        <div className="flex gap-3">
                            {worker.distance != null && (
                                <div className="flex-1 bg-gray-50 rounded-xl p-3 border border-gray-100 text-center">
                                    <MapPin size={14} className="mx-auto text-text-tertiary mb-1" />
                                    <p className="text-sm font-bold text-gray-800">{worker.distance} mi</p>
                                    <p className="text-[10px] text-text-tertiary">from site</p>
                                </div>
                            )}
                            {worker.overall_rating && (
                                <button onClick={onViewReviews} className="flex-1 bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-center hover:bg-yellow-100 transition-colors">
                                    <Star size={14} className="mx-auto text-yellow-500 fill-yellow-400 mb-1" />
                                    <p className="text-sm font-bold text-yellow-800">{worker.overall_rating}</p>
                                    <p className="text-[10px] text-yellow-600">{worker.review_count} reviews</p>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Lender Company Card (company name shown since borrower is booking) */}
                    <div className="p-dynamic">
                        <div className="bg-primary rounded-2xl p-dynamic text-primary-foreground">
                            <p className="text-xs text-primary-foreground/60 tracking-widest mb-1">Lending Company</p>
                            <div className="flex items-center justify-between mb-4">
                                <p className="text-xl font-bold flex items-center gap-2 flex-wrap">
                                    <Building2 size={18} className="text-primary-foreground/60 shrink-0" />
                                    <span style={{ filter: 'blur(6px)', userSelect: 'none', pointerEvents: 'none' }} title="Company name revealed at checkout">Verified Company</span>
                                    <span className="text-[10px] font-normal text-primary-foreground/60 bg-black/20 px-2 py-0.5 rounded-full normal-case tracking-normal" style={{ filter: 'none' }}>🔒 Revealed at checkout</span>
                                </p>
                                <div className="h-10 w-10 rounded-xl bg-black/20 flex items-center justify-center">
                                    <Building2 size={16} className="text-primary-foreground/60" />
                                </div>
                            </div>
                            {worker.lender_break_policy && (
                                <div className="mb-3">
                                    <p className="text-xs text-text-tertiary tracking-wide mb-1 flex items-center gap-1">
                                        <Clock size={10} /> Break Policy
                                    </p>
                                    <p className="text-sm text-gray-200">{worker.lender_break_policy}</p>
                                </div>
                            )}
                            {worker.lender_lunch_policy && (
                                <div className="mb-3">
                                    <p className="text-xs text-text-tertiary tracking-wide mb-1">Lunch Policy</p>
                                    <p className="text-sm text-gray-200">{worker.lender_lunch_policy}</p>
                                </div>
                            )}
                            {/* Insurance Compliance */}
                            {worker.lender_insurances && Array.isArray(worker.lender_insurances) && worker.lender_insurances.length > 0 && (
                                <div className="mt-4 border-t border-gray-700 pt-4">
                                    <p className="text-xs text-text-tertiary tracking-wide mb-2">Insurance Compliance</p>
                                    <div className="space-y-2">
                                        {worker.lender_insurances.map((ins: any, i: number) => (
                                            <div key={i} className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <CheckCircle2 size={13} className="text-green-400 shrink-0" />
                                                    <span className="text-sm text-gray-200">{ins.name || ins.type || "Insurance"}</span>
                                                </div>
                                                <div className="text-right">
                                                    {ins.self_insured ? (
                                                        <span className="text-xs bg-gray-700 text-gray-300 px-2 py-0.5 rounded font-medium">Self-Insured</span>
                                                    ) : ins.expiration_date ? (
                                                        <span className="text-xs text-text-tertiary">Exp: {new Date(ins.expiration_date).toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "numeric" })}</span>
                                                    ) : null}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {worker.reliable_partner && (
                                <div className="flex items-center gap-1.5 mt-3 text-amber-400 text-xs font-bold">
                                    <Shield size={12} className="fill-amber-400" /> Reliable Partner
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
