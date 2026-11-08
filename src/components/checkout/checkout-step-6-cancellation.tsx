"use client";

import { useState } from "react";
import { ShieldAlert, Info, ArrowRight, ArrowLeft, CheckCircle2, AlertTriangle, CloudRain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

interface CheckoutStep6CancellationProps {
    cartItems: any[];
    cancellationAgreed: boolean;
    onToggleAgreement: (agreed: boolean) => void;
    onNext: () => void;
    onBack: () => void;
}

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
        if (!companiesMap.has(compId)) {
            companiesMap.set(compId, {
                id: compId,
                name: comp.name || "Lending Contractor",
                tier_name: comp.cancellation_tier_name || "Level 2 (Standard - 100% <12h)",
                recall_notice_hours: comp.min_notice_hours || 24,
                schedule: [
                    { label: "> 72h", pct: 0 },
                    { label: "48 – 72h", pct: 0 },
                    { label: "24 – 48h", pct: 0 },
                    { label: "12 – 24h", pct: 25 },
                    { label: "< 12h", pct: 100 },
                ]
            });
        }
    });

    const companies = Array.from(companiesMap.values());

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl font-bold text-gray-900">Cancellation Policy</h2>
                <p className="text-sm text-gray-500 mt-1">
                    Carefully review the cancellation terms and timeline penalty schedule selected by the Lending Contractor.
                </p>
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
                                    <p className="text-xs text-gray-500">
                                        Selected Policy Tier: <strong className="text-gray-900">{company.tier_name}</strong>
                                    </p>
                                </div>
                            </div>

                            <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                Minimum Recall Notice: {company.recall_notice_hours} Hours
                            </span>
                        </div>

                        {/* Penalty Rate Schedule Grid */}
                        <div className="space-y-2">
                            <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                                Cancellation Fee Schedule (Based on Shift Notice)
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

                        {/* Informational Guidelines & Weather Waiver */}
                        <div className="space-y-2 pt-1">
                            <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-100 text-xs text-blue-950 space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-blue-900">
                                    <Info size={14} className="text-blue-700 shrink-0" />
                                    <span>Standard Notice Rules</span>
                                </div>
                                <p className="text-[11px] text-blue-900 leading-relaxed">
                                    Cancellations made with more than {company.recall_notice_hours} hours notice are 100% refunded. Cancellations made inside the recall notice window trigger the fee percentage outlined above to compensate the lending contractor for lost dispatch capacity.
                                </p>
                            </div>

                            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 text-xs text-emerald-950 flex items-start gap-2">
                                <CloudRain size={15} className="text-emerald-700 shrink-0 mt-0.5" />
                                <div className="text-[11px] leading-relaxed">
                                    <strong className="font-semibold text-emerald-950">Weather Waiver Protection:</strong> Severe weather disruptions or cancellations flagged prior to shift start are metric-neutral and qualify for platform weather waiver refunds.
                                </div>
                            </div>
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
                            By checking this box, you confirm that you have reviewed the recall notice window and fee schedule for this reservation.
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
