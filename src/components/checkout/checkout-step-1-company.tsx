"use client";

import { Building2, MapPin, Star, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CheckoutStep1CompanyProps {
    cartItems: any[];
    onNext: () => void;
}

export function CheckoutStep1Company({ cartItems, onNext }: CheckoutStep1CompanyProps) {
    // Collect unique lending companies represented in cart
    const companiesMap = new Map<string, any>();

    cartItems.forEach((item) => {
        const comp = item.lender_company || item.company || {};
        const compId = comp.id || item.lender_company_id || "default_lender";
        if (!companiesMap.has(compId)) {
            // Build full address string cleanly without duplicates
            let formattedAddress = "Address on file";
            const street = (comp.address || "").trim();
            const city = (comp.city || "").trim();
            const state = (comp.state || "").trim();
            const zip = (comp.zip_code || comp.zip || "").trim();
            const cityStateZip = [city, state].filter(Boolean).join(", ") + (zip ? ` ${zip}` : "");

            if (street) {
                // If street address already contains city/state/zip, use it directly to avoid duplicate suffixes
                if (city && street.toLowerCase().includes(city.toLowerCase())) {
                    formattedAddress = street;
                } else if (cityStateZip) {
                    formattedAddress = `${street}, ${cityStateZip}`;
                } else {
                    formattedAddress = street;
                }
            } else if (cityStateZip) {
                formattedAddress = cityStateZip;
            }

            companiesMap.set(compId, {
                id: compId,
                name: comp.name || "Lending Contractor",
                logo_url: comp.logo_url || null,
                address: formattedAddress,
                trial_policy: item.worker_availability?.trial_policy || comp.trial_policy || item.trial_policy || "None",
                total_bookings: comp.total_bookings ?? 0,
                total_shifts: comp.total_shifts ?? 0,
                rating: comp.rating ? Number(comp.rating).toFixed(1) : null,
                reviews: Array.isArray(comp.reviews) ? comp.reviews : [],
            });
        }
    });

    const companies = Array.from(companiesMap.values());

    const formatTrialText = (policy: string) => {
        if (!policy || policy === "None" || policy === "none") return "None";
        return policy.replace(/_/g, " ");
    };

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl font-bold text-gray-900">Lending Company</h2>
            </div>

            <div className="space-y-6">
                {companies.map((company) => {
                    const initial = (company.name || "P").charAt(0).toUpperCase();

                    return (
                        <div
                            key={company.id}
                            className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-6"
                        >
                            {/* Top Header: Avatar/Logo + Name + Address + 5.0 Star Rating */}
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    {company.logo_url ? (
                                        <img
                                            src={company.logo_url}
                                            alt={company.name}
                                            className="w-16 h-16 rounded-2xl object-contain border border-gray-100 p-1 bg-white shadow-2xs"
                                        />
                                    ) : (
                                        <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-primary font-black text-2xl shadow-2xs">
                                            {initial}
                                        </div>
                                    )}
                                    <div className="space-y-1">
                                        <h3 className="text-xl font-bold text-gray-900">
                                            {company.name}
                                        </h3>
                                        <p className="text-xs text-gray-500 flex items-center gap-1.5">
                                            <MapPin size={14} className="text-gray-400 shrink-0" />
                                            <span>{company.address}</span>
                                        </p>
                                    </div>
                                </div>

                                {/* Rating Pill / Stars */}
                                <div className="flex items-center gap-2 text-right shrink-0">
                                    <span className="text-2xl font-black text-gray-900">{company.rating || "—"}</span>
                                    <div className="flex items-center text-amber-400">
                                        {[...Array(5)].map((_, i) => {
                                            const filledStars = company.rating ? Math.round(Number(company.rating)) : 0;
                                            return (
                                                <Star
                                                    key={i}
                                                    size={18}
                                                    className={i < filledStars ? "fill-amber-400 stroke-amber-400" : "fill-gray-200 stroke-gray-200"}
                                                />
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* 3 Metric Cards: Risk Free Trial | Total Bookings | Total Shifts */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="bg-gray-50/80 border border-gray-200/80 rounded-xl p-3.5 text-center space-y-1">
                                    <span className="text-xs font-bold text-gray-900 block">
                                        Risk Free Trial
                                    </span>
                                    <span className="text-sm font-semibold text-gray-700 block">
                                        {formatTrialText(company.trial_policy)}
                                    </span>
                                </div>

                                <div className="bg-gray-50/80 border border-gray-200/80 rounded-xl p-3.5 text-center space-y-1">
                                    <span className="text-xs font-bold text-gray-900 block">
                                        Total Bookings
                                    </span>
                                    <span className="text-sm font-semibold text-gray-700 block">
                                        {company.total_bookings}
                                    </span>
                                </div>

                                <div className="bg-gray-50/80 border border-gray-200/80 rounded-xl p-3.5 text-center space-y-1">
                                    <span className="text-xs font-bold text-gray-900 block">
                                        Total Shifts
                                    </span>
                                    <span className="text-sm font-semibold text-gray-700 block">
                                        {company.total_shifts}
                                    </span>
                                </div>
                            </div>

                            {/* Company Reviews */}
                            <div className="space-y-3 pt-2">
                                <h4 className="text-base font-bold text-gray-900">
                                    Company Reviews
                                </h4>
                                <div className="space-y-2.5">
                                    {company.reviews.length > 0 ? (
                                        company.reviews.map((rev: string, idx: number) => (
                                            <div
                                                key={idx}
                                                className="p-3.5 rounded-xl border border-gray-200/80 bg-gray-50/50 text-xs text-gray-600 leading-relaxed italic"
                                            >
                                                &ldquo;{rev}&rdquo;
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-xs text-gray-500 italic">No reviews yet.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-end pt-4">
                <Button
                    type="button"
                    onClick={onNext}
                    className="bg-primary hover:bg-primary/90 text-white font-bold text-sm px-6 py-2.5 rounded-xl flex items-center gap-2 shadow-xs transition-all"
                >
                    <span>Continue to Insurance</span>
                    <ArrowRight size={16} />
                </Button>
            </div>
        </div>
    );
}
