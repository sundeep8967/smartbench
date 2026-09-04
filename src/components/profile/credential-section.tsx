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
    workerId?: string;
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
    workerId,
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
            appointing_employer: "",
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
        <Card className="border border-card-border shadow-sm">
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
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setIsOpen(true);
                            }}
                            onFocus={() => setIsOpen(true)}
                            onClick={() => setIsOpen(true)}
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
                            onClick={(e) => {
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
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5 rounded cursor-pointer"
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
                                                appointing_employer: "",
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
                                    onClick={() => onRemoveItem(idx)}
                                    className="text-gray-400 hover:text-red-600 transition-colors p-1 rounded cursor-pointer"
                                    title="Remove credential"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>

                            {/* Dynamic Fields per Category */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1 text-xs">
                                {credentialType === "license" && (
                                    <>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">License Number</Label>
                                            <Input
                                                value={item.cert_number || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                placeholder="e.g. PJ-0849201"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Expiration Date</Label>
                                            <Input
                                                type="date"
                                                value={item.expiration_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, expiration_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                    </>
                                )}

                                {credentialType === "trade_cert" && (
                                    <>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Certifying Body</Label>
                                            <Input
                                                value={item.issuing_org || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issuing_org: e.target.value })}
                                                placeholder="e.g. EPA, AWS, NCCCO"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Certificate Number</Label>
                                            <Input
                                                value={item.cert_number || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                placeholder="e.g. EPA-992104"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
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

                                {credentialType === "training_cert" && (
                                    <>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Card / Certificate #</Label>
                                            <Input
                                                value={item.cert_number || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, cert_number: e.target.value })}
                                                placeholder="e.g. 36-0091823"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Issuing Body / Employer</Label>
                                            <Input
                                                value={item.issuing_org || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issuing_org: e.target.value })}
                                                placeholder="e.g. Apex Structural / OSHA"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Issue Date</Label>
                                            <Input
                                                type="date"
                                                value={item.issue_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                    </>
                                )}

                                {credentialType === "equipment" && (
                                    <div className="space-y-1">
                                        <Label className="text-[11px] font-semibold text-gray-600">Operating Experience (Years)</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={50}
                                            value={item.years_experience ?? 1}
                                            onChange={(e) => onUpdateItem(idx, { ...item, years_experience: parseInt(e.target.value, 10) || 1 })}
                                            className="h-8 text-xs bg-white"
                                        />
                                    </div>
                                )}

                                {credentialType === "designation" && (
                                    <>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Appointing Employer</Label>
                                            <Input
                                                value={item.appointing_employer || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, appointing_employer: e.target.value })}
                                                placeholder="Company that designated you"
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-semibold text-gray-600">Date Appointed</Label>
                                            <Input
                                                type="date"
                                                value={item.issue_date || ""}
                                                onChange={(e) => onUpdateItem(idx, { ...item, issue_date: e.target.value })}
                                                className="h-8 text-xs bg-white"
                                            />
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Optional Card / PDF Attachment */}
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
                                                <span className="text-xs font-medium text-gray-700">Credential Card or Certificate</span>
                                                <span className="text-[11px] text-gray-400 ml-1.5">(Optional • PDF or photo)</span>
                                            </div>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={uploadingIdx === idx}
                                            onClick={() => fileInputRefs.current[idx]?.click()}
                                            className="h-7 text-xs px-2.5 flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer shrink-0"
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
