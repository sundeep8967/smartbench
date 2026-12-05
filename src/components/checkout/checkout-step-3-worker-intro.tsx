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
            </div>

            <div className="space-y-6">
                {cartItems.map((item, index) => {
                    const workerUser = item.employee_user || item.worker || {};
                    const workerProfile = item.employee_profile || {};
                    const workerName = workerUser.full_name || item.worker_name || `Worker #${index + 1}`;
                    const avatarUrl = workerUser.avatar_url || item.worker_avatar || null;
                    const initial = workerName.charAt(0).toUpperCase();

                    const lenderName = item.lender_company?.name || item.company?.name || "";
                    const roleTitle = item.role_title || item.employee_roles?.[0]?.role_name || item.trade || workerProfile.primary_trade || "Tradesperson";
                    const yearsExp = item.employee_roles?.[0]?.years_of_experience ?? workerProfile.years_of_experience;
                    const expString = yearsExp !== undefined && yearsExp !== null && yearsExp !== "" ? `${yearsExp} Yrs Exp` : null;

                    const totalBookings = workerProfile.total_bookings ?? 0;
                    const totalShifts = workerProfile.total_shifts ?? 0;
                    const rawRating = workerProfile.rating ?? workerProfile.overall_rating;
                    const rating = rawRating ? Number(rawRating).toFixed(1) : "—";
                    const filledStars = rawRating ? Math.round(Number(rawRating)) : 0;

                    const reviews: string[] = Array.isArray(workerProfile.reviews) ? workerProfile.reviews : [];

                    return (
                        <div
                            key={item.id || index}
                            className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-6"
                        >
                            {/* Top Header: Worker Avatar + Full Name & Role + Rating */}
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
                                        <h3 className="text-base font-extrabold text-gray-900 tracking-wide uppercase">
                                            {workerName}
                                        </h3>
                                        <p className="text-xs text-gray-600 font-medium">
                                            {roleTitle}{expString ? ` | ${expString}` : ""}
                                        </p>
                                        {lenderName && (
                                            <p className="text-xs text-gray-400 font-medium">
                                                {lenderName}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Rating Pill / Stars */}
                                <div className="flex items-center gap-2 text-right shrink-0">
                                    <span className="text-2xl font-black text-gray-900">{rating}</span>
                                    <div className="flex items-center text-amber-400">
                                        {[...Array(5)].map((_, i) => (
                                            <Star
                                                key={i}
                                                size={18}
                                                className={i < filledStars ? "fill-amber-400 stroke-amber-400" : "fill-gray-200 stroke-gray-200"}
                                            />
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
                                    {reviews.length > 0 ? (
                                        reviews.map((rev, rIdx) => (
                                            <div
                                                key={rIdx}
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
