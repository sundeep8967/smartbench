"use client";

import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    LucideIcon,
    Plus,
    X,
    ChevronDown,
    Award,
    Trash2,
    Info,
    Upload,
    FileText,
    Image as ImageIcon,
    ExternalLink,
    Loader2,
    Paperclip,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/use-toast";

function InfoTooltip({ text, side = "top" }: { text: string; side?: "top" | "bottom" | "left" | "right" }) {
    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-100 text-blue-600 cursor-default shrink-0" aria-label="More info">
                        <Info size={10} strokeWidth={2.5} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side={side} className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0 font-normal">
                    {text}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

const US_STATES = [
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut",
    "Delaware", "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois",
    "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts",
    "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
    "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota",
    "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
    "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
    "West Virginia", "Wisconsin", "Wyoming"
];

const TRADE_CERT_ISSUERS = [
    "AWS (American Welding Society)",
    "EPA (Environmental Protection Agency)",
    "NCCCO (National Commission for the Certification of Crane Operators)",
    "NATE (North American Technician Excellence)",
    "NABCEP (North American Board of Certified Energy Practitioners)",
    "OSHA (Occupational Safety and Health Administration)",
    "IBEW (International Brotherhood of Electrical Workers)",
    "UA (United Association of Plumbers and Pipefitters)",
    "ASME (American Society of Mechanical Engineers)",
    "NICET (National Institute for Certification in Engineering Technologies)",
    "NFPA (National Fire Protection Association)",
];

const TRAINING_CERT_ISSUERS = [
    "OSHA (Occupational Safety and Health Administration)",
    "American Red Cross",
    "National Safety Council (NSC)",
    "HSI (Health & Safety Institute)",
    "ClickSafety",
    "3M Safety Training",
    "PureSafety",
    "American Heart Association (AHA)",
    "ATSSA (American Traffic Safety Services Association)",
];

export interface CredentialItem {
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

interface CredentialSectionProps {
    title: string;
    description: string;
    icon: LucideIcon;
    badgeCount?: number;
    credentialType: "license" | "trade_cert" | "training_cert" | "equipment" | "designation";
    disclaimer?: string;
    systemOptions: Array<{ id: string; name: string; credential_type: string }>;
    selectedItems: CredentialItem[];
    disabled?: boolean;
    workerId?: string;
    defaultEmployerName?: string;
    onAddItem: (item: CredentialItem) => void;
    onUpdateItem: (index: number, item: CredentialItem) => void;
    onRemoveItem: (index: number) => void;
}

export function CredentialSection({
    title,
    description,
    icon: Icon,
    credentialType,
    disclaimer,
    systemOptions,
    selectedItems,
    disabled = false,
    workerId,
    defaultEmployerName,
    onAddItem,
    onUpdateItem,
    onRemoveItem,
}: CredentialSectionProps) {
    const [search, setSearch] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const fileInputRefs = useRef<{ [key: number]: HTMLInputElement | null }>({});
    const { toast } = useToast();

    // Filter system options by category and search
    const filteredCatalog = systemOptions.filter(
        (opt) =>
            opt.credential_type === credentialType &&
            opt.name.toLowerCase().includes(search.toLowerCase()) &&
            !selectedItems.some((sel) => sel.name.toLowerCase() === opt.name.toLowerCase())
    );

    // Handle outside click to close dropdown
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSelectOption = (opt: { id: string; name: string; credential_type: string }) => {
        if (disabled) return;
        onAddItem({
            name: opt.name,
            system_certification_id: opt.id,
            credential_type: opt.credential_type,
            cert_number: "",
            issuing_org: "",
            issue_date: "",
            expiration_date: "",
            document_url: "",
            years_experience: credentialType === "equipment" ? 1 : null,
            appointing_employer: credentialType === "designation" ? (defaultEmployerName || "") : "",
            issuing_state: "",
            does_not_expire: false,
            last_operated: credentialType === "equipment" ? "Within last 6 months" : "",
            verification_type: credentialType === "equipment" ? "self_reported" : "",
            supporting_course: "",
        });
        setSearch("");
        setIsOpen(false);
        inputRef.current?.blur();
    };

    const handleFileUpload = async (idx: number, file: File) => {
        if (!file) return;

        // 10MB size limit
        if (file.size > 10 * 1024 * 1024) {
            toast({
                title: "File too large",
                description: "Document or card photo must be under 10MB.",
                variant: "destructive",
            });
            return;
        }

        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        const isImage = file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(file.name);

        if (!isPdf && !isImage) {
            toast({
                title: "Unsupported file type",
                description: "Please upload a PDF document or a card photo (JPG, PNG, WEBP).",
                variant: "destructive",
            });
            return;
        }

        try {
            setUploadingIdx(idx);
            const formData = new FormData();
            formData.append("file", file);
            if (workerId) {
                formData.append("worker_id", workerId);
            }

            const res = await fetch("/api/upload/certification", {
                method: "POST",
                body: formData,
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to upload document");
            }

            onUpdateItem(idx, {
                ...selectedItems[idx],
                document_url: data.url,
            });

            toast({
                title: "Document attached",
                description: "Credential card/document was uploaded successfully.",
                variant: "success" as any,
            });
        } catch (err: any) {
            console.error("Upload error:", err);
            toast({
                title: "Upload failed",
                description: err.message || "Failed to upload document. Please try again.",
                variant: "destructive",
            });
        } finally {
            setUploadingIdx(null);
            if (fileInputRefs.current[idx]) {
                fileInputRefs.current[idx]!.value = "";
            }
        }
    };

    return (
        <Card className={`border border-card-border shadow-sm transition-opacity duration-200 ${disabled ? "opacity-50 pointer-events-none select-none bg-gray-50/50" : ""}`}>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <Icon className="h-5 w-5 text-primary flex-shrink-0" />
                        {title}
                        {description && <InfoTooltip text={description} />}
                        {selectedItems.length > 0 && (
                            <Badge variant="secondary" className="text-xs bg-primary/10 text-primary border border-primary/20">
                                {selectedItems.length}
                            </Badge>
                        )}
                    </CardTitle>
                </div>
                {disclaimer && (
                    <div className="mt-2 p-2.5 bg-amber-50/80 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                        <span className="font-bold flex-shrink-0">⚠️ Notice:</span>
                        <span>{disclaimer}</span>
                    </div>
                )}
            </CardHeader>

            <CardContent className="space-y-4">
                {/* Search & Add Combobox */}
                <div className="space-y-1.5 w-full relative" ref={containerRef}>
                    <div className="relative">
                        <Input
                            ref={inputRef}
                            disabled={disabled}
                            value={search}
                            onChange={(e) => {
                                if (disabled) return;
                                setSearch(e.target.value);
                                setIsOpen(true);
                            }}
                            onFocus={() => {
                                if (!disabled) setIsOpen(true);
                            }}
                            onClick={() => {
                                if (!disabled) setIsOpen(true);
                            }}
                            placeholder="Search"
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (filteredCatalog.length > 0) {
                                        handleSelectOption(filteredCatalog[0]);
                                    }
                                }
                                if (e.key === "Escape") {
                                    setIsOpen(false);
                                    inputRef.current?.blur();
                                }
                            }}
                            autoComplete="off"
                            className="pr-9 text-sm cursor-pointer"
                        />
                        <button
                            type="button"
                            tabIndex={-1}
                            disabled={disabled}
                            onClick={(e) => {
                                if (disabled) return;
                                e.stopPropagation();
                                setIsOpen((prev) => {
                                    if (prev) {
                                        inputRef.current?.blur();
                                        return false;
                                    } else {
                                        inputRef.current?.focus();
                                        return true;
                                    }
                                });
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5 rounded cursor-pointer disabled:cursor-not-allowed disabled:text-gray-300"
                            aria-label={`Toggle ${title} options`}
                        >
                            <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                        </button>
                    </div>

                    {/* Dropdown Menu */}
                    {isOpen && (
                        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
                            <div className="max-h-48 overflow-y-auto">
                                {filteredCatalog.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            handleSelectOption(opt);
                                        }}
                                        className="w-full text-left px-3 py-2 text-sm hover:bg-primary/5 hover:text-primary transition-colors flex items-center gap-2 cursor-pointer"
                                    >
                                        <Award size={13} className="text-primary flex-shrink-0" />
                                        <span>{opt.name}</span>
                                    </button>
                                ))}
                                {filteredCatalog.length === 0 && !search.trim() && (
                                    <div className="px-3 py-3 text-xs text-text-tertiary text-center italic">
                                        No matching {title.toLowerCase()} found in catalog.
                                    </div>
                                )}
                                {search.trim() && !selectedItems.some((sel) => sel.name.toLowerCase() === search.trim().toLowerCase()) && (
                                    <button
                                        type="button"
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            onAddItem({
                                                name: search.trim(),
                                                system_certification_id: null,
                                                credential_type: credentialType,
                                                cert_number: "",
                                                issuing_org: "",
                                                issue_date: "",
                                                expiration_date: "",
                                                document_url: "",
                                                years_experience: credentialType === "equipment" ? 1 : null,
                                                appointing_employer: credentialType === "designation" ? (defaultEmployerName || "") : "",
                                                issuing_state: "",
                                                does_not_expire: false,
                                                last_operated: credentialType === "equipment" ? "Within last 6 months" : "",
                                                verification_type: credentialType === "equipment" ? "self_reported" : "",
                                                supporting_course: "",
                                            });
                                            setSearch("");
                                            setIsOpen(false);
                                            inputRef.current?.blur();
                                        }}
                                        className="w-full text-left px-3 py-2 text-sm border-t border-gray-100 bg-gray-50/80 hover:bg-primary/5 hover:text-primary transition-colors flex items-center gap-2 text-primary font-medium cursor-pointer"
                                    >
                                        <Plus size={13} strokeWidth={2.5} className="text-primary flex-shrink-0" />
                                        <span>Add &quot;{search.trim()}&quot; (Custom)</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Added Credentials List with Detailed Fields */}
                <div className="space-y-3 pt-1">
                    {selectedItems.map((item, idx) => (
                        <div
                            key={item.id || item.name}
                            className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Icon className="h-4 w-4 text-primary flex-shrink-0" />
                                    <span className="text-sm font-bold text-gray-900">{item.name}</span>
                                </div>
                                <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => {
                                        if (disabled) return;
                                        onRemoveItem(idx);
                                    }}
                                    className="text-gray-400 hover:text-red-600 transition-colors p-1 rounded cursor-pointer disabled:cursor-not-allowed disabled:text-gray-300"
                                    title="Remove credential"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>

                            {/* Dynamic Fields per Category */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1 text-xs">
                                {/* ── 1. State & Municipal Licenses ── */}
                                {credentialType === "license" && (
                                    <>
                                        {/* 1) Issuing State / Jurisdiction (Dropdown, Required — 50 US States + DC) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Issuing State / Jurisdiction <span className="text-red-500">*</span>
                                            </Label>
                                            <select
                                                value={item.issuing_state || item.issuing_org || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issuing_state: e.target.value, issuing_org: e.target.value })}
                                                className="h-8 text-xs bg-white border border-input rounded-md px-2 w-full text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
                                            >
                                                <option value="">Select State / Jurisdiction...</option>
                                                {US_STATES.map((st) => (
                                                    <option key={st} value={st}>{st}</option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* 2) License Number (Text, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                License Number <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                value={item.cert_number || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                placeholder="e.g. PJ-0849201"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 3) Issue Date (Date, Optional) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Issue Date (Optional)</Label>
                                            <Input
                                                type="date"
                                                value={item.issue_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 4) Expiration Date (Date, Required unless "Does not expire / Perpetual" checkbox) */}
                                        <div className="space-y-1 sm:col-span-2 md:col-span-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Label className="text-[11px] font-semibold text-gray-600">
                                                    Expiration Date {!item.does_not_expire && <span className="text-red-500">*</span>}
                                                </Label>
                                                <label className="flex items-center gap-1.5 text-[11px] text-gray-600 cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(item.does_not_expire)}
                                                        onChange={(e) => onUpdateItem(idx, {
                                                            ...item,
                                                            does_not_expire: e.target.checked,
                                                            expiration_date: e.target.checked ? "" : item.expiration_date,
                                                        })}
                                                        className="rounded border-gray-300 text-primary focus:ring-primary h-3.5 w-3.5"
                                                    />
                                                    <span>Does not expire / Perpetual</span>
                                                </label>
                                            </div>
                                            <Input
                                                type="date"
                                                disabled={Boolean(item.does_not_expire)}
                                                value={item.does_not_expire ? "" : (item.expiration_date || "")}
                                                onChange={(e) => onUpdateItem(idx, { ...item, expiration_date: e.target.value })}
                                                className="h-8 text-xs bg-white max-w-xs disabled:bg-gray-100 disabled:text-gray-400"
                                            />
                                        </div>
                                    </>
                                )}

                                {/* ── 2. Trade Certifications ── */}
                                {credentialType === "trade_cert" && (
                                    <>
                                        {/* 1) Issuing Body (Text/Autocomplete, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Issuing Body <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                list={`trade-issuers-${idx}`}
                                                value={item.issuing_org || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issuing_org: e.target.value })}
                                                placeholder="e.g. AWS, EPA, NCCCO"
                                                className="h-8 text-xs bg-white"
                                            />
                                            <datalist id={`trade-issuers-${idx}`}>
                                                {TRADE_CERT_ISSUERS.map((issuer) => (
                                                    <option key={issuer} value={issuer} />
                                                ))}
                                            </datalist>
                                        </div>

                                        {/* 2) Certificate Number (Text, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Certificate Number <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                value={item.cert_number || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                placeholder="e.g. EPA-992104"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 3) Issue Date (Date, Optional) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Issue Date (Optional)</Label>
                                            <Input
                                                type="date"
                                                value={item.issue_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 4) Expiration Date (Date, Optional, includes "Does not expire / Lifetime" checkbox) */}
                                        <div className="space-y-1 sm:col-span-2 md:col-span-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Label className="text-[11px] font-semibold text-gray-600">Expiration Date (Optional)</Label>
                                                <label className="flex items-center gap-1.5 text-[11px] text-gray-600 cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(item.does_not_expire)}
                                                        onChange={(e) => onUpdateItem(idx, {
                                                            ...item,
                                                            does_not_expire: e.target.checked,
                                                            expiration_date: e.target.checked ? "" : item.expiration_date,
                                                        })}
                                                        className="rounded border-gray-300 text-primary focus:ring-primary h-3.5 w-3.5"
                                                    />
                                                    <span>Does not expire / Lifetime</span>
                                                </label>
                                            </div>
                                            <Input
                                                type="date"
                                                disabled={Boolean(item.does_not_expire)}
                                                value={item.does_not_expire ? "" : (item.expiration_date || "")}
                                                onChange={(e) => onUpdateItem(idx, { ...item, expiration_date: e.target.value })}
                                                className="h-8 text-xs bg-white max-w-xs disabled:bg-gray-100 disabled:text-gray-400"
                                            />
                                        </div>
                                    </>
                                )}

                                {/* ── 3. Training Certificates ── */}
                                {credentialType === "training_cert" && (
                                    <>
                                        {/* 1) Issuing Body (Text/Autocomplete, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Issuing Body <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                list={`training-issuers-${idx}`}
                                                value={item.issuing_org || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issuing_org: e.target.value })}
                                                placeholder="e.g. OSHA, American Red Cross"
                                                className="h-8 text-xs bg-white"
                                            />
                                            <datalist id={`training-issuers-${idx}`}>
                                                {TRAINING_CERT_ISSUERS.map((issuer) => (
                                                    <option key={issuer} value={issuer} />
                                                ))}
                                            </datalist>
                                        </div>

                                        {/* 2) Card / Certificate Number (Text, Optional) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Card / Certificate Number (Optional)</Label>
                                            <Input
                                                value={item.cert_number || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                placeholder="e.g. 36-0091823"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 3) Issue Date (Date, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Issue Date <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                type="date"
                                                value={item.issue_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 4) Expiration Date (Date, Optional) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Expiration Date (Optional)</Label>
                                            <Input
                                                type="date"
                                                value={item.expiration_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, expiration_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                    </>
                                )}

                                {/* ── 4. Equipment Experience ── */}
                                {credentialType === "equipment" && (
                                    <>
                                        {/* 1) Operating Experience (Number Stepper, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Operating Experience (Years) <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={50}
                                                value={item.years_experience ?? 1}
                                                onChange={(e) => onUpdateItem(idx, { ...item, years_experience: parseInt(e.target.value, 10) || 1 })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 2) Last Operated (Dropdown, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Last Operated <span className="text-red-500">*</span>
                                            </Label>
                                            <select
                                                value={item.last_operated || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, last_operated: e.target.value })}
                                                className="h-8 text-xs bg-white border border-input rounded-md px-2 w-full text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
                                            >
                                                <option value="">Select recency...</option>
                                                <option value="Within last 6 months">Within last 6 months</option>
                                                <option value="6–12 months">6–12 months</option>
                                                <option value="1–3 years">1–3 years</option>
                                                <option value="3+ years ago">3+ years ago</option>
                                            </select>
                                        </div>

                                        {/* 3) Operator Verification Type (Radio buttons, Required) */}
                                        <div className="space-y-1.5 sm:col-span-2 md:col-span-3 pt-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Operator Verification Type <span className="text-red-500">*</span>
                                            </Label>
                                            <div className="flex flex-wrap items-center gap-6 pt-0.5">
                                                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                                    <input
                                                        type="radio"
                                                        name={`verification-type-${idx}`}
                                                        value="self_reported"
                                                        checked={item.verification_type !== "third_party"}
                                                        onChange={() => onUpdateItem(idx, { ...item, verification_type: "self_reported" })}
                                                        className="h-3.5 w-3.5 text-primary focus:ring-primary border-gray-300"
                                                    />
                                                    <span>Self-Reported / Employer Evaluated</span>
                                                </label>
                                                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                                    <input
                                                        type="radio"
                                                        name={`verification-type-${idx}`}
                                                        value="third_party"
                                                        checked={item.verification_type === "third_party"}
                                                        onChange={() => onUpdateItem(idx, { ...item, verification_type: "third_party" })}
                                                        className="h-3.5 w-3.5 text-primary focus:ring-primary border-gray-300"
                                                    />
                                                    <span>3rd-Party / Manufacturer Certified</span>
                                                </label>
                                            </div>
                                        </div>

                                        {/* Conditional Fields (if 3rd-Party) */}
                                        {item.verification_type === "third_party" && (
                                            <>
                                                {/* 4) Issuing Body (Text, Required) */}
                                                <div className="space-y-1">
                                                    <Label className="text-[11px] font-semibold text-gray-600">
                                                        Issuing Body <span className="text-red-500">*</span>
                                                    </Label>
                                                    <Input
                                                        value={item.issuing_org || ""}
                                                        onChange={(e) => onUpdateItem(idx, { ...item, issuing_org: e.target.value })}
                                                        placeholder="e.g. NCCCO, Manufacturer"
                                                        className="h-8 text-xs bg-white"
                                                    />
                                                </div>

                                                {/* 5) Card / Cert # (Text, Optional) */}
                                                <div className="space-y-1">
                                                    <Label className="text-[11px] font-semibold text-gray-600">Card / Cert # (Optional)</Label>
                                                    <Input
                                                        value={item.cert_number || ""}
                                                        onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                        placeholder="e.g. 19283746"
                                                        className="h-8 text-xs bg-white"
                                                    />
                                                </div>

                                                {/* 6) Issue Date (Date, Required) */}
                                                <div className="space-y-1">
                                                    <Label className="text-[11px] font-semibold text-gray-600">
                                                        Issue Date <span className="text-red-500">*</span>
                                                    </Label>
                                                    <Input
                                                        type="date"
                                                        value={item.issue_date || ""}
                                                        onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                        className="h-8 text-xs bg-white"
                                                    />
                                                </div>

                                                {/* 7) Expiration Date (Date, Required) */}
                                                <div className="space-y-1">
                                                    <Label className="text-[11px] font-semibold text-gray-600">
                                                        Expiration Date <span className="text-red-500">*</span>
                                                    </Label>
                                                    <Input
                                                        type="date"
                                                        value={item.expiration_date || ""}
                                                        onChange={(e) => onUpdateItem(idx, { ...item, expiration_date: e.target.value })}
                                                        className="h-8 text-xs bg-white"
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </>
                                )}

                                {/* ── 5. Employer Designations ── */}
                                {credentialType === "designation" && (
                                    <>
                                        {/* Notice banner inside credential card */}
                                        <div className="sm:col-span-2 md:col-span-3 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                                            <Info size={14} className="text-amber-700 shrink-0 mt-0.5" />
                                            <span><strong>Notice:</strong> Competent Person designations are employer-specific and non-portable per OSHA 1926.32. Borrowing contractors must re-designate independently.</span>
                                        </div>

                                        {/* 1) Appointing Employer (Text, Required — defaults to current employer name) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Appointing Employer <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                value={item.appointing_employer || defaultEmployerName || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, appointing_employer: e.target.value })}
                                                placeholder="Company that designated you"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 2) Date Appointed (Date, Required) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">
                                                Date Appointed <span className="text-red-500">*</span>
                                            </Label>
                                            <Input
                                                type="date"
                                                value={item.issue_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>

                                        {/* 3) Supporting Training Course (Text, Optional) */}
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Supporting Training Course (Optional)</Label>
                                            <Input
                                                value={item.supporting_course || item.custom_name || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, supporting_course: e.target.value, custom_name: e.target.value })}
                                                placeholder="e.g. OSHA 30-Hour Construction"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Optional Card / PDF Attachment */}
                            {/* For Equipment: only show upload if 3rd-Party or already attached */}
                            {(credentialType !== "equipment" || item.verification_type === "third_party" || item.document_url) && (
                                <div className="pt-2 border-t border-gray-200/80">
                                    <input
                                        type="file"
                                        ref={(el) => {
                                            fileInputRefs.current[idx] = el;
                                        }}
                                        accept="application/pdf,image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                                handleFileUpload(idx, file);
                                            }
                                        }}
                                    />

                                    {item.document_url ? (
                                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-gray-200 shadow-2xs">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                                    {item.document_url.toLowerCase().includes(".pdf") ? (
                                                        <FileText className="h-4 w-4 text-red-500" />
                                                    ) : (
                                                        <ImageIcon className="h-4 w-4 text-primary" />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs font-semibold text-gray-900 truncate">
                                                            Attached Card / Document
                                                        </span>
                                                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-emerald-50 text-emerald-700 border-emerald-200">
                                                            Attached
                                                        </Badge>
                                                    </div>
                                                    <a
                                                        href={item.document_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                                                    >
                                                        <span>View / Download</span>
                                                        <ExternalLink size={10} />
                                                    </a>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={uploadingIdx === idx}
                                                    onClick={() => fileInputRefs.current[idx]?.click()}
                                                    className="h-7 text-xs px-2.5 text-gray-700 hover:text-gray-900 cursor-pointer"
                                                >
                                                    {uploadingIdx === idx ? (
                                                        <Loader2 size={12} className="animate-spin text-primary" />
                                                    ) : (
                                                        "Replace"
                                                    )}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    disabled={uploadingIdx === idx}
                                                    onClick={() => onUpdateItem(idx, { ...item, document_url: "" })}
                                                    className="h-7 text-xs px-2 text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                                    title="Remove attached document"
                                                >
                                                    <Trash2 size={13} />
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-dashed border-gray-300">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Paperclip size={14} className="text-gray-400 shrink-0" />
                                                <div>
                                                    <span className="text-xs font-medium text-gray-700">
                                                        {credentialType === "license" && "Attach License Document"}
                                                        {credentialType === "trade_cert" && "Attach Certificate Document"}
                                                        {credentialType === "training_cert" && "Attach Card / Certificate Document"}
                                                        {credentialType === "equipment" && "Attach 3rd-Party Document"}
                                                        {credentialType === "designation" && "Attach Supporting Document"}
                                                    </span>
                                                    <span className="text-[11px] text-gray-400 ml-1.5">(Optional • PDF or photo)</span>
                                                </div>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={disabled || uploadingIdx === idx}
                                                onClick={() => {
                                                    if (disabled) return;
                                                    fileInputRefs.current[idx]?.click();
                                                }}
                                                className="h-7 text-xs px-2.5 flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer shrink-0 disabled:cursor-not-allowed"
                                            >
                                                {uploadingIdx === idx ? (
                                                    <>
                                                        <Loader2 size={12} className="animate-spin text-primary" />
                                                        <span>Uploading...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Upload size={12} />
                                                        <span>Upload PDF / Card Photo</span>
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}

                    {selectedItems.length === 0 && (
                        <p className="text-xs text-text-tertiary italic text-center py-2">
                            No {title.toLowerCase()} added. Search the catalog above to add.
                        </p>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
