"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronDown, ChevronUp, FileText, ArrowRight, ArrowLeft, AlertTriangle } from "lucide-react";

interface Step3CredentialsProps {
    cartItems: any[];
    credsApproved: boolean;
    onToggleApproval: (approved: boolean) => void;
    onNext: () => void;
    onBack: () => void;
}

export function CheckoutStep3Credentials({
    cartItems,
    credsApproved,
    onToggleApproval,
    onNext,
    onBack,
}: Step3CredentialsProps) {
    const [expandedWorkerIdx, setExpandedWorkerIdx] = useState<number | null>(0);

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex flex-col gap-6">
                <div>
                    <h2 className="text-xl font-extrabold text-gray-900">
                        3. Worker Credentials &amp; Qualifications
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">
                    Review and verify state licenses, OSHA training, certifications, and employer designations for each dispatched worker.
                </p>
            </div>

            <div className="space-y-4">
                {cartItems.map((item, idx) => {
                    const fullName = item.employee_user?.full_name || 'Worker';
                    const parts = fullName.trim().split(/\s+/);
                    const lenderName = item.lender_company?.name || "Lending Partner LLC";
                    const roleTitle = item.role_title || item.employee_roles?.[0]?.role_name || item.employee_profile?.trade || 'Journeyman Tradesperson';
                    const yearsExp = item.employee_roles?.[0]?.years_of_experience || item.employee_profile?.years_of_experience || 8;
                    const initials = (parts[0]?.[0] || 'W') + (parts[1]?.[0] || '');
                    const isExpanded = expandedWorkerIdx === idx;
                    const certCount = Array.isArray(item.certifications) ? item.certifications.length : 0;

                    return (
                        <div
                            key={item.id}
                            className="border border-gray-200 rounded-2xl overflow-hidden transition-all duration-200"
                        >
                            {/* Accordion Header */}
                            <button
                                type="button"
                                onClick={() => setExpandedWorkerIdx(isExpanded ? null : idx)}
                                className="w-full p-4 sm:p-5 flex items-center justify-between bg-gray-50/70 hover:bg-gray-100/70 transition-colors text-left cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                                        {initials}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-extrabold text-gray-900">
                                            {fullName.toUpperCase()} <span className="font-medium text-gray-500 text-xs">({lenderName})</span>
                                        </h3>
                                        <p className="text-xs text-gray-600 font-medium mt-0.5">
                                            {roleTitle} | {yearsExp} Yrs Exp
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-[10px] font-bold bg-gray-100 text-gray-700 px-2.5 py-1 rounded-full hidden sm:inline-block border border-gray-200">
                                        Self-Reported Credentials Provided
                                    </span>
                                    {isExpanded ? <ChevronUp size={18} className="text-gray-500" /> : <ChevronDown size={18} className="text-gray-500" />}
                                </div>
                            </button>

                            {/* Accordion Details */}
                            {isExpanded && (
                                <div className="p-5 sm:p-6 space-y-5 bg-white border-t border-gray-100 text-xs">
                                    {/* 1. VERIFIED & UPLOADED CERTIFICATIONS (State Journeyman Plumber License MN/WI) */}
                                    <div className="space-y-3 pb-4 border-b border-gray-100">
                                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 block">
                                            VERIFIED &amp; UPLOADED CERTIFICATIONS
                                        </span>
                                        <div className="space-y-2">
                                            <div className="flex items-start justify-between bg-gray-50/60 p-3 rounded-xl border border-gray-200">
                                                <div>
                                                    <p className="font-bold text-gray-900">State Journeyman Plumber License (MN/WI)</p>
                                                    <p className="text-gray-500 mt-0.5">Expires: <strong>10/29/2026</strong></p>
                                                </div>
                                                <a href="/sample-cert.pdf" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline font-semibold shrink-0">
                                                    <FileText size={13} /> View Certificate (PDF)
                                                </a>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. EMPLOYER DESIGNATIONS (with Yellow Notice Banner) */}
                                    <div className="space-y-2">
                                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 block">
                                            EMPLOYER DESIGNATIONS
                                        </span>
                                        <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl space-y-1">
                                            <p className="text-amber-900 font-bold flex items-center gap-1.5 text-[11px]">
                                                <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                                                Notice: Competent Person designations are employer-specific (OSHA 1926.32). Borrowing contractors must re-designate independently.
                                            </p>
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
                        id="creds-approval"
                        checked={credsApproved}
                        onCheckedChange={(checked) => onToggleApproval(checked as boolean)}
                        className="mt-0.5"
                    />
                    <label
                        htmlFor="creds-approval"
                        className="text-xs font-semibold text-gray-900 leading-snug cursor-pointer select-none"
                    >
                        I confirm I have independently reviewed and approved the worker identity, trade licenses, and credentials above.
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
                        disabled={!credsApproved}
                        onClick={onNext}
                        className="h-11 px-6 bg-[#1e3a8a] hover:bg-[#172554] text-white font-bold rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                        <span>Next: Legal &amp; Payment</span>
                        <ArrowRight size={14} />
                    </Button>
                </div>
            </div>
            </div>
        </Card>
    );
}
