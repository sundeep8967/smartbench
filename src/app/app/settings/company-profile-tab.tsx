"use client";

import React, { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, Check, AlertTriangle, Clock, Loader2, Upload, Trash2, Lock } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { DeleteAccountModal } from "./delete-account-modal";
import { AddressInput, AddressComponents } from "@/components/ui/address-input";

interface CompanyProfileTabProps {
    company: any;
    stripeAccountId?: string | null;
    isStripeFullyOnboarded?: boolean;
    stripeNeedsAction?: boolean;
    isLoadingStripe?: boolean;
    bankDetails?: { last4: string; bankName: string } | null;
    onSaveCompany: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
    onConnectStripe?: () => Promise<void>;
    onLogoUpdated?: (url: string | null) => void;
    isSavingCompany: boolean;
    isConnectingStripe?: boolean;
}

export function CompanyProfileTab({
    company,
    isStripeFullyOnboarded,
    onSaveCompany,
    onLogoUpdated,
    isSavingCompany,
}: CompanyProfileTabProps) {
    const { toast } = useToast();
    const [logoUrl, setLogoUrl] = useState<string | null>(company?.logo_url || null);
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const formRef = useRef<HTMLFormElement>(null);

    // Form fields state for dirty tracking
    const [formData, setFormData] = useState({
        name: company?.name || "",
        website: company?.website || "",
        contact_phone: company?.contact_phone || "",
        address: company?.address || "",
        city: company?.city || "",
        state: company?.state || "",
        zip_code: company?.zip_code || "",
        lat: company?.lat ?? null,
        lng: company?.lng ?? null,
    });

    const [baselineData, setBaselineData] = useState({
        name: company?.name || "",
        website: company?.website || "",
        contact_phone: company?.contact_phone || "",
        address: company?.address || "",
        city: company?.city || "",
        state: company?.state || "",
        zip_code: company?.zip_code || "",
        lat: company?.lat ?? null,
        lng: company?.lng ?? null,
    });

    const hasInitializedRef = useRef(false);

    useEffect(() => {
        if (company?.logo_url !== undefined) {
            setLogoUrl(company.logo_url);
        }
    }, [company?.logo_url]);

    // Keep baseline synchronized when company data changes
    useEffect(() => {
        if (company?.id) {
            const nextData = {
                name: company?.name || "",
                website: company?.website || "",
                contact_phone: company?.contact_phone || "",
                address: company?.address || "",
                city: company?.city || "",
                state: company?.state || "",
                zip_code: company?.zip_code || "",
                lat: company?.lat ?? null,
                lng: company?.lng ?? null,
            };
            if (!hasInitializedRef.current) {
                hasInitializedRef.current = true;
                setBaselineData(nextData);
                setFormData(nextData);
            } else {
                setBaselineData(nextData);
            }
        }
    }, [company?.id, company?.updated_at, company?.name, company?.website, company?.contact_phone, company?.address, company?.city, company?.state, company?.zip_code]);

    // Compute dirty state
    const isDirty = (
        formData.name !== baselineData.name ||
        formData.website !== baselineData.website ||
        formData.contact_phone !== baselineData.contact_phone ||
        formData.address !== baselineData.address ||
        formData.city !== baselineData.city ||
        formData.state !== baselineData.state ||
        formData.zip_code !== baselineData.zip_code
    );

    // Dispatch dirty status to global header Save button
    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    // Dispatch save status to global header
    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: isSavingCompany } }));
        }
    }, [isSavingCompany]);

    // Clean up on unmount
    useEffect(() => {
        return () => {
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        };
    }, []);

    // Listen to global header Save button click
    useEffect(() => {
        const handleTrigger = () => {
            if (formRef.current) {
                formRef.current.requestSubmit();
            }
        };

        window.addEventListener("triggerProfileSave", handleTrigger);
        return () => window.removeEventListener("triggerProfileSave", handleTrigger);
    }, []);

    const handleFieldChange = (field: "name" | "website" | "contact_phone" | "address", value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleAddressChange = (formatted: string, components?: AddressComponents) => {
        setFormData(prev => ({
            ...prev,
            address: components?.formattedAddress || formatted,
            city: components?.city || prev.city,
            state: components?.state || prev.state,
            zip_code: components?.zipCode || prev.zip_code,
            lat: components?.lat ?? prev.lat,
            lng: components?.lng ?? prev.lng,
        }));
    };

    const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        await onSaveCompany(e);
        // On successful save, reset baseline to current form data
        setBaselineData(formData);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            toast({
                title: "File too large",
                description: "Company logo must be 5MB or less.",
                variant: "destructive",
            });
            return;
        }

        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/svg+xml", "image/gif"];
        if (!allowedTypes.includes(file.type)) {
            toast({
                title: "Invalid file format",
                description: "Please upload a JPG, PNG, WebP, SVG, or GIF image.",
                variant: "destructive",
            });
            return;
        }

        const previousLogo = logoUrl;
        const localPreview = URL.createObjectURL(file);
        setLogoUrl(localPreview);
        setUploadingLogo(true);

        try {
            const formDataUpload = new FormData();
            formDataUpload.append("file", file);

            const res = await fetch("/api/upload/company-logo", {
                method: "POST",
                body: formDataUpload,
            });

            const data = await res.json();
            if (!res.ok || data.error) {
                throw new Error(data.error || "Failed to upload company logo");
            }

            setLogoUrl(data.url);
            onLogoUpdated?.(data.url);
            toast({
                title: "Company Logo Updated",
                description: "Your company logo was uploaded successfully.",
                variant: "success",
            });
        } catch (err: any) {
            setLogoUrl(previousLogo);
            toast({
                title: "Upload Failed",
                description: err.message || "Failed to upload company logo",
                variant: "destructive",
            });
        } finally {
            setUploadingLogo(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleRemoveLogo = async () => {
        setUploadingLogo(true);
        try {
            const res = await fetch("/api/upload/company-logo", {
                method: "DELETE",
            });

            const data = await res.json();
            if (!res.ok || data.error) {
                throw new Error(data.error || "Failed to remove company logo");
            }

            setLogoUrl(null);
            onLogoUpdated?.(null);
            toast({
                title: "Logo Removed",
                description: "Company logo has been removed.",
                variant: "success",
            });
        } catch (err: any) {
            toast({
                title: "Removal Failed",
                description: err.message || "Failed to remove company logo",
                variant: "destructive",
            });
        } finally {
            setUploadingLogo(false);
        }
    };

    return (
        <div className="space-y-dynamic">
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                    <CardTitle className="text-base font-bold text-gray-900">Company Identity</CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                    <form ref={formRef} onSubmit={handleFormSubmit} className="space-y-6">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                            <div className="relative h-16 w-16 rounded-lg bg-orange-100 flex items-center justify-center border border-orange-200 text-orange-600 overflow-hidden shrink-0 shadow-sm">
                                {logoUrl ? (
                                    <img
                                        src={logoUrl}
                                        alt="Company Logo"
                                        className="h-full w-full object-contain p-1"
                                        onError={() => setLogoUrl(null)}
                                    />
                                ) : (
                                    <Building2 className="w-8 h-8" />
                                )}
                                {uploadingLogo && (
                                    <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                                        className="hidden"
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={uploadingLogo}
                                        onClick={() => fileInputRef.current?.click()}
                                        className="text-primary border-primary/20 hover:bg-primary/5 font-semibold text-xs h-8"
                                    >
                                        {uploadingLogo ? (
                                            <>
                                                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                                                Uploading...
                                            </>
                                        ) : (
                                            <>
                                                <Upload className="h-3.5 w-3.5 mr-1.5" />
                                                {logoUrl ? "Change Logo" : "Upload Logo"}
                                            </>
                                        )}
                                    </Button>
                                    {logoUrl && !uploadingLogo && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={handleRemoveLogo}
                                            className="text-red-600 hover:text-red-700 hover:bg-red-50 font-semibold text-xs h-8"
                                        >
                                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                                            Remove
                                        </Button>
                                    )}
                                </div>
                                <p className="text-xs text-text-secondary">
                                    JPG, PNG, WebP or SVG (max 5MB).
                                </p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-sm font-medium text-text-secondary">Company Name</label>
                                </div>
                                <input 
                                    name="name" 
                                    type="text" 
                                    value={formData.name}
                                    disabled={Boolean(isStripeFullyOnboarded || company?.kyb_status === "verified")}
                                    onChange={(e) => handleFieldChange("name", e.target.value)}
                                    className={`w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm ${
                                        (isStripeFullyOnboarded || company?.kyb_status === "verified")
                                            ? "bg-gray-50 text-gray-600 cursor-not-allowed border-gray-200"
                                            : ""
                                    }`}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-secondary mb-1">Phone Number</label>
                                <input 
                                    name="contact_phone" 
                                    type="text" 
                                    value={formData.contact_phone}
                                    onChange={(e) => handleFieldChange("contact_phone", e.target.value)}
                                    className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" 
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-secondary mb-1">Company Address</label>
                                <AddressInput
                                    value={formData.address}
                                    onChange={handleAddressChange}
                                    placeholder="Search company address"
                                />
                                <input type="hidden" name="address" value={formData.address} />
                                <input type="hidden" name="city" value={formData.city} />
                                <input type="hidden" name="state" value={formData.state} />
                                <input type="hidden" name="zip_code" value={formData.zip_code} />
                                <input type="hidden" name="lat" value={formData.lat != null ? String(formData.lat) : ""} />
                                <input type="hidden" name="lng" value={formData.lng != null ? String(formData.lng) : ""} />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-secondary mb-1">Website</label>
                                <input 
                                    name="website" 
                                    type="text" 
                                    value={formData.website}
                                    onChange={(e) => handleFieldChange("website", e.target.value)}
                                    placeholder="https://" 
                                    className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" 
                                />
                            </div>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <Card className="shadow-sm border-red-200 bg-red-50/30">
                <CardHeader className="border-b border-red-100 pb-4">
                    <CardTitle className="text-base font-bold text-red-700">Close Company Account</CardTitle>
                </CardHeader>
                <CardContent className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <p className="text-sm text-text-secondary flex-1 max-w-3xl leading-relaxed">
                        By closing your company account, you and your employees (if any) will permanently lose access to SmartBench. Data will be retained based on our retention policy.
                    </p>
                    <div className="shrink-0">
                        <DeleteAccountModal />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

