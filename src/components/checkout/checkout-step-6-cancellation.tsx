"use client";

import { ShieldAlert, Info, ArrowRight, ArrowLeft, CloudRain, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

interface CheckoutStep6CancellationProps {
    cartItems: any[];
    cancellationAgreed: boolean;
    onToggleAgreement: (agreed: boolean) => void;
    onNext: () => void;
    onBack: () => void;
}

const TIER_SCHEDULES: Record<string, {
    name: string;
    schedule: { label: string; pct: number }[];
    min_notice_hours: number;
    standard_notice_threshold: string;
    late_notice_threshold: string;
}> = {
    tier_level_1: {
        name: "Level 1 (Flexible - 25% <12h)",
        min_notice_hours: 12,
        standard_notice_threshold: "12 hours",
        late_notice_threshold: "under 12 hours",
        schedule: [
            { label: "> 72h", pct: 0 },
            { label: "48 – 72h", pct: 0 },
            { label: "24 – 48h", pct: 0 },
            { label: "12 – 24h", pct: 0 },
            { label: "< 12h", pct: 25 },
        ],
    },
    tier_level_2: {
        name: "Level 2 (Standard - 100% <12h)",
        min_notice_hours: 24,
        standard_notice_threshold: "24 hours",
        late_notice_threshold: "under 24 hours",
        schedule: [
            { label: "> 72h", pct: 0 },
            { label: "48 – 72h", pct: 0 },
            { label: "24 – 48h", pct: 0 },
            { label: "12 – 24h", pct: 25 },
            { label: "< 12h", pct: 100 },
        ],
    },
    tier_level_3: {
        name: "Level 3 (Moderate - 50% 24–48h)",
        min_notice_hours: 48,
        standard_notice_threshold: "48 hours",
        late_notice_threshold: "under 48 hours",
        schedule: [
            { label: "> 72h", pct: 0 },
            { label: "48 – 72h", pct: 0 },
            { label: "24 – 48h", pct: 50 },
            { label: "12 – 24h", pct: 75 },
            { label: "< 12h", pct: 100 },
        ],
    },
    tier_level_4: {
        name: "Level 4 (Firm - 25% 48–72h)",
        min_notice_hours: 72,
        standard_notice_threshold: "72 hours",
        late_notice_threshold: "under 72 hours",
        schedule: [
            { label: "> 72h", pct: 0 },
            { label: "48 – 72h", pct: 25 },
            { label: "24 – 48h", pct: 50 },
            { label: "12 – 24h", pct: 75 },
            { label: "< 12h", pct: 100 },
        ],
    },
    tier_level_5: {
        name: "Level 5 (Strict - 50% 48–72h)",
        min_notice_hours: 72,
        standard_notice_threshold: "72 hours",
        late_notice_threshold: "under 72 hours",
        schedule: [
            { label: "> 72h", pct: 0 },
            { label: "48 – 72h", pct: 50 },
            { label: "24 – 48h", pct: 75 },
            { label: "12 – 24h", pct: 100 },
            { label: "< 12h", pct: 100 },
        ],
    },
    tier_level_6: {
        name: "Level 6 (Strict 100% all windows)",
        min_notice_hours: 72,
        standard_notice_threshold: "72 hours",
        late_notice_threshold: "any notice window",
        schedule: [
            { label: "> 72h", pct: 100 },
            { label: "48 – 72h", pct: 100 },
            { label: "24 – 48h", pct: 100 },
            { label: "12 – 24h", pct: 100 },
            { label: "< 12h", pct: 100 },
        ],
    },
};

export function CheckoutStep6Cancellation({
    cartItems,
    cancellationAgreed,
    onToggleAgreement,
    onNext,
    onBack,
}: CheckoutStep6CancellationProps) {
    // Group unique lending companies
    const companiesMap = new Map<string, any>();

    cartItems.forEach((item) => {
        const comp = item.lender_company || item.company || {};
        const compId = comp.id || item.lender_company_id || "default_lender";

        const isOngoing =
            item.booking_type === "Long-Term" ||
            item.booking_type === "long" ||
            item.booking_type === "ongoing";

        const isWeather = Boolean(item.weather_dependent);
        const weatherCond = item.weather_condition || item.weather_conditions || null;

        if (!companiesMap.has(compId)) {
            const tierKey = comp.cancellation_tier_id || "tier_level_2";
            const tierMeta = TIER_SCHEDULES[tierKey] || TIER_SCHEDULES.tier_level_2;
            const policyName = comp.cancellation_tier_name || tierMeta.name;
            const resolvedSchedule = Array.isArray(comp.cancellation_schedule) && comp.cancellation_schedule.length > 0
                ? comp.cancellation_schedule
                : tierMeta.schedule;
            const minNoticeHours = comp.min_notice_hours ?? tierMeta.min_notice_hours;
            const standardThreshold = comp.min_notice_hours ? `${comp.min_notice_hours} hours` : tierMeta.standard_notice_threshold;
            const lateThreshold = comp.min_notice_hours ? `under ${comp.min_notice_hours} hours` : tierMeta.late_notice_threshold;

            const recallNotice = comp.long_term_recall_notice_days
                ? `${comp.long_term_recall_notice_days * 24} Hours (${comp.long_term_recall_notice_days} Days)`
                : minNoticeHours
                ? `${minNoticeHours} Hours`
                : "24 Hours";

            companiesMap.set(compId, {
                id: compId,
                name: comp.name || "Lending Contractor",
                policy_name: policyName,
                recall_notice: recallNotice,
                is_ongoing: isOngoing,
                has_weather_dependent: isWeather,
                weather_conditions: weatherCond ? [weatherCond] : [],
                standard_threshold: standardThreshold,
                late_threshold: lateThreshold,
                schedule: resolvedSchedule,
            });
        } else {
            const existing = companiesMap.get(compId);
            if (isOngoing) existing.is_ongoing = true;
            if (isWeather) existing.has_weather_dependent = true;
            if (weatherCond && !existing.weather_conditions.includes(weatherCond)) {
                existing.weather_conditions.push(weatherCond);
            }
        }
    });

    const companies = Array.from(companiesMap.values());

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl font-bold text-gray-900">Cancellation Policy</h2>
            </div>

            {/* Companies Cancellation Matrix Cards */}
            <div className="space-y-5">
                {companies.map((company) => (
                    <div
                        key={company.id}
                        className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-5"
                    >
                        {/* Policy Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                                    <ShieldAlert size={20} />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">{company.name}</h3>
                                </div>
                            </div>

                            {/* Recall Notice: Only shown for Ongoing (Long-Term) Bookings */}
                            {company.is_ongoing && (
                                <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                    Minimum Recall Notice: {company.recall_notice}
                                </span>
                            )}
                        </div>

                        {/* Cancellation Policy Name */}
                        <div className="text-xs text-gray-700 font-semibold uppercase tracking-wide">
                            CANCELLATION POLICY FOR THIS BOOKING:{" "}
                            <span className="text-gray-900 font-extrabold normal-case">
                                {company.policy_name}
                            </span>
                        </div>

                        {/* Penalty Rate Schedule Grid */}
                        <div className="space-y-2">
                            <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                                CANCELLATION FEE SCHEDULE FOR THIS BOOKING
                            </span>
                            <div className="grid grid-cols-5 gap-2 text-center text-xs">
                                {company.schedule.map((item: any, i: number) => (
                                    <div
                                        key={i}
                                        className={`p-2.5 rounded-xl border ${
                                            item.pct > 0
                                                ? "bg-amber-50/60 border-amber-200 text-amber-950"
                                                : "bg-gray-50 border-gray-200 text-gray-700"
                                        }`}
                                    >
                                        <span className="text-[11px] font-medium text-gray-500 block">
                                            {item.label}
                                        </span>
                                        <span className="text-sm font-black mt-0.5 block">
                                            {item.pct}% Fee
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Separate Alerts: Standard Cancellations vs Late Cancellations */}
                        <div className="space-y-3 pt-1">
                            {/* Alert 1: Standard Cancellations */}
                            <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-100 text-xs text-blue-950 space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-blue-900">
                                    <Info size={14} className="text-blue-700 shrink-0" />
                                    <span>Standard Cancellations</span>
                                </div>
                                <p className="text-[11px] text-blue-900 leading-relaxed">
                                    Cancellations made with more than {company.standard_threshold} notice are fully refunded (0% cancellation fee). Advance cancellations give the lending contractor sufficient notice to reassign their tradespeople without loss of dispatch capacity.
                                </p>
                            </div>

                            {/* Alert 2: Late Cancellations */}
                            <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200 text-xs text-amber-950 space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                                    <AlertTriangle size={14} className="text-amber-700 shrink-0" />
                                    <span>Late Cancellations</span>
                                </div>
                                <p className="text-[11px] text-amber-950 leading-relaxed">
                                    Cancellations submitted with {company.late_threshold} notice incur the applicable fee percentage listed in the fee schedule above. This fee is automatically deducted from any refund and transferred to the lending contractor to compensate for reserved, unrecoverable bench schedule capacity.
                                </p>
                            </div>

                            {/* Alert 3: Weather Waiver Protection (ONLY rendered when booking is flagged Weather Dependent) */}
                            {company.has_weather_dependent && (
                                <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
                                    <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                                        <CloudRain size={15} className="text-emerald-700 shrink-0" />
                                        <span>Weather Dependent Booking Conditions</span>
                                    </div>
                                    <p className="text-[11px] text-emerald-950 leading-relaxed">
                                        This booking has been flagged as <strong>Weather Dependent</strong>. If severe weather meets the agreed site conditions below, you may report a weather delay or weather cancellation prior to shift start without standard late cancellation penalties. Weather cancellations are metric-neutral and qualify for platform weather waiver refunds.
                                    </p>
                                    <div className="mt-2 pt-2 border-t border-emerald-200/60">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block mb-1">
                                            Agreed Weather Conditions:
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {company.weather_conditions.length > 0 ? (
                                                company.weather_conditions.map((wc: string, idx: number) => (
                                                    <span
                                                        key={idx}
                                                        className="px-2 py-0.5 bg-white border border-emerald-300 rounded text-[11px] font-semibold text-emerald-900 shadow-2xs"
                                                    >
                                                        {wc}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="px-2 py-0.5 bg-white border border-emerald-300 rounded text-[11px] font-semibold text-emerald-900 shadow-2xs">
                                                    Active Rain or Snow
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Mandatory Checkbox Agreement Card */}
            <div className="bg-white border-2 border-primary/20 bg-primary/[0.02] rounded-2xl p-5 shadow-xs">
                <label className="flex items-start gap-3 cursor-pointer">
                    <Checkbox
                        id="cancellation-agreement"
                        checked={cancellationAgreed}
                        onCheckedChange={(checked) => onToggleAgreement(Boolean(checked))}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <div className="space-y-0.5">
                        <span className="text-xs font-bold text-gray-900 block leading-normal">
                            I understand and agree to the Cancellation Policy chosen by the Lending Company.
                        </span>
                        <p className="text-[11px] text-gray-500">
                            By checking this box, you confirm that you have reviewed the cancellation fee schedule and terms for this reservation.
                        </p>
                    </div>
                </label>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-4">
                <Button
                    type="button"
                    variant="outline"
                    onClick={onBack}
                    className="text-xs font-medium border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl px-4 py-2 flex items-center gap-2"
                >
                    <ArrowLeft size={14} />
                    <span>Back to Supervisor</span>
                </Button>

                <Button
                    type="button"
                    onClick={onNext}
                    disabled={!cancellationAgreed}
                    className="bg-primary hover:bg-primary/90 text-white font-bold text-sm px-6 py-2.5 rounded-xl flex items-center gap-2 shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <span>Continue to Legal &amp; Payment</span>
                    <ArrowRight size={16} />
                </Button>
            </div>
        </div>
    );
}
