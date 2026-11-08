"use client";

import { User, MapPin, Star, ArrowRight, ArrowLeft, Wrench, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CheckoutStep3WorkerIntroProps {
    cartItems: any[];
    onNext: () => void;
    onBack: () => void;
}

export function CheckoutStep3WorkerIntro({ cartItems, onNext, onBack }: CheckoutStep3WorkerIntroProps) {
    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl font-bold text-gray-900">Worker Intro</h2>
                <p className="text-sm text-gray-500 mt-1">
                    Review assigned worker profiles, verified trade experience, and contractor ratings.
                </p>
            </div>

            <div className="space-y-6">
                {cartItems.map((item, index) => {
                    const workerUser = item.employee_user || item.worker || {};
                    const workerProfile = item.employee_profile || {};
                    const workerName = workerUser.full_name || item.worker_name || `Worker #${index + 1}`;
                    const avatarUrl = workerUser.avatar_url || item.worker_avatar || null;
                    const initial = workerName.charAt(0).toUpperCase();

                    const roleTitle = item.role_title || item.trade || workerProfile.primary_trade || "Tradesperson";
                    const location = [workerProfile.city, workerProfile.state, workerProfile.zip_code].filter(Boolean).join(", ")
                        || workerProfile.address || "Lakeville, Minnesota, 55044";

                    const totalBookings = workerProfile.total_bookings ?? (workerProfile.total_shifts ? Math.max(1, Math.round(workerProfile.total_shifts / 5)) : 12);
                    const totalShifts = workerProfile.total_shifts ?? 48;
                    const rating = Number(workerProfile.rating || 5.0).toFixed(1);

                    const reviews = [
                        "Punctual, highly skilled, and followed all job site safety requirements without issue.",
                        "Great craftsmanship and communicated well with the project lead throughout the shift."
                    ];

                    return (
                        <div
                            key={item.id || index}
                            className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-6"
                        >
                            {/* Top Header: Worker Avatar + Full Name & Role + Location + Rating (Image 2) */}
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    {avatarUrl ? (
                                        <img
                                            src={avatarUrl}
                                            alt={workerName}
                                            className="w-16 h-16 rounded-2xl object-cover border border-gray-200 shadow-2xs"
                                        />
                                    ) : (
                                        <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-primary font-black text-2xl shadow-2xs">
                                            {initial}
                                        </div>
                                    )}
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-xl font-bold text-gray-900">
                                                {workerName}
                                            </h3>
                                        </div>
                                        <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
                                            <Briefcase size={13} className="shrink-0" />
                                            <span>{roleTitle}</span>
                                        </p>
                                        <p className="text-xs text-gray-500 flex items-center gap-1.5">
                                            <MapPin size={13} className="text-gray-400 shrink-0" />
                                            <span>{location}</span>
                                        </p>
                                    </div>
                                </div>

                                {/* Rating Pill / Stars (Matches Image 2 exactly) */}
                                <div className="flex items-center gap-2 text-right shrink-0">
                                    <span className="text-2xl font-black text-gray-900">{rating}</span>
                                    <div className="flex items-center text-amber-400">
                                        {[...Array(5)].map((_, i) => (
                                            <Star key={i} size={18} className="fill-amber-400 stroke-amber-400" />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* 2 Metric Cards: Total Bookings | Total Shifts (NO "Risk Free Trial" card as requested) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="bg-gray-50/80 border border-gray-200/80 rounded-xl p-3.5 text-center space-y-1">
                                    <span className="text-xs font-bold text-gray-900 block">
                                        Total Bookings
                                    </span>
                                    <span className="text-sm font-semibold text-gray-700 block">
                                        {totalBookings}
                                    </span>
                                </div>

                                <div className="bg-gray-50/80 border border-gray-200/80 rounded-xl p-3.5 text-center space-y-1">
                                    <span className="text-xs font-bold text-gray-900 block">
                                        Total Shifts
                                    </span>
                                    <span className="text-sm font-semibold text-gray-700 block">
                                        {totalShifts}
                                    </span>
                                </div>
                            </div>

                            {/* Worker Reviews (Matches Image 2) */}
                            <div className="space-y-3 pt-2">
                                <h4 className="text-base font-bold text-gray-900">
                                    Worker Reviews
                                </h4>
                                <div className="space-y-2.5">
                                    {reviews.map((rev, rIdx) => (
                                        <div
                                            key={rIdx}
                                            className="p-3.5 rounded-xl border border-gray-200/80 bg-gray-50/50 text-xs text-gray-600 leading-relaxed italic"
                                        >
                                            &ldquo;{rev}&rdquo;
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Bottom Navigation Actions */}
            <div className="flex items-center justify-between pt-4">
                <Button
                    type="button"
                    variant="outline"
                    onClick={onBack}
                    className="text-xs font-medium border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl px-4 py-2 flex items-center gap-2"
                >
                    <ArrowLeft size={14} />
                    <span>Back to Insurance</span>
                </Button>

                <Button
                    type="button"
                    onClick={onNext}
                    className="bg-primary hover:bg-primary/90 text-white font-bold text-sm px-6 py-2.5 rounded-xl flex items-center gap-2 shadow-xs transition-all"
                >
                    <span>Continue to Credentials</span>
                    <ArrowRight size={16} />
                </Button>
            </div>
        </div>
    );
}
