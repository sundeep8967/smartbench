"use client";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import { getWorkerRolesAction, saveWorkerRolesAction } from "@/app/app/settings/actions";
import { Briefcase, Plus, X, Loader2, Trash2, Info, Save, Search, ChevronDown } from "lucide-react";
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

const EXPERIENCE_OPTIONS = ["0 - 1", "1 +", "2 +", "3 +", "5 +", "8 +", "10 +", "15 +", "20 +", "30 +"];

interface TradeItem {
    id: string;
    name: string;
    is_favorite?: boolean;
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
    specialty_years?: Record<string, string>;
    sectors: string[];
    sector_years?: Record<string, string>;
    project_types: string[];
    project_type_years?: Record<string, string>;
}

interface JobProfileTabProps {
    userId?: string;
    initialData: {
        trade?: string | null;
        certifications?: any[];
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
    const SECTORS = [
        { value: 'commercial',   label: 'Commercial' },
        { value: 'residential',  label: 'Residential' },
        { value: 'industrial',   label: 'Industrial' },
    ];
    const PROJECT_TYPES = [
        { value: 'new_construction', label: 'New Construction' },
        { value: 'renovation',       label: 'Renovation / Remodel' },
        { value: 'service_repair',   label: 'Service & Repair' },
    ];

    const toggleValue = (arr: string[], val: string) =>
        arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val];
    const availableRoles = rolesForTrade(role.trade_id);
    const availableSpecialties = specialtiesForRole(role.trade_id, role.role_id);

    const [tradeSearchText, setTradeSearchText] = useState("");
    const [isTradeMenuOpen, setIsTradeMenuOpen] = useState(false);

    // Popular trades configuration matching the Marketplace pattern
    const POPULAR_TRADE_NAMES = ["HVAC", "Plumbing", "Electrical", "Carpentry"];
    const popularTrades = trades.filter((t) =>
        POPULAR_TRADE_NAMES.some((p) => p.toLowerCase() === t.name?.toLowerCase()) || Boolean(t.is_favorite)
    ).sort((a, b) => {
        const idxA = POPULAR_TRADE_NAMES.findIndex((p) => p.toLowerCase() === a.name?.toLowerCase());
        const idxB = POPULAR_TRADE_NAMES.findIndex((p) => p.toLowerCase() === b.name?.toLowerCase());
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.name.localeCompare(b.name);
    });

    const popularTradeIds = new Set(popularTrades.map((t) => t.id));
    const otherTrades = trades
        .filter((t) => !popularTradeIds.has(t.id))
        .sort((a, b) => a.name.localeCompare(b.name));

    const searchedPopularTrades = popularTrades.filter((t) =>
        !tradeSearchText.trim() || t.name.toLowerCase().includes(tradeSearchText.trim().toLowerCase())
    );
    const searchedOtherTrades = otherTrades.filter((t) =>
        !tradeSearchText.trim() || t.name.toLowerCase().includes(tradeSearchText.trim().toLowerCase())
    );

    const selectedTradeName = trades.find((t) => t.id === role.trade_id)?.name;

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
                    {/* Trade Selector - Searchable, Scrollable, with Popular Trades */}
                    <div className="sm:col-span-4 space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">Trade {isRequired && <span className="text-red-500">*</span>}</Label>
                        <DropdownMenu
                            open={isTradeMenuOpen}
                            onOpenChange={(open) => {
                                setIsTradeMenuOpen(open);
                                if (!open) setTradeSearchText("");
                            }}
                        >
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    className="flex h-10 w-full items-center justify-between rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:ring-offset-1 text-left cursor-pointer hover:border-gray-400 transition-colors"
                                >
                                    <span className={`block truncate ${selectedTradeName ? "text-neutral-900 font-medium" : "text-neutral-500"}`}>
                                        {selectedTradeName || "Select trade..."}
                                    </span>
                                    <ChevronDown className="h-4 w-4 opacity-50 shrink-0 ml-1.5" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-[calc(100vw-2rem)] sm:w-72 p-2 bg-white rounded-lg shadow-xl border border-gray-200 z-50">
                                {/* Search All input */}
                                <div className="relative mb-2">
                                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <Input
                                        placeholder="Search All"
                                        value={tradeSearchText}
                                        onChange={(e) => setTradeSearchText(e.target.value)}
                                        className="h-8 pl-8 pr-2 text-xs"
                                        autoFocus
                                    />
                                </div>

                                {/* Scrollable list with max-height and custom scrollbar */}
                                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                                    {/* Popular Trades */}
                                    {searchedPopularTrades.length > 0 && (
                                        <div>
                                            <div className="text-[11px] font-bold text-[#1e3a8a] px-2 py-1 uppercase tracking-wider">
                                                Popular
                                            </div>
                                            <div className="space-y-0.5">
                                                {searchedPopularTrades.map((t) => (
                                                    <button
                                                        key={t.id}
                                                        type="button"
                                                        onClick={() => {
                                                            onChange({ ...role, trade_id: t.id, role_id: "", specialty_ids: [] });
                                                            setIsTradeMenuOpen(false);
                                                            setTradeSearchText("");
                                                        }}
                                                        className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate cursor-pointer transition-colors ${
                                                            role.trade_id === t.id ? "font-bold text-primary bg-blue-50" : "text-gray-700"
                                                        }`}
                                                    >
                                                        {t.name}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* All Trades */}
                                    <div>
                                        <div className="text-[11px] font-bold text-gray-500 px-2 py-1 uppercase tracking-wider border-t border-gray-100 mt-1 pt-1.5">
                                            All Trades
                                        </div>
                                        <div className="space-y-0.5">
                                            {searchedOtherTrades.map((t) => (
                                                <button
                                                    key={t.id}
                                                    type="button"
                                                    onClick={() => {
                                                        onChange({ ...role, trade_id: t.id, role_id: "", specialty_ids: [] });
                                                        setIsTradeMenuOpen(false);
                                                        setTradeSearchText("");
                                                    }}
                                                    className={`w-full text-left px-2 py-1.5 rounded text-xs hover:bg-gray-100 truncate cursor-pointer transition-colors ${
                                                        role.trade_id === t.id ? "font-bold text-primary bg-blue-50" : "text-gray-700"
                                                    }`}
                                                >
                                                    {t.name}
                                                </button>
                                            ))}
                                            {searchedPopularTrades.length === 0 && searchedOtherTrades.length === 0 && (
                                                <div className="p-3 text-xs text-gray-500 text-center">
                                                    No trades match &ldquo;{tradeSearchText}&rdquo;
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </DropdownMenuContent>
                        </DropdownMenu>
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
                        <Label className="text-xs font-bold text-gray-700 flex items-center gap-1">
                            Specialties
                            <InfoTooltip text="Select all specialties you have experience with in this role." />
                        </Label>

                        {availableSpecialties.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5 min-h-[36px]">
                                {availableSpecialties.map((s) => {
                                    const active = (role.specialty_ids || []).includes(s.id);
                                    const currentYrs = role.specialty_years?.[s.id] || "yrs";
                                    return (
                                        <span
                                            key={s.id}
                                            className={`inline-flex items-center text-xs font-semibold rounded-full border transition-all ${
                                                active
                                                    ? 'bg-primary text-white border-primary shadow-xs pl-3 pr-2 py-1 gap-1.5'
                                                    : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary px-3 py-1.5 cursor-pointer'
                                            }`}
                                            onClick={!active ? () => onChange({ ...role, specialty_ids: [...(role.specialty_ids || []), s.id] }) : undefined}
                                        >
                                            {active ? (
                                                <>
                                                    <span className="whitespace-nowrap">{s.name} - yrs exp:</span>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="underline decoration-dotted underline-offset-2 hover:text-blue-100 font-bold focus:outline-none cursor-pointer"
                                                            >
                                                                {currentYrs === "yrs" || !currentYrs ? "...." : currentYrs}
                                                            </button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="start" className="min-w-[5.5rem] p-1 bg-white border border-gray-200 shadow-lg rounded-md">
                                                            {EXPERIENCE_OPTIONS.map((opt) => (
                                                                <DropdownMenuItem
                                                                    key={opt}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        const nextYears = { ...(role.specialty_years || {}) };
                                                                        if (opt === "yrs") {
                                                                            delete nextYears[s.id];
                                                                        } else {
                                                                            nextYears[s.id] = opt;
                                                                        }
                                                                        onChange({ ...role, specialty_years: nextYears });
                                                                    }}
                                                                    className={`text-xs py-1 px-2 cursor-pointer rounded ${currentYrs === opt ? "font-bold bg-blue-50 text-blue-800" : "hover:bg-gray-100 text-gray-900"}`}
                                                                >
                                                                    {opt}
                                                                </DropdownMenuItem>
                                                            ))}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const nextYears = { ...(role.specialty_years || {}) };
                                                            delete nextYears[s.id];
                                                            onChange({
                                                                ...role,
                                                                specialty_ids: (role.specialty_ids || []).filter((x) => x !== s.id),
                                                                specialty_years: nextYears,
                                                            });
                                                        }}
                                                        className="text-white/80 hover:text-white transition-colors cursor-pointer ml-0.5"
                                                        aria-label={`Deselect ${s.name}`}
                                                    >
                                                        <X size={12} strokeWidth={2.5} />
                                                    </button>
                                                </>
                                            ) : (
                                                <span>{s.name}</span>
                                            )}
                                        </span>
                                    );
                                })}
                            </div>
                        ) : (
                            <span className="text-xs text-text-tertiary italic">
                                No specialties cataloged for this role.
                            </span>
                        )}
                    </div>
                )}

                {/* ── Sector & Project Type ──────────────────────────────────── */}
                {role.role_id && (
                    <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Sector */}
                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-gray-700 flex items-center gap-1">
                                Sector
                                <InfoTooltip text="Select all sectors where you have experience in this role." />
                            </Label>
                            <div className="flex flex-wrap gap-1.5">
                                {SECTORS.map(({ value, label }) => {
                                    const active = (role.sectors || []).includes(value);
                                    const currentYrs = role.sector_years?.[value] || "yrs";
                                    return (
                                        <span
                                            key={value}
                                            className={`inline-flex items-center text-xs font-semibold rounded-full border transition-all ${
                                                active
                                                    ? 'bg-primary text-white border-primary shadow-xs pl-3 pr-2 py-1 gap-1.5'
                                                    : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary px-3 py-1.5 cursor-pointer'
                                            }`}
                                            onClick={!active ? () => onChange({ ...role, sectors: [...(role.sectors || []), value] }) : undefined}
                                        >
                                            {active ? (
                                                <>
                                                    <span className="whitespace-nowrap">{label} - yrs exp:</span>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="underline decoration-dotted underline-offset-2 hover:text-blue-100 font-bold focus:outline-none cursor-pointer"
                                                            >
                                                                {currentYrs === "yrs" || !currentYrs ? "...." : currentYrs}
                                                            </button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="start" className="min-w-[5.5rem] p-1 bg-white border border-gray-200 shadow-lg rounded-md">
                                                            {EXPERIENCE_OPTIONS.map((opt) => (
                                                                <DropdownMenuItem
                                                                    key={opt}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        const nextYears = { ...(role.sector_years || {}) };
                                                                        if (opt === "yrs") {
                                                                            delete nextYears[value];
                                                                        } else {
                                                                            nextYears[value] = opt;
                                                                        }
                                                                        onChange({ ...role, sector_years: nextYears });
                                                                    }}
                                                                    className={`text-xs py-1 px-2 cursor-pointer rounded ${currentYrs === opt ? "font-bold bg-blue-50 text-blue-800" : "hover:bg-gray-100 text-gray-900"}`}
                                                                >
                                                                    {opt}
                                                                </DropdownMenuItem>
                                                            ))}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const nextYears = { ...(role.sector_years || {}) };
                                                            delete nextYears[value];
                                                            onChange({
                                                                ...role,
                                                                sectors: (role.sectors || []).filter((v) => v !== value),
                                                                sector_years: nextYears,
                                                            });
                                                        }}
                                                        className="text-white/80 hover:text-white transition-colors cursor-pointer ml-0.5"
                                                        aria-label={`Deselect ${label}`}
                                                    >
                                                        <X size={12} strokeWidth={2.5} />
                                                    </button>
                                                </>
                                            ) : (
                                                <span>{label}</span>
                                            )}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Project Type */}
                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-gray-700 flex items-center gap-1">
                                Project Type
                                <InfoTooltip text="Select all project types you have experience with in this role." />
                            </Label>
                            <div className="flex flex-wrap gap-1.5">
                                {PROJECT_TYPES.map(({ value, label }) => {
                                    const active = (role.project_types || []).includes(value);
                                    const currentYrs = role.project_type_years?.[value] || "yrs";
                                    return (
                                        <span
                                            key={value}
                                            className={`inline-flex items-center text-xs font-semibold rounded-full border transition-all ${
                                                active
                                                    ? 'bg-primary text-white border-primary shadow-xs pl-3 pr-2 py-1 gap-1.5'
                                                    : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary px-3 py-1.5 cursor-pointer'
                                            }`}
                                            onClick={!active ? () => onChange({ ...role, project_types: [...(role.project_types || []), value] }) : undefined}
                                        >
                                            {active ? (
                                                <>
                                                    <span className="whitespace-nowrap">{label} - yrs exp:</span>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="underline decoration-dotted underline-offset-2 hover:text-blue-100 font-bold focus:outline-none cursor-pointer"
                                                            >
                                                                {currentYrs === "yrs" || !currentYrs ? "...." : currentYrs}
                                                            </button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="start" className="min-w-[5.5rem] p-1 bg-white border border-gray-200 shadow-lg rounded-md">
                                                            {EXPERIENCE_OPTIONS.map((opt) => (
                                                                <DropdownMenuItem
                                                                    key={opt}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        const nextYears = { ...(role.project_type_years || {}) };
                                                                        if (opt === "yrs") {
                                                                            delete nextYears[value];
                                                                        } else {
                                                                            nextYears[value] = opt;
                                                                        }
                                                                        onChange({ ...role, project_type_years: nextYears });
                                                                    }}
                                                                    className={`text-xs py-1 px-2 cursor-pointer rounded ${currentYrs === opt ? "font-bold bg-blue-50 text-blue-800" : "hover:bg-gray-100 text-gray-900"}`}
                                                                >
                                                                    {opt}
                                                                </DropdownMenuItem>
                                                            ))}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const nextYears = { ...(role.project_type_years || {}) };
                                                            delete nextYears[value];
                                                            onChange({
                                                                ...role,
                                                                project_types: (role.project_types || []).filter((v) => v !== value),
                                                                project_type_years: nextYears,
                                                            });
                                                        }}
                                                        className="text-white/80 hover:text-white transition-colors cursor-pointer ml-0.5"
                                                        aria-label={`Deselect ${label}`}
                                                    >
                                                        <X size={12} strokeWidth={2.5} />
                                                    </button>
                                                </>
                                            ) : (
                                                <span>{label}</span>
                                            )}
                                        </span>
                                    );
                                })}
                            </div>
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

    // Form state — roles only (credentials live in the Credentials tab)
    const [primaryRole, setPrimaryRole] = useState<WorkerRoleState>({
        trade_id: "",
        role_id: "",
        years_of_experience: 0,
        specialty_ids: [],
        sectors: [],
        project_types: [],
    });
    const [secondaryRoles, setSecondaryRoles] = useState<WorkerRoleState[]>([]);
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

                if (mounted) {
                    setTrades(loadedTrades);
                    setAllRoles(loadedRoles);
                    setAllSpecialties(loadedSpecs);
                }

                // 2. Load Existing Roles from Database
                // Pass userId so when an admin views an employee, it fetches that employee's roles, not the admin's!
                const rolesRes = await getWorkerRolesAction(userId).catch(() => ({ primaryRole: null, secondaryRoles: [], certifications: [] }));
                if (!mounted) return;

                let pr: WorkerRoleState = {
                    trade_id: "",
                    role_id: "",
                    years_of_experience: 0,
                    specialty_ids: [],
                    sectors: [],
                    project_types: [],
                };

                if (rolesRes.primaryRole) {
                    pr = {
                        id: rolesRes.primaryRole.id,
                        trade_id: rolesRes.primaryRole.trade_id || "",
                        role_id: rolesRes.primaryRole.role_id || "",
                        years_of_experience: rolesRes.primaryRole.years_of_experience || 0,
                        specialty_ids: (rolesRes.primaryRole.specialties || []).map((s: any) => s.id || s.specialty_id || s),
                        specialty_years: rolesRes.primaryRole.specialty_years || {},
                        sectors: rolesRes.primaryRole.sectors || [],
                        sector_years: rolesRes.primaryRole.sector_years || {},
                        project_types: rolesRes.primaryRole.project_types || [],
                        project_type_years: rolesRes.primaryRole.project_type_years || {},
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
                    specialty_years: r.specialty_years || {},
                    sectors: r.sectors || [],
                    sector_years: r.sector_years || {},
                    project_types: r.project_types || [],
                    project_type_years: r.project_type_years || {},
                }));


                setPrimaryRole(pr);
                setSecondaryRoles(secRoles);
                setInitialSnapshot(JSON.stringify({ primaryRole: pr, secondaryRoles: secRoles }));
                setIsLoaded(true);
            } catch (err) {
                console.error("Failed to initialize job profile tab", err);
            }
        }

        initialize();
        return () => { mounted = false; };
    }, [userId]);

    // Determine dirty state (roles only — credentials have their own tab)
    const currentSnapshot = JSON.stringify({ primaryRole, secondaryRoles });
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

    // Handle Adding a Secondary Role (max 3)
    const handleAddSecondaryRole = () => {
        if (secondaryRoles.length >= 3) {
            toast({ title: "Maximum reached", description: "You can add up to 3 secondary roles.", variant: "destructive" });
            return;
        }
        setSecondaryRoles((prev) => [
            ...prev,
            { trade_id: "", role_id: "", years_of_experience: 0, specialty_ids: [], specialty_years: {}, sectors: [], sector_years: {}, project_types: [], project_type_years: {} },
        ]);
    };

    // Handle Removing a Secondary Role
    const handleDeleteSecondaryRole = (index: number) => {
        setSecondaryRoles((prev) => prev.filter((_, i) => i !== index));
    };

    // Save roles (certifications are managed in the Credentials tab and not touched here)
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            await saveWorkerRolesAction({
                targetUserId: userId,
                primaryRole,
                secondaryRoles,
                // certifications intentionally omitted — action skips cert sync when undefined
            });
            setInitialSnapshot(JSON.stringify({ primaryRole, secondaryRoles }));
            lastDispatchedDirty.current = false;
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: false } }));
                // Clear the credential banner dismiss so it reappears after a job profile change
                const allRoleIds = [primaryRole.role_id, ...(secondaryRoles || []).map((r) => r.role_id)].filter(Boolean);
                allRoleIds.forEach((rid) => {
                    localStorage.removeItem(`cred_banner_dismissed_${rid}`);
                });
                // Also notify the Credentials tab if it's already mounted
                window.dispatchEvent(new CustomEvent("jobProfileSaved", {
                    detail: {
                        role_id: primaryRole.role_id,
                        role_ids: allRoleIds,
                    }
                }));
            }
            toast({
                title: "Job Profile Updated",
                description: "Your roles and specialties have been saved.",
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
                onChange={(updated) => setPrimaryRole(updated)}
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
        </form>
    );
}
