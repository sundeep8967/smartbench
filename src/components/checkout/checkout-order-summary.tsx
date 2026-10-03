"use client";

import { Card } from "@/components/ui/card";
import { Info, CheckCircle2 } from "lucide-react";

interface CheckoutOrderSummaryProps {
    cartItems: any[];
    projectAssignments: Record<string, { projectId: string; projectName: string; supervisorName: string; supervisorPhone: string }>;
    step: number;
    totalAmount: number;
}

export function CheckoutOrderSummary({
    cartItems,
    projectAssignments,
    step,
    totalAmount,
}: CheckoutOrderSummaryProps) {
    // Unique lending companies
    const lendersMap = new Map<string, string>();
    cartItems.forEach(item => {
        const lenderName = item.lender_company?.name || item.employee_user?.full_name?.split(' ')[0] + "'s Lending Partner" || "Partner Company";
        const lenderId = item.lender_company?.id || item.borrower_company_id || "lender-1";
        lendersMap.set(lenderId, lenderName);
    });
    const uniqueLenders = Array.from(lendersMap.entries());

    return (
        <div className="sticky top-6 space-y-4">
            <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-5 sm:p-6 space-y-5">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                    <div>
                        <h3 className="font-extrabold text-sm uppercase tracking-wider text-gray-900">
                            Order Summary &amp; Charge Breakdown
                        </h3>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                            Pre-authorization holds held pending lender acceptances.
                        </p>
                    </div>
                    <span className="text-[11px] font-bold bg-blue-100 text-blue-900 px-2.5 py-1 rounded-full shrink-0">
                        {cartItems.length} Worker{cartItems.length !== 1 ? 's' : ''}
                    </span>
                </div>

                {/* Worker Breakdown */}
                <div className="space-y-4 divide-y divide-gray-100">
                    {cartItems.map((item) => {
                        const fullName = item.employee_user?.full_name || 'Tradesperson';
                        const parts = fullName.trim().split(/\s+/);
                        const displayName = step >= 3 ? fullName : `${parts[0]} ${parts[1] ? `${parts[1][0]}.` : ''}`;
                        const roleTitle = item.role_title || item.employee_roles?.[0]?.role_name || item.employee_profile?.trade || 'Tradesperson';
                        const isOngoing = item.booking_type === 'Long-Term' || item.booking_type === 'long';
                        const rate = item.hourly_rate * 1.30;

                        // Billable hours
                        let billableHours = 8;
                        if (item.shift_start_time && item.shift_end_time) {
                            const [sh, sm] = item.shift_start_time.split(':').map(Number);
                            const [eh, em] = item.shift_end_time.split(':').map(Number);
                            if (!isNaN(sh) && !isNaN(eh)) {
                                const elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                                const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                                billableHours = Math.max(0, elapsed - unpaid) / 60 || 8;
                            }
                        }

                        const shiftCount = isOngoing
                            ? 5
                            : Array.isArray(item.selected_dates) && item.selected_dates.length > 0
                            ? item.selected_dates.length
                            : Math.max(1, Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1);

                        const totalHours = shiftCount * billableHours;
                        const subtotal = totalHours * rate;
                        const assignment = projectAssignments[item.id];

                        const rawTrial = item.trial_policy || item.lender_company?.trial_policy || item.employee_profile?.trial_policy || 'None';
                        const formatTrialPeriod = (policy: string) => {
                            if (!policy || policy === 'None' || policy === 'none') return 'None';
                            return policy.replace(/_/g, ' ');
                        };
                        const trialPeriodText = formatTrialPeriod(rawTrial);

                        const isWeatherDependent = Boolean(
                            item.weather_dependent ??
                            item.is_weather_dependent ??
                            item.weather_condition ??
                            item.weather_conditions ??
                            (item.employee_profile?.is_weather_dependent ?? true)
                        );
                        const weatherCondition = item.weather_condition || item.weather_conditions || item.employee_profile?.weather_condition || 'Rain / Adverse Conditions';

                        return (
                            <div key={item.id} className="pt-3.5 first:pt-0 space-y-2">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h4 className="font-extrabold text-sm text-gray-900">
                                            {displayName}
                                        </h4>
                                        <p className="text-xs text-gray-600 font-medium">
                                            {roleTitle} • {item.specialty || 'General'}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-extrabold text-sm text-gray-900">
                                            ${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </p>
                                        <p className="text-[10px] text-gray-400 font-medium">Pre-auth hold</p>
                                    </div>
                                </div>

                                {/* Booking Info Details */}
                                <div className="bg-gray-50/70 p-2.5 rounded-xl border border-gray-100 text-xs space-y-1">
                                    <div className="flex items-center justify-between text-gray-700">
                                        <span>Type:</span>
                                        <span className="font-bold text-gray-900">{isOngoing ? "Ongoing" : "Fixed Dates"}</span>
                                    </div>
                                    <div className="flex items-center justify-between text-gray-700">
                                        <span>Rate:</span>
                                        <span className="font-bold text-gray-900">${rate.toFixed(2)}/hr</span>
                                    </div>
                                    {isOngoing ? (
                                        <>
                                            <div className="flex items-center justify-between text-gray-700">
                                                <span>Shifts This Period:</span>
                                                <span className="font-bold text-gray-900">{shiftCount} ({totalHours} hrs)</span>
                                            </div>
                                            <div className="flex items-center justify-between text-gray-700">
                                                <span>Reoccuring:</span>
                                                <span className="font-bold text-gray-900">5 Shifts / 40 hrs wk</span>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex items-center justify-between text-gray-700">
                                            <span>Schedule:</span>
                                            <span className="font-bold text-gray-900">{shiftCount} Shifts ({totalHours} hrs)</span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between text-gray-700">
                                        <span>Trial Period:</span>
                                        <span className="font-medium text-gray-900">{trialPeriodText}</span>
                                    </div>

                                    {/* Weather Dependent line at the bottom */}
                                    {isWeatherDependent && (
                                        <div className="flex items-center justify-between pt-1 border-t border-gray-200/60 text-amber-700">
                                            <span className="font-medium">Weather Dependent:</span>
                                            <span className="font-bold text-gray-900">{weatherCondition}</span>
                                        </div>
                                    )}
                                </div>

                                {/* Assigned Project pill */}
                                {assignment?.projectName && (
                                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200/60 font-medium">
                                        <CheckCircle2 size={12} className="shrink-0 text-emerald-600" />
                                        <span className="truncate">{assignment.projectName}</span>
                                    </div>
                                )}

                                {/* Google Search Test Button (from mockup) */}
                                <a
                                    href={`https://www.google.com/search?q=${encodeURIComponent(fullName + ' ' + (item.lender_company?.name || ''))}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70 text-xs font-semibold transition-colors"
                                >
                                    <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                                    <span>Google Search Test</span>
                                </a>

                                {/* Lender SLA */}
                                <div className="flex items-center justify-between pt-0.5">
                                    <span className="text-[11px] text-gray-500 font-medium">Lender SLA:</span>
                                    <span className="text-[10px] font-bold text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                                        60m Response SLA
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Lenders Involved */}
                {uniqueLenders.length > 0 && (
                    <div className="pt-3 border-t border-gray-100 space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                            Lenders Involved
                        </span>
                        <div className="space-y-1">
                            {uniqueLenders.map(([lenderId, lenderName], idx) => (
                                <div key={lenderId} className="flex items-center justify-between text-xs text-gray-700">
                                    <span className="font-semibold">{idx + 1}. {lenderName}</span>
                                    <span className="text-[10px] font-bold text-blue-900 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                                        60m SLA
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Total Pre-Authorization */}
                <div className="pt-4 border-t border-gray-200 space-y-2">
                    <div className="flex items-baseline justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-gray-700">
                            Total Pre-Authorization:
                        </span>
                        <span className="text-2xl font-black text-[#1e3a8a]">
                            ${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                    </div>
                </div>

                {/* Payment Policy Info Callout Box - rendered consistently on all checkout steps */}
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-blue-950">
                        <Info size={15} className="text-blue-700 shrink-0" />
                        <span>Payment Policy</span>
                    </div>
                    <p className="text-[11px] text-blue-900 leading-relaxed">
                        A single temporary pre-authorization hold of <strong>${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> will be placed on your card today. No funds are captured yet. If a Lending Company or Worker declines, your card is only charged for approved workers, and the remaining hold is released instantly.
                    </p>
                </div>
            </Card>
        </div>
    );
}
