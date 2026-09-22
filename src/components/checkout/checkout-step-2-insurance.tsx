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

    cartItems.forEach((item) => {
        const companyId = item.lender_company?.id || item.borrower_company_id || "lender-1";
        const companyName = item.lender_company?.name || "Apex Coatings LLC";
        const workerName = item.employee_user?.full_name || "Worker";
        const trade = item.role_title || item.employee_profile?.trade || "General Labor";

        if (!lenderGroupsMap.has(companyId)) {
            const policiesForCompany = lenderInsurance.find(li => li.company_id === companyId)?.policies || [];
            lenderGroupsMap.set(companyId, {
                companyId,
                companyName,
                workers: [`${workerName} (${trade})`],
                policies: policiesForCompany,
            });
        } else {
            const group = lenderGroupsMap.get(companyId)!;
            group.workers.push(`${workerName} (${trade})`);
        }
    });

    const lenderGroups = Array.from(lenderGroupsMap.values());
    const [expandedLenderIdx, setExpandedLenderIdx] = useState<number | null>(0);

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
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
                                        Self-Attested Info Provided
                                    </span>
                                    {isExpanded ? <ChevronUp size={18} className="text-gray-500" /> : <ChevronDown size={18} className="text-gray-500" />}
                                </div>
                            </button>

                            {/* Accordion Content */}
                            {isExpanded && (
                                <div className="p-5 sm:p-6 space-y-4 bg-white border-t border-gray-100">
                                    {/* Policy 1: Commercial General Liability */}
                                    {(() => {
                                        const cgl = group.policies?.find((p: any) => 
                                            p.insurance_type?.toLowerCase().includes('general') || 
                                            p.insurance_type?.toLowerCase().includes('liability') ||
                                            p.insurance_type === 'Commercial General Liability'
                                        );
                                        const cglDocUrl = cgl?.document_url || "/sample-coi.pdf";
                                        const cglExp = cgl?.expiration_date ? new Date(cgl.expiration_date).toLocaleDateString('en-US') : "11/15/2026";

                                        return (
                                            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/40 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold uppercase tracking-wider text-gray-900">
                                                        COMMERCIAL GENERAL LIABILITY
                                                    </span>
                                                    <span className="text-xs text-gray-500 font-medium">
                                                        Carrier: <strong className="text-gray-700 font-semibold">Travelers</strong> | Exp: <strong className="text-gray-700 font-semibold">{cglExp}</strong>
                                                    </span>
                                                </div>

                                                <div className="space-y-1 text-xs">
                                                    <span className="text-[10px] font-bold uppercase text-gray-400 block tracking-wider">
                                                        SELF-ATTESTED:
                                                    </span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-gray-700">
                                                        <p>• Per Occurrence: <strong className="font-semibold text-gray-900">$1,000,000</strong></p>
                                                        <p>• General Aggregate: <strong className="font-semibold text-gray-900">$2,000,000</strong></p>
                                                        <p>• Additional Insured: <strong className="font-semibold text-gray-900">Blanket Policy</strong></p>
                                                        <p>• Waiver of Subrogation: <strong className="font-semibold text-gray-900">Yes</strong></p>
                                                    </div>
                                                </div>

                                                <div className="pt-1">
                                                    <a
                                                        href={cglDocUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                                                    >
                                                        <FileText size={14} />
                                                        <span>View COI Document (PDF)</span>
                                                    </a>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Policy 2: Workers' Compensation */}
                                    {(() => {
                                        const wc = group.policies?.find((p: any) => 
                                            p.insurance_type?.toLowerCase().includes('comp') ||
                                            p.insurance_type === "Workers' Compensation"
                                        );
                                        const wcDocUrl = wc?.document_url || "/sample-coi.pdf";
                                        const wcExp = wc?.expiration_date ? new Date(wc.expiration_date).toLocaleDateString('en-US') : "11/15/2026";

                                        return (
                                            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/40 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold uppercase tracking-wider text-gray-900">
                                                        WORKERS' COMPENSATION
                                                    </span>
                                                    <span className="text-xs text-gray-500 font-medium">
                                                        Carrier: <strong className="text-gray-700 font-semibold">Travelers</strong> | Exp: <strong className="text-gray-700 font-semibold">{wcExp}</strong>
                                                    </span>
                                                </div>

                                                <div className="space-y-1 text-xs">
                                                    <span className="text-[10px] font-bold uppercase text-gray-400 block tracking-wider">
                                                        SELF-ATTESTED:
                                                    </span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-gray-700">
                                                        <p>• Part 1: <strong className="font-semibold text-gray-900">Statutory (MN, WI)</strong></p>
                                                        <p>• Part 2: <strong className="font-semibold text-gray-900">$1,000,000</strong></p>
                                                        <p>• Alternate Employer Endorsement: <strong className="font-semibold text-gray-900">Blanket</strong></p>
                                                        <p>• Waiver of Subrogation: <strong className="font-semibold text-gray-900">Yes</strong></p>
                                                    </div>
                                                </div>

                                                <div className="pt-1">
                                                    <a
                                                        href={wcDocUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                                                    >
                                                        <FileText size={14} />
                                                        <span>View COI Document (PDF)</span>
                                                    </a>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Policy 3: Commercial Automobile */}
                                    {(() => {
                                        const auto = group.policies?.find((p: any) => 
                                            p.insurance_type?.toLowerCase().includes('auto') ||
                                            p.insurance_type === "Commercial Automobile"
                                        );
                                        const autoDocUrl = auto?.document_url || "/sample-coi.pdf";
                                        const autoExp = auto?.expiration_date ? new Date(auto.expiration_date).toLocaleDateString('en-US') : "09/30/2026";

                                        return (
                                            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/40 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold uppercase tracking-wider text-gray-900">
                                                        COMMERCIAL AUTOMOBILE
                                                    </span>
                                                    <span className="text-xs text-gray-500 font-medium">
                                                        Carrier: <strong className="text-gray-700 font-semibold">Progressive</strong> | Exp: <strong className="text-gray-700 font-semibold">{autoExp}</strong>
                                                    </span>
                                                </div>

                                                <div className="space-y-1 text-xs">
                                                    <span className="text-[10px] font-bold uppercase text-gray-400 block tracking-wider">
                                                        SELF-ATTESTED:
                                                    </span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-gray-700">
                                                        <p>• Covered Autos: <strong className="font-semibold text-gray-900">Any Auto</strong></p>
                                                        <p>• Combined Single Limit: <strong className="font-semibold text-gray-900">$1,000,000</strong></p>
                                                        <p>• Additional Insured: <strong className="font-semibold text-gray-900">Blanket</strong></p>
                                                    </div>
                                                </div>

                                                <div className="pt-1">
                                                    <a
                                                        href={autoDocUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                                                    >
                                                        <FileText size={14} />
                                                        <span>View COI Document (PDF)</span>
                                                    </a>
                                                </div>
                                            </div>
                                        );
                                    })()}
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
        </Card>
    );
}
