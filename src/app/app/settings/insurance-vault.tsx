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
import { Shield, Upload, CheckCircle, AlertTriangle, Clock, ExternalLink, Loader2 } from "lucide-react";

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

function getPolicyStatus(expirationDate: string): { label: string; color: string; isExpired: boolean } {
    const today = new Date();
    const expiry = new Date(expirationDate);
    const daysLeft = Math.floor((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (daysLeft < 0) return { label: "Expired", color: "bg-red-100 text-red-700 border-red-200", isExpired: true };
    if (daysLeft <= 7) return { label: `Expires in ${daysLeft}d`, color: "bg-red-100 text-red-700 border-red-200", isExpired: false };
    if (daysLeft <= 14) return { label: `Expires in ${daysLeft}d`, color: "bg-yellow-100 text-yellow-700 border-yellow-200", isExpired: false };
    return { label: "Active", color: "bg-green-100 text-green-700 border-green-200", isExpired: false };
}

export function InsuranceVault({ companyId }: { companyId?: string }) {
    const { toast } = useToast();
    const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Upload Modal State
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [selectedType, setSelectedType] = useState("General_Liability");
    const [expirationDate, setExpirationDate] = useState("");
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selfCertified, setSelfCertified] = useState(false);
    const [isWcExempt, setIsWcExempt] = useState(false);

    useEffect(() => {
        loadPolicies();
    }, [companyId]);

    const loadPolicies = async () => {
        if (!companyId) { setLoading(false); return; }
        const supabase = createClient();
        const { data } = await supabase
            .from('insurance_policies')
            .select('*')
            .eq('company_id', companyId)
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

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!companyId) return;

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
                toast({ title: "Invalid Expiration Date", description: "Insurance expiration date must be in the future. Expired insurance cannot be uploaded.", variant: "destructive" });
                return;
            }

            if (!selectedFile) {
                toast({ title: "File Required", description: "Please select your insurance policy PDF.", variant: "destructive" });
                return;
            }

            if (selectedFile.type !== "application/pdf") {
                toast({ title: "Invalid File Type", description: "Only PDF files are allowed.", variant: "destructive" });
                return;
            }

            if (selectedFile.size > 10 * 1024 * 1024) {
                toast({ title: "File Too Large", description: "Max file size is 10MB.", variant: "destructive" });
                return;
            }
        }

        const logToSystem = async (level: 'info' | 'warning' | 'error' | 'critical', message: string, metadata?: any) => {
            try {
                const supabase = createClient();
                await supabase.from('system_logs').insert({
                    level,
                    service: 'InsuranceVault',
                    message,
                    metadata: {
                        company_id: companyId,
                        user_id: (await supabase.auth.getUser()).data.user?.id,
                        ...metadata
                    }
                });
            } catch (loggingErr) {
                console.error('Failed to write to system_logs:', loggingErr);
            }
        };

        setSaving(true);
        try {
            const supabase = createClient();
            let publicUrl = null;
            let finalExpirationDate = expirationDate;

            if (!(selectedType === "Workers_Compensation" && isWcExempt)) {
                const fileExt = "pdf";
                const fileName = `${companyId}/${selectedType}_${Date.now()}.${fileExt}`;
                const { data: uploadData, error: uploadError } = await supabase.storage
                    .from('insurance-docs')
                    .upload(fileName, selectedFile!);

                if (uploadError) {
                    await logToSystem('error', `Storage upload failed: ${uploadError.message}`, { fileName, selectedType });
                    throw uploadError;
                }

                const { data: publicUrlData } = supabase.storage
                    .from('insurance-docs')
                    .getPublicUrl(fileName);
                publicUrl = publicUrlData.publicUrl;
            } else {
                finalExpirationDate = "2099-12-31";
            }

            // Deactivate any existing active policy of the same type
            await supabase
                .from('insurance_policies')
                .update({ is_active: false })
                .eq('company_id', companyId!)
                .eq('insurance_type', selectedType)
                .eq('is_active', true);

            // Insert new policy
            const { error } = await supabase.from('insurance_policies').insert({
                company_id: companyId,
                insurance_type: selectedType,
                expiration_date: finalExpirationDate,
                document_url: publicUrl,
                is_active: true,
                is_self_certified_by_lender: (selectedType === "Workers_Compensation" && isWcExempt) ? selfCertified : false,
            });

            if (error) {
                await logToSystem('error', `Database insert failed: ${error.message}`, { selectedType, expirationDate: finalExpirationDate });
                throw error;
            }

            await logToSystem('info', `Insurance policy uploaded successfully: ${selectedType}`, { expirationDate: finalExpirationDate });

            toast({ title: "Policy Uploaded ✓", description: `${POLICY_TYPES.find(t => t.value === selectedType)?.label} policy has been uploaded and certified.` });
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
                            {/* General Liability Column */}
                            <div className="space-y-3">
                                <h3 className="text-sm font-bold text-gray-900">General Liability</h3>
                                <div className="rounded-2xl border border-blue-100 bg-[#f8faff] p-8 text-center flex flex-col items-center justify-center min-h-[250px]">
                                    <Shield className="h-12 w-12 text-blue-400 stroke-[1.5] mb-3" />
                                    <h4 className="text-sm font-bold text-blue-900 mb-1.5">
                                        {glPolicy && glStatus && !glStatus.isExpired ? "Active & Verified" : "Compliance Required"}
                                    </h4>
                                    <p className="text-xs text-gray-600 max-w-[280px] leading-relaxed mb-6">
                                        {glPolicy && glStatus && !glStatus.isExpired
                                            ? `Expires on ${new Date(glPolicy.expiration_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                                            : "All companies must have active General Liability Insurance on file."}
                                    </p>
                                    <div className="flex flex-wrap gap-2 justify-center">
                                        <Button
                                            variant="outline"
                                            onClick={() => openUploadModal("General_Liability")}
                                            className="bg-white hover:bg-gray-50 text-gray-900 border-gray-300 text-xs font-semibold px-4 py-2 h-auto shadow-sm rounded-lg cursor-pointer"
                                        >
                                            {glPolicy ? "Renew General Liability" : "Upload General Liability"}
                                        </Button>
                                        {glPolicy?.document_url && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => window.open(glPolicy.document_url!, "_blank")}
                                                className="text-xs text-primary hover:bg-blue-100/50 h-auto py-2 cursor-pointer"
                                            >
                                                <ExternalLink size={13} className="mr-1" /> View PDF
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Workers' Compensation Column */}
                            <div className="space-y-3">
                                <h3 className="text-sm font-bold text-gray-900">Workers&apos; Compensation</h3>
                                <div className="rounded-2xl border border-blue-100 bg-[#f8faff] p-8 text-center flex flex-col items-center justify-center min-h-[250px]">
                                    <Shield className="h-12 w-12 text-blue-400 stroke-[1.5] mb-3" />
                                    <h4 className="text-sm font-bold text-blue-900 mb-1.5">
                                        {wcPolicy && (wcPolicy.is_self_certified_by_lender || (wcStatus && !wcStatus.isExpired))
                                            ? (wcPolicy.is_self_certified_by_lender ? "Exemption Certified" : "Active & Verified")
                                            : "Compliance Required"}
                                    </h4>
                                    <p className="text-xs text-gray-600 max-w-[280px] leading-relaxed mb-6">
                                        {wcPolicy && (wcPolicy.is_self_certified_by_lender || (wcStatus && !wcStatus.isExpired))
                                            ? (wcPolicy.is_self_certified_by_lender
                                                ? "Exemption self-certified under state regulations."
                                                : `Expires on ${new Date(wcPolicy.expiration_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`)
                                            : "All companies must have active Workers Comp Insurance on file."}
                                    </p>
                                    <div className="flex flex-wrap gap-2 justify-center">
                                        <Button
                                            variant="outline"
                                            onClick={() => openUploadModal("Workers_Compensation")}
                                            className="bg-white hover:bg-gray-50 text-gray-900 border-gray-300 text-xs font-semibold px-4 py-2 h-auto shadow-sm rounded-lg cursor-pointer"
                                        >
                                            {wcPolicy ? "Renew Workers Comp" : "Upload Workers Comp"}
                                        </Button>
                                        {wcPolicy?.document_url && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => window.open(wcPolicy.document_url!, "_blank")}
                                                className="text-xs text-primary hover:bg-blue-100/50 h-auto py-2 cursor-pointer"
                                            >
                                                <ExternalLink size={13} className="mr-1" /> View PDF
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Upload / Renew Policy Dialog */}
            <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
                <DialogContent className="sm:max-w-lg bg-white">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900">
                            Upload {POLICY_TYPES.find(t => t.value === selectedType)?.label} Policy
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Add a new insurance certificate or renew your policy. Any existing active policy will be updated.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleUpload} className="space-y-4 pt-2">
                        {selectedType === "Workers_Compensation" && (
                            <div className="bg-primary/5 p-3.5 rounded-lg border border-primary/20 flex items-start gap-3">
                                <Checkbox
                                    id="wc-exempt"
                                    checked={isWcExempt}
                                    onCheckedChange={v => setIsWcExempt(v === true)}
                                    className="mt-0.5"
                                />
                                <div className="space-y-0.5">
                                    <Label htmlFor="wc-exempt" className="text-xs font-semibold text-primary cursor-pointer">
                                        Exempt from Workers&apos; Compensation requirements in my state
                                    </Label>
                                    <p className="text-[11px] text-primary/80 leading-relaxed">
                                        Self-attest that your company meets legal criteria to operate without Workers&apos; Comp in your jurisdiction.
                                    </p>
                                </div>
                            </div>
                        )}

                        {!isWcExempt && (
                            <>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-gray-700">Expiration Date</Label>
                                    <Input
                                        type="date"
                                        value={expirationDate}
                                        onChange={e => setExpirationDate(e.target.value)}
                                        min={new Date(Date.now() + 86400000).toISOString().split("T")[0]}
                                        className="h-9 text-sm bg-white"
                                        required
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-gray-700">Insurance Certificate (PDF)</Label>
                                    <div className="flex items-center gap-3">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="border-dashed border-gray-300 hover:border-primary hover:bg-blue-50/50 cursor-pointer h-9 text-xs"
                                            onClick={() => document.getElementById('policy-file-input')?.click()}
                                        >
                                            <Upload className="h-3.5 w-3.5 mr-1.5 text-text-tertiary" />
                                            {selectedFile ? "Change PDF" : "Choose PDF"}
                                        </Button>
                                        <input
                                            id="policy-file-input"
                                            type="file"
                                            accept=".pdf"
                                            className="hidden"
                                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                        />
                                        {selectedFile && (
                                            <div className="flex items-center gap-1.5 bg-primary/10 px-2.5 py-1 rounded text-xs font-medium text-primary truncate max-w-[220px]">
                                                <CheckCircle className="h-3.5 w-3.5 shrink-0" />
                                                <span className="truncate">{selectedFile.name}</span>
                                            </div>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-text-tertiary">Max size 10MB. PDF format only.</p>
                                </div>
                            </>
                        )}

                        {/* Self-Certification */}
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 space-y-2">
                            <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5" />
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
                                        : "I certify under penalty of fraud that the expiration date and insurance certificate provided are accurate and current."}
                                </Label>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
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
                                disabled={saving || !selfCertified || (!isWcExempt && (!expirationDate || !selectedFile)) || !companyId}
                                className="cursor-pointer text-xs"
                            >
                                {saving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Upload size={13} className="mr-1.5" />}
                                {saving ? "Uploading..." : (isWcExempt ? "Certify Exemption" : "Submit Policy")}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
