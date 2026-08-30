"use client";

import { forwardRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PixelatedImage } from "@/components/ui/pixelated-image";
import { QuickCalendarPopover } from "@/components/marketplace/quick-calendar-popover";
import {
    Star, Heart, MessageSquare, MoreVertical,
    Check, X, User
} from "lucide-react";

export interface WorkerRole {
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

export interface WorkerData {
    id: string;
    user_id: string;
    display_name: string;
    photo_url: string | null;
    home_zip_code: string | null;
    lender_city?: string | null;
    lender_state?: string | null;
    primary_role: WorkerRole | null;
    secondary_roles: WorkerRole[];
    certifications: {
        id: string;
        name: string;
        credential_type?: string;
        expiration_date: string | null;
        document_url: string | null;
    }[];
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
    conflict_dates?: string[];
    minimum_shift_length_hours: number | null;
    start_date: string | null;
    end_date: string | null;
    blocked_dates?: string[] | null;
    distance: number | null;
    lender_company_id: string | null;
    lender_break_policy: string | null;
    lender_lunch_policy: string | null;
    lender_insurances: any;
    fulfillment_score: number | null;
    reliable_partner: boolean;
}

export interface MarketplaceWorkerCardProps {
    worker: WorkerData;
    isFav: boolean;
    isInCart: boolean;
    isAdding?: boolean;
    searchQuery?: string;
    selectedSectors?: string[];
    selectedProjectTypes?: string[];
    selectedSpecialties?: string[];
    selectedCertifications?: string[];
    onFavorite: (e: React.MouseEvent) => void;
    onDm: (e: React.MouseEvent) => void;
    onViewProfile: (e: React.MouseEvent) => void;
}

const formatPrivacyName = (name: string) => {
    if (!name) return "";
    const parts = name.trim().split(" ");
    if (parts.length <= 1) return name;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

const formatRate = (rate: number) => `$${(rate * 1.30).toFixed(2)}`;

function getInitials(name: string) {
    return name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
}

function Avatar({ photoUrl, name }: { photoUrl: string | null; name: string }) {
    return (
        <div className="h-14 w-14 rounded-full bg-gray-800 text-white font-bold text-sm border-2 border-white shadow-sm overflow-hidden shrink-0 relative">
            {photoUrl ? (
                <PixelatedImage src={photoUrl} alt={name} sampleSize={12} className="w-full h-full" />
            ) : (
                <div className="w-full h-full flex items-center justify-center">{getInitials(name)}</div>
            )}
        </div>
    );
}

function getCredentialIcon(type?: string) {
    switch (type) {
        case "license": return "🏛️";
        case "trade_cert": return "📜";
        case "training_cert": return "🎓";
        case "equipment": return "🚜";
        case "designation": return "🔰";
        default: return "🛡️";
    }
}

export const MarketplaceWorkerCard = forwardRef<HTMLDivElement, MarketplaceWorkerCardProps>(
    (
        {
            worker,
            isFav,
            isInCart,
            searchQuery = "",
            selectedSectors = [],
            selectedProjectTypes = [],
            selectedSpecialties = [],
            selectedCertifications = [],
            onFavorite,
            onDm,
            onViewProfile,
        },
        ref
    ) => {
        // --- 1. SEARCH MATCHING LOGIC (Card 1 vs Card 2 vs Card 3 in §5.1) ---
        const primary = worker.primary_role;
        const secondaries = worker.secondary_roles || [];

        // Check if secondary role matches search criteria
        const matchedSecondaryIndex = secondaries.findIndex((r) => {
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                if (r.role_name.toLowerCase().includes(q) || r.trade_name.toLowerCase().includes(q)) return true;
                if ((r.specialties || []).some((s) => s.name.toLowerCase().includes(q))) return true;
            }
            return false;
        });

        const isSecondaryMatch = matchedSecondaryIndex !== -1;
        const displayPrimary = isSecondaryMatch ? secondaries[matchedSecondaryIndex] : primary;
        const displaySecondaries = isSecondaryMatch
            ? primary ? [primary, ...secondaries.filter((_, idx) => idx !== matchedSecondaryIndex)] : secondaries.filter((_, idx) => idx !== matchedSecondaryIndex)
            : secondaries;

        const isPrimaryMatch = !isSecondaryMatch && Boolean(searchQuery && primary && (
            primary.role_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            primary.trade_name.toLowerCase().includes(searchQuery.toLowerCase())
        ));

        // Location formatting
        const locationStr = worker.lender_city && worker.lender_state
            ? `${worker.lender_city}, ${worker.lender_state}`
            : worker.home_zip_code
            ? `Zip ${worker.home_zip_code}`
            : "MN / WI Region";

        // Sectors & Project Types
        const sectors = displayPrimary?.sectors ? [...displayPrimary.sectors] : [];
        const projectTypes = displayPrimary?.project_types ? [...displayPrimary.project_types] : [];
        const specialties = displayPrimary?.specialties || [];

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

        // Front-load matched credentials to Index 0
        const certs = [...(worker.certifications || [])];
        if (searchQuery) {
            certs.sort((a, b) => {
                const aMatch = a.name.toLowerCase().includes(searchQuery.toLowerCase());
                const bMatch = b.name.toLowerCase().includes(searchQuery.toLowerCase());
                return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
            });
        }

        const visibleSpecialties = specialties.slice(0, 2);
        const hiddenSpecialtiesCount = specialties.length - visibleSpecialties.length;

        const visibleCerts = certs.slice(0, 2);
        const hiddenCertsCount = certs.length - visibleCerts.length;

        return (
            <Card
                ref={ref}
                noPadding={true}
                className="p-5 border-slate-200/80 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer hover:border-blue-500/40 group relative bg-white rounded-2xl flex flex-col justify-between h-full"
                onClick={onViewProfile}
            >
                {/* Top-Right Action Menu */}
                <div className="absolute top-4 right-4 z-30" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus:outline-none cursor-pointer"
                                aria-label="Worker options"
                            >
                                <MoreVertical size={16} />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenuItem
                                onSelect={(e) => {
                                    e.preventDefault();
                                    onFavorite(e as any);
                                }}
                                className="cursor-pointer"
                            >
                                <Heart className={`mr-2 h-4 w-4 ${isFav ? "fill-red-500 text-red-500" : ""}`} />
                                {isFav ? "Unsave Worker" : "Save Worker"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={(e) => {
                                    e.preventDefault();
                                    onDm(e as any);
                                }}
                                className="cursor-pointer"
                            >
                                <MessageSquare className="mr-2 h-4 w-4" /> Message Lender
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                <div className="space-y-3.5">
                    {/* ── ROW 1: Identity & Location ── */}
                    <div className="flex items-start gap-3.5 pr-8">
                        <Avatar photoUrl={worker.photo_url} name={worker.display_name} />
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-base text-slate-900 group-hover:text-blue-600 transition-colors leading-tight truncate">
                                {formatPrivacyName(worker.display_name)}
                            </h3>
                            <p className="text-xs font-semibold text-slate-700 mt-0.5 truncate">
                                {displayPrimary?.role_name || worker.trade || "Tradesperson"}
                                {isSecondaryMatch && <span className="text-[10px] text-slate-500 font-normal ml-1">(2nd)</span>}
                                {displayPrimary?.years_of_experience ? ` • ${displayPrimary.years_of_experience} yrs exp` : ""}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 truncate">
                                <span>📍</span>
                                <span>{locationStr}</span>
                            </p>
                        </div>
                    </div>

                    {/* ── ROW 2: Rating, Shifts & Quick Calendar Button ── */}
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                        <div className="flex items-center gap-1.5 font-medium text-slate-700">
                            {worker.overall_rating ? (
                                <>
                                    <Star size={13} className="fill-amber-400 text-amber-400" />
                                    <span className="font-bold text-slate-900">{worker.overall_rating}</span>
                                    <span className="text-slate-400">({worker.review_count})</span>
                                    <span className="text-slate-300">•</span>
                                </>
                            ) : (
                                <>
                                    <span className="text-slate-500 font-medium">New Professional</span>
                                    <span className="text-slate-300">•</span>
                                </>
                            )}
                            <span className="font-semibold text-slate-800">{worker.shifts_worked || 0} Shifts</span>
                        </div>

                        <div onClick={(e) => e.stopPropagation()}>
                            <QuickCalendarPopover
                                workerName={worker.display_name}
                                blockedDates={worker.blocked_dates}
                                conflictDates={worker.conflict_dates}
                                startDate={worker.start_date}
                                endDate={worker.end_date}
                            />
                        </div>
                    </div>

                    {/* ── ROW 3: Sector & Project Type Pills ── */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 font-medium">
                        {sectors.length > 0 ? (
                            sectors.map((sec, idx) => {
                                const isMatch = searchQuery && sec.toLowerCase().includes(searchQuery.toLowerCase());
                                return (
                                <span
                                    key={`sec-${idx}`}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10.5px] ${isMatch ? "bg-amber-100 text-amber-900 border border-amber-300" : "bg-slate-100 text-slate-700"}`}
                                >
                                    {isMatch ? "★ " : ""}{sec === "Commercial" ? "🏢 Commercial" : sec === "Residential" ? "🏠 Residential" : "🏭 Industrial"}
                                </span>
                            )})
                        ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 text-slate-500 text-[10.5px] border border-slate-100">
                                🌐 Open Sector
                            </span>
                        )}
                        {projectTypes.length > 0 && (() => {
                            const isMatch = searchQuery && projectTypes.some(pt => pt.toLowerCase().includes(searchQuery.toLowerCase()));
                            return (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10.5px] border ${isMatch ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-blue-50 text-blue-800 border-blue-100"}`}>
                                {isMatch ? "★ " : ""}🏗️ {projectTypes.join(" / ")}
                            </span>
                        )})()}
                    </div>

                    {/* ── ROW 4: Specialties Slot with Overflow ── */}
                    <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Specialties</p>
                        <div className="flex flex-wrap gap-1.5 items-center min-h-[22px]">
                            {visibleSpecialties.length > 0 ? (
                                visibleSpecialties.map((s, idx) => (
                                    <span
                                        key={idx}
                                        className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                                    >
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                        <span className="truncate max-w-[130px]">{s.name}</span>
                                    </span>
                                ))
                            ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] text-slate-500 bg-slate-50 border border-slate-100">
                                    Standard trade scope
                                </span>
                            )}
                            {hiddenSpecialtiesCount > 0 && (
                                <TooltipProvider>
                                    <Tooltip delayDuration={200}>
                                        <TooltipTrigger asChild>
                                            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-full cursor-help">
                                                +{hiddenSpecialtiesCount} more
                                            </span>
                                        </TooltipTrigger>
                                        <TooltipContent className="bg-slate-900 text-white p-2 text-xs rounded-lg space-y-1 max-w-[200px]" side="bottom">
                                            {specialties.slice(2).map((s, idx) => (
                                                <div key={idx} className="truncate">• {s.name}</div>
                                            ))}
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            )}
                        </div>
                    </div>

                    {/* ── ROW 5: Matched / Verified Credentials Slot ── */}
                    <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Credentials</p>
                        <div className="flex flex-wrap gap-1.5 items-center min-h-[22px]">
                            {visibleCerts.length > 0 ? (
                                visibleCerts.map((c, idx) => {
                                    const isMatch = searchQuery && c.name.toLowerCase().includes(searchQuery.toLowerCase());
                                    return (
                                    <span
                                        key={idx}
                                        className={`inline-flex items-center gap-1 text-[10.5px] font-medium px-2.5 py-0.5 rounded-full border ${isMatch ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-blue-50 text-blue-900 border-blue-200/70"}`}
                                    >
                                        <span>{getCredentialIcon(c.credential_type)}</span>
                                        <span className="truncate max-w-[130px]">{isMatch ? "★ " : ""}{c.name}</span>
                                    </span>
                                )})
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium text-emerald-800 bg-emerald-50/80 border border-emerald-200/60">
                                    🛡️ Verified ID & Insurance
                                </span>
                            )}
                            {hiddenCertsCount > 0 && (
                                <TooltipProvider>
                                    <Tooltip delayDuration={200}>
                                        <TooltipTrigger asChild>
                                            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-full cursor-help">
                                                +{hiddenCertsCount} more
                                            </span>
                                        </TooltipTrigger>
                                        <TooltipContent className="bg-slate-900 text-white p-2 text-xs rounded-lg space-y-1 max-w-[220px]" side="bottom">
                                            {certs.slice(2).map((c, idx) => (
                                                <div key={idx} className="flex items-center gap-1 text-[11px] truncate">
                                                    <span>{getCredentialIcon(c.credential_type)}</span>
                                                    <span>{c.name}</span>
                                                </div>
                                            ))}
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            )}
                        </div>
                    </div>

                    {/* ── ROW 6: Secondary Roles ── */}
                    {displaySecondaries.length > 0 && (
                        <div className="border-t border-slate-100 pt-2 space-y-1">
                            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                                {isSecondaryMatch ? "Primary Role" : "Secondary Roles"}
                            </p>
                            <div className="space-y-0.5">
                                {displaySecondaries.slice(0, 1).map((sr, idx) => (
                                    <p key={idx} className="text-[11.5px] text-slate-700 font-medium truncate">
                                        {isSecondaryMatch ? "" : "↳ "}<strong className="text-slate-900 font-semibold">{sr.role_name}</strong> ({sr.trade_name}) • {sr.years_of_experience} yr{sr.years_of_experience !== 1 ? "s" : ""}
                                        {!isSecondaryMatch && displaySecondaries.length > 1 && <span className="text-blue-600 font-bold ml-1 text-[10px]">(+{displaySecondaries.length - 1} more)</span>}
                                    </p>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* ── FOOTER CONTAINER (Rows 7 & 8) ── */}
                <div className="space-y-3 pt-3 border-t border-slate-100 mt-4">
                    {/* ── ROW 7: Model Eligibility Badge Row ── */}
                    <div className="flex items-center justify-between text-[11px] font-semibold px-0.5">
                        <span className={worker.same_day_opt_in ? "text-emerald-700 flex items-center gap-1" : "text-slate-300 line-through flex items-center gap-1"}>
                            {worker.same_day_opt_in ? <Check size={13} className="text-emerald-600" /> : <X size={13} />}
                            Same-Day
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="text-blue-700 flex items-center gap-1">
                            <Check size={13} className="text-blue-600" />
                            Short-Term
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className={worker.long_term_eligible ? "text-indigo-700 flex items-center gap-1" : "text-slate-300 line-through flex items-center gap-1"}>
                            {worker.long_term_eligible ? <Check size={13} className="text-indigo-600" /> : <X size={13} />}
                            Long-Term
                        </span>
                    </div>

                    {/* ── ROW 8: Rate & Action CTA ── */}
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                        <div>
                            <p className="text-xl font-extrabold text-slate-900 leading-none">
                                {formatRate(worker.hourly_rate)}
                                <span className="text-xs font-semibold text-slate-500 ml-1">/hr</span>
                            </p>
                            <p className="text-[10px] text-slate-400 font-medium mt-1">All-Inclusive Rate</p>
                        </div>
                        <Button
                            size="sm"
                            className="font-semibold text-xs h-9 px-5 rounded-full shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                            onClick={(e) => {
                                e.stopPropagation();
                                onViewProfile(e);
                            }}
                        >
                            <User size={14} />
                            <span>View Profile</span>
                        </Button>
                    </div>
                </div>
            </Card>
        );
    }
);

MarketplaceWorkerCard.displayName = "MarketplaceWorkerCard";
