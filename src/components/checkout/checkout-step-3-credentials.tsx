"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    ChevronDown,
    ChevronUp,
    FileText,
    ArrowRight,
    ArrowLeft,
    AlertTriangle,
    Landmark,
    ScrollText,
    GraduationCap,
    Tractor,
    ShieldAlert,
} from "lucide-react";

interface Step3CredentialsProps {
    cartItems: any[];
    credsApproved: boolean;
    onToggleApproval: (approved: boolean) => void;
    onNext: () => void;
    onBack: () => void;
}

function formatDate(val: any, fallback: string = ""): string {
    if (!val) return fallback;
    try {
        const d = new Date(val);
        if (isNaN(d.getTime())) return String(val);
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        const yyyy = d.getFullYear();
        return `${mm}/${dd}/${yyyy}`;
    } catch {
        return String(val);
    }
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
                        Worker Credentials
                    </h2>
                </div>

                <div className="space-y-4">
                    {cartItems.map((item, idx) => {
                        const fullName = item.employee_user?.full_name || "Worker";
                        const parts = fullName.trim().split(/\s+/);
                        const lenderName = item.lender_company?.name || "Lending Partner LLC";
                        const roleTitle = item.role_title || item.employee_roles?.[0]?.role_name || item.employee_profile?.trade || "Journeyman Tradesperson";
                        const yearsExp = item.employee_roles?.[0]?.years_of_experience || item.employee_profile?.years_of_experience || 8;
                        const photoUrl = item.employee_profile?.photo_url || item.employee_user?.avatar_url || null;
                        const initials = (
                            (parts[0]?.[0] || 'W') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
                        ).toUpperCase().slice(0, 2);
                        const isExpanded = expandedWorkerIdx === idx;

                        const allCerts: any[] = Array.isArray(item.certifications) ? item.certifications : [];

                        // Categorize into the 5 standard categories from MY PROFILE > CREDENTIALS
                        const licenses = allCerts.filter((c: any) => {
                            const t = (c.credential_type || "").toLowerCase();
                            return t === "license";
                        });

                        const tradeCerts = allCerts.filter((c: any) => {
                            const t = (c.credential_type || "").toLowerCase();
                            return t === "trade_cert";
                        });

                        const trainingCerts = allCerts.filter((c: any) => {
                            const t = (c.credential_type || "").toLowerCase();
                            return t === "training_cert" || (!c.credential_type && !c.years_experience && !c.appointing_employer);
                        });

                        const equipmentItems = allCerts.filter((c: any) => {
                            const t = (c.credential_type || "").toLowerCase();
                            return t === "equipment";
                        });

                        const designations = allCerts.filter((c: any) => {
                            const t = (c.credential_type || "").toLowerCase();
                            return t === "designation" || Boolean(c.appointing_employer);
                        });

                        const hasAnyCredentials = allCerts.length > 0;

                        return (
                            <div
                                key={item.id}
                                className="border border-gray-200 rounded-2xl overflow-hidden transition-all duration-200 bg-white"
                            >
                                {/* Accordion Header */}
                                <button
                                    type="button"
                                    onClick={() => setExpandedWorkerIdx(isExpanded ? null : idx)}
                                    className="w-full p-4 sm:p-5 flex items-center justify-between bg-gray-50/70 hover:bg-gray-100/70 transition-colors text-left cursor-pointer"
                                >
                                    <div className="flex items-center gap-4">
                                        {photoUrl ? (
                                            <img
                                                src={photoUrl}
                                                alt={fullName}
                                                className="w-16 h-16 rounded-2xl object-cover border border-gray-200 shadow-2xs shrink-0"
                                            />
                                        ) : (
                                            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-primary font-black text-2xl shadow-2xs shrink-0">
                                                {initials.charAt(0) || fullName.charAt(0).toUpperCase()}
                                            </div>
                                        )}
                                        <div className="space-y-1">
                                            <h3 className="text-base font-extrabold text-gray-900 tracking-wide uppercase">
                                                {fullName}
                                            </h3>
                                            <p className="text-xs text-gray-600 font-medium">
                                                {roleTitle} | {yearsExp} Yrs Exp
                                            </p>
                                            {lenderName && (
                                                <p className="text-xs text-gray-400 font-medium">
                                                    {lenderName}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center">
                                        {isExpanded ? (
                                            <ChevronUp size={18} className="text-gray-500" />
                                        ) : (
                                            <ChevronDown size={18} className="text-gray-500" />
                                        )}
                                    </div>
                                </button>

                                {/* Accordion Details */}
                                {isExpanded && (
                                    <div className="p-5 sm:p-6 space-y-5 bg-white border-t border-gray-100 text-xs">
                                        {!hasAnyCredentials && (
                                            <div className="p-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/50 text-center space-y-1">
                                                <p className="text-xs font-semibold text-gray-700">No credentials or certifications on file</p>
                                                <p className="text-[11px] text-gray-500">Worker identity and dispatch authorization verified by lending employer.</p>
                                            </div>
                                        )}

                                        {/* 1. State & Municipal Licenses */}
                                        {licenses.length > 0 && (
                                            <div className="space-y-3 pb-4 border-b border-gray-100 last:border-b-0 last:pb-0">
                                                <div className="flex items-center gap-1.5">
                                                    <Landmark size={14} className="text-gray-500" />
                                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 block">
                                                        STATE &amp; MUNICIPAL LICENSES
                                                    </span>
                                                </div>
                                                <div className="space-y-2">
                                                    {licenses.map((c: any, cIdx: number) => {
                                                        const name = c.name || c.custom_name || c.system_certifications?.name || "State & Municipal License";
                                                        const docUrl = c.document_url || "/sample-license.pdf";
                                                        const expText = c.does_not_expire
                                                            ? "Perpetual / Does not expire"
                                                            : (c.expiration_date ? formatDate(c.expiration_date) : "On File");

                                                        return (
                                                            <div
                                                                key={c.id || `${cIdx}-${name}`}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-gray-50/60 rounded-xl border border-gray-200"
                                                            >
                                                                <div>
                                                                    <p className="font-bold text-gray-900">{name}</p>
                                                                    <p className="text-gray-500 mt-0.5 text-[11px]">
                                                                        Expires: <strong>{expText}</strong>
                                                                        {c.cert_number ? ` | License #: ${c.cert_number}` : ""}
                                                                        {(c.issuing_state || c.issuing_org) ? ` | State: ${c.issuing_state || c.issuing_org}` : ""}
                                                                    </p>
                                                                </div>
                                                                {docUrl ? (
                                                                    <a
                                                                        href={docUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline shrink-0"
                                                                    >
                                                                        <FileText size={14} className="text-blue-800" />
                                                                        <span>View License</span>
                                                                    </a>
                                                                ) : (
                                                                    <span className="text-[11px] text-gray-400 italic shrink-0">
                                                                        Digital record on file
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* 2. Trade Certifications */}
                                        {tradeCerts.length > 0 && (
                                            <div className="space-y-3 pb-4 border-b border-gray-100 last:border-b-0 last:pb-0">
                                                <div className="flex items-center gap-1.5">
                                                    <ScrollText size={14} className="text-gray-500" />
                                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 block">
                                                        TRADE CERTIFICATIONS
                                                    </span>
                                                </div>
                                                <div className="space-y-2">
                                                    {tradeCerts.map((c: any, cIdx: number) => {
                                                        const name = c.name || c.custom_name || c.system_certifications?.name || "Trade Certification";
                                                        const docUrl = c.document_url || "/sample-cert.pdf";
                                                        const expText = c.does_not_expire
                                                            ? "Lifetime / Does not expire"
                                                            : (c.expiration_date ? formatDate(c.expiration_date) : "On File");

                                                        return (
                                                            <div
                                                                key={c.id || `${cIdx}-${name}`}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-gray-50/60 rounded-xl border border-gray-200"
                                                            >
                                                                <div>
                                                                    <p className="font-bold text-gray-900">{name}</p>
                                                                    <p className="text-gray-500 mt-0.5 text-[11px]">
                                                                        {c.issuing_org ? `Issuing Body: ${c.issuing_org} | ` : ""}
                                                                        {c.cert_number ? `Cert #: ${c.cert_number} | ` : ""}
                                                                        Expires: <strong>{expText}</strong>
                                                                    </p>
                                                                </div>
                                                                {docUrl ? (
                                                                    <a
                                                                        href={docUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline shrink-0"
                                                                    >
                                                                        <FileText size={14} className="text-blue-800" />
                                                                        <span>View Certificate</span>
                                                                    </a>
                                                                ) : (
                                                                    <span className="text-[11px] text-gray-400 italic shrink-0">
                                                                        Digital record on file
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* 3. Training Certificates */}
                                        {trainingCerts.length > 0 && (
                                            <div className="space-y-3 pb-4 border-b border-gray-100 last:border-b-0 last:pb-0">
                                                <div className="flex items-center gap-1.5">
                                                    <GraduationCap size={14} className="text-gray-500" />
                                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 block">
                                                        TRAINING CERTIFICATES
                                                    </span>
                                                </div>
                                                <div className="space-y-2">
                                                    {trainingCerts.map((c: any, cIdx: number) => {
                                                        const name = c.name || c.custom_name || c.system_certifications?.name || "Training Certificate";
                                                        const docUrl = c.document_url || (name.toLowerCase().includes("osha") ? "/sample-osha.pdf" : "/sample-cert.pdf");

                                                        return (
                                                            <div
                                                                key={c.id || `${cIdx}-${name}`}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-gray-50/60 rounded-xl border border-gray-200"
                                                            >
                                                                <div>
                                                                    <p className="font-bold text-gray-900">{name}</p>
                                                                    <p className="text-gray-500 mt-0.5 text-[11px]">
                                                                        {c.issuing_org ? `Issuing Body: ${c.issuing_org}` : ""}
                                                                        {c.cert_number ? ` | Card #: ${c.cert_number}` : ""}
                                                                        {c.expiration_date ? ` | Expires: ${formatDate(c.expiration_date)}` : (c.issue_date ? ` | Issued: ${formatDate(c.issue_date)}` : "")}
                                                                    </p>
                                                                </div>
                                                                {docUrl ? (
                                                                    <a
                                                                        href={docUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline shrink-0"
                                                                    >
                                                                        <FileText size={14} className="text-blue-800" />
                                                                        <span>View Certificate</span>
                                                                    </a>
                                                                ) : (
                                                                    <span className="text-[11px] text-gray-400 italic shrink-0">
                                                                        Digital record on file
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* 4. Equipment Experience */}
                                        {equipmentItems.length > 0 && (
                                            <div className="space-y-3 pb-4 border-b border-gray-100 last:border-b-0 last:pb-0">
                                                <div className="flex items-center gap-1.5">
                                                    <Tractor size={14} className="text-gray-500" />
                                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 block">
                                                        EQUIPMENT EXPERIENCE
                                                    </span>
                                                </div>
                                                <div className="space-y-2">
                                                    {equipmentItems.map((c: any, cIdx: number) => {
                                                        const name = c.name || c.custom_name || c.system_certifications?.name || "Equipment Experience";
                                                        const docUrl = c.document_url || "/sample-lift.pdf";

                                                        return (
                                                            <div
                                                                key={c.id || `${cIdx}-${name}`}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-gray-50/60 rounded-xl border border-gray-200"
                                                            >
                                                                <div>
                                                                    <p className="font-bold text-gray-900">{name}</p>
                                                                    <p className="text-gray-500 mt-0.5 text-[11px]">
                                                                        Operating Experience: <strong>{c.years_experience ? `${c.years_experience} Yrs` : "Experienced"}</strong>
                                                                        {c.last_operated ? ` | Last Operated: ${c.last_operated}` : ""}
                                                                    </p>
                                                                </div>
                                                                {docUrl ? (
                                                                    <a
                                                                        href={docUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline shrink-0"
                                                                    >
                                                                        <FileText size={14} className="text-blue-800" />
                                                                        <span>View Certificate</span>
                                                                    </a>
                                                                ) : (
                                                                    <span className="text-[11px] text-gray-400 italic shrink-0">
                                                                        Digital record on file
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* 5. Employer Designations (ONLY rendered when worker has designations) */}
                                        {designations.length > 0 && (
                                            <div className="space-y-3 pb-4 border-b border-gray-100 last:border-b-0 last:pb-0">
                                                <div className="flex items-center gap-1.5">
                                                    <ShieldAlert size={14} className="text-gray-500" />
                                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 block">
                                                        EMPLOYER DESIGNATIONS
                                                    </span>
                                                </div>
                                                <div className="space-y-2">
                                                    {designations.map((c: any, cIdx: number) => {
                                                        const name = c.name || c.custom_name || c.system_certifications?.name || "Employer Designation";
                                                        const docUrl = c.document_url || "/sample-designation.pdf";

                                                        return (
                                                            <div
                                                                key={c.id || `${cIdx}-${name}`}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-gray-50/60 rounded-xl border border-gray-200"
                                                            >
                                                                <div>
                                                                    <p className="font-bold text-gray-900">{name}</p>
                                                                    <p className="text-gray-500 mt-0.5 text-[11px]">
                                                                        {c.appointing_employer ? `Appointed By: ${c.appointing_employer}` : "Employer Appointed Authority"}
                                                                        {c.issue_date ? ` | Designated: ${formatDate(c.issue_date)}` : ""}
                                                                    </p>
                                                                </div>
                                                                {docUrl ? (
                                                                    <a
                                                                        href={docUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline shrink-0"
                                                                    >
                                                                        <FileText size={14} className="text-blue-800" />
                                                                        <span>View Certificate</span>
                                                                    </a>
                                                                ) : (
                                                                    <span className="text-[11px] text-gray-400 italic shrink-0">
                                                                        Digital record on file
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                                {/* Notice ONLY appears when the worker has an Employer Designation */}
                                                <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl space-y-1">
                                                    <p className="text-amber-900 font-bold flex items-center gap-1.5 text-[11px]">
                                                        <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                                                        Notice: Competent Person designations are employer-specific (OSHA 1926.32). Borrowing contractors must re-designate independently.
                                                    </p>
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
                            <span>Next: Assign Supervisor</span>
                            <ArrowRight size={14} />
                        </Button>
                    </div>
                </div>
            </div>
        </Card>
    );
}
