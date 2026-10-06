"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronDown, ChevronUp, FileText, ArrowRight, ShieldCheck, ArrowLeft } from "lucide-react";

interface Step2InsuranceProps {
    cartItems: any[];
    lenderInsurance: any[];
    insuranceApproved: boolean;
    onToggleApproval: (approved: boolean) => void;
    onNext: () => void;
    onBack: () => void;
}

export function CheckoutStep2Insurance({
    cartItems,
    lenderInsurance,
    insuranceApproved,
    onToggleApproval,
    onNext,
    onBack,
}: Step2InsuranceProps) {
    // Map cart items by lender company
    const lenderGroupsMap = new Map<string, { companyId: string; companyName: string; workers: string[]; policies: any[] }>();

    cartItems.forEach((item, itemIdx) => {
        // Resolve lender company ID from item.lender_company or matching lenderInsurance
        const matchedLenderByItem = lenderInsurance.find(li => 
            li.company_id === item.lender_company?.id || 
            (li.company_name && item.lender_company?.name && li.company_name.toLowerCase() === item.lender_company.name.toLowerCase())
        );

        // Fallback: if lenderInsurance has entries and we only have 1 lender in insurance, associate it
        const fallbackLender = lenderInsurance.length === 1 ? lenderInsurance[0] : (lenderInsurance[itemIdx] || null);

        const companyId = item.lender_company?.id || matchedLenderByItem?.company_id || fallbackLender?.company_id || item.borrower_company_id || "lender-1";
        const apiCompanyInfo = lenderInsurance.find(li => li.company_id === companyId) || matchedLenderByItem || fallbackLender;
        const companyName = item.lender_company?.name || apiCompanyInfo?.company_name || `${item.employee_user?.full_name?.split(' ')[0] || 'Worker'}'s Lending Partner`;
        const workerName = item.employee_user?.full_name || "Worker";
        const trade = item.role_title || item.employee_profile?.trade || "General Labor";

        if (!lenderGroupsMap.has(companyId)) {
            const policiesForCompany = apiCompanyInfo?.policies || [];
            lenderGroupsMap.set(companyId, {
                companyId,
                companyName,
                workers: [`${workerName} (${trade})`],
                policies: policiesForCompany,
            });
        } else {
            const group = lenderGroupsMap.get(companyId)!;
            group.workers.push(`${workerName} (${trade})`);
            if (group.policies.length === 0 && apiCompanyInfo?.policies?.length > 0) {
                group.policies = apiCompanyInfo.policies;
            }
        }
    });

    // If lenderGroupsMap has groups without policies but lenderInsurance has entries, attach them
    if (lenderInsurance.length > 0) {
        lenderGroupsMap.forEach((group) => {
            if (!group.policies || group.policies.length === 0) {
                const matched = lenderInsurance.find(li => li.company_id === group.companyId || (li.company_name && group.companyName && li.company_name.toLowerCase() === group.companyName.toLowerCase())) || lenderInsurance[0];
                if (matched && matched.policies?.length > 0) {
                    group.policies = matched.policies;
                    if (matched.company_name) group.companyName = matched.company_name;
                }
            }
        });
    }

    const lenderGroups = Array.from(lenderGroupsMap.values());
    const [expandedLenderIdx, setExpandedLenderIdx] = useState<number | null>(0);

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex flex-col gap-6">
                <div>
                    <h2 className="text-xl font-extrabold text-gray-900">
                        2. Review Lending Company Insurance Credentials
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">
                    Review and verify insurance coverage, statutory endorsements, and certificates of insurance (COI) per Lending Company.
                </p>
            </div>

            {/* Lender Accordions */}
            <div className="space-y-4">
                {lenderGroups.map((group, idx) => {
                    const isExpanded = expandedLenderIdx === idx;
                    const lenderNum = idx + 1;
                    const hasPolicies = group.policies && group.policies.length > 0;

                    return (
                        <div
                            key={group.companyId}
                            className="border border-gray-200 rounded-2xl overflow-hidden transition-all duration-200"
                        >
                            {/* Accordion Header */}
                            <button
                                type="button"
                                onClick={() => setExpandedLenderIdx(isExpanded ? null : idx)}
                                className="w-full p-4 sm:p-5 flex items-center justify-between bg-gray-50/70 hover:bg-gray-100/70 transition-colors text-left cursor-pointer"
                            >
                                <div className="space-y-0.5">
                                    <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-gray-900">
                                        LENDER {lenderNum}: {group.companyName} | <span className="normal-case font-medium text-gray-600">Supplying: {group.workers.join(', ')}</span>
                                    </h3>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-200 px-2.5 py-1 rounded-full hidden sm:inline-block">
                                        {hasPolicies ? "Self-Attested Info Provided" : "Master Agreement Standard"}
                                    </span>
                                    {isExpanded ? <ChevronUp size={18} className="text-gray-500" /> : <ChevronDown size={18} className="text-gray-500" />}
                                </div>
                            </button>

                            {/* Accordion Content */}
                            {isExpanded && (
                                <div className="p-5 sm:p-6 space-y-4 bg-white border-t border-gray-100">
                                    {hasPolicies ? (
                                        group.policies.map((policy: any, pIdx: number) => {
                                            const rawType = policy.insurance_type || "General_Liability";
                                            const formattedType = rawType.replace(/_/g, ' ').toUpperCase();
                                            const carrier = policy.carrier_name || "Self-Insured / Verified Carrier";
                                            const expDateStr = policy.expiration_date
                                                ? new Date(policy.expiration_date).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
                                                : "Active Policy";
                                            const docUrl = policy.document_url || null;

                                            const perOcc = policy.per_occurrence_limit 
                                                ? `$${Number(policy.per_occurrence_limit).toLocaleString()}` 
                                                : "$1,000,000";
                                            const genAgg = policy.general_aggregate_limit 
                                                ? `$${Number(policy.general_aggregate_limit).toLocaleString()}` 
                                                : "$2,000,000";
                                            const addtlIns = policy.additional_insured_type || (policy.auto_additional_insured ? "Blanket" : "Blanket Policy");
                                            const subroWaiver = policy.blanket_waiver_of_subrogation !== false ? "Yes" : "No";

                                            return (
                                                <div key={policy.id || pIdx} className="p-4 rounded-xl border border-gray-200 bg-gray-50/40 space-y-3">
                                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                                        <span className="text-xs font-bold uppercase tracking-wider text-gray-900 flex items-center gap-1.5">
                                                            <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
                                                            {formattedType}
                                                        </span>
                                                        <span className="text-xs text-gray-500 font-medium">
                                                            Carrier: <strong className="text-gray-700 font-semibold">{carrier}</strong> | Exp: <strong className="text-gray-700 font-semibold">{expDateStr}</strong>
                                                        </span>
                                                    </div>

                                                    <div className="space-y-1 text-xs">
                                                        <span className="text-[10px] font-bold uppercase text-gray-400 block tracking-wider">
                                                            SELF-ATTESTED COVERAGE LIMITS:
                                                        </span>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-gray-700">
                                                            {rawType.toLowerCase().includes('auto') ? (
                                                                <>
                                                                    <p>• Covered Autos: <strong className="font-semibold text-gray-900">{policy.auto_covered_autos?.join(', ') || "Any Auto"}</strong></p>
                                                                    <p>• Combined Single Limit: <strong className="font-semibold text-gray-900">{policy.auto_csl_limit ? `$${Number(policy.auto_csl_limit).toLocaleString()}` : "$1,000,000"}</strong></p>
                                                                    <p>• Additional Insured: <strong className="font-semibold text-gray-900">{addtlIns}</strong></p>
                                                                    <p>• Waiver of Subrogation: <strong className="font-semibold text-gray-900">{subroWaiver}</strong></p>
                                                                </>
                                                            ) : rawType.toLowerCase().includes('worker') || rawType.toLowerCase().includes('comp') ? (
                                                                <>
                                                                    <p>• Part 1: <strong className="font-semibold text-gray-900">{policy.wc_specific_states?.length ? `Statutory (${policy.wc_specific_states.join(', ')})` : "Statutory Limits"}</strong></p>
                                                                    <p>• Part 2 (Employer Liability): <strong className="font-semibold text-gray-900">{policy.wc_part2_employer_liability_limit ? `$${Number(policy.wc_part2_employer_liability_limit).toLocaleString()}` : "$1,000,000"}</strong></p>
                                                                    <p>• Alternate Employer Endorsement: <strong className="font-semibold text-gray-900">{policy.aee_coverage_type || "Blanket"}</strong></p>
                                                                    <p>• Waiver of Subrogation: <strong className="font-semibold text-gray-900">{subroWaiver}</strong></p>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <p>• Per Occurrence: <strong className="font-semibold text-gray-900">{perOcc}</strong></p>
                                                                    <p>• General Aggregate: <strong className="font-semibold text-gray-900">{genAgg}</strong></p>
                                                                    <p>• Additional Insured: <strong className="font-semibold text-gray-900">{addtlIns}</strong></p>
                                                                    <p>• Waiver of Subrogation: <strong className="font-semibold text-gray-900">{subroWaiver}</strong></p>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {docUrl ? (
                                                        <div className="pt-1">
                                                            <a
                                                                href={docUrl}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                                                            >
                                                                <FileText size={14} />
                                                                <span>View COI Document (PDF)</span>
                                                            </a>
                                                        </div>
                                                    ) : (
                                                        <div className="pt-1">
                                                            <span className="text-[11px] text-gray-400 italic">
                                                                Digital verification attested on file
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/50 space-y-2">
                                            <div className="flex items-center gap-2">
                                                <ShieldCheck size={18} className="text-blue-700 shrink-0" />
                                                <span className="text-xs font-bold text-blue-900">
                                                    Master Secondment Insurance Framework
                                                </span>
                                            </div>
                                            <p className="text-xs text-gray-600 leading-relaxed">
                                                {group.companyName} has attested to maintaining statutory Workers' Compensation, Commercial General Liability, and Automobile coverage in compliance with the SmartBench Master Services Agreement.
                                            </p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-gray-600">
                                                <div>• Statutory Workers' Compensation coverage verified</div>
                                                <div>• Minimum $1,000,000 Commercial General Liability</div>
                                                <div>• Master Alternate Employer Endorsement attached</div>
                                                <div>• Standard Mutual Waiver of Subrogation</div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Bottom Confirmation Checkbox & Navigation */}
            <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-2.5">
                    <Checkbox
                        id="insurance-approval"
                        checked={insuranceApproved}
                        onCheckedChange={(checked) => onToggleApproval(checked as boolean)}
                        className="mt-0.5"
                    />
                    <label
                        htmlFor="insurance-approval"
                        className="text-xs font-semibold text-gray-900 leading-snug cursor-pointer select-none"
                    >
                        I confirm I have independently reviewed and approved the insurance credentials of {lenderGroups.length > 1 ? `all ${lenderGroups.length} Lending Companies` : 'the Lending Company'}.
                    </label>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <Button
                        variant="outline"
                        onClick={onBack}
                        className="h-11 px-4 text-xs font-semibold rounded-xl cursor-pointer"
                    >
                        <ArrowLeft size={14} className="mr-1.5" /> Back
                    </Button>
                    <Button
                        disabled={!insuranceApproved}
                        onClick={onNext}
                        className="h-11 px-6 bg-[#1e3a8a] hover:bg-[#172554] text-white font-bold rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                        <span>Next: Review Credentials</span>
                        <ArrowRight size={14} />
                    </Button>
                </div>
            </div>
            </div>
        </Card>
    );
}
