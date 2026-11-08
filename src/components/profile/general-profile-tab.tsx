"use client";

import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel, SelectSeparator } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { updateGeneralProfileAction } from "@/app/app/settings/actions";
import { createClient } from "@/lib/supabase/client";
import { AddressInput } from "@/components/ui/address-input";
import { Camera, User, Phone, MapPin, Globe, Plus, X, Save, Loader2, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import tzlookup from "tz-lookup";
import { FEATURED_LANGUAGES, OTHER_LANGUAGES, PROFICIENCIES } from "@/lib/constants/languages";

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

export function formatPhoneNumber(input: string): string {
    if (!input) return "";
    let digits = input.replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) {
        digits = digits.slice(1);
    }
    digits = digits.slice(0, 10);
    
    if (digits.length > 6) {
        return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length > 3) {
        return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    } else if (digits.length > 0) {
        return `(${digits}`;
    }
    return "";
}

interface Language {
    name: string;
    proficiency: string;
}

interface GeneralProfileTabProps {
    targetUserId?: string;
    initialData: {
        id: string;
        email: string;
        full_name?: string | null;
        phone?: string | null;
        avatar_url?: string | null;
        home_city?: string | null;
        home_state?: string | null;
        home_zip_code?: string | null;
        home_street_address?: string | null;
        home_formatted_address?: string | null;
        lat?: number | null;
        lng?: number | null;
        languages?: Language[];
    };
    hasCompany?: boolean;
    isSuperAdmin?: boolean;
    isCompanyAdmin?: boolean;
    onDirtyChange?: (isDirty: boolean) => void;
    onSaveSuccess?: () => void;
    children?: React.ReactNode;
}

export function GeneralProfileTab({ initialData, targetUserId, hasCompany, isSuperAdmin, isCompanyAdmin, onDirtyChange, onSaveSuccess, children }: GeneralProfileTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Form states
    const [savedData, setSavedData] = useState(() => {
        const rawLangs: Language[] = Array.isArray(initialData.languages) ? initialData.languages : [];
        const savedEng = rawLangs.find(l => l && l.name === "English")?.proficiency || "";
        const nonEng = rawLangs.filter(l => l && l.name && l.name !== "English");
        const uniqueNonEng: Language[] = [];
        const seen = new Set<string>();
        for (const item of nonEng) {
            if (!seen.has(item.name)) {
                seen.add(item.name);
                uniqueNonEng.push(item);
            }
        }
        return {
            fullName: initialData.full_name || "",
            phone: formatPhoneNumber(initialData.phone || ""),
            avatarUrl: initialData.avatar_url || "",
            city: initialData.home_city || "",
            state: initialData.home_state || "",
            zipCode: initialData.home_zip_code || "",
            streetAddress: initialData.home_street_address || "",
            formattedAddress: initialData.home_formatted_address || "",
            lat: initialData.lat ?? undefined,
            lng: initialData.lng ?? undefined,
            englishProficiency: savedEng,
            additionalLanguages: uniqueNonEng,
            languagesJson: JSON.stringify(rawLangs),
        };
    });

    const [fullName, setFullName] = useState(savedData.fullName);
    const [phone, setPhone] = useState(savedData.phone);
    const [phoneError, setPhoneError] = useState("");
    const [avatarUrl, setAvatarUrl] = useState(savedData.avatarUrl);
    const [initialAvatar, setInitialAvatar] = useState(savedData.avatarUrl);

    // Address & Map states
    const [city, setCity] = useState(savedData.city);
    const [state, setState] = useState(savedData.state);
    const [zipCode, setZipCode] = useState(savedData.zipCode);
    const [streetAddress, setStreetAddress] = useState(savedData.streetAddress);
    const [formattedAddress, setFormattedAddress] = useState(savedData.formattedAddress);
    const [lat, setLat] = useState<number | undefined>(savedData.lat);
    const [lng, setLng] = useState<number | undefined>(savedData.lng);

    // Languages state
    const [englishProficiency, setEnglishProficiency] = useState(savedData.englishProficiency);
    const [additionalLanguages, setAdditionalLanguages] = useState<Language[]>(savedData.additionalLanguages);
    const [selectedLang, setSelectedLang] = useState("");
    const [selectedProficiency, setSelectedProficiency] = useState("Fluent / Professional");

    // Address query state
    const initialResolvedQuery = savedData.formattedAddress || (
        savedData.streetAddress
            ? `${savedData.streetAddress}, ${savedData.city} ${savedData.state} ${savedData.zipCode}`.trim()
            : (savedData.city && savedData.state 
                ? `${savedData.city}, ${savedData.state} ${savedData.zipCode}`.trim()
                : savedData.zipCode)
    );
    const [addressQuery, setAddressQuery] = useState(initialResolvedQuery);

    // Track initialData serialization to only sync when incoming server props genuinely change
    const initialDataSyncKey = `${initialData.id || ""}_${initialData.full_name || ""}_${initialData.phone || ""}_${initialData.avatar_url || ""}_${initialData.home_city || ""}_${initialData.home_state || ""}_${initialData.home_zip_code || ""}_${initialData.home_street_address || ""}_${initialData.home_formatted_address || ""}_${initialData.lat ?? ""}_${initialData.lng ?? ""}_${JSON.stringify(initialData.languages || [])}`;
    const lastSyncedKey = useRef(initialDataSyncKey);

    useEffect(() => {
        if (lastSyncedKey.current === initialDataSyncKey) return;
        lastSyncedKey.current = initialDataSyncKey;

        const rawLangs: Language[] = Array.isArray(initialData.languages) ? initialData.languages : [];
        const savedEng = rawLangs.find(l => l && l.name === "English")?.proficiency || "";
        const nonEng = rawLangs.filter(l => l && l.name && l.name !== "English");
        const uniqueNonEng: Language[] = [];
        const seen = new Set<string>();
        for (const item of nonEng) {
            if (!seen.has(item.name)) {
                seen.add(item.name);
                uniqueNonEng.push(item);
            }
        }

        const freshUrl = initialData.avatar_url || "";
        const freshFullName = initialData.full_name || "";
        const freshPhone = formatPhoneNumber(initialData.phone || "");
        const freshCity = initialData.home_city || "";
        const freshState = initialData.home_state || "";
        const freshZip = initialData.home_zip_code || "";
        const freshStreet = initialData.home_street_address || "";
        const freshFormatted = initialData.home_formatted_address || "";
        const freshLat = initialData.lat ?? undefined;
        const freshLng = initialData.lng ?? undefined;

        setSavedData({
            fullName: freshFullName,
            phone: freshPhone,
            avatarUrl: freshUrl,
            city: freshCity,
            state: freshState,
            zipCode: freshZip,
            streetAddress: freshStreet,
            formattedAddress: freshFormatted,
            lat: freshLat,
            lng: freshLng,
            englishProficiency: savedEng,
            additionalLanguages: uniqueNonEng,
            languagesJson: JSON.stringify(rawLangs),
        });

        setFullName(freshFullName);
        setPhone(freshPhone);
        setAvatarUrl(freshUrl);
        setInitialAvatar(freshUrl);
        setCity(freshCity);
        setState(freshState);
        setZipCode(freshZip);
        setStreetAddress(freshStreet);
        setFormattedAddress(freshFormatted);
        setLat(freshLat);
        setLng(freshLng);
        setEnglishProficiency(savedEng);
        setAdditionalLanguages(uniqueNonEng);

        const resolvedAddress = freshFormatted || (
            freshStreet
                ? `${freshStreet}, ${freshCity}, ${freshState} ${freshZip}`.trim()
                : (freshCity && freshState
                    ? `${freshCity}, ${freshState} ${freshZip}`.trim()
                    : freshZip)
        );
        if (resolvedAddress) setAddressQuery(resolvedAddress);
    }, [initialDataSyncKey]);

    const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const formatted = formatPhoneNumber(e.target.value);
        setPhone(formatted);
        const digits = formatted.replace(/\D/g, "");
        if (digits.length > 0 && digits.length < 10) {
            setPhoneError("Phone number must have 10 digits (e.g. (555) 123-4567)");
        } else {
            setPhoneError("");
        }
    };

    const languages: Language[] = [
        // Only include English once the user has confirmed a proficiency
        ...(englishProficiency ? [{ name: "English", proficiency: englishProficiency }] : []),
        ...additionalLanguages
    ];

    // Whether the user has confirmed their English proficiency (required before adding other languages)
    const englishConfirmed = Boolean(englishProficiency);

    // Handle photo upload with instant local preview
    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            toast({ title: "File too large", description: "Image must be under 5MB.", variant: "destructive" });
            return;
        }

        const previousAvatar = avatarUrl;
        // Instant visual feedback so user immediately sees their new photo
        const localPreviewUrl = URL.createObjectURL(file);
        setAvatarUrl(localPreviewUrl);

        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);
            formData.append("update_profile", "true");

            const res = await fetch("/api/upload/photo", {
                method: "POST",
                body: formData,
            });

            const data = await res.json();
            if (!res.ok || data.error) throw new Error(data.error || "Upload failed");

            setAvatarUrl(data.url);
            setInitialAvatar(data.url);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profilePhotoUpdated", { detail: { url: data.url } }));
            }
            toast({ title: "Photo updated", description: "Your avatar image was uploaded successfully.", variant: "success" });
        } catch (err: any) {
            // Revert back if upload failed
            setAvatarUrl(previousAvatar);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profilePhotoUpdated", { detail: { url: previousAvatar } }));
            }
            toast({ title: "Upload failed", description: err.message, variant: "destructive" });
        } finally {
            setUploading(false);
            // Reset input value so user can re-select the same file if needed
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    // Add additional language
    const handleAddLanguage = () => {
        if (!selectedLang) return;
        if (additionalLanguages.some(l => l.name === selectedLang)) {
            toast({ title: "Language already added", variant: "destructive" });
            return;
        }
        setAdditionalLanguages([...additionalLanguages, { name: selectedLang, proficiency: selectedProficiency }]);
        setSelectedLang("");
        setSelectedProficiency("Fluent");
    };

    // Remove additional language
    const handleRemoveLanguage = (langName: string) => {
        setAdditionalLanguages(additionalLanguages.filter(l => l.name !== langName));
    };

    // Address selection from autocomplete
    const handleAddressChange = (formatted: string, components?: any) => {
        setAddressQuery(formatted);
        setFormattedAddress(formatted);
        if (components) {
            setZipCode(components.zipCode || "");
            setCity(components.city || "");
            setState(components.state || "");
            setStreetAddress(components.street || "");
            if (components.lat && components.lng) {
                setLat(components.lat);
                setLng(components.lng);
            }
        }
    };

    const isDirty = 
        fullName !== savedData.fullName ||
        phone !== savedData.phone ||
        avatarUrl !== savedData.avatarUrl ||
        englishProficiency !== savedData.englishProficiency ||
        city !== savedData.city ||
        state !== savedData.state ||
        zipCode !== savedData.zipCode ||
        streetAddress !== savedData.streetAddress ||
        formattedAddress !== savedData.formattedAddress ||
        lat !== savedData.lat ||
        lng !== savedData.lng ||
        JSON.stringify(languages) !== savedData.languagesJson;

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

    // Save profile changes
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!fullName.trim()) {
            toast({ title: "Name required", description: "Please enter your full name.", variant: "destructive" });
            return;
        }

        const phoneDigits = phone.replace(/\D/g, "");
        if (phoneDigits.length > 0 && phoneDigits.length < 10) {
            setPhoneError("Phone number must have 10 digits (e.g. (555) 123-4567)");
            toast({ title: "Invalid Phone Number", description: "Please enter a valid 10-digit phone number.", variant: "destructive" });
            return;
        }
        setPhoneError("");

        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
            window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            const result = await updateGeneralProfileAction({
                worker_id: targetUserId || initialData.id,
                full_name: fullName.trim(),
                phone: phone.trim(),
                avatar_url: avatarUrl,
                languages,
                home_city: city.trim(),
                home_state: state.trim(),
                home_zip_code: zipCode.trim(),
                home_street_address: streetAddress.trim(),
                home_formatted_address: (formattedAddress || addressQuery).trim(),
                lat,
                lng,
            });

            if (result && result.error) {
                throw new Error(result.error);
            }

            // Sync auth metadata on client if updating own profile
            try {
                const supabaseClient = createClient();
                await supabaseClient.auth.updateUser({
                    data: {
                        full_name: fullName.trim(),
                        name: fullName.trim(),
                        phone: phone.trim(),
                    }
                });
            } catch (authErr) {
                console.warn("Client auth metadata update error:", authErr);
            }

            toast({ title: "Profile updated", description: "Your general information has been saved.", variant: "success" });
            const savedRawLangs = [...languages];
            const nextSaved = {
                fullName: fullName.trim(),
                phone: phone.trim(),
                avatarUrl,
                city: city.trim(),
                state: state.trim(),
                zipCode: zipCode.trim(),
                streetAddress: streetAddress.trim(),
                formattedAddress: (formattedAddress || addressQuery).trim(),
                lat,
                lng,
                englishProficiency,
                additionalLanguages: [...additionalLanguages],
                languagesJson: JSON.stringify(savedRawLangs),
            };
            setSavedData(nextSaved);
            lastDispatchedDirty.current = false;
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profilePhotoUpdated", { detail: { url: avatarUrl } }));
                window.dispatchEvent(new CustomEvent("profileNameUpdated", { detail: { name: fullName.trim() } }));
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileDirtyStatus", { detail: { isDirty: false } }));
            }
            onSaveSuccess?.();
        } catch (err: any) {
            toast({ title: "Save failed", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
                window.dispatchEvent(new CustomEvent("employeeProfileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    return (
        <form id="profile-general-form" onSubmit={handleSubmit} noValidate className="space-y-6">
            {/* Avatar & Basic Info Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <User className="h-5 w-5 text-primary" />
                        Personal Details
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Avatar Upload Section */}
                    {(() => {
                        const hasRealPhoto = Boolean(avatarUrl && !avatarUrl.includes('ui-avatars.com'));
                        // Derive initials for the colored fallback circle
                        const displayName = fullName || initialData.email || 'User';
                        const initials = displayName.trim().split(/\s+/).map((w: string) => w[0]?.toUpperCase() || '').slice(0, 2).join('');

                        return (
                            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 pb-6 border-b border-gray-100">
                                <div className="relative group">
                                    {/* Always render the colored-initial fallback circle underneath */}
                                    <div className="relative h-24 w-24 rounded-full overflow-hidden border-2 border-gray-200 shadow-md flex items-center justify-center bg-primary text-white text-2xl font-bold select-none">
                                        <span>{initials}</span>
                                        {hasRealPhoto && (
                                            <img
                                                src={avatarUrl}
                                                alt={displayName}
                                                className="absolute inset-0 h-full w-full object-cover"
                                                onError={(e) => {
                                                    (e.target as HTMLImageElement).onerror = null;
                                                    (e.target as HTMLImageElement).style.display = 'none';
                                                }}
                                            />
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={uploading}
                                        className="absolute inset-0 rounded-full bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50 cursor-pointer"
                                        aria-label="Change photo"
                                    >
                                        {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
                                    </button>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        accept="image/*"
                                        className="hidden"
                                    />
                                </div>

                                <div className="text-center sm:text-left space-y-1.5 flex-1">
                                    <p className="text-sm font-semibold text-gray-900">Profile Photo</p>
                                    <p className="text-xs text-text-secondary">
                                        JPG, PNG or WebP (max 5MB).
                                    </p>
                                    <div className="pt-1 flex gap-2 justify-center sm:justify-start">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={uploading || !!targetUserId}
                                            title={!!targetUserId ? "Profile photo can only be changed by the user" : undefined}
                                            className="text-xs font-semibold"
                                        >
                                            {uploading ? (
                                                "Uploading..."
                                            ) : (
                                                <>
                                                    <Camera className="h-3.5 w-3.5 mr-1.5 text-gray-500" />
                                                    {hasRealPhoto ? "Change Photo" : "Upload Photo"}
                                                </>
                                            )}
                                        </Button>
                                        {/* Remove is only shown when the user has a real uploaded photo — never for the colored initials fallback */}
                                        {hasRealPhoto && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                disabled={uploading || !!targetUserId}
                                                title={!!targetUserId ? "Profile photo can only be changed by the user" : undefined}
                                                onClick={async () => {
                                                    setAvatarUrl("");
                                                    setInitialAvatar("");
                                                    try {
                                                        const { removeAvatarAction } = await import("@/app/app/settings/actions");
                                                        await removeAvatarAction();
                                                        if (typeof window !== "undefined") {
                                                            window.dispatchEvent(new CustomEvent("profilePhotoUpdated", { detail: { url: "" } }));
                                                        }
                                                    } catch {}
                                                }}
                                                className="text-xs font-semibold text-red-500 hover:text-red-700 hover:bg-red-50"
                                            >
                                                Remove
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })()}

                    {/* Name & Phone Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="full_name" className="text-xs font-bold text-gray-700">
                                Full Name <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="full_name"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="e.g. John Doe"
                                required
                                readOnly={!!targetUserId}
                                title={!!targetUserId ? "Name can only be changed by the user" : undefined}
                                className={`font-medium ${!!targetUserId ? 'bg-slate-50 border-slate-200 text-slate-800 cursor-not-allowed focus-visible:ring-0 focus-visible:border-slate-200 select-all' : ''}`}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="phone" className="text-xs font-bold text-gray-700">
                                Phone Number <span className="text-red-500">*</span>
                            </Label>
                            <div className="relative">
                                <Input
                                    id="phone"
                                    type="tel"
                                    value={phone}
                                    onChange={handlePhoneChange}
                                    placeholder="e.g. (555) 123-4567"
                                    readOnly={!!targetUserId}
                                    title={!!targetUserId ? "Phone number can only be changed by the user" : undefined}
                                    className={`pl-9 font-medium placeholder:text-gray-400 placeholder:font-normal ${phoneError ? "border-red-500 focus-visible:ring-red-500" : ""} ${!!targetUserId ? 'bg-slate-50 border-slate-200 text-slate-800 cursor-not-allowed focus-visible:ring-0 focus-visible:border-slate-200 select-all' : ''}`}
                                />
                                <Phone className="h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                            </div>
                            {phoneError && (
                                <p className="text-[11px] text-red-600 font-medium">{phoneError}</p>
                            )}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="email" className="text-xs font-bold text-gray-700">
                            Email Address
                        </Label>
                        <div className="relative">
                            <Input
                                id="email"
                                value={initialData.email || ""}
                                readOnly
                                tabIndex={-1}
                                title="Email address cannot be changed"
                                className="bg-slate-50 border-slate-200 text-slate-800 font-medium cursor-not-allowed focus-visible:ring-0 focus-visible:border-slate-200 select-all"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Address & Location Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <MapPin className="h-5 w-5 text-primary" />
                        Home Address
                        <InfoTooltip text="Used to calculate travel radius and job site proximity on the marketplace." />
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">Address <span className="text-red-500">*</span></Label>
                        <AddressInput
                            value={addressQuery}
                            onChange={handleAddressChange}
                            placeholder="Type to search your home address..."
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Spoken Languages Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Globe className="h-5 w-5 text-primary" />
                        Languages
                        <InfoTooltip text="List the languages you speak to match with bilingual job sites and crews." />
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* English Proficiency — Required */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">
                            English Proficiency <span className="text-red-500">*</span>
                        </Label>
                        <Select value={englishProficiency} onValueChange={v => setEnglishProficiency(v)}>
                            <SelectTrigger className="bg-white max-w-sm">
                                <SelectValue placeholder="Select your English proficiency..." />
                            </SelectTrigger>
                            <SelectContent>
                                {PROFICIENCIES.map(prof => (
                                    <SelectItem key={prof.value} value={prof.value}>
                                        {prof.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>

                        </Select>
                        {/* Show description of the currently selected level below the trigger */}
                        {englishConfirmed ? (
                            <p className="text-[11px] text-text-secondary">
                                {PROFICIENCIES.find(p => p.value === englishProficiency)?.description}
                            </p>
                        ) : (
                            <p className="text-[11px] text-amber-700 font-medium">
                                Select your English proficiency to unlock additional languages.
                            </p>
                        )}
                    </div>


                    {/* Additional Languages — locked until English is set */}
                    <div className={`pt-4 border-t border-card-border space-y-4 transition-opacity duration-200 ${
                        englishConfirmed ? "opacity-100" : "opacity-40 pointer-events-none select-none"
                    }`}>
                        <div>
                            <h3 className="text-sm font-bold text-gray-900">Additional Languages <span className="text-text-tertiary font-normal text-xs">(Optional)</span></h3>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start max-w-2xl">
                            <div className="sm:col-span-5 space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Language</Label>
                                <Select value={selectedLang} onValueChange={setSelectedLang} disabled={!englishConfirmed}>
                                    <SelectTrigger className="w-full bg-white h-10">
                                        <SelectValue placeholder="Select a language..." />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-72">
                                        <SelectGroup>
                                            <SelectLabel className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Top Featured Languages</SelectLabel>
                                            {FEATURED_LANGUAGES
                                                .filter(lang => lang.name !== "English" && !additionalLanguages.some(l => l.name === lang.name))
                                                .map(lang => (
                                                    <SelectItem key={lang.name} value={lang.name}>
                                                        {lang.name} {lang.native ? `(${lang.native})` : ''}
                                                    </SelectItem>
                                                ))}
                                        </SelectGroup>
                                        <SelectSeparator />
                                        <SelectGroup>
                                            <SelectLabel className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">All Languages (A–Z)</SelectLabel>
                                            {OTHER_LANGUAGES
                                                .filter(lang => lang.name !== "English" && !additionalLanguages.some(l => l.name === lang.name))
                                                .map(lang => (
                                                    <SelectItem key={lang.name} value={lang.name}>
                                                        {lang.name} {lang.native ? `(${lang.native})` : ''}
                                                    </SelectItem>
                                                ))}
                                        </SelectGroup>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="sm:col-span-4 space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Proficiency</Label>
                                <Select value={selectedProficiency} onValueChange={setSelectedProficiency} disabled={!englishConfirmed}>
                                    <SelectTrigger className="w-full bg-white h-10">
                                        <SelectValue placeholder="Proficiency" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PROFICIENCIES.filter(p => p.value !== "None").map(prof => (
                                            <SelectItem key={prof.value} value={prof.value}>
                                                {prof.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="sm:col-span-3 space-y-1.5">
                                <Label className="text-xs opacity-0 hidden sm:block">Action</Label>
                                <Button
                                    type="button"
                                    onClick={handleAddLanguage}
                                    disabled={!selectedLang || !selectedProficiency || !englishConfirmed}
                                    className={`w-full font-bold h-10 transition-all duration-200 ${
                                        selectedLang && selectedProficiency && englishConfirmed
                                            ? "bg-primary text-white hover:bg-primary/90 shadow-sm cursor-pointer"
                                            : "bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed hover:bg-gray-100"
                                    }`}
                                >
                                    <Plus className="h-4 w-4 mr-1" /> Add
                                </Button>
                            </div>
                        </div>

                        {/* Badges for added additional languages */}
                        {additionalLanguages.length > 0 && (
                            <div className="space-y-2 pt-2">
                                <p className="text-xs font-semibold text-gray-600">Added Languages:</p>
                                <div className="flex flex-wrap gap-2">
                                    {additionalLanguages.map((lang, idx) => (
                                        <Badge
                                            key={`${lang.name}-${idx}`}
                                            variant="secondary"
                                            className="px-3 py-1.5 text-xs font-semibold bg-primary/5 text-primary border border-primary/20 flex items-center gap-2 rounded-lg"
                                        >
                                            <span>{lang.name}</span>
                                            <span className="text-[10px] text-primary/70 font-normal">({lang.proficiency})</span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveLanguage(lang.name)}
                                                className="text-primary/50 hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                                                aria-label={`Remove ${lang.name}`}
                                            >
                                                <X size={13} />
                                            </button>
                                        </Badge>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* ── My Account / Account Management ── */}
            {hasCompany && !isCompanyAdmin && (
                <Card className="border border-card-border bg-white shadow-xs">
                    <CardHeader className="pb-3 border-b border-card-border/60">
                        <CardTitle className="text-base font-bold text-gray-900">
                            My Account
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
                            <div className="space-y-1">
                                <p className="text-sm font-bold text-gray-900">Leave Company</p>
                                <p className="text-xs text-text-secondary max-w-md">
                                    Unlink your profile from your current company. You will be removed from their roster and you will not be able to participate in the marketplace.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={async () => {
                                    if (!confirm("Are you sure you want to leave your current company?")) {
                                        return;
                                    }
                                    try {
                                        const { leaveCompanyAction } = await import("@/app/app/settings/actions");
                                        const res = await leaveCompanyAction();
                                        if (res && 'success' in res && res.success) {
                                            toast({
                                                title: "Company Affiliation Removed",
                                                description: "You have unlinked from your employer and are now free to join a new company.",
                                                variant: "success",
                                            });
                                            if (onSaveSuccess) onSaveSuccess();
                                            window.location.reload();
                                        }
                                    } catch (err: any) {
                                        toast({
                                            title: "Cannot Leave Company",
                                            description: err.message || "Failed to leave company",
                                            variant: "destructive",
                                        });
                                    }
                                }}
                                className="text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 shrink-0 cursor-pointer h-9 px-4"
                            >
                                Leave Company
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {children}
        </form>
    );
}

