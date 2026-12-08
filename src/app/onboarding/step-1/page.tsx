"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddressInput, AddressComponents } from "@/components/ui/address-input";
import { LocationPickerMap } from "@/components/ui/location-picker-map";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import Link from "next/link";

export default function Step1Info() {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);
    const [formData, setFormData] = useState({
        companyName: "",
        address: "",
        city: "",
        state: "",
        zipCode: "",
        contactPhone: "",
        lat: undefined as number | undefined,
        lng: undefined as number | undefined,
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let value = e.target.value;
        if (e.target.name === 'zipCode') {
            value = value.replace(/\D/g, '').slice(0, 5); // Digits only, max 5
        } else if (e.target.name === 'contactPhone') {
            value = value.replace(/\D/g, '').slice(0, 10);
            if (value.length > 6) {
                value = `(${value.slice(0, 3)}) ${value.slice(3, 6)}-${value.slice(6)}`;
            } else if (value.length > 3) {
                value = `(${value.slice(0, 3)}) ${value.slice(3)}`;
            } else if (value.length > 0) {
                value = `(${value}`;
            }
        }
        setFormData({ ...formData, [e.target.name]: value });
    };

    const handleAddressChange = (address: string, components?: AddressComponents) => {
        if (components) {
            // MVP geo-restriction: Minnesota only
            const state = (components.state || "").toLowerCase();
            if (state && state !== "minnesota" && state !== "mn") {
                toast({
                    title: "Minnesota Only",
                    description: "SmartBench is currently available in Minnesota only. We're expanding soon!",
                    variant: "destructive",
                });
                setFormData(prev => ({ ...prev, address: "", lat: undefined, lng: undefined }));
                return;
            }

            setFormData(prev => ({
                ...prev,
                address: components.street || address,
                city: components.city || prev.city,
                state: components.state || prev.state,
                zipCode: (components.zipCode || prev.zipCode).replace(/\D/g, '').slice(0, 5),
                lat: components.lat,
                lng: components.lng
            }));
        } else {
            setFormData(prev => ({ ...prev, address }));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const res = await fetch("/api/onboarding/step1", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || "Failed to save");
            }

            // Full page navigation — the proxy will see the updated JWT
            // with is_onboarded=true and let us through to /dashboard
            window.location.href = "/app";
        } catch (error: any) {
            console.error(error);
            toast({
                title: "Error",
                description: error.message || "Error saving company info. Please try again.",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <Label htmlFor="companyName">Business Name</Label>
                <Input
                    id="companyName"
                    name="companyName"
                    required
                    value={formData.companyName}
                    onChange={handleChange}
                    className="mt-1"
                    placeholder="Acme Construction Inc."
                />
            </div>

            <div className="space-y-4">
                <div>
                    <Label htmlFor="address">Business Address</Label>
                    <div className="mt-1">
                        <AddressInput
                            value={formData.address}
                            onChange={handleAddressChange}
                            placeholder="123 Main St"
                            required
                        />
                    </div>
                </div>

                {formData.lat !== undefined && formData.lng !== undefined && (
                    <div className="space-y-2 mt-4">
                        <Label>Confirm Pin Location</Label>
                        <LocationPickerMap
                            lat={formData.lat}
                            lng={formData.lng}
                            onChange={(lat, lng, address, components) => {
                                setFormData(prev => ({
                                    ...prev,
                                    lat,
                                    lng,
                                    ...(address ? { address: components?.street || address } : {}),
                                    ...(components?.city ? { city: components.city } : {}),
                                    ...(components?.state ? { state: components.state } : {}),
                                    ...(components?.zipCode ? { zipCode: components.zipCode.replace(/\D/g, '').slice(0, 5) } : {})
                                }))
                            }}
                        />
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <Label htmlFor="city">City</Label>
                        <AddressInput
                            value={formData.city}
                            onChange={(val, components) => {
                                if (components && components.city) {
                                    setFormData(prev => ({
                                        ...prev,
                                        city: components.city,
                                        state: components.state || prev.state
                                    }));
                                } else {
                                    setFormData(prev => ({ ...prev, city: val }));
                                }
                            }}
                            placeholder="Anytown"
                            required
                            types={['(cities)']}
                            hideIcon={true}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <Label htmlFor="state">State</Label>
                            <AddressInput
                                value={formData.state}
                                onChange={(val, components) => {
                                    if (components && components.state) {
                                        setFormData(prev => ({
                                            ...prev,
                                            state: components.state
                                        }));
                                    } else {
                                        setFormData(prev => ({ ...prev, state: val }));
                                    }
                                }}
                                placeholder="New York"
                                required
                                types={['(regions)']}
                                hideIcon={true}
                            />
                        </div>
                        <div>
                            <Label htmlFor="zipCode">Zip Code</Label>
                            <AddressInput
                                value={formData.zipCode}
                                onChange={(val, components) => {
                                    if (components && components.zipCode) {
                                        setFormData(prev => ({
                                            ...prev,
                                            zipCode: components.zipCode,
                                            city: components.city || prev.city,
                                            state: components.state || prev.state
                                        }));
                                    } else {
                                        setFormData(prev => ({ ...prev, zipCode: val.replace(/\D/g, '').slice(0, 5) }));
                                    }
                                }}
                                placeholder="12345"
                                required
                                types={['(regions)']}
                                hideIcon={true}
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3.5 flex items-start gap-3">
                <div className="h-6 w-6 rounded-full bg-blue-100 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-xs font-bold text-blue-700">✓</span>
                </div>
                <div>
                    <p className="text-xs font-bold text-blue-900">Tax ID &amp; Legal Verification</p>
                    <p className="text-[11px] text-blue-700 mt-0.5 leading-relaxed">
                        Tax reporting (1099-K) and KYB entity verification are handled securely through Stripe Connect during banking activation. No sensitive EIN numbers are stored on SmartBench.
                    </p>
                </div>
            </div>

            <div>
                <Label htmlFor="contactPhone">Contact Phone (Mobile)</Label>
                <Input
                    id="contactPhone"
                    name="contactPhone"
                    type="tel"
                    required
                    value={formData.contactPhone}
                    onChange={handleChange}
                    className="mt-1"
                    placeholder="(555) 123-4567"
                    maxLength={14}
                    pattern="\(\d{3}\) \d{3}-\d{4}"
                    title="Expected format: (555) 123-4567"
                />
                <p className="text-xs text-neutral-500 mt-1">
                    Used for critical alerts (e.g., insurance expiration).
                </p>
            </div>

            <div className="pt-2">
                <div className="flex items-start space-x-3 rounded-md border border-card-border p-4 bg-gray-50">
                    <Checkbox
                        id="terms"
                        checked={termsAccepted}
                        onCheckedChange={(checked) => setTermsAccepted(!!checked)}
                        className="mt-0.5 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                    />
                    <label htmlFor="terms" className="text-sm font-medium leading-tight text-text-secondary cursor-pointer">
                        I agree to the{" "}
                        <Link href="/terms#ctou" onClick={(e) => e.stopPropagation()} className="text-primary hover:underline font-semibold" target="_blank">
                            Company Terms of Use (Master Secondment Agreement)
                        </Link>
                        ,{" "}
                        <Link href="/privacy" onClick={(e) => e.stopPropagation()} className="text-primary hover:underline font-semibold" target="_blank">
                            Privacy Policy
                        </Link>
                        ,{" "}
                        <Link href="/terms#dpa" onClick={(e) => e.stopPropagation()} className="text-primary hover:underline font-semibold" target="_blank">
                            Data Processing Agreement
                        </Link>
                        , and{" "}
                        <Link href="/terms#coc" onClick={(e) => e.stopPropagation()} className="text-primary hover:underline font-semibold" target="_blank">
                            Code of Conduct &amp; AUP
                        </Link>
                        .
                    </label>
                </div>
            </div>

            <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={loading || !termsAccepted}>
                {loading ? "Saving..." : "Continue"}
            </Button>
        </form>
    );
}
