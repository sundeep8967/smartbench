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
    Zap, Clock, Briefcase, User
} from "lucide-react";
import { formatSectorName, formatProjectTypeName } from "@/lib/utils/format-trade-scope";
import { formatCityState } from "@/lib/utils/format-location";

export interface WorkerRole {
    id: string;
    trade_id?: string;
    trade_name: string;
    role_id?: string;
    role_name: string;
    years_of_experience: number;
    average_rating: number | null;
    sectors?: string[];
    sector_years?: Record<string, string>;
    project_types?: string[];
    project_type_years?: Record<string, string>;
    specialties?: { id: string; name: string }[];
    specialty_years?: Record<string, string>;
}

export interface WorkerData {
    id: string;
    user_id: string;
    display_name: string;
    full_name?: string;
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
        cert_number?: string | null;
        issuing_org?: string | null;
        expiration_date: string | null;
        document_url: string | null;
    }[];
    trade: string | null;
    skills: string[] | null;
    tools_equipment: string | null;
    about_me?: string | null;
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
    available_dates?: string[];
    minimum_shift_length_hours: number | null;
    start_date: string | null;
    end_date: string | null;
    blocked_dates?: string[] | null;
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
    company_name?: string | null;
    fulfillment_score: number | null;
    reliable_partner: boolean;
    earliest_start_time?: string | null;
    latest_end_time?: string | null;
    overtime_available?: boolean | null;
    travel_radius_miles?: number | null;
    lat?: number | null;
    lng?: number | null;
    match_type?: 'best' | 'possible';
    lender_business_hours_start?: string | null;
    lender_business_hours_end?: string | null;
    lender_quiet_hours_start?: string | null;
    lender_quiet_hours_end?: string | null;
    lender_timezone?: string | null;
    same_day_notice_hours?: number | null;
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
    selectedRoles?: string[];
    selectedRoleIds?: string[];
    onFavorite: (e: React.MouseEvent) => void;
    onDm: (e: React.MouseEvent) => void;
    onViewProfile: (e: React.MouseEvent) => void;
}

const toTitleCase = (str: string) => {
    return str.replace(/\b\w/g, (char) => char.toUpperCase());
};

const ACRONYMS = new Set([
    "OSHA", "EPA", "CPR", "CDL", "HVAC", "ASE", "NATE", "NCCER", "ID", "MN", "WI",
    "ASSE", "CBPA", "MGPHO", "GPD", "CCC", "CCCS", "CPD", "CPDT"
]);

export function formatPillTitle(text: string): string {
    if (!text) return "";
    const trimmed = text.trim();

    // Check if the string has any lowercase letters (already mixed/title case)
    const hasLower = /[a-z]/.test(trimmed);

    if (hasLower) {
        // Already in Title Case or mixed case. Preserve it, but ensure known acronyms are uppercase
        return trimmed.replace(/\b([a-zA-Z]+)\b/g, (match) => {
            const upper = match.toUpperCase();
            if (ACRONYMS.has(upper)) return upper;
            return match;
        });
    }

    // If the string is in ALL CAPS (e.g., "SEWER & WATER SERVICE", "PIPEFITTER", "DRAIN TECHNICIAN", "OSHA 10")
    // Convert to Title Case while preserving known acronyms
    return trimmed
        .toLowerCase()
        .replace(/\b([a-zA-Z]+)\b/g, (match) => {
            const upper = match.toUpperCase();
            if (ACRONYMS.has(upper)) return upper;
            return match.charAt(0).toUpperCase() + match.slice(1);
        });
}

const formatPrivacyName = (name: string) => {
    if (!name) return "Worker";
    const cleaned = name.trim();
    const parts = cleaned.split(/\s+/);
    if (parts.length <= 1) {
        return toTitleCase(parts[0]);
    }
    const firstName = toTitleCase(parts[0]);
    const lastPart = parts[parts.length - 1];
    const initial = lastPart.charAt(0).toUpperCase();
    return `${firstName} ${initial}.`;
};

const formatRate = (rate: number) => `$${Math.round(rate * 1.30)}`;

function getInitials(name: string) {
    return name
        .split(/\s+/)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
}

function Avatar({ photoUrl, name }: { photoUrl: string | null; name: string }) {
    return (
        <div className="h-14 w-14 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm ring-1 ring-slate-200/80 shadow-xs overflow-hidden shrink-0 relative flex items-center justify-center">
            {photoUrl ? (
                <PixelatedImage src={photoUrl} alt={name} sampleSize={12} className="w-full h-full object-cover" />
            ) : (
                <span className="text-slate-600 font-semibold text-sm">{getInitials(name)}</span>
            )}
        </div>
    );
}

interface PillItem {
    id: string;
    label: string;
    isMatch: boolean;
}

interface PillCategorySectionProps {
    title: string;
    items: PillItem[];
    emptyFallback?: string;
    maxVisible?: number;
}

function PillCategorySection({
    title,
    items,
    emptyFallback = "None",
    maxVisible = 3,
}: PillCategorySectionProps) {
    // Sort items so matches come first
    const sorted = [...items].sort((a, b) => {
        if (a.isMatch === b.isMatch) return 0;
        return a.isMatch ? -1 : 1;
    });

    // Pure JS-controlled visibility: show up to maxVisible items, then a "+n More" pill.
    // Do NOT use CSS max-h/overflow-hidden clipping — that hides items without counting them.
    const visibleItems = sorted.slice(0, maxVisible);
    const hiddenItems = sorted.slice(maxVisible);

    return (
        <div className="space-y-1">
            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                {title}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 min-h-[22px]">
                {visibleItems.length > 0 ? (
                    visibleItems.map((item, idx) => (
                        <span
                            key={`${item.id}-${idx}`}
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] tracking-wide transition-colors ${item.isMatch
                                    ? "bg-blue-50/90 text-blue-700 border border-blue-300 font-semibold shadow-xs"
                                    : "bg-white text-slate-600 border border-slate-200/90 font-medium"
                                }`}
                        >
                            {item.isMatch && <span className="mr-1 text-[11px] leading-none">☆</span>}
                            <span className="truncate max-w-[140px]">{item.label}</span>
                        </span>
                    ))
                ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-medium text-slate-500 bg-white border border-slate-200/70">
                        {emptyFallback}
                    </span>
                )}

                {hiddenItems.length > 0 && (
                    <TooltipProvider>
                        <Tooltip delayDuration={150}>
                            <TooltipTrigger asChild>
                                <span
                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold text-blue-600 bg-blue-50/80 border border-blue-200 hover:bg-blue-100/70 transition-colors cursor-pointer"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    +{hiddenItems.length} More
                                </span>
                            </TooltipTrigger>
                            <TooltipContent
                                className="bg-slate-900 text-white p-2.5 text-xs rounded-xl shadow-xl space-y-1 max-w-[220px] z-50"
                                side="bottom"
                                align="start"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <p className="font-bold text-[10.5px] text-slate-400 pb-1 border-b border-slate-800 uppercase tracking-wider">
                                    Additional {title}
                                </p>
                                {hiddenItems.map((item, idx) => (
                                    <div key={idx} className="flex items-center gap-1.5 text-[11px] truncate">
                                        <span className="text-slate-400">•</span>
                                        <span className={item.isMatch ? "text-blue-300 font-semibold" : "text-slate-200"}>
                                            {item.isMatch ? "☆ " : ""}{item.label}
                                        </span>
                                    </div>
                                ))}
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )}
            </div>
        </div>
    );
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
            selectedRoles = [],
            selectedRoleIds = [],
            onFavorite,
            onDm,
            onViewProfile,
        },
        ref
    ) => {
        // --- 1. SEARCH & FILTER MATCHING ENGINE ---
        const cleanQuery = searchQuery.trim().toLowerCase();

        const isTermMatch = (text: string, id?: string, extraKeywords: string[] = []): boolean => {
            if (!text && !id) return false;
            const lowerText = (text || "").toLowerCase();

            // Match text search query
            if (cleanQuery && (lowerText.includes(cleanQuery) || extraKeywords.some(k => k.toLowerCase().includes(cleanQuery)))) {
                return true;
            }

            // Match selectedSectors
            if (selectedSectors.some(s => lowerText.includes(s.toLowerCase()) || s.toLowerCase().includes(lowerText))) {
                return true;
            }

            // Match selectedProjectTypes
            if (selectedProjectTypes.some(pt => lowerText.includes(pt.toLowerCase()) || pt.toLowerCase().includes(lowerText))) {
                return true;
            }

            // Match selectedSpecialties
            if (selectedSpecialties.some(sp => (id && sp === id) || lowerText.includes(sp.toLowerCase()) || sp.toLowerCase().includes(lowerText))) {
                return true;
            }

            // Match selectedCertifications
            if (selectedCertifications.some(c => (id && c === id) || lowerText.includes(c.toLowerCase()) || c.toLowerCase().includes(lowerText))) {
                return true;
            }

            // Match selectedRoles
            if (selectedRoles.some(r => lowerText.includes(r.toLowerCase()) || r.toLowerCase().includes(lowerText))) {
                return true;
            }

            // Match selectedRoleIds
            if (id && selectedRoleIds.includes(id)) {
                return true;
            }

            return false;
        };

        const primary = worker.primary_role;
        const secondaries = worker.secondary_roles || [];

        // Check if secondary role matches criteria (Card State 3)
        const matchedSecondaryIndex = secondaries.findIndex((r) => {
            if (isTermMatch(r.role_name, r.role_id || r.id, [r.trade_name])) return true;
            if ((r.specialties || []).some(s => isTermMatch(s.name, s.id))) return true;
            return false;
        });

        const isSecondaryMatch = matchedSecondaryIndex !== -1;
        const displayRole = isSecondaryMatch ? secondaries[matchedSecondaryIndex] : primary;

        // Location formatting
        const formattedLocation = formatCityState(worker.lender_city, worker.lender_state);
        const locationStr = formattedLocation
            ? formattedLocation
            : worker.home_zip_code
                ? `Zip ${worker.home_zip_code}`
                : "Minneapolis, MN";

        // Display years of experience
        const displayExp = displayRole?.years_of_experience || (isSecondaryMatch ? 1 : 10);

        // --- 2. PILL DATA PREPARATION ---
        // Category 1: Sector & Project Type
        const sectorItems: PillItem[] = [];
        const rawSectors = (displayRole?.sectors && displayRole.sectors.length > 0)
            ? displayRole.sectors
            : (worker.primary_role?.sectors && worker.primary_role.sectors.length > 0)
                ? worker.primary_role.sectors
                : ["Commercial", "Residential"];

        rawSectors.forEach((sec, idx) => {
            const formattedSec = formatSectorName(sec);
            const label = formatPillTitle(formattedSec);
            sectorItems.push({
                id: `sec-${idx}`,
                label,
                isMatch: isTermMatch(label, undefined, [sec]),
            });
        });

        const rawProjectTypes = displayRole?.project_types || worker.primary_role?.project_types || [];
        rawProjectTypes.forEach((pt, idx) => {
            const formattedPt = formatProjectTypeName(pt);
            const label = formatPillTitle(formattedPt);
            sectorItems.push({
                id: `pt-${idx}`,
                label,
                isMatch: isTermMatch(label, undefined, [pt]),
            });
        });

        // Category 2: Specialties
        const specialtyItems: PillItem[] = [];
        const rawSpecialties = (displayRole?.specialties && displayRole.specialties.length > 0)
            ? displayRole.specialties
            : (worker.primary_role?.specialties && worker.primary_role.specialties.length > 0)
                ? worker.primary_role.specialties
                : [];

        if (rawSpecialties.length > 0) {
            rawSpecialties.forEach((sp) => {
                const label = formatPillTitle(sp.name);
                specialtyItems.push({
                    id: sp.id || sp.name,
                    label,
                    isMatch: isTermMatch(label, sp.id),
                });
            });
        } else {
            specialtyItems.push({
                id: "std-spec",
                label: "Standard Trade Scope",
                isMatch: false,
            });
        }

        // Category 3: Credentials
        const certItems: PillItem[] = [];
        const rawCerts = worker.certifications || [];
        if (rawCerts.length > 0) {
            rawCerts.forEach((c) => {
                const label = formatPillTitle(c.name);
                certItems.push({
                    id: c.id || c.name,
                    label,
                    isMatch: isTermMatch(label, c.id),
                });
            });
        } else {
            certItems.push({
                id: "verified-cred",
                label: "Verified ID & Insurance",
                isMatch: false,
            });
        }

        return (
            <Card
                ref={ref}
                noPadding={true}
                className="p-5 border-slate-200/90 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer hover:border-blue-500/40 group relative bg-white rounded-2xl flex flex-col justify-between h-full"
                onClick={onViewProfile}
            >
                {/* Top-Right Action Menu */}
                <div className="absolute top-4 right-4 z-30" onClick={(e) => e.stopPropagation()}>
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
                    {/* ── ROW 1: Identity, Dynamic Role & Location ── */}
                    <div className="flex items-start gap-3.5 pr-6">
                        <Avatar photoUrl={worker.photo_url} name={worker.display_name} />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <h3 className="font-bold text-lg text-slate-900 group-hover:text-blue-600 transition-colors leading-tight truncate">
                                    {formatPrivacyName(worker.display_name)}
                                </h3>
                                {worker.match_type === 'possible' ? (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                        Possible Match
                                    </span>
                                ) : null}
                            </div>

                            {/* Role Line: Master Plumber vs Framing Carpenter (2nd) */}
                            <p className="text-sm font-bold text-slate-900 mt-0.5 truncate flex items-center">
                                <span>{displayRole?.role_name || worker.trade || "Tradesperson"}</span>
                                {isSecondaryMatch && (
                                    <span className="text-xs font-normal text-slate-400 ml-1.5">
                                        (2nd)
                                    </span>
                                )}
                            </p>

                            <p className="text-xs text-slate-500 mt-0.5 truncate font-normal">
                                {locationStr}
                            </p>
                        </div>
                    </div>

                    {/* ── ROW 2: Experience, Rating, Shifts & Calendar Popover Icon ── */}
                    <div className="flex items-center gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600 font-medium">
                        <span className="font-bold text-slate-900">{displayExp} yrs</span>
                        <span className="text-slate-300">•</span>
                        {worker.overall_rating ? (
                            <>
                                <span className="font-bold text-slate-900 flex items-center gap-0.5">
                                    {worker.overall_rating} <span className="text-slate-400 font-normal">☆</span>
                                </span>
                                <span className="text-slate-300">•</span>
                            </>
                        ) : (
                            <>
                                <span className="font-bold text-slate-900 flex items-center gap-0.5">
                                    — <span className="text-slate-400 font-normal">☆</span>
                                </span>
                                <span className="text-slate-300">•</span>
                            </>
                        )}
                        <span className="font-bold text-slate-900">{worker.shifts_worked ?? 0} {(worker.shifts_worked ?? 0) === 1 ? "Shift" : "Shifts"}</span>
                        <span className="text-slate-300">•</span>
                        <div onClick={(e) => e.stopPropagation()} className="inline-flex items-center">
                            <QuickCalendarPopover
                                variant="icon"
                                workerName={worker.display_name}
                                blockedDates={worker.blocked_dates}
                                conflictDates={worker.conflict_dates}
                                availableDates={worker.available_dates}
                                startDate={worker.start_date}
                                endDate={worker.end_date}
                                sameDayOptIn={worker.same_day_opt_in}
                                lenderBusinessHoursStart={worker.lender_business_hours_start}
                                lenderBusinessHoursEnd={worker.lender_business_hours_end}
                                lenderQuietHoursStart={worker.lender_quiet_hours_start}
                                lenderQuietHoursEnd={worker.lender_quiet_hours_end}
                                lenderTimezone={worker.lender_timezone}
                                sameDayNoticeHours={worker.same_day_notice_hours}
                                earliestStartTime={worker.earliest_start_time}
                                latestEndTime={worker.latest_end_time}
                                minimumShiftLengthHours={worker.minimum_shift_length_hours}
                            />
                        </div>
                    </div>

                    {/* ── ROW 3: Category 1 - SECTOR & PROJECT TYPE ── */}
                    <PillCategorySection
                        title="SECTOR & PROJECT TYPE"
                        items={sectorItems}
                        emptyFallback="Commercial"
                        maxVisible={3}
                    />

                    {/* ── ROW 4: Category 2 - SPECIALTIES ── */}
                    <PillCategorySection
                        title="SPECIALTIES"
                        items={specialtyItems}
                        emptyFallback="Standard Trade Scope"
                        maxVisible={3}
                    />

                    {/* ── ROW 5: Category 3 - CREDENTIALS ── */}
                    <PillCategorySection
                        title="CREDENTIALS"
                        items={certItems}
                        emptyFallback="Verified ID & Insurance"
                        maxVisible={3}
                    />

                    {/* ── ROW 6: Role Inversion (SECONDARY ROLES vs PRIMARY ROLE) ── */}
                    <div className="border-t border-slate-100 pt-2 min-h-[44px] flex flex-col justify-center">
                        <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">
                            {isSecondaryMatch ? "PRIMARY ROLE" : "SECONDARY ROLES"}
                        </p>
                        {isSecondaryMatch ? (
                            <p className="text-xs text-slate-700 font-normal truncate">
                                <span className="font-semibold text-slate-900">{primary?.role_name || worker.trade || "Tradesperson"}</span>
                                <span className="text-slate-500"> ({primary?.trade_name || worker.trade || "Trade"}) • {primary?.years_of_experience || 10} yrs</span>
                            </p>
                        ) : secondaries.length > 0 ? (
                            <div className="space-y-0.5">
                                {secondaries.slice(0, 2).map((sr, idx) => (
                                    <p key={idx} className="text-xs text-slate-700 font-normal truncate">
                                        <span className="font-semibold text-slate-900">{sr.role_name}</span>
                                        <span className="text-slate-500"> • {sr.years_of_experience || 1} {sr.years_of_experience === 1 ? "yr" : "yrs"}</span>
                                        {idx === 1 && secondaries.length > 2 && (
                                            <span className="text-blue-600 font-medium text-[10px] ml-1">
                                                (+{secondaries.length - 2} more)
                                            </span>
                                        )}
                                    </p>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-slate-400 font-medium italic">None</p>
                        )}
                    </div>
                </div>

                {/* ── FOOTER CONTAINER: Availability Bar & Rate CTA ── */}
                <div className="space-y-3 pt-3 border-t border-slate-100 mt-3">
                    {/* Availability Badges */}
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 pt-0.5">
                        <span className={`inline-flex items-center gap-1.5 ${worker.same_day_opt_in ? "text-slate-700 font-medium" : "text-slate-400"}`}>
                            <Zap size={13} className={worker.same_day_opt_in ? "text-blue-600" : "text-slate-400"} />
                            <span>Same-Day</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                            <Clock size={13} className="text-slate-500" />
                            <span>Short-Term</span>
                        </span>
                        <span className={`inline-flex items-center gap-1.5 ${worker.long_term_eligible ? "text-slate-700 font-medium" : "text-slate-400"}`}>
                            <Briefcase size={13} className={worker.long_term_eligible ? "text-slate-500" : "text-slate-400"} />
                            <span>Long-Term</span>
                        </span>
                    </div>

                    {/* Rate & CTA View Profile Button */}
                    <div className="flex items-center justify-between gap-3 pt-1">
                        <div>
                            <p className="text-2xl font-extrabold text-slate-900 leading-none">
                                {formatRate(worker.hourly_rate)}
                                <span className="text-xs font-semibold text-slate-500 ml-0.5">/hr</span>
                            </p>
                        </div>
                        <Button
                            size="sm"
                            className="font-semibold text-xs h-9 px-6 rounded-full shadow-sm bg-[#1e3a8a] hover:bg-[#172554] text-white flex items-center justify-center cursor-pointer transition-all active:scale-95"
                            onClick={(e) => {
                                e.stopPropagation();
                                onViewProfile(e);
                            }}
                        >
                            <span>View Profile</span>
                        </Button>
                    </div>
                </div>
            </Card>
        );
    }
);

MarketplaceWorkerCard.displayName = "MarketplaceWorkerCard";
