"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ChevronDown, ChevronRight, Info } from "lucide-react";

interface CheckoutOrderSummaryProps {
    cartItems?: any[];
    projectAssignments?: Record<string, { projectId: string; projectName: string; supervisorName: string; supervisorPhone: string }>;
    step?: number;
    totalAmount?: number;
}

export function CheckoutOrderSummary({
    cartItems = [],
    projectAssignments = {},
    step = 1,
    totalAmount = 0,
}: CheckoutOrderSummaryProps) {
    // 1. Group workers by Lending Company
    const lenderGroupsMap = new Map<string, {
        id: string;
        name: string;
        workers: {
            id: string;
            fullName: string;
            hours: number;
            rate: number;
            lineTotal: number;
        }[];
        totalHours: number;
        subtotal: number;
    }>();

    cartItems.forEach((item, idx) => {
        const lenderId = item.lender_company?.id || item.lender_company_id || item.borrower_company_id || `lender-${idx + 1}`;
        const rawLenderName = item.lender_company?.name || item.employee_user?.lender_company_name || "Partner Company";
        const lenderName = rawLenderName.toUpperCase();

        const fullName = item.employee_user?.full_name || item.full_name || item.name || "Worker";

        // Determine billable hours
        let billableHours = item.shift_hours ? Number(item.shift_hours) : 8;
        if (item.shift_start_time && item.shift_end_time) {
            const [sh, sm] = String(item.shift_start_time).split(':').map(Number);
            const [eh, em] = String(item.shift_end_time).split(':').map(Number);
            if (!isNaN(sh) && !isNaN(eh)) {
                let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                if (elapsed <= 0) {
                    elapsed += 24 * 60; // Overnight shift spanning midnight
                }
                const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                billableHours = Math.max(0, elapsed - unpaid) / 60 || (item.shift_hours ? Number(item.shift_hours) : 8);
            }
        }

        const isOngoing = item.booking_type === 'Long-Term' || item.booking_type === 'long';
        const dates = Array.isArray(item.selected_dates) && item.selected_dates.length > 0 ? item.selected_dates : [];

        const calculatedHours = isOngoing
            ? 5 * billableHours
            : dates.length > 0
            ? dates.reduce((hSum: number, dStr: string) => {
                const custom = item.shift_schedules?.[dStr];
                return hSum + (custom?.hours != null ? Number(custom.hours) : billableHours);
            }, 0)
            : (item.end_date && item.start_date
                ? (Math.max(1, Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1)) * billableHours
                : billableHours);

        const hours = typeof item.total_hours === 'number'
            ? item.total_hours
            : typeof item.hours === 'number'
            ? item.hours
            : (isNaN(calculatedHours) ? 8 : calculatedHours);

        const rawRate = item.hourly_rate != null ? item.hourly_rate * 1.30 : (item.rate ?? 52);
        const rate = Math.round(rawRate * 100) / 100;
        const lineTotal = item.line_total != null
            ? Number(item.line_total)
            : item.subtotal != null
            ? Number(item.subtotal)
            : Math.round(hours * rate * 100) / 100;

        let group = lenderGroupsMap.get(lenderId);
        if (!group) {
            group = {
                id: lenderId,
                name: lenderName,
                workers: [],
                totalHours: 0,
                subtotal: 0,
            };
            lenderGroupsMap.set(lenderId, group);
        }

        group.workers.push({
            id: item.id || `worker-${idx}`,
            fullName,
            hours,
            rate,
            lineTotal,
        });
        group.totalHours += hours;
        group.subtotal += lineTotal;
    });

    const lenderGroups = Array.from(lenderGroupsMap.values());
    const totalWorkers = cartItems.length;
    const lenderCount = lenderGroups.length;

    // 2. Financial Calculations
    const combinedLaborSubtotal = lenderGroups.length > 0
        ? lenderGroups.reduce((sum, g) => sum + g.subtotal, 0)
        : (totalAmount ? Math.round((totalAmount / 1.03) * 100) / 100 : 0);

    const paymentProcessingFee = Math.round(combinedLaborSubtotal * 0.03 * 100) / 100;
    const totalPreAuth = lenderGroups.length > 0
        ? (combinedLaborSubtotal + paymentProcessingFee)
        : (totalAmount || 0);

    // 3. Progressive Disclosure State Resolution Matrix
    // State 1: Single Lender (Standard) -> lenderCount === 1 && totalWorkers <= 3: Chevron NO, Fully Expanded (static)
    // State 2: Multi-Lender (Low Density) -> lenderCount > 1 && totalWorkers <= 3: Chevron YES, All Expanded
    // State 3: Multi-Lender (High Density) -> lenderCount > 1 && totalWorkers > 3: Chevron YES, Lender 1 Expanded, Lender 2+ Collapsed
    // State 4: Single Lender (Bulk Dispatch) -> lenderCount === 1 && totalWorkers >= 4: Chevron YES, Expanded
    let cartState = 1;
    if (lenderCount === 1 && totalWorkers <= 3) {
        cartState = 1;
    } else if (lenderCount > 1 && totalWorkers <= 3) {
        cartState = 2;
    } else if (lenderCount > 1 && totalWorkers > 3) {
        cartState = 3;
    } else if (lenderCount === 1 && totalWorkers >= 4) {
        cartState = 4;
    }

    const chevronVisible = cartState !== 1;

    const [expandedLenders, setExpandedLenders] = useState<Record<string, boolean>>({});

    const isLenderExpanded = (lenderId: string, index: number) => {
        if (!chevronVisible) return true; // State 1: static fully expanded
        if (expandedLenders[lenderId] !== undefined) {
            return expandedLenders[lenderId];
        }
        // State 3: Lender 1 expanded, Lender 2+ collapsed
        if (cartState === 3) {
            return index === 0;
        }
        // States 2 & 4: all expanded by default
        return true;
    };

    const toggleLender = (lenderId: string, index: number) => {
        if (!chevronVisible) return;
        const current = isLenderExpanded(lenderId, index);
        setExpandedLenders(prev => ({
            ...prev,
            [lenderId]: !current,
        }));
    };

    const formatCurrency = (amount: number) => {
        return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const formatRate = (rate: number) => {
        return rate % 1 === 0 ? rate.toFixed(0) : rate.toFixed(2);
    };

    return (
        <div className="sticky top-6 space-y-4">
            <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-5 sm:p-6">
                <div className="flex flex-col gap-4">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100">
                        <h3 className="font-extrabold text-sm uppercase tracking-wider text-gray-900">
                            ORDER SUMMARY
                        </h3>
                        <span className="text-[11px] font-bold bg-blue-100 text-blue-900 px-2.5 py-1 rounded-full shrink-0">
                            {totalWorkers} {totalWorkers === 1 ? 'Worker' : 'Workers'}
                        </span>
                    </div>

                    {/* Lending Companies & Worker Line Items (Deterministic Progressive Disclosure capped at 360px) */}
                    <div className="space-y-3.5 max-h-[360px] overflow-y-auto pr-0.5">
                        {lenderGroups.map((lender, idx) => {
                            const expanded = isLenderExpanded(lender.id, idx);
                            const workerPlural = lender.workers.length === 1 ? 'Worker' : 'Workers';
                            const hourPlural = lender.totalHours === 1 ? 'hr' : 'hrs';

                            return (
                                <div key={lender.id} className="space-y-1.5">
                                    {/* Lending Company Header Row */}
                                    {chevronVisible ? (
                                        <button
                                            type="button"
                                            onClick={() => toggleLender(lender.id, idx)}
                                            className="w-full flex items-start justify-between text-left group hover:opacity-80 transition-opacity py-0.5 focus:outline-none"
                                            aria-expanded={expanded}
                                        >
                                            <div className="flex items-start gap-1.5 font-bold text-xs text-gray-900 uppercase tracking-wide pr-2 leading-snug">
                                                {expanded ? (
                                                    <ChevronDown size={14} className="text-gray-600 shrink-0 mt-0.5" />
                                                ) : (
                                                    <ChevronRight size={14} className="text-gray-600 shrink-0 mt-0.5" />
                                                )}
                                                <div className="space-y-0.5">
                                                    <div className="leading-snug">{lender.name}</div>
                                                    <div className="leading-snug">
                                                        {lender.workers.length} {workerPlural} • {lender.totalHours} {hourPlural}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="font-bold text-xs text-gray-900 shrink-0">
                                                {formatCurrency(lender.subtotal)}
                                            </span>
                                        </button>
                                    ) : (
                                        <div className="space-y-0.5 py-0.5 font-bold text-xs text-gray-900 uppercase tracking-wide leading-snug">
                                            <div className="flex items-start justify-between">
                                                <span className="pr-2">{lender.name}</span>
                                                <span className="font-bold text-xs text-gray-900 shrink-0">
                                                    {formatCurrency(lender.subtotal)}
                                                </span>
                                            </div>
                                            <div>
                                                {lender.workers.length} {workerPlural} • {lender.totalHours} {hourPlural}
                                            </div>
                                        </div>
                                    )}

                                    {/* Worker Line Items (when expanded) */}
                                    {expanded && (
                                        <div className={`space-y-1 ${chevronVisible ? "pl-4 sm:pl-5" : ""}`}>
                                            {lender.workers.map((w) => {
                                                const wHourPlural = w.hours === 1 ? 'hr' : 'hrs';
                                                return (
                                                    <div
                                                        key={w.id}
                                                        className="flex items-baseline justify-between text-xs text-gray-600"
                                                    >
                                                        <span className="pr-2 leading-snug">
                                                            {w.fullName} • {w.hours} {wHourPlural} @ ${formatRate(w.rate)}/hr
                                                        </span>
                                                        <span className="font-medium text-gray-900 shrink-0">
                                                            {formatCurrency(w.lineTotal)}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Combined Labor Subtotal & Payment Processing Breakdown */}
                    <div className="pt-3 border-t border-gray-100 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-gray-700 font-medium">
                            <span className="min-w-0 leading-snug">Combined Labor Subtotal</span>
                            <span className="font-bold text-gray-900 shrink-0 tabular-nums">
                                {formatCurrency(combinedLaborSubtotal)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs text-gray-700 font-medium">
                            <span className="min-w-0 leading-snug">
                                <span>Payment Processing</span>
                                <span
                                    title="Standard payment processing and card network fee (3%)"
                                    className="inline-flex items-center justify-center text-gray-400 hover:text-gray-600 cursor-help align-middle ml-1"
                                >
                                    <Info size={13} className="shrink-0" />
                                </span>
                            </span>
                            <span className="font-bold text-gray-900 shrink-0 tabular-nums">
                                {formatCurrency(paymentProcessingFee)}
                            </span>
                        </div>
                    </div>

                    {/* TOTAL PRE-AUTHORIZATION */}
                    <div className="pt-3 border-t border-gray-200">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                            <span className="min-w-0 text-xs font-black uppercase tracking-wider text-gray-900 leading-snug">
                                TOTAL PRE-AUTHORIZATION
                            </span>
                            <span className="ml-auto shrink-0 text-lg sm:text-xl lg:text-lg xl:text-2xl font-black text-[#1e3a8a] tabular-nums">
                                {formatCurrency(totalPreAuth)}
                            </span>
                        </div>
                    </div>

                    {/* Notification Callout Box Below TOTAL PRE-AUTHORIZATION (Preserved per Cancellation / Payment policy specs) */}
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-1.5 mt-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-blue-950">
                            <Info size={15} className="text-blue-700 shrink-0" />
                            <span>Payment Policy</span>
                        </div>
                        <p className="text-[11px] text-blue-900 leading-relaxed">
                            A single temporary pre-authorization hold of <strong>{formatCurrency(totalPreAuth)}</strong> will be placed on your card today. No funds are captured yet. If a Lending Company or Worker declines, your card is only charged for approved workers, and the remaining hold is released instantly.
                        </p>
                    </div>
                </div>
            </Card>
        </div>
    );
}
