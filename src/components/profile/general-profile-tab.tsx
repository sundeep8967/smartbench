"use client";

import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { updateGeneralProfileAction, removeAvatarAction } from "@/app/app/settings/actions";
import { LocationPickerMap } from "@/components/ui/location-picker-map";
import { AddressInput } from "@/components/ui/address-input";
import { Camera, User, Phone, MapPin, Globe, Plus, X, Save, Loader2 } from "lucide-react";
import tzlookup from "tz-lookup";

const AVAILABLE_LANGUAGES = [
    "English", "Spanish", "French", "Portuguese", "Somali", 
    "Hmong", "Arabic", "Vietnamese", "Polish", "German", "Tagalog", "Other"
];
const PROFICIENCIES = ["Fluent", "Basic Conversation", "Minimal"];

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
}

export function GeneralProfileTab({ initialData }: GeneralProfileTabProps) {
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
        if (initialData.avatar_url) {
            setAvatarUrl(initialData.avatar_url);
            setInitialAvatar(initialData.avatar_url);
        }
    }, [initialData.avatar_url]);

    useEffect(() => {
        if (initialData.phone) {
            setPhone(formatPhoneNumber(initialData.phone));
        }
    }, [initialData.phone]);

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

    // Languages state — no default; English proficiency must be confirmed first
    const savedLanguages: Language[] = initialData.languages || [];
    const savedEnglish = savedLanguages.find(l => l.name === "English");
    const [englishProficiency, setEnglishProficiency] = useState(savedEnglish?.proficiency || "");
    const [englishConfirmed, setEnglishConfirmed] = useState(!!savedEnglish);
    const [languages, setLanguages] = useState<Language[]>(savedLanguages);
    const [selectedLang, setSelectedLang] = useState("");
    const [selectedProficiency, setSelectedProficiency] = useState("Fluent");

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

    // Add language
    const handleAddLanguage = () => {
        if (!selectedLang) return;
        if (languages.some(l => l.name === selectedLang)) {
            toast({ title: "Language already added", variant: "destructive" });
            return;
        }
        setLanguages([...languages, { name: selectedLang, proficiency: selectedProficiency }]);
        setSelectedLang("");
        setSelectedProficiency("Fluent");
    };

    // Remove language
    const handleRemoveLanguage = (langName: string) => {
        if (langName === "English") return; // English cannot be removed
        setLanguages(languages.filter(l => l.name !== langName));
    };

    // Confirm English proficiency
    const handleConfirmEnglish = () => {
        if (!englishProficiency) return;
        const withoutEnglish = languages.filter(l => l.name !== "English");
        setLanguages([{ name: "English", proficiency: englishProficiency }, ...withoutEnglish]);
        setEnglishConfirmed(true);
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

    const isDirty = 
        fullName !== (initialData.full_name || "") ||
        phone !== formatPhoneNumber(initialData.phone || "") ||
        avatarUrl !== initialAvatar ||
        city !== (initialData.home_city || "") ||
        state !== (initialData.home_state || "") ||
        zipCode !== (initialData.home_zip_code || "") ||
        lat !== (initialData.lat ?? undefined) ||
        lng !== (initialData.lng ?? undefined) ||
        JSON.stringify(languages) !== JSON.stringify(initialData.languages || []);

    const lastDispatchedDirty = useRef<boolean | null>(null);
    useEffect(() => {
        if (typeof window !== "undefined" && lastDispatchedDirty.current !== isDirty) {
            lastDispatchedDirty.current = isDirty;
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    });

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
        }
        try {
            await updateGeneralProfileAction({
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

            toast({ title: "Profile updated", description: "Your general information has been saved.", variant: "success" });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profilePhotoUpdated", { detail: { url: avatarUrl } }));
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        } catch (err: any) {
            toast({ title: "Save failed", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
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
                    <CardDescription>
                        Update your photo, name, and direct contact details.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Avatar Upload Section */}
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 pb-6 border-b border-gray-100">
                        <div className="relative group">
                            <div className="h-24 w-24 rounded-full overflow-hidden border-2 border-gray-200 bg-gray-100 flex items-center justify-center shadow-md">
                                <img
                                    src={avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || initialData.email || 'User')}&background=2563eb&color=fff&size=128&bold=true`}
                                    alt={fullName || "Avatar"}
                                    className="h-full w-full object-cover"
                                    referrerPolicy="no-referrer"
                                    crossOrigin="anonymous"
                                    onError={(e) => {
                                        const name = fullName || initialData.email || 'User';
                                        (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563eb&color=fff&size=128&bold=true`;
                                    }}
                                />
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
                                JPG, PNG or WebP (max 5MB). Professional headshot recommended.
                            </p>
                            <div className="pt-1 flex gap-2 justify-center sm:justify-start">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploading}
                                    className="text-xs font-semibold"
                                >
                                    {uploading ? (
                                        "Uploading..."
                                    ) : (
                                        <>
                                            <Camera className="h-3.5 w-3.5 mr-1.5 text-gray-500" />
                                            {avatarUrl ? "Change Photo" : "Upload Photo"}
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>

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
                                className="font-medium"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="phone" className="text-xs font-bold text-gray-700">
                                    Phone Number
                                </Label>
                                <span className="text-[11px] text-text-tertiary">10 digits (US)</span>
                            </div>
                            <div className="relative">
                                <Input
                                    id="phone"
                                    type="tel"
                                    value={phone}
                                    onChange={handlePhoneChange}
                                    placeholder="(555) 123-4567"
                                    className={`pl-9 font-medium ${phoneError ? "border-red-500 focus-visible:ring-red-500" : ""}`}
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
                        <p className="text-[11px] text-text-tertiary">Email address is tied to your login account.</p>
                    </div>
                </CardContent>
            </Card>

            {/* Address & Location Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <MapPin className="h-5 w-5 text-primary" />
                        Home Address & Location
                    </CardTitle>
                    <CardDescription>
                        Used to calculate travel radius and job site proximity on the marketplace.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700">Search Address</Label>
                        <AddressInput
                            value={addressQuery}
                            onChange={handleAddressChange}
                            placeholder="Type to search your home address..."
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="city" className="text-xs font-bold text-gray-700">City</Label>
                            <Input
                                id="city"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                placeholder="Minneapolis"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="state" className="text-xs font-bold text-gray-700">State</Label>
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
                <CardContent className="space-y-5">
                    {/* Step 1: English proficiency (always required first) */}
                    <div className={`rounded-xl border p-4 space-y-3 ${
                        englishConfirmed ? "border-green-200 bg-green-50/50" : "border-amber-200 bg-amber-50/50"
                    }`}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-bold text-gray-900">English Proficiency <span className="text-red-500">*</span></p>
                                <p className="text-xs text-text-secondary mt-0.5">Required — select your level of English fluency</p>
                            </div>
                            {englishConfirmed && (
                                <span className="text-xs font-semibold text-green-700 bg-green-100 border border-green-200 px-2.5 py-1 rounded-full">
                                    ✓ Confirmed
                                </span>
                            )}
                        </div>
                        <div className="flex gap-3 items-end">
                            <div className="flex-1 space-y-1.5">
                                <Select
                                    value={englishProficiency}
                                    onValueChange={v => { setEnglishProficiency(v); setEnglishConfirmed(false); }}
                                >
                                    <SelectTrigger className="bg-white">
                                        <SelectValue placeholder="Select your English proficiency..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PROFICIENCIES.map(prof => (
                                            <SelectItem key={prof} value={prof}>{prof}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            {!englishConfirmed && (
                                <Button
                                    type="button"
                                    onClick={handleConfirmEnglish}
                                    disabled={!englishProficiency}
                                    className="h-10 px-4 font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                                >
                                    Confirm
                                </Button>
                            )}
                            {englishConfirmed && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setEnglishConfirmed(false)}
                                    className="h-10 px-4 text-xs font-semibold shrink-0"
                                >
                                    Edit
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Step 2: Additional languages — only unlocked after English confirmed */}
                    <div className={`space-y-4 transition-opacity duration-200 ${
                        englishConfirmed ? "opacity-100" : "opacity-40 pointer-events-none select-none"
                    }`}>
                        <p className="text-xs font-semibold text-gray-600">
                            Additional Languages
                            {!englishConfirmed && <span className="ml-2 text-amber-600 font-normal">(confirm English proficiency first)</span>}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                            <div className="sm:col-span-6 space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">Language</Label>
                                <Select value={selectedLang} onValueChange={setSelectedLang}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Select a language..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {AVAILABLE_LANGUAGES
                                            .filter(lang => lang !== "English" && !languages.some(l => l.name === lang))
                                            .map(lang => (
                                                <SelectItem key={lang} value={lang}>{lang}</SelectItem>
                                            ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="sm:col-span-3 space-y-1.5">
                                <Label className="text-xs font-bold text-gray-700">Proficiency</Label>
                                <Select value={selectedProficiency} onValueChange={setSelectedProficiency}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Proficiency" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PROFICIENCIES.map(prof => (
                                            <SelectItem key={prof} value={prof}>{prof}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="sm:col-span-3">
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
                                    <Plus className="h-4 w-4 mr-1" />
                                    Add
                                </Button>
                            </div>
                        </div>

                        {/* Confirmed language badges — English shown first, locked */}
                        <div className="pt-2 border-t border-gray-100">
                            <p className="text-xs font-semibold text-gray-600 mb-2">Your Languages:</p>
                            <div className="flex flex-wrap gap-2">
                                {languages.map((lang) => (
                                    <Badge
                                        key={lang.name}
                                        variant="secondary"
                                        className="px-3 py-1.5 text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 flex items-center gap-2 rounded-lg shadow-sm"
                                    >
                                        <span>{lang.name}</span>
                                        <span className="text-[10px] text-blue-600 font-normal">({lang.proficiency})</span>
                                        {lang.name !== "English" && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveLanguage(lang.name)}
                                                className="text-blue-400 hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                                                aria-label={`Remove ${lang.name}`}
                                            >
                                                <X size={13} />
                                            </button>
                                        )}
                                    </Badge>
                                ))}
                                {languages.filter(l => l.name !== "English").length === 0 && englishConfirmed && (
                                    <p className="text-xs text-text-tertiary italic">No additional languages added yet.</p>
                                )}
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </form>
    );
}
