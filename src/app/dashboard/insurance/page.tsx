"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { CalendarIcon, Upload, CheckCircle, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";

interface Policy {
    id: string;
    insurance_type: 'General_Liability' | 'Workers_Compensation';
    expiration_date: string;
    document_url: string;
    is_active: boolean;
    is_self_certified_by_lender: boolean;
    signed_url?: string;
}

export default function InsurancePage() {
    const router = useRouter();
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [policies, setPolicies] = useState<Policy[]>([]);
    const [uploading, setUploading] = useState(false);
    const [uploadSuccess, setUploadSuccess] = useState(false);

    // Form State
    const [type, setType] = useState<'General_Liability' | 'Workers_Compensation'>('General_Liability');
    const [expirationDate, setExpirationDate] = useState<Date>();
    const [file, setFile] = useState<File | null>(null);
    const [selfCertified, setSelfCertified] = useState(false);
    const [isWcExempt, setIsWcExempt] = useState(false);
    const [showErrors, setShowErrors] = useState(false);

    useEffect(() => {
        loadPolicies();
    }, []);

    const loadPolicies = async () => {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Get company_id (assuming context is resolved or we store it in session/localstorage)
        // For MVP, fetch generic 'company_members' to get ID.
        const { data: member } = await supabase.from('company_members').select('company_id').eq('user_id', user.id).eq('status', 'Active').maybeSingle();

        if (member) {
            const { data } = await supabase
                .from('insurance_policies')
                .select('*')
                .eq('company_id', member.company_id)
                .eq('is_active', true);
            if (data) {
                // Generate signed urls for the documents
                const policiesWithUrls = await Promise.all(data.map(async (p: any) => {
                    if (p.document_url) {
                        const { data: urlData } = await supabase.storage.from('insurance-docs').createSignedUrl(p.document_url, 3600);
                        return { ...p, signed_url: urlData?.signedUrl };
                    }
                    return p;
                }));
                setPolicies(policiesWithUrls as Policy[]);
            }
        }
        setLoading(false);
    };

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();

        if (type === "Workers_Compensation" && isWcExempt) {
            if (!selfCertified) {
                setShowErrors(true);
                toast({ title: "Missing Information", description: "Please certify your exemption status.", variant: "destructive" });
                return;
            }
        } else {
            if (!file || !expirationDate || !selfCertified) {
                setShowErrors(true);
                toast({ title: "Missing Information", description: "Please provide file, expiration date, and certify compliance.", variant: "destructive" });
                return;
            }
        }

        setShowErrors(false);
        setUploading(true);
        try {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Unauthorized");

            const { data: member } = await supabase.from('company_members').select('company_id').eq('user_id', user.id).maybeSingle();
            if (!member) throw new Error("No active company found");

            let uploadPath = null;
            let finalExpirationStr = expirationDate?.toISOString();

            if (!(type === "Workers_Compensation" && isWcExempt)) {
                // 1. Upload File
                const fileExt = file!.name.split('.').pop();
                const fileName = `${member.company_id}/${type}_${Date.now()}.${fileExt}`;
                const { error: uploadError, data: uploadData } = await supabase.storage
                    .from('insurance-docs')
                    .upload(fileName, file!);

                if (uploadError) throw uploadError;
                uploadPath = uploadData.path;
            } else {
                finalExpirationStr = "2099-12-31T00:00:00.000Z";
            }

            // 2. Save Metadata via API
            const res = await fetch("/api/company/insurance", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    company_id: member.company_id,
                    insurance_type: type,
                    expiration_date: finalExpirationStr,
                    document_path: uploadPath,
                    is_self_certified: (type === "Workers_Compensation" && isWcExempt) ? selfCertified : false
                }),
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw new Error(errorData.error || "Failed to save policy metadata");
            }

            toast({ title: "Success", description: "Insurance policy uploaded successfully." });
            setUploadSuccess(true);
            setTimeout(() => setUploadSuccess(false), 3000);
            setFile(null);
            setExpirationDate(undefined);
            setSelfCertified(false);
            setIsWcExempt(false);
            setShowErrors(false);
            loadPolicies(); // Refresh list
        } catch (error: any) {
            console.error(error);
            toast({ title: "Upload Failed", description: error.message, variant: "destructive" });
        } finally {
            setUploading(false);
        }
    };

    if (loading) return <div className="p-8">Loading insurance policies...</div>;

    return (
        <div className="w-full p-dynamic space-y-dynamic">


            <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                {/* Upload Form */}
                <Card noPadding>
                    <CardHeader>
                        <CardTitle>Upload New Policy</CardTitle>
                        <CardDescription>Select policy type and upload PDF.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleUpload} className="space-y-4">
                            <div className="space-y-2">
                                <Label>Policy Type</Label>
                                <Select value={type} onValueChange={(v: any) => setType(v)}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="General_Liability">General Liability</SelectItem>
                                        <SelectItem value="Workers_Compensation">Workers' Compensation</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {type === "Workers_Compensation" && (
                                <div className="space-y-2 bg-primary/5 p-4 rounded-md border border-primary/20 flex items-start gap-3 mt-2">
                                    <Checkbox
                                        id="wc-exempt"
                                        checked={isWcExempt}
                                        onCheckedChange={v => setIsWcExempt(v === true)}
                                        className="mt-1"
                                    />
                                    <div className="space-y-1">
                                        <Label htmlFor="wc-exempt" className="text-sm font-semibold text-primary cursor-pointer">
                                            I am exempt from Workers' Compensation requirements in my state.
                                        </Label>
                                        <p className="text-xs text-primary">
                                            By checking this box, you self-attest that your company meets the legal criteria to operate without Workers' Compensation insurance in your jurisdiction.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {!isWcExempt && (
                                <>
                                    <div className="space-y-2">
                                        <Label className={cn(showErrors && !expirationDate && "text-red-500")}>Expiration Date</Label>
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <Button variant={"outline"} className={cn( "w-full justify-start text-left font-normal", !expirationDate && "text-muted-foreground", showErrors && !expirationDate && "border-red-500 text-red-500 bg-red-50" )} >
                                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                                    {expirationDate ? format(expirationDate, "PPP") : <span>Pick a date</span>}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0">
                                                <Calendar
                                                    mode="single"
                                                    selected={expirationDate}
                                                    onSelect={setExpirationDate}
                                                    initialFocus
                                                />
                                            </PopoverContent>
                                        </Popover>
                                    </div>

                                    <div className="space-y-2">
                                        <Label className={cn(showErrors && !file && "text-red-500")}>Policy Document (PDF)</Label>
                                        <div className="flex flex-col items-start gap-3 w-full">
                                            <Button type="button" variant="outline" className={cn("border-dashed border-table-border hover:border-primary hover:bg-blue-50/50", showErrors && !file && "border-red-500 text-red-500 bg-red-50")} onClick={() => document.getElementById('policy-file-input')?.click()}
                                            >
                                                <Upload className="h-4 w-4 mr-2 text-text-tertiary" />
                                                {file ? "Change File" : "Choose PDF"}
                                            </Button>
                                            <Input
                                                id="policy-file-input"
                                                type="file"
                                                accept=".pdf,.jpg,.png"
                                                className="hidden"
                                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                            />
                                            {file && (
                                                <div className="flex items-center gap-1.5 text-sm font-medium text-green-700 bg-green-50 px-2.5 py-1.5 rounded-md w-full max-w-full overflow-hidden">
                                                    <CheckCircle className="h-4 w-4 shrink-0" />
                                                    <span className="truncate">
                                                        Ready to submit: {file.name}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </>
                            )}

                            <div className="flex items-start space-x-2 pt-2">
                                <Checkbox
                                    id="certify"
                                    checked={selfCertified}
                                    onCheckedChange={(c) => setSelfCertified(c as boolean)}
                                />
                                <div className="grid gap-1.5 leading-none">
                                    <Label htmlFor="certify" className={cn("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70", showErrors && !selfCertified && "text-red-500")}>
                                        {isWcExempt 
                                            ? "I certify that my company meets the legal criteria for exemption from Workers' Compensation in my state."
                                            : "I certify that this policy is current and valid."}
                                    </Label>
                                    <p className="text-xs text-muted-foreground">
                                        Providing false information may result in account suspension and you bear full liability.
                                    </p>
                                </div>
                            </div>

                            <Button type="submit" className={cn("w-full", uploadSuccess && "bg-green-600 text-white hover:bg-green-700")} disabled={uploading || uploadSuccess}>
                                {uploading ? "Processing..." : uploadSuccess ? "Uploaded Successfully! ✅" : (isWcExempt ? "Certify Exemption" : "Upload Policy")}
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                {/* Current Policies */}
                <div className="flex flex-col space-y-6 h-full">
                    <Card noPadding>
                        <CardHeader>
                            <CardTitle>Active Policies</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {['General_Liability', 'Workers_Compensation'].map((reqType) => {
                                const policy = policies.find(p => p.insurance_type === reqType);
                                const isExpired = policy && !policy.is_self_certified_by_lender && new Date(policy.expiration_date) < new Date();
                                const isValid = policy && !isExpired;
                                return (
                                    <div key={reqType} className="flex items-center justify-between p-4 border rounded-lg">
                                        <div className="space-y-1">
                                            <div className="flex items-center space-x-2">
                                                <span className="font-semibold">{reqType.replace('_', ' ')}</span>
                                                {isValid ? (
                                                    <CheckCircle className="h-4 w-4 text-green-500" />
                                                ) : isExpired ? (
                                                    <AlertTriangle className="h-4 w-4 text-red-500" />
                                                ) : (
                                                    <AlertTriangle className="h-4 w-4 text-yellow-500" />
                                                )}
                                            </div>
                                            <p className={cn("text-sm", isExpired ? "text-red-600 font-medium" : "text-muted-foreground")}>
                                                {policy
                                                    ? policy.is_self_certified_by_lender 
                                                        ? "Self-Certified (Exempt)" 
                                                        : `${isExpired ? 'Expired:' : 'Expires:'} ${format(new Date(policy.expiration_date), "PPP")}`
                                                    : "Missing Policy"}
                                            </p>
                                        </div>
                                        {policy && policy.signed_url && (
                                            <Button variant="ghost" size="sm" asChild>
                                                <a href={policy.signed_url} target="_blank" rel="noopener noreferrer">
                                                    View
                                                </a>
                                            </Button>
                                        )}
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>

                    {/* Status Summary */}
                    {(() => {
                        const allValid = policies.length >= 2 && policies.every(p => p.is_self_certified_by_lender || new Date(p.expiration_date) >= new Date());
                        return (
                            <Card noPadding className={cn("border-l-4 flex-1", allValid ? "border-l-green-500" : "border-l-yellow-500")}>
                                <CardHeader>
                                    <CardTitle>Compliance Status</CardTitle>
                                    <CardDescription>
                                        {allValid
                                            ? "You are fully compliant and ready to book workers."
                                            : "You must upload current policies for both types to enable bookings."}
                                    </CardDescription>
                                </CardHeader>
                            </Card>
                        );
                    })()}
                </div>
            </div>
        </div>
    );
}
