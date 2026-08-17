"use client";

import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { LucideIcon, Plus, X, ChevronDown, Award, Trash2 } from "lucide-react";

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
    onAddItem,
    onUpdateItem,
    onRemoveItem,
}: CredentialSectionProps) {
    const [search, setSearch] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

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

    return (
        <Card className="border border-card-border shadow-sm">
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <Icon className="h-5 w-5 text-primary flex-shrink-0" />
                        {title}
                        {selectedItems.length > 0 && (
                            <Badge variant="secondary" className="text-xs bg-primary/10 text-primary border border-primary/20">
                                {selectedItems.length}
                            </Badge>
                        )}
                    </CardTitle>
                </div>
                <CardDescription className="text-xs text-text-tertiary">
                    {description}
                </CardDescription>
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
                            placeholder={`Search catalog ${title.toLowerCase()}...`}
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
                                {filteredCatalog.length === 0 && (
                                    <div className="px-3 py-3 text-xs text-text-tertiary text-center italic">
                                        No matching {title.toLowerCase()} found in catalog.
                                    </div>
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
