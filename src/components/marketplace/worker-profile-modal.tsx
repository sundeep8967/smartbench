"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { PixelatedImage } from "@/components/ui/pixelated-image";
import { WorkerData, WorkerRole } from "@/components/marketplace/marketplace-worker-card";
import {
    Star, Shield, Briefcase, Calendar as CalendarIcon,
    ShoppingCart, Loader2, CheckCircle2, ChevronRight, ChevronLeft,
    Building2, X, AlertTriangle, MessageSquare, Heart
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/contexts/CartContext";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

interface WorkerProfileModalProps {
    worker: WorkerData | null;
    isOpen: boolean;
    onClose: () => void;
    onDm?: (worker: WorkerData) => void;
    onFavorite?: (worker: WorkerData) => void;
    isFavorite?: boolean;
    searchQuery?: string;
}

export function WorkerProfileModal({
    worker,
    isOpen,
    onClose,
    onDm,
    onFavorite,
    isFavorite = false,
    searchQuery = "",
}: WorkerProfileModalProps) {
    const { toast } = useToast();
    const router = useRouter();
    const { refreshCart, cartItems } = useCart();

    const [activeTab, setActiveTab] = useState<"roles" | "credentials" | "reviews">("roles");
    const [isMobileTrayOpen, setIsMobileTrayOpen] = useState(false);
    const [expandedSecondaryIdx, setExpandedSecondaryIdx] = useState<number | null>(null);

    // Dynamic Booking Rail State (§5.3 Right 40% & §5.4 Mobile Tray)
    const [selectedRoleType, setSelectedRoleType] = useState<string>("primary");
    const [shiftLengthHours, setShiftLengthHours] = useState<number>(8);
    const [startTime, setStartTime] = useState<string>("07:00 AM");
    const [bookingType, setBookingType] = useState<"short" | "long">("short");
    const [startDate, setStartDate] = useState<Date>(new Date());
    const [endDate, setEndDate] = useState<Date>(() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d;
    });
    const [isAdding, setIsAdding] = useState(false);

    if (!worker) return null;

    const allRoles: { label: string; role: WorkerRole; type: "primary" | "secondary" }[] = [];
    if (worker.primary_role) {
        allRoles.push({
            label: `${worker.primary_role.role_name} (${worker.primary_role.trade_name}) — Primary`,
            role: worker.primary_role,
            type: "primary",
        });
    }
    (worker.secondary_roles || []).forEach((sr) => {
        allRoles.push({
            label: `${sr.role_name} (${sr.trade_name}) — Secondary`,
            role: sr,
            type: "secondary",
        });
    });

    const activeRole = allRoles.find((r) => r.type === selectedRoleType)?.role || allRoles[0]?.role || null;

    // Minimum billable hours constraint
    const minHours = worker.minimum_shift_length_hours || 4;

    // Financial Calculation
    const allInclusiveRate = worker.hourly_rate * 1.30;
    // Calculate total days for short-term
    const dayCount = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const estimatedTotal = bookingType === "short"
        ? dayCount * shiftLengthHours * allInclusiveRate
        : 40 * allInclusiveRate; // Long-term 40h guarantee

    // Check if current short-term selection overlaps with worker conflict dates
    const conflictingSelectedDates = bookingType === "short" && worker.conflict_dates
        ? worker.conflict_dates.filter((ds) => {
            const [y, m, day] = ds.split("-").map(Number);
            const d = new Date(y, m - 1, day);
            // Normalise time to compare calendar dates
            const checkTime = new Date(y, m - 1, day).setHours(0, 0, 0, 0);
            const sTime = new Date(startDate).setHours(0, 0, 0, 0);
            const eTime = new Date(endDate).setHours(0, 0, 0, 0);
            return checkTime >= sTime && checkTime <= eTime;
        })
        : [];

    const isConflictBlocked = bookingType === "short" && conflictingSelectedDates.length > 0;

    const isInCart = cartItems.some((item) => item.employee_id === worker.user_id);

    const handleAddToCart = async () => {
        setIsAdding(true);
        try {
            // Compute 24-hour shift start and end times for cart
            const match = startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
            let start24 = "07:00";
            if (match) {
                let hours = parseInt(match[1], 10);
                const minutes = match[2];
                const ampm = match[3].toUpperCase();
                if (ampm === "PM" && hours < 12) hours += 12;
                if (ampm === "AM" && hours === 12) hours = 0;
                start24 = `${String(hours).padStart(2, "0")}:${minutes}`;
            }

            const [sh, sm] = start24.split(":").map(Number);
            const totalMin = sh * 60 + sm + shiftLengthHours * 60;
            const endH = Math.floor(totalMin / 60) % 24;
            const endM = totalMin % 60;
            const end24 = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;

            const effectiveEndDate = bookingType === "short" ? endDate : new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);

            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    employee_id: worker.user_id,
                    hourly_rate: worker.hourly_rate,
                    start_date: startDate.toISOString(),
                    end_date: effectiveEndDate.toISOString(),
                    shift_hours: shiftLengthHours,
                    start_time: startTime,
                    shift_start_time: start24,
                    shift_end_time: end24,
                    booking_type: bookingType,
                    role_id: activeRole?.role_id,
                    trade_id: activeRole?.trade_id,
                }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to add worker to cart");
            }

            await refreshCart();
            toast({
                title: "Worker Added to Cart",
                description: `${worker.display_name} has been added for ${bookingType === "short" ? `${dayCount} days` : "Long-Term Placement"}.`,
                variant: "success",
                action: (
                    <ToastAction altText="Go to Cart" onClick={() => router.push("/app/cart")}>
                        View Cart
                    </ToastAction>
                ),
            });
            setIsMobileTrayOpen(false);
            onClose();
        } catch (err: any) {
            toast({ title: "Booking Error", description: err.message, variant: "destructive" });
        } finally {
            setIsAdding(false);
        }
    };

    const formatPrivacyName = (name: string) => {
        if (!name) return "";
        const parts = name.trim().split(" ");
        if (parts.length <= 1) return name;
        return `${parts[0]} ${parts[parts.length - 1][0]}.`;
    };

    const getInitials = (name: string) => {
        return name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2);
    };

    const renderVettingPane = () => (
        <div className="flex-1 flex flex-col min-h-0">
            {/* Header */}
            <div className="flex items-start gap-3.5 pb-4 border-b border-gray-100">
                <div className="h-16 w-16 rounded-2xl bg-slate-900 text-white font-bold text-lg border-2 border-white shadow-md overflow-hidden shrink-0 relative flex items-center justify-center">
                    {worker.photo_url ? (
                        <PixelatedImage src={worker.photo_url} alt={worker.display_name} sampleSize={12} className="w-full h-full" />
                    ) : (
                        <span className="text-xl tracking-wider text-slate-100">{getInitials(worker.display_name)}</span>
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight truncate">
                            {formatPrivacyName(worker.display_name)}
                        </h2>
                        <div className="flex items-center gap-1">
                            {onDm && (
                                <button
                                    type="button"
                                    onClick={() => onDm(worker)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                                    title="Message Lender"
                                >
                                    <MessageSquare size={16} />
                                </button>
                            )}
                            {onFavorite && (
                                <button
                                    type="button"
                                    onClick={() => onFavorite(worker)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 transition-colors"
                                    title="Save Worker"
                                >
                                    <Heart size={16} className={isFavorite ? "fill-red-500 text-red-500" : ""} />
                                </button>
                            )}
                        </div>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-700 mt-0.5 truncate">
                        {worker.primary_role?.role_name || worker.trade || "Tradesperson"}
                        {worker.primary_role?.years_of_experience ? (
                            <span className="text-slate-500 font-normal"> • {worker.primary_role.years_of_experience} yrs exp</span>
                        ) : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 mt-2">
                        <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md font-medium">
                            📍 {worker.lender_city && worker.lender_state ? `${worker.lender_city}, ${worker.lender_state}` : worker.home_zip_code ? `Zip ${worker.home_zip_code}` : "Region"}
                        </span>
                        <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200/60 text-amber-900 px-2 py-0.5 rounded-md font-semibold">
                            <Star size={11} className="fill-amber-400 text-amber-400" />
                            {worker.overall_rating || "New"} ({worker.review_count})
                        </span>
                        <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md font-medium text-slate-700">
                            {worker.shifts_worked || 0} shifts
                        </span>
                    </div>
                </div>
            </div>

            {/* Segmented Tab Control */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl my-3 text-xs font-bold shrink-0">
                <button
                    type="button"
                    onClick={() => setActiveTab("roles")}
                    className={`py-2 px-1 rounded-lg transition-all text-center truncate cursor-pointer ${
                        activeTab === "roles" ? "bg-white text-slate-900 shadow-xs font-extrabold" : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                    Roles & Specialties
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("credentials")}
                    className={`py-2 px-1 rounded-lg transition-all text-center truncate cursor-pointer ${
                        activeTab === "credentials" ? "bg-white text-slate-900 shadow-xs font-extrabold" : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                    Credentials ({worker.certifications?.length || 0})
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("reviews")}
                    className={`py-2 px-1 rounded-lg transition-all text-center truncate cursor-pointer ${
                        activeTab === "reviews" ? "bg-white text-slate-900 shadow-xs font-extrabold" : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                    Reviews
                </button>
            </div>

            {/* Tab Body */}
            <div className="space-y-3 flex-1 overflow-y-auto pb-2">
                {activeTab === "roles" && (
                    <div className="space-y-4">
                        {/* Primary Role Card */}
                        {worker.primary_role && (
                            <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded">
                                        Primary Role
                                    </span>
                                    <span className="text-xs font-bold text-gray-700">
                                        {worker.primary_role.years_of_experience} Years Exp
                                    </span>
                                </div>
                                <h3 className="text-base font-bold text-gray-900">{worker.primary_role.role_name}</h3>
                                <p className="text-xs text-gray-500">{worker.primary_role.trade_name} Division</p>

                                {/* Sectors & Project Types */}
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                    {(() => {
                                        let sectors = worker.primary_role.sectors ? [...worker.primary_role.sectors] : [];
                                        let projectTypes = worker.primary_role.project_types ? [...worker.primary_role.project_types] : [];
                                        
                                        if (searchQuery) {
                                            const sq = searchQuery.toLowerCase();
                                            sectors.sort((a, b) => {
                                                const aMatch = a.toLowerCase().includes(sq);
                                                const bMatch = b.toLowerCase().includes(sq);
                                                return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
                                            });
                                            projectTypes.sort((a, b) => {
                                                const aMatch = a.toLowerCase().includes(sq);
                                                const bMatch = b.toLowerCase().includes(sq);
                                                return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
                                            });
                                        }

                                        return (
                                            <>
                                                {sectors.map((sec, idx) => {
                                                    const isMatch = searchQuery && sec.toLowerCase().includes(searchQuery.toLowerCase());
                                                    return (
                                                    <span key={`sec-${idx}`} className={`text-[10px] font-bold px-2 py-0.5 rounded border ${isMatch ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-white text-gray-800 border-gray-200"}`}>
                                                        {isMatch ? "★ " : ""}{sec}
                                                    </span>
                                                )})}
                                                {projectTypes.map((pt, idx) => {
                                                    const isMatch = searchQuery && pt.toLowerCase().includes(searchQuery.toLowerCase());
                                                    return (
                                                    <span key={`pt-${idx}`} className={`text-[10px] font-bold px-2 py-0.5 rounded border ${isMatch ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-blue-100 text-blue-900 border-blue-200"}`}>
                                                        {isMatch ? "★ " : ""}{pt}
                                                    </span>
                                                )})}
                                            </>
                                        );
                                    })()}
                                </div>

                                {/* Specialties with experience display */}
                                {worker.primary_role.specialties && worker.primary_role.specialties.length > 0 && (
                                    <div className="pt-2 border-t border-blue-100/70">
                                        <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Specialties & Skills</p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {(() => {
                                                const specs = [...worker.primary_role.specialties];
                                                if (searchQuery) {
                                                    const sq = searchQuery.toLowerCase();
                                                    specs.sort((a, b) => {
                                                        const aMatch = a.name.toLowerCase().includes(sq);
                                                        const bMatch = b.name.toLowerCase().includes(sq);
                                                        return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
                                                    });
                                                }
                                                return specs.map((s, idx) => {
                                                    const isMatch = searchQuery && s.name.toLowerCase().includes(searchQuery.toLowerCase());
                                                    return (
                                                    <span key={idx} className={`text-xs font-medium px-2.5 py-1 rounded-md border ${isMatch ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-white text-emerald-800 border-emerald-200"}`}>
                                                        {isMatch ? "★ " : "✓ "}{s.name} {worker.primary_role?.years_of_experience ? `(${worker.primary_role.years_of_experience})` : ""}
                                                    </span>
                                                )});
                                            })()}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Secondary Roles Accordion List */}
                        {worker.secondary_roles && worker.secondary_roles.length > 0 && (
                            <div className="space-y-3">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">Secondary Roles</h4>
                                {worker.secondary_roles.map((sr, idx) => {
                                    const isExpanded = expandedSecondaryIdx === idx;
                                    return (
                                        <div key={idx} className="bg-gray-50 border border-gray-200 rounded-xl overflow-hidden transition-all">
                                            <button
                                                type="button"
                                                onClick={() => setExpandedSecondaryIdx(isExpanded ? null : idx)}
                                                className="w-full p-3.5 flex items-center justify-between hover:bg-gray-100/70 transition-colors text-left cursor-pointer"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <ChevronRight size={16} className={`text-gray-500 transition-transform ${isExpanded ? "rotate-90 text-primary" : ""}`} />
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-900">{sr.role_name}</p>
                                                        <p className="text-xs text-gray-500">{sr.trade_name}</p>
                                                    </div>
                                                </div>
                                                <span className="text-xs font-semibold text-gray-600 bg-white px-2 py-0.5 rounded border border-gray-200">
                                                    {sr.years_of_experience} yrs exp
                                                </span>
                                            </button>

                                            {isExpanded && (
                                                <div className="p-3.5 pt-0 border-t border-gray-200/60 bg-white/60 space-y-2 mt-2">
                                                    {/* Sectors & Project types */}
                                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                                        {(sr.sectors || []).map((sec, sIdx) => (
                                                            <span key={sIdx} className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-800 border border-gray-200">
                                                                {sec}
                                                            </span>
                                                        ))}
                                                        {(sr.project_types || []).map((pt, pIdx) => (
                                                            <span key={pIdx} className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">
                                                                {pt}
                                                            </span>
                                                        ))}
                                                    </div>

                                                    {/* Specialties */}
                                                    {sr.specialties && sr.specialties.length > 0 && (
                                                        <div className="pt-1.5">
                                                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Specialties</p>
                                                            <div className="flex flex-wrap gap-1">
                                                                {sr.specialties.map((s, sIdx) => (
                                                                    <span key={sIdx} className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                                                        ✓ {s.name} ({sr.years_of_experience})
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "credentials" && (
                    <div className="space-y-3">
                        {worker.certifications && worker.certifications.length > 0 ? (
                            (() => {
                                const certs = [...worker.certifications];
                                if (searchQuery) {
                                    const sq = searchQuery.toLowerCase();
                                    certs.sort((a, b) => {
                                        const aMatch = a.name.toLowerCase().includes(sq);
                                        const bMatch = b.name.toLowerCase().includes(sq);
                                        return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
                                    });
                                }
                                return certs.map((c, idx) => {
                                    const isMatch = searchQuery && c.name.toLowerCase().includes(searchQuery.toLowerCase());
                                    return (
                                    <div key={idx} className={`flex items-start justify-between p-3.5 rounded-xl border ${isMatch ? "border-amber-300 bg-amber-50" : "border-gray-100 bg-gray-50"}`}>
                                        <div className="flex items-start gap-2.5">
                                            <Shield className={`w-5 h-5 shrink-0 mt-0.5 ${isMatch ? "text-amber-600" : "text-primary"}`} />
                                            <div>
                                                <p className={`text-sm font-bold ${isMatch ? "text-amber-900" : "text-gray-900"}`}>{isMatch ? "★ " : ""}{c.name}</p>
                                                <p className={`text-xs capitalize ${isMatch ? "text-amber-700" : "text-gray-500"}`}>{c.credential_type?.replace(/_/g, " ") || "Certification"}</p>
                                            </div>
                                        </div>
                                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full">
                                            Verified
                                        </span>
                                    </div>
                                )});
                            })()
                        ) : (
                            <p className="text-xs text-gray-400 italic py-4">No special certifications on file.</p>
                        )}
                    </div>
                )}

                {activeTab === "reviews" && (
                    <div className="space-y-3">
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 flex items-center justify-between">
                            <div>
                                <p className="text-2xl font-black text-gray-900">{worker.overall_rating || "—"}</p>
                                <p className="text-xs text-gray-500">Overall Rating across {worker.review_count} shifts</p>
                            </div>
                            <div className="text-right">
                                <p className="text-sm font-bold text-emerald-700">{worker.on_time_pct != null ? `${Math.round(worker.on_time_pct)}%` : "100%"}</p>
                                <p className="text-xs text-gray-500">On-Time Arrival Rate</p>
                            </div>
                        </div>
                        <p className="text-xs text-gray-400 italic py-2">Detailed review comments are verified from completed borrower work orders.</p>
                    </div>
                )}
            </div>
        </div>
    );

    const [selectedSpecialty, setSelectedSpecialty] = useState<string>("all");
    const [selectedSector, setSelectedSector] = useState<string>("all");
    const [selectedProjectType, setSelectedProjectType] = useState<string>("all");

    const renderBookingRail = (isMobileTray = false) => (
        <div className={`w-full ${isMobileTray ? "p-0" : "lg:w-[380px] bg-gray-50/80 border-t lg:border-t-0 lg:border-l border-gray-200 p-5 lg:p-[25px] shrink-0"} flex flex-col justify-between`}>
            <div className="space-y-3.5">
                {/* Mobile Drawer Top Navigation */}
                {isMobileTray ? (
                    <div className="space-y-2 pb-3 border-b border-gray-100">
                        <div className="flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => setIsMobileTrayOpen(false)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
                            >
                                <ChevronLeft size={16} />
                                <span>Back to Profile</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsMobileTrayOpen(false);
                                    onClose();
                                }}
                                className="p-1 rounded-md text-gray-400 hover:text-gray-700 cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="flex items-baseline justify-between pt-1">
                            <h3 className="text-base font-black tracking-tight text-gray-900 uppercase">
                                {formatPrivacyName(worker.display_name)}
                            </h3>
                            <p className="text-sm font-black text-gray-900">
                                ${allInclusiveRate.toFixed(2)} <span className="text-[11px] font-normal text-gray-500">/ hr</span>
                            </p>
                        </div>
                    </div>
                ) : (
                    /* Desktop Header */
                    <div className="flex items-center justify-between border-b border-gray-200 pb-3">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Book This Worker</span>
                            <h3 className="text-xl font-black text-gray-900 mt-0.5">
                                ${allInclusiveRate.toFixed(2)}
                                <span className="text-xs font-semibold text-gray-500 ml-1">/ hr (All-Inclusive)</span>
                            </h3>
                        </div>
                    </div>
                )}

                {/* 1. Scope of Work / Select Booking Role */}
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-800 block">
                        {isMobileTray ? "1. Scope of Work" : "1. Select Booking Role"}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Role</span>
                            <Select
                                value={selectedRoleType}
                                onValueChange={(val) => setSelectedRoleType(val)}
                                disabled={allRoles.length === 0}
                            >
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Role" />
                                </SelectTrigger>
                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    {allRoles.map((r, idx) => (
                                        <SelectItem key={idx} value={r.type} className="text-xs font-medium cursor-pointer">
                                            {r.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div>
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Specialty</span>
                            <Select
                                value={selectedSpecialty}
                                onValueChange={setSelectedSpecialty}
                            >
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Specialty" />
                                </SelectTrigger>
                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    <SelectItem value="all" className="text-xs font-medium">Any Specialty</SelectItem>
                                    {(activeRole?.specialties || []).map((s, idx) => (
                                        <SelectItem key={idx} value={s.id || s.name} className="text-xs font-medium">
                                            {s.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div>
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Sector</span>
                            <Select
                                value={selectedSector}
                                onValueChange={setSelectedSector}
                            >
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Sector" />
                                </SelectTrigger>
                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    <SelectItem value="all" className="text-xs font-medium">Any Sector</SelectItem>
                                    {(activeRole?.sectors || ["Commercial", "Residential", "Industrial"]).map((sec, idx) => (
                                        <SelectItem key={idx} value={sec} className="text-xs font-medium">
                                            {sec}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div>
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Project Type</span>
                            <Select
                                value={selectedProjectType}
                                onValueChange={setSelectedProjectType}
                            >
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Project Type" />
                                </SelectTrigger>
                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    <SelectItem value="all" className="text-xs font-medium">Any Project Type</SelectItem>
                                    {(activeRole?.project_types || ["New Construction", "Renovation / Remodel", "Service & Repair"]).map((pt, idx) => (
                                        <SelectItem key={idx} value={pt} className="text-xs font-medium">
                                            {pt}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>

                {/* 2. Booking Type */}
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-800 block">
                        2. Booking Type
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                        <button
                            type="button"
                            onClick={() => setBookingType("short")}
                            className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[52px] ${
                                bookingType === "short" && dayCount <= 1
                                    ? "bg-primary/10 border-primary text-primary font-bold shadow-xs"
                                    : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                            }`}
                        >
                            <span className="text-[11px] font-bold leading-tight">Same-Day</span>
                            <span className="text-[9px] text-gray-500 mt-0.5 leading-tight">Short Notice</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setBookingType("short")}
                            className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[52px] ${
                                bookingType === "short" && dayCount > 1
                                    ? "bg-primary/10 border-primary text-primary font-bold shadow-xs"
                                    : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                            }`}
                        >
                            <span className="text-[11px] font-bold leading-tight">Short-Term</span>
                            <span className="text-[9px] text-gray-500 mt-0.5 leading-tight">1 week or less</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setBookingType("long")}
                            disabled={!worker.long_term_eligible}
                            className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[52px] ${
                                bookingType === "long"
                                    ? "bg-primary/10 border-primary text-primary font-bold shadow-xs"
                                    : worker.long_term_eligible
                                    ? "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                                    : "bg-gray-50 text-gray-400 border-gray-100 cursor-not-allowed opacity-60"
                            }`}
                        >
                            <span className="text-[11px] font-bold leading-tight">Long-Term</span>
                            <span className="text-[9px] text-gray-500 mt-0.5 leading-tight">1+ week</span>
                        </button>
                    </div>
                </div>

                {/* 3. Shift Details */}
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-800 block">
                        3. Shift Details
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Start Time</span>
                            <Select value={startTime} onValueChange={(val) => setStartTime(val)}>
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Start Time" />
                                </SelectTrigger>
                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    {["06:00 AM", "06:30 AM", "07:00 AM", "07:30 AM", "08:00 AM", "08:30 AM", "09:00 AM"].map((t) => (
                                        <SelectItem key={t} value={t} className="text-xs font-medium cursor-pointer">
                                            {t}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Shift Length</span>
                            <Select
                                value={String(shiftLengthHours)}
                                onValueChange={(val) => setShiftLengthHours(Number(val))}
                            >
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Shift Length" />
                                </SelectTrigger>
                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    {[4, 5, 6, 7, 8, 9, 10].filter((h) => h >= minHours).map((h) => (
                                        <SelectItem key={h} value={String(h)} className="text-xs font-medium cursor-pointer">
                                            {h} Hours
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>

                {/* 4. Select Dates */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-800">
                            {bookingType === "short" ? "4. Select Dates" : "4. Start Date (Open-Ended)"}
                        </label>
                        {bookingType === "short" && (
                            <button
                                type="button"
                                onClick={() => {
                                    setStartDate(new Date());
                                    setEndDate(new Date());
                                }}
                                className="text-[10.5px] font-semibold text-primary hover:underline cursor-pointer"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <span className="text-[10px] text-gray-500 block mb-1 font-medium">Start Date</span>
                            <DatePicker
                                value={startDate}
                                onChange={(d) => {
                                    if (d) {
                                        setStartDate(d);
                                        if (endDate < d) {
                                            setEndDate(d);
                                        }
                                    }
                                }}
                                disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
                            />
                        </div>
                        {bookingType === "short" && (
                            <div>
                                <span className="text-[10px] text-gray-500 block mb-1 font-medium">End Date</span>
                                <DatePicker
                                    value={endDate}
                                    onChange={(d) => d && setEndDate(d)}
                                    disabled={{ before: startDate }}
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Conflict Notice */}
                {(() => {
                    if (bookingType === "long" && worker.conflict_dates && worker.conflict_dates.length > 0) {
                        return (
                            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                                <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                <span>Worker has {worker.conflict_dates.length} pre-booked single date(s) during long-term placement you must accommodate.</span>
                            </div>
                        );
                    }
                    if (isConflictBlocked) {
                        return (
                            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-800">
                                <AlertTriangle size={14} className="text-red-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold text-red-900">Unavailable on Selected Dates</p>
                                    <p className="mt-0.5 text-[10.5px]">Worker has {conflictingSelectedDates.length} confirmed commitment(s) in this range. Please adjust dates.</p>
                                </div>
                            </div>
                        );
                    }
                    return null;
                })()}

                {/* 5. Summary Card */}
                <div className="bg-white rounded-xl p-3.5 border border-gray-200 space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-gray-600">
                        <CalendarIcon size={14} className="text-gray-400" />
                        <span>Selected Shifts: <strong className="text-gray-900">{bookingType === "short" ? `${dayCount} Days` : "Weekly Baseline"}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-600">
                        <Briefcase size={14} className="text-gray-400" />
                        <span>Shift Length: <strong className="text-gray-900">{bookingType === "short" ? `${shiftLengthHours} Hours/Day` : "40 Hours/Week"}</strong></span>
                    </div>
                    <div className="flex items-baseline justify-between font-black text-gray-900 pt-2 border-t border-gray-100 text-sm">
                        <span className="text-base font-extrabold">Estimated Total:</span>
                        <span className="text-lg font-black text-primary">${estimatedTotal.toFixed(2)}</span>
                    </div>
                </div>
            </div>

            {/* Bottom Pinned CTA */}
            <div className="pt-3">
                <Button
                    onClick={handleAddToCart}
                    disabled={isAdding || isInCart || allRoles.length === 0 || isConflictBlocked}
                    className="w-full h-12 text-sm font-bold tracking-wide uppercase rounded-xl shadow-md cursor-pointer flex items-center justify-center gap-2 disabled:cursor-not-allowed bg-primary hover:bg-primary/90 text-white"
                >
                    {isAdding ? (
                        <>
                            <Loader2 size={16} className="animate-spin" />
                            <span>Adding to Cart...</span>
                        </>
                    ) : isConflictBlocked ? (
                        <>
                            <AlertTriangle size={16} />
                            <span>Unavailable on Selected Dates</span>
                        </>
                    ) : isInCart ? (
                        <>
                            <CheckCircle2 size={16} />
                            <span>Already in Cart</span>
                        </>
                    ) : (
                        <>
                            <ShoppingCart size={16} />
                            <span>{isMobileTray ? "Add to Cart" : "Add to Booking Cart"}</span>
                        </>
                    )}
                </Button>
            </div>
        </div>
    );

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="w-[calc(100%-2rem)] sm:w-full sm:max-w-4xl !p-0 overflow-hidden rounded-2xl sm:rounded-3xl border border-gray-200 bg-white shadow-2xl flex flex-col lg:flex-row h-[88vh] sm:h-[85vh] max-h-[800px]">
                <DialogTitle className="sr-only">Worker Profile — {worker.display_name}</DialogTitle>
                <DialogDescription className="sr-only">Detailed profile and booking rail for {worker.display_name}</DialogDescription>

                {/* Desktop 60% Left Pane / Mobile Vetting */}
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div className="flex-1 p-4 sm:p-5 lg:p-[25px] flex flex-col min-h-0 overflow-y-auto">
                        {renderVettingPane()}
                    </div>

                    {/* Mobile Bottom Booking Bar - Full bleed footer */}
                    <div className="lg:hidden border-t border-gray-200 bg-white px-5 py-3 flex items-center justify-between shrink-0 shadow-lg">
                        <div>
                            <p className="text-base font-extrabold text-gray-900 leading-none">${allInclusiveRate.toFixed(2)} / hr</p>
                            <p className="text-[10px] text-gray-500 font-medium mt-0.5">All-Inclusive Rate</p>
                        </div>
                        <Button
                            onClick={() => setIsMobileTrayOpen(true)}
                            className="font-bold text-xs h-10 px-6 rounded-xl cursor-pointer shadow-sm bg-primary hover:bg-primary/90 text-white"
                        >
                            Book Worker
                        </Button>
                    </div>
                </div>

                {/* Desktop 40% Right Sticky Rail */}
                <div className="hidden lg:flex">
                    {renderBookingRail(false)}
                </div>

                {/* Mobile Slide-Up Tray Modal */}
                {isMobileTrayOpen && (
                    <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end">
                        <div className="w-full bg-white rounded-t-[28px] p-5 max-h-[92vh] overflow-y-auto space-y-4 relative shadow-2xl animate-in slide-in-from-bottom duration-200">
                            <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto -mt-1 mb-2 shrink-0" />
                            {renderBookingRail(true)}
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
