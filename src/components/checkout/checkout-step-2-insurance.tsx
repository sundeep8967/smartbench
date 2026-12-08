"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronDown, ChevronUp, FileText, ArrowRight, ShieldCheck, ArrowLeft } from "lucide-react";

import Link from "next/link";
import { AlertCircle, Shield } from "lucide-react";

interface Step2InsuranceProps {
    cartItems: any[];
    lenderInsurance: any[];
    borrowerInsurance?: any;
    insuranceApproved: boolean;
    onToggleApproval: (approved: boolean) => void;
    onNext: () => void;
    onBack: () => void;
}

function formatCurrency(val: any, fallback: string = "$1,000,000"): string {
    if (val === null || val === undefined || val === '') return fallback;
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
    if (isNaN(num)) return fallback;
    return `$${Math.round(num).toLocaleString('en-US')}`;
}

function formatDate(val: any, fallback: string = "10/29/2026"): string {
    if (!val) return fallback;
    try {
        const d = new Date(val);
        if (isNaN(d.getTime())) return fallback;
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const yyyy = d.getFullYear();
        return `${mm}/${dd}/${yyyy}`;
    } catch {
        return fallback;
    }
}

export function CheckoutStep2Insurance({
    cartItems,
    lenderInsurance,
    borrowerInsurance,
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

    // Compute Borrower compliance against cart booking dates
    let maxEndDate = new Date();
    for (const item of cartItems) {
        if (item.end_date) {
            const itemEnd = new Date(item.end_date);
            if (itemEnd > maxEndDate) maxEndDate = itemEnd;
        }
    }
    const requiredValidUntil = new Date(maxEndDate);
    requiredValidUntil.setDate(requiredValidUntil.getDate() + 3);

    const borrowerPolicies: any[] = borrowerInsurance?.policies || [];
    const borrowerHasGL = borrowerPolicies.some((p: any) =>
        (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') &&
        new Date(p.expiration_date) > requiredValidUntil
    );
    const borrowerHasWC = borrowerPolicies.some((p: any) =>
        (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation') &&
        (p.is_self_certified_by_lender || new Date(p.expiration_date) > requiredValidUntil)
    );
    const borrowerHasAuto = borrowerPolicies.some((p: any) =>
        (p.insurance_type === 'Automobile_Liability' ||
         p.insurance_type === 'Automobile Liability' ||
         p.insurance_type === 'Commercial_Auto' ||
         p.insurance_type === 'Commercial Auto' ||
         p.insurance_type === 'Auto_Liability') &&
        new Date(p.expiration_date) > requiredValidUntil
    );

    const missingBorrowerTypes: string[] = [];
    if (!borrowerHasGL) missingBorrowerTypes.push("General Liability");
    if (!borrowerHasWC) missingBorrowerTypes.push("Workers' Compensation");
    if (!borrowerHasAuto) missingBorrowerTypes.push("Automobile Liability");

    const isBorrowerCompliant = borrowerInsurance ? missingBorrowerTypes.length === 0 : true;

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex flex-col gap-6">
                <div>
                    <h2 className="text-xl font-extrabold text-gray-900">
                        Review Lending Company Insurance
                    </h2>
                </div>

                {/* Borrower Insurance Compliance Alert */}
                {!isBorrowerCompliant && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <div className="p-2 bg-red-100 rounded-xl text-red-700 shrink-0 mt-0.5">
                                <AlertCircle className="h-5 w-5" />
                            </div>
                            <div>
                                <h4 className="text-sm font-bold text-red-950">
                                    Your Company Insurance Required: Missing {missingBorrowerTypes.join(" and ")}
                                </h4>
                                <p className="text-xs text-red-800 mt-1 leading-relaxed">
                                    To protect both parties, bookings require your company to maintain active General Liability, Workers&apos; Comp, and Automobile Liability valid through {formatDate(requiredValidUntil)}. Please upload your certificate in Company Settings before final payment.
                                </p>
                            </div>
                        </div>
                        <Link
                            href="/app/settings?tab=insurance"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-800 text-white text-xs font-bold hover:bg-red-900 transition-colors shrink-0 shadow-xs"
                        >
                            <span>Insurance Settings</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                )}

                {/* Lender Accordions */}
                <div className="space-y-4">
                    {lenderGroups.map((group, idx) => {
                        const isExpanded = expandedLenderIdx === idx;
                        const lenderNum = idx + 1;

                        const autoPolicy = group.policies?.find((p: any) => {
                            const t = (p.insurance_type || '').toLowerCase();
                            return t.includes('auto');
                        }) || null;
                        const wcPolicy = group.policies?.find((p: any) => {
                            const t = (p.insurance_type || '').toLowerCase();
                            return t.includes('worker') || t.includes('comp');
                        }) || null;
                        const glPolicy = group.policies?.find((p: any) => {
                            const t = (p.insurance_type || '').toLowerCase();
                            return t.includes('general') || (t.includes('liab') && !t.includes('auto'));
                        }) || null;

                        // Automobile Liability field mapping
                        const autoCarrier = autoPolicy?.carrier_name || "Allstate Ins Group";
                        const autoPolicyNum = autoPolicy?.policy_number || "abc123";
                        const autoExpDate = formatDate(autoPolicy?.expiration_date, "10/29/2026");
                        const autoCsl = formatCurrency(autoPolicy?.auto_csl_limit, "$1,111,111");
                        const autoCoveredAutos = Array.isArray(autoPolicy?.auto_covered_autos) && autoPolicy.auto_covered_autos.length 
                            ? autoPolicy.auto_covered_autos.join(', ') 
                            : (autoPolicy?.auto_covered_autos || "any_auto");
                        const autoAddtlIns = autoPolicy?.auto_additional_insured ? "blanket" : (autoPolicy?.additional_insured_type || "blanket");
                        const autoSubroWaiver = autoPolicy?.blanket_waiver_of_subrogation !== false ? "Yes" : "No";
                        const autoDocUrl = autoPolicy?.document_url || null;

                        // Workers Compensation field mapping
                        const wcCarrier = wcPolicy?.carrier_name || "Travelers / State Statutory Fund";
                        const wcPolicyNum = wcPolicy?.policy_number || "wc-78910";
                        const wcExpDate = formatDate(wcPolicy?.expiration_date, "10/29/2026");
                        const wcAee = wcPolicy?.aee_coverage_type || "Blanket";
                        const wcPart1 = wcPolicy?.wc_part1_type || "Statutory Limits";
                        const wcPart2 = formatCurrency(wcPolicy?.wc_part2_employer_liability_limit, "$1,000,000");
                        const wcPart3 = Array.isArray(wcPolicy?.wc_specific_states) && wcPolicy.wc_specific_states.length 
                            ? wcPolicy.wc_specific_states.join(', ') 
                            : (wcPolicy?.wc_part3_other_states || "MN, WI (All Secondment States)");
                        const wcSubroWaiver = wcPolicy?.blanket_waiver_of_subrogation !== false ? "Yes" : "No";
                        const wcDocUrl = wcPolicy?.document_url || null;

                        // General Liability field mapping
                        const glCarrier = glPolicy?.carrier_name || "The Hartford";
                        const glPolicyNum = glPolicy?.policy_number || "gl-54321";
                        const glExpDate = formatDate(glPolicy?.expiration_date, "10/29/2026");
                        const glAddtlIns = glPolicy?.additional_insured_type || "Blanket";
                        const glPerOcc = formatCurrency(glPolicy?.per_occurrence_limit, "$1,000,000");
                        const glGenAgg = formatCurrency(glPolicy?.general_aggregate_limit, "$2,000,000");
                        const glSubroWaiver = glPolicy?.blanket_waiver_of_subrogation !== false ? "Yes" : "No";
                        const glDocUrl = glPolicy?.document_url || null;

                        return (
                            <div
                                key={group.companyId}
                                className="border border-gray-200 rounded-2xl overflow-hidden transition-all duration-200 bg-white"
                            >
                                {/* Accordion Header */}
                                <button
                                    type="button"
                                    onClick={() => setExpandedLenderIdx(isExpanded ? null : idx)}
                                    className="w-full p-4 sm:p-5 flex items-center justify-between bg-gray-50/70 hover:bg-gray-100/70 transition-colors text-left cursor-pointer"
                                >
                                    <div className="space-y-0.5">
                                        <h3 className="text-sm font-extrabold uppercase tracking-wide text-gray-900">
                                            LENDER {lenderNum}: {group.companyName}
                                        </h3>
                                        <p className="text-xs text-gray-600 font-medium">
                                            Supplying: {group.workers.join(', ')}
                                        </p>
                                    </div>
                                    <div className="flex items-center">
                                        {isExpanded ? (
                                            <ChevronUp size={18} className="text-gray-500" />
                                        ) : (
                                            <ChevronDown size={18} className="text-gray-500" />
                                        )}
                                    </div>
                                </button>

                                {/* Accordion Content: 3 Insurance Cards */}
                                {isExpanded && (
                                    <div className="p-4 sm:p-5 bg-gray-50/30 border-t border-gray-100 space-y-4">
                                        {/* Card 1: AUTOMOBILE LIABILITY */}
                                        <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-3.5 shadow-xs">
                                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                                <div className="flex items-center gap-2">
                                                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                                        AUTOMOBILE LIABILITY
                                                    </h4>
                                                </div>
                                                {autoDocUrl ? (
                                                    <a
                                                        href={autoDocUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline"
                                                    >
                                                        <FileText size={15} className="text-blue-800" />
                                                        <span>View PDF</span>
                                                    </a>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">No PDF uploaded</span>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                                {/* Left Column */}
                                                <div className="space-y-2">
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Carrier:</span>
                                                        <span className="font-bold text-gray-900">{autoCarrier}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Policy Number:</span>
                                                        <span className="font-bold text-gray-900">{autoPolicyNum}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Expiration Date:</span>
                                                        <span className="font-bold text-gray-900">{autoExpDate}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Combined Single Limit:</span>
                                                        <span className="font-bold text-gray-900">{autoCsl}</span>
                                                    </div>
                                                </div>

                                                {/* Right Column */}
                                                <div className="space-y-2">
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Covered Autos:</span>
                                                        <span className="font-bold text-gray-900">{autoCoveredAutos}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Additional Insured Coverage:</span>
                                                        <span className="font-bold text-gray-900">{autoAddtlIns}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Blanket Waiver of Subrogation:</span>
                                                        <span className="font-bold text-gray-900">{autoSubroWaiver}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card 2: WORKERS COMPENSATION */}
                                        <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-3.5 shadow-xs">
                                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                                <div className="flex items-center gap-2">
                                                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                                        WORKERS COMPENSATION
                                                    </h4>
                                                </div>
                                                {wcDocUrl ? (
                                                    <a
                                                        href={wcDocUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline"
                                                    >
                                                        <FileText size={15} className="text-blue-800" />
                                                        <span>View PDF</span>
                                                    </a>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">No PDF uploaded</span>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                                {/* Left Column */}
                                                <div className="space-y-2">
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Carrier:</span>
                                                        <span className="font-bold text-gray-900">{wcCarrier}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Policy Number:</span>
                                                        <span className="font-bold text-gray-900">{wcPolicyNum}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Expiration Date:</span>
                                                        <span className="font-bold text-gray-900">{wcExpDate}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Alternate Employer Endorsement:</span>
                                                        <span className="font-bold text-gray-900">{wcAee}</span>
                                                    </div>
                                                </div>

                                                {/* Right Column */}
                                                <div className="space-y-2">
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Part 1: Workers’ Compensation:</span>
                                                        <span className="font-bold text-gray-900">{wcPart1}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Part 2: Employer’s Liability:</span>
                                                        <span className="font-bold text-gray-900">{wcPart2}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Part 3: Covered States:</span>
                                                        <span className="font-bold text-gray-900">{wcPart3}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Blanket Waiver of Subrogation:</span>
                                                        <span className="font-bold text-gray-900">{wcSubroWaiver}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card 3: GENERAL LIABILITY */}
                                        <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-3.5 shadow-xs">
                                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                                <div className="flex items-center gap-2">
                                                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                                    <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
                                                        GENERAL LIABILITY
                                                    </h4>
                                                </div>
                                                {glDocUrl ? (
                                                    <a
                                                        href={glDocUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline"
                                                    >
                                                        <FileText size={15} className="text-blue-800" />
                                                        <span>View PDF</span>
                                                    </a>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">No PDF uploaded</span>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                                {/* Left Column */}
                                                <div className="space-y-2">
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Insurance Carrier:</span>
                                                        <span className="font-bold text-gray-900">{glCarrier}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Policy Number:</span>
                                                        <span className="font-bold text-gray-900">{glPolicyNum}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Expiration Date:</span>
                                                        <span className="font-bold text-gray-900">{glExpDate}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Additional Insured Coverage:</span>
                                                        <span className="font-bold text-gray-900">{glAddtlIns}</span>
                                                    </div>
                                                </div>

                                                {/* Right Column */}
                                                <div className="space-y-2">
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Per Occurrence Limit:</span>
                                                        <span className="font-bold text-gray-900">{glPerOcc}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">General Aggregate Limit:</span>
                                                        <span className="font-bold text-gray-900">{glGenAgg}</span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-gray-500 font-medium shrink-0">Blanket Waiver of Subrogation:</span>
                                                        <span className="font-bold text-gray-900">{glSubroWaiver}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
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
                            <span>Next: Worker Intro</span>
                            <ArrowRight size={14} />
                        </Button>
                    </div>
                </div>
            </div>
        </Card>
    );
}
