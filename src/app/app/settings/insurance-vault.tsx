"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Shield, Upload, CheckCircle2, AlertTriangle, Clock, ExternalLink, Loader2, FileText, X } from "lucide-react";

interface InsurancePolicy {
    id: string;
    insurance_type: string;
    expiration_date: string;
    document_url: string | null;
    is_active: boolean | null;
    uploaded_at: string | null;
    is_self_certified_by_lender?: boolean | null;
}

const POLICY_TYPES = [
    { value: "General_Liability", label: "General Liability", shortLabel: "General Liability" },
    { value: "Workers_Compensation", label: "Workers' Compensation", shortLabel: "Workers Comp" },
];

function getPolicyStatus(expirationDate: string): { label: string; badgeColor: string; isExpired: boolean } {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(expirationDate);
    const daysLeft = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (daysLeft <= 0) return { label: "Expired", badgeColor: "bg-red-50 text-red-700 border-red-200", isExpired: true };
    if (daysLeft <= 7) return { label: `Expires in ${daysLeft}d`, badgeColor: "bg-red-50 text-red-700 border-red-200", isExpired: false };
    if (daysLeft <= 30) return { label: `Expires in ${daysLeft}d`, badgeColor: "bg-amber-50 text-amber-700 border-amber-200", isExpired: false };
    return { label: "Active & Verified", badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200", isExpired: false };
}

export function InsuranceVault({ companyId }: { companyId?: string }) {
    const { toast } = useToast();
    const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Upload Modal State
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [selectedType, setSelectedType] = useState<"General_Liability" | "Workers_Compensation">("General_Liability");
    const [expirationDate, setExpirationDate] = useState("");
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selfCertified, setSelfCertified] = useState(false);
    const [isWcExempt, setIsWcExempt] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const [resolvedCompanyId, setResolvedCompanyId] = useState<string | undefined>(companyId);

    useEffect(() => {
        if (companyId) {
            setResolvedCompanyId(companyId);
        }
        loadPolicies();
    }, [companyId]);

    const loadPolicies = async () => {
        let activeCompanyId = companyId || resolvedCompanyId;
        const supabase = createClient();

        if (!activeCompanyId) {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data: member } = await supabase
                    .from('company_members')
                    .select('company_id')
                    .eq('user_id', user.id)
                    .eq('status', 'Active')
                    .order('is_primary_company', { ascending: false })
                    .limit(1)
                    .maybeSingle();
                if (member?.company_id) {
                    activeCompanyId = member.company_id;
                    setResolvedCompanyId(activeCompanyId);
                }
            }
        }

        if (!activeCompanyId) { setLoading(false); return; }

        const { data } = await supabase
            .from('insurance_policies')
            .select('*')
            .eq('company_id', activeCompanyId)
            .eq('is_active', true)
            .order('uploaded_at', { ascending: false });
        setPolicies(data || []);
        setLoading(false);
    };

    const openUploadModal = (type: "General_Liability" | "Workers_Compensation") => {
        setSelectedType(type);
        setExpirationDate("");
        setSelectedFile(null);
        setSelfCertified(false);
        setIsWcExempt(false);
        setIsUploadModalOpen(true);
    };

    const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        if (file.type !== "application/pdf") {
            toast({ title: "Invalid File", description: "Only PDF documents are accepted.", variant: "destructive" });
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            toast({ title: "File Too Large", description: "Max file size is 10MB.", variant: "destructive" });
            return;
        }
        setSelectedFile(file);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.type !== "application/pdf") {
            toast({ title: "Invalid File", description: "Only PDF documents are accepted.", variant: "destructive" });
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            toast({ title: "File Too Large", description: "Max file size is 10MB.", variant: "destructive" });
            return;
        }
        setSelectedFile(file);
    };

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        const targetCompanyId = companyId || resolvedCompanyId;
        if (!targetCompanyId) return;

        if (selectedType === "Workers_Compensation" && isWcExempt) {
            if (!selfCertified) {
                toast({ title: "Self-Certification Required", description: "You must certify your exemption status.", variant: "destructive" });
                return;
            }
        } else {
            if (!selfCertified) {
                toast({ title: "Self-Certification Required", description: "You must certify the accuracy of the expiration date.", variant: "destructive" });
                return;
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const expiry = new Date(expirationDate);
            if (expiry <= today) {
                toast({ title: "Invalid Expiration Date", description: "Insurance expiration date must be in the future.", variant: "destructive" });
                return;
            }

            if (!selectedFile) {
                toast({ title: "File Required", description: "Please drop or select your insurance policy PDF.", variant: "destructive" });
                return;
            }
        }

        setSaving(true);
        try {
            const formData = new FormData();
            formData.append("insurance_type", selectedType);
            formData.append("expiration_date", expirationDate);
            formData.append("is_self_certified", selfCertified ? "true" : "false");
            formData.append("is_wc_exempt", isWcExempt ? "true" : "false");
            if (selectedFile) {
                formData.append("file", selectedFile);
            }

            const res = await fetch("/api/upload/insurance", {
                method: "POST",
                body: formData,
            });

            const result = await res.json();
            if (!res.ok || result.error) {
                throw new Error(result.error || "Upload failed");
            }

            toast({ title: "Policy Uploaded ✓", description: `${POLICY_TYPES.find(t => t.value === selectedType)?.label} policy has been saved.`, variant: "success" });
            setIsUploadModalOpen(false);
            await loadPolicies();
        } catch (err: any) {
            console.error('Upload error:', err);
            toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const glPolicy = policies.find(p => p.insurance_type === "General_Liability");
    const wcPolicy = policies.find(p => p.insurance_type === "Workers_Compensation");

    const glStatus = glPolicy ? getPolicyStatus(glPolicy.expiration_date) : null;
    const wcStatus = wcPolicy ? getPolicyStatus(wcPolicy.expiration_date) : null;

    return (
        <div className="space-y-6">
            {/* Active Insurance Policies Card */}
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                    <CardTitle className="text-base font-bold text-gray-900">Active Insurance Policies</CardTitle>
                    <p className="text-sm text-text-secondary">Your company&apos;s current insurance coverage status.</p>
                </CardHeader>
                <CardContent className="p-6">
                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-6 w-6 animate-spin text-text-tertiary mr-2" />
                            <span className="text-sm text-text-secondary">Loading insurance coverage...</span>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* ─── Column 1: General Liability ─── */}
                            <div className="space-y-3">
                                <h3 className="text-sm font-bold text-gray-900">General Liability</h3>
                                
                                {glPolicy ? (
                                    /* Active GL Policy Details Card */
                                    <div className="rounded-2xl border border-blue-100 bg-[#f8faff] p-5 flex flex-col justify-between space-y-4 shadow-sm">
                                        <div>
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-8 w-8 rounded-full bg-blue-100/80 flex items-center justify-center text-primary">
                                                        <Shield className="h-4 w-4" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-900">General Liability</p>
                                                        <p className="text-[11px] text-gray-500">Commercial General Liability</p>
                                                    </div>
                                                </div>
                                                <Badge className="bg-white text-blue-800 border border-blue-200 text-xs px-2 py-0.5 font-semibold shadow-2xs">
                                                    {glStatus?.label}
                                                </Badge>
                                            </div>

                                            <div className="space-y-1.5 bg-white p-3 rounded-xl border border-blue-100/60 text-xs">
                                                <div className="flex justify-between">
                                                    <span className="text-gray-500">Expiration Date:</span>
                                                    <span className="font-semibold text-gray-900">
                                                        {new Date(glPolicy.expiration_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-gray-500">Coverage Status:</span>
                                                    {glStatus?.isExpired ? (
                                                        <span className="font-semibold text-red-600 flex items-center">
                                                            <AlertTriangle size={13} className="mr-1" /> Expired
                                                        </span>
                                                    ) : (
                                                        <span className="font-semibold text-emerald-700 flex items-center">
                                                            <CheckCircle2 size={13} className="mr-1" /> Active
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-100">
                                            {glPolicy.document_url ? (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => window.open(glPolicy.document_url!, "_blank")}
                                                    className="text-xs text-primary hover:bg-blue-100/50 h-8 px-2 cursor-pointer font-medium"
                                                >
                                                    <ExternalLink size={13} className="mr-1" /> View PDF
                                                </Button>
                                            ) : <div />}

                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openUploadModal("General_Liability")}
                                                className="bg-white hover:bg-gray-50 text-gray-800 border-gray-200 text-xs font-semibold h-8 px-3 rounded-lg shadow-sm cursor-pointer"
                                            >
                                                Update / Renew
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    /* Empty GL Compliance Required Card */
                                    <div className="rounded-2xl border border-blue-100 bg-[#f8faff] p-6 text-center flex flex-col items-center justify-center space-y-3">
                                        <Shield className="h-10 w-10 text-blue-400 stroke-[1.5]" />
                                        <div>
                                            <h4 className="text-sm font-bold text-blue-900">Compliance Required</h4>
                                            <p className="text-xs text-gray-600 max-w-[260px] leading-relaxed mt-1">
                                                All companies must have active General Liability Insurance on file.
                                            </p>
                                        </div>
                                        <Button
                                            variant="outline"
                                            onClick={() => openUploadModal("General_Liability")}
                                            className="bg-white hover:bg-gray-50 text-gray-900 border-gray-300 text-xs font-semibold px-4 py-2 h-auto shadow-sm rounded-lg cursor-pointer"
                                        >
                                            Upload General Liability
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {/* ─── Column 2: Workers' Compensation ─── */}
                            <div className="space-y-3">
                                <h3 className="text-sm font-bold text-gray-900">Workers&apos; Compensation</h3>
                                
                                {wcPolicy ? (
                                    /* Active WC Policy Details Card */
                                    <div className="rounded-2xl border border-blue-100 bg-[#f8faff] p-5 flex flex-col justify-between space-y-4 shadow-sm">
                                        <div>
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-8 w-8 rounded-full bg-blue-100/80 flex items-center justify-center text-primary">
                                                        <Shield className="h-4 w-4" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-900">Workers&apos; Compensation</p>
                                                        <p className="text-[11px] text-gray-500">
                                                            {wcPolicy.is_self_certified_by_lender ? "State Exemption" : "Statutory WC Coverage"}
                                                        </p>
                                                    </div>
                                                </div>
                                                <Badge className="bg-white text-blue-800 border border-blue-200 text-xs px-2 py-0.5 font-semibold shadow-2xs">
                                                    {wcPolicy.is_self_certified_by_lender ? "Exempt Certified" : wcStatus?.label}
                                                </Badge>
                                            </div>

                                            <div className="space-y-1.5 bg-white p-3 rounded-xl border border-blue-100/60 text-xs">
                                                <div className="flex justify-between">
                                                    <span className="text-gray-500">
                                                        {wcPolicy.is_self_certified_by_lender ? "Exemption Type:" : "Expiration Date:"}
                                                    </span>
                                                    <span className="font-semibold text-gray-900">
                                                        {wcPolicy.is_self_certified_by_lender 
                                                            ? "Self-Attested Exemption" 
                                                            : new Date(wcPolicy.expiration_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-gray-500">Compliance Status:</span>
                                                    {wcPolicy.is_self_certified_by_lender ? (
                                                        <span className="font-semibold text-emerald-700 flex items-center">
                                                            <CheckCircle2 size={13} className="mr-1" /> Exempt Certified
                                                        </span>
                                                    ) : wcStatus?.isExpired ? (
                                                        <span className="font-semibold text-red-600 flex items-center">
                                                            <AlertTriangle size={13} className="mr-1" /> Expired
                                                        </span>
                                                    ) : (
                                                        <span className="font-semibold text-emerald-700 flex items-center">
                                                            <CheckCircle2 size={13} className="mr-1" /> Active
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-100">
                                            {wcPolicy.document_url ? (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => window.open(wcPolicy.document_url!, "_blank")}
                                                    className="text-xs text-primary hover:bg-blue-100/50 h-8 px-2 cursor-pointer font-medium"
                                                >
                                                    <ExternalLink size={13} className="mr-1" /> View PDF
                                                </Button>
                                            ) : <div />}

                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openUploadModal("Workers_Compensation")}
                                                className="bg-white hover:bg-gray-50 text-gray-800 border-gray-200 text-xs font-semibold h-8 px-3 rounded-lg shadow-sm cursor-pointer"
                                            >
                                                Update / Renew
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    /* Empty WC Compliance Required Card */
                                    <div className="rounded-2xl border border-blue-100 bg-[#f8faff] p-6 text-center flex flex-col items-center justify-center space-y-3">
                                        <Shield className="h-10 w-10 text-blue-400 stroke-[1.5]" />
                                        <div>
                                            <h4 className="text-sm font-bold text-blue-900">Compliance Required</h4>
                                            <p className="text-xs text-gray-600 max-w-[260px] leading-relaxed mt-1">
                                                All companies must have active Workers Comp Insurance on file.
                                            </p>
                                        </div>
                                        <Button
                                            variant="outline"
                                            onClick={() => openUploadModal("Workers_Compensation")}
                                            className="bg-white hover:bg-gray-50 text-gray-900 border-gray-300 text-xs font-semibold px-4 py-2 h-auto shadow-sm rounded-lg cursor-pointer"
                                        >
                                            Upload Workers Comp
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ─── Upload / Renew Policy Modal Dialog ─── */}
            <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
                <DialogContent className="sm:max-w-lg bg-white p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900">
                            Upload {POLICY_TYPES.find(t => t.value === selectedType)?.label} Policy
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Drop your insurance certificate PDF and set the policy expiration date.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleUpload} className="space-y-4 pt-3">
                        {/* Workers Comp Exemption Checkbox (Only for Workers Comp) */}
                        {selectedType === "Workers_Compensation" && (
                            <div className="bg-primary/5 p-3.5 rounded-xl border border-primary/20 flex items-start gap-3">
                                <Checkbox
                                    id="wc-exempt"
                                    checked={isWcExempt}
                                    onCheckedChange={v => {
                                        setIsWcExempt(v === true);
                                        if (v === true) setSelectedFile(null);
                                    }}
                                    className="mt-0.5"
                                />
                                <div className="space-y-0.5">
                                    <Label htmlFor="wc-exempt" className="text-xs font-semibold text-primary cursor-pointer">
                                        Exempt from Workers&apos; Compensation in my state
                                    </Label>
                                    <p className="text-[11px] text-primary/80 leading-relaxed">
                                        Check this if your company meets legal criteria to operate without Workers&apos; Comp in your jurisdiction.
                                    </p>
                                </div>
                            </div>
                        )}

                        {!isWcExempt && (
                            <>
                                {/* Drag & Drop PDF Dropzone */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-gray-700">Insurance Certificate (PDF)</Label>
                                    
                                    <div
                                        onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                        onDragLeave={() => setIsDragging(false)}
                                        onDrop={handleFileDrop}
                                        onClick={() => document.getElementById('insurance-pdf-input')?.click()}
                                        className={`
                                            border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer flex flex-col items-center justify-center
                                            ${isDragging 
                                                ? "border-primary bg-primary/10" 
                                                : selectedFile 
                                                ? "border-emerald-300 bg-emerald-50/40" 
                                                : "border-gray-300 bg-gray-50/50 hover:bg-blue-50/40 hover:border-primary/50"}
                                        `}
                                    >
                                        <input
                                            id="insurance-pdf-input"
                                            type="file"
                                            accept=".pdf"
                                            className="hidden"
                                            onChange={handleFileSelect}
                                        />

                                        {selectedFile ? (
                                            <div className="flex flex-col items-center">
                                                <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2">
                                                    <FileText size={20} />
                                                </div>
                                                <p className="text-xs font-bold text-gray-900 truncate max-w-[240px]">{selectedFile.name}</p>
                                                <p className="text-[10px] text-gray-500 mt-0.5">{(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Click to replace</p>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center">
                                                <div className="h-10 w-10 rounded-full bg-blue-100 text-primary flex items-center justify-center mb-2">
                                                    <Upload size={18} />
                                                </div>
                                                <p className="text-xs font-semibold text-gray-800">
                                                    <span className="text-primary hover:underline">Click to browse</span> or drag and drop PDF here
                                                </p>
                                                <p className="text-[10px] text-gray-500 mt-1">PDF format only (Max 10MB)</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Expiration Date Input */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-gray-700">
                                        Expiration Date <span className="text-red-500 font-bold">*</span>
                                    </Label>
                                    <Input
                                        type="date"
                                        value={expirationDate}
                                        onChange={e => setExpirationDate(e.target.value)}
                                        min={new Date(Date.now() + 86400000).toISOString().split("T")[0]}
                                        className="h-9 text-sm bg-white"
                                        required
                                    />
                                    <p className="text-[10px] text-gray-500">The exact expiration date printed on your certificate.</p>
                                </div>
                            </>
                        )}

                        {/* Self-Certification */}
                        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 space-y-2">
                            <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                Legal Self-Certification Required
                            </p>
                            <div className="flex items-start gap-2.5">
                                <Checkbox
                                    id="self-cert"
                                    checked={selfCertified}
                                    onCheckedChange={v => setSelfCertified(v === true)}
                                    className="mt-0.5"
                                />
                                <Label htmlFor="self-cert" className="text-[11px] text-amber-900 leading-relaxed cursor-pointer">
                                    {isWcExempt 
                                        ? "I certify under penalty of fraud that my company meets legal criteria for Workers' Compensation exemption."
                                        : "I certify under penalty of fraud that the expiration date and policy PDF provided are accurate and current."}
                                </Label>
                            </div>
                        </div>

                        {/* Modal Action Buttons */}
                        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setIsUploadModalOpen(false)}
                                className="cursor-pointer text-xs"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={saving || !selfCertified || (!isWcExempt && (!expirationDate || !selectedFile)) || !(companyId || resolvedCompanyId)}
                                className="cursor-pointer text-xs"
                            >
                                {saving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Upload size={13} className="mr-1.5" />}
                                {saving ? "Saving Policy..." : (isWcExempt ? "Certify Exemption" : "Submit Policy")}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
