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
import { LocationPickerMap } from "@/components/ui/location-picker-map";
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
        lat?: number | null;
        lng?: number | null;
        languages?: Language[];
    };
    hasCompany?: boolean;
    onDirtyChange?: (isDirty: boolean) => void;
    onSaveSuccess?: () => void;
    children?: React.ReactNode;
}

export function GeneralProfileTab({ initialData, targetUserId, hasCompany, onDirtyChange, onSaveSuccess, children }: GeneralProfileTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Form states
    const [fullName, setFullName] = useState(initialData.full_name || "");
    const [phone, setPhone] = useState(formatPhoneNumber(initialData.phone || ""));
    const [phoneError, setPhoneError] = useState("");
    const [avatarUrl, setAvatarUrl] = useState(initialData.avatar_url || "");
    const [initialAvatar, setInitialAvatar] = useState(initialData.avatar_url || "");

    useEffect(() => {
        const freshUrl = initialData.avatar_url || "";
        setAvatarUrl(freshUrl);
        setInitialAvatar(freshUrl);
    }, [initialData.avatar_url]);

    useEffect(() => {
        if (initialData.full_name) {
            setFullName(initialData.full_name);
        }
    }, [initialData.full_name]);

    useEffect(() => {
        if (initialData.phone) {
            setPhone(formatPhoneNumber(initialData.phone));
        }
    }, [initialData.phone]);

    useEffect(() => {
        if (initialData.home_city) setCity(initialData.home_city);
        if (initialData.home_state) setState(initialData.home_state);
        if (initialData.home_zip_code) setZipCode(initialData.home_zip_code);
        if (initialData.lat !== undefined) setLat(initialData.lat ?? undefined);
        if (initialData.lng !== undefined) setLng(initialData.lng ?? undefined);
    }, [initialData.home_city, initialData.home_state, initialData.home_zip_code, initialData.lat, initialData.lng]);

    useEffect(() => {
        if (initialData.languages) {
            const savedEnglish = initialData.languages.find(l => l.name === "English");
            setEnglishProficiency(savedEnglish?.proficiency || "");
            setAdditionalLanguages(initialData.languages.filter(l => l.name !== "English"));
        }
    }, [initialData.languages]);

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
    
    // Address & Map states
    const [city, setCity] = useState(initialData.home_city || "");
    const [state, setState] = useState(initialData.home_state || "");
    const [zipCode, setZipCode] = useState(initialData.home_zip_code || "");
    const [lat, setLat] = useState<number | undefined>(initialData.lat ?? undefined);
    const [lng, setLng] = useState<number | undefined>(initialData.lng ?? undefined);
    const [isPinMoved, setIsPinMoved] = useState(false);
    const [isPinConfirmed, setIsPinConfirmed] = useState(false);

    // Languages state
    const savedLanguages: Language[] = initialData.languages || [];
    const savedEnglish = savedLanguages.find(l => l.name === "English");
    const [englishProficiency, setEnglishProficiency] = useState(savedEnglish?.proficiency || "");
    const [additionalLanguages, setAdditionalLanguages] = useState<Language[]>(
        savedLanguages.filter(l => l.name !== "English")
    );
    const [selectedLang, setSelectedLang] = useState("");
    const [selectedProficiency, setSelectedProficiency] = useState("Fluent / Professional");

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

    // Address query state
    const [addressQuery, setAddressQuery] = useState(
        initialData.home_city && initialData.home_state 
            ? `${initialData.home_city}, ${initialData.home_state} ${initialData.home_zip_code || ""}`.trim()
            : initialData.home_zip_code || ""
    );

    // Address selection from autocomplete
    const handleAddressChange = (formattedAddress: string, components?: any) => {
        setAddressQuery(formattedAddress);
        if (components) {
            setZipCode(components.zipCode || "");
            setCity(components.city || "");
            setState(components.state || "");
            if (components.lat && components.lng) {
                setLat(components.lat);
                setLng(components.lng);
                setIsPinMoved(false);
                setIsPinConfirmed(true);
            }
        }
    };

    // Handle pin drag on map
    const handleLocationChange = (newLat: number, newLng: number, address?: string, components?: any) => {
        setLat(newLat);
        setLng(newLng);
        if (components) {
            if (components.city) setCity(components.city);
            if (components.state) setState(components.state);
            if (components.zipCode) setZipCode(components.zipCode);
        }
        setIsPinMoved(true);
        setIsPinConfirmed(false);
    };

    const initialEnglish = (initialData.languages || []).find(l => l.name === "English")?.proficiency || "";
    const isDirty = 
        fullName !== (initialData.full_name || "") ||
        phone !== formatPhoneNumber(initialData.phone || "") ||
        avatarUrl !== initialAvatar ||
        englishProficiency !== initialEnglish ||
        city !== (initialData.home_city || "") ||
        state !== (initialData.home_state || "") ||
        zipCode !== (initialData.home_zip_code || "") ||
        lat !== (initialData.lat ?? undefined) ||
        lng !== (initialData.lng ?? undefined) ||
        JSON.stringify(languages) !== JSON.stringify(initialData.languages || []);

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
                lat,
                lng,
            });

            if (result && result.error) {
                throw new Error(result.error);
            }

            toast({ title: "Profile updated", description: "Your general information has been saved.", variant: "success" });
            lastDispatchedDirty.current = false;
            onDirtyChange?.(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profilePhotoUpdated", { detail: { url: avatarUrl } }));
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
        <form id="profile-general-form" onSubmit={handleSubmit} className="space-y-6">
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
                        <Label className="text-xs font-bold text-gray-700">Search Address <span className="text-red-500">*</span></Label>
                        <AddressInput
                            value={addressQuery}
                            onChange={handleAddressChange}
                            placeholder="Type to search your home address..."
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="city" className="text-xs font-bold text-gray-700">City <span className="text-red-500">*</span></Label>
                            <Input
                                id="city"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                placeholder="Minneapolis"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="state" className="text-xs font-bold text-gray-700">State <span className="text-red-500">*</span></Label>
                            <Input
                                id="state"
                                value={state}
                                onChange={(e) => setState(e.target.value)}
                                placeholder="MN"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="zipCode" className="text-xs font-bold text-gray-700">Zip Code</Label>
                            <Input
                                id="zipCode"
                                value={zipCode}
                                onChange={(e) => setZipCode(e.target.value.replace(/\D/g, "").slice(0, 5))}
                                placeholder="55401"
                                maxLength={5}
                            />
                        </div>
                    </div>

                    {/* Location Pin Map */}
                    {lat && lng && (
                        <div className="pt-2">
                            <div className="flex items-center justify-between mb-2">
                                <Label className="text-xs font-semibold text-gray-700">Refine Location on Map</Label>
                                {isPinMoved && !isPinConfirmed && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => setIsPinConfirmed(true)}
                                        className="h-8 px-3 text-xs font-bold bg-primary text-white hover:bg-primary/90 shadow-sm cursor-pointer transition-all duration-200"
                                    >
                                        Confirm Pin Location
                                    </Button>
                                )}
                            </div>
                            <div className="h-52 rounded-xl overflow-hidden border border-gray-200">
                                <LocationPickerMap
                                    lat={lat}
                                    lng={lng}
                                    onChange={handleLocationChange}
                                />
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Spoken Languages Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Globe className="h-5 w-5 text-primary" />
                        Languages
                    </CardTitle>
                    <CardDescription>
                        List the languages you speak to match with bilingual job sites and crews.
                    </CardDescription>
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
                            <p className="text-xs text-text-secondary mt-0.5">
                                Add other languages you speak to match with bilingual crews and job sites.
                            </p>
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
                                    {additionalLanguages.map((lang) => (
                                        <Badge
                                            key={lang.name}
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

            {/* ── Company Affiliation & Account Management — only shown when user has an active company ── */}
            {hasCompany && (
                <Card className="border border-card-border bg-white shadow-xs">
                    <CardHeader className="pb-3 border-b border-card-border/60">
                        <CardTitle className="text-base font-bold text-gray-900">
                            Company Affiliation &amp; Account
                        </CardTitle>
                        <CardDescription className="text-xs text-text-secondary">
                            Manage your connection with your current employer. Leaving your company frees your account to join a different contractor.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
                            <div className="space-y-1">
                                <p className="text-sm font-bold text-gray-900">Leave Current Employer</p>
                                <p className="text-xs text-text-secondary max-w-md">
                                    Unlink your worker profile from your current company. You will be removed from their team roster and your account will be reset so you can accept an invitation from another company.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={async () => {
                                    if (!confirm("Are you sure you want to leave your current company? You will be removed from their roster and can join a new company.")) {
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

