"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileText, Edit2, Save, Loader2, Tag, ChevronRight, Info } from "lucide-react";

interface AgreementTemplate {
    id: string;
    agreement_key: string;
    display_name: string;
    body_text: string;
    version: string;
    available_variables: string[];
    updated_at: string;
}

const AGREEMENT_DESCRIPTIONS: Record<string, string> = {
    PP:   "Shown to all users at registration. Sets out how SmartBench collects, uses, and protects personal data.",
    DPA:  "Governs data processor obligations between SmartBench and company accounts.",
    CoC:  "Code of Conduct & Acceptable Use Policy — shown to all users.",
    WToU: "Worker-specific Terms of Use accepted at registration.",
    CToU: "Master Secondment Agreement — accepted by Company owners/admins at onboarding.",
    SWO:  "Secondment Work Order generated per booking. Contains booking variables substituted at runtime.",
    SD:   "Same-Day Booking SLA terms shown during same-day checkout.",
    LT:   "Long-Term Booking SLA terms accepted by workers and companies opting into long-term placements.",
};

export function AgreementsManagement() {
    const { toast } = useToast();
    const [agreements, setAgreements] = useState<AgreementTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [editTarget, setEditTarget] = useState<AgreementTemplate | null>(null);
    const [editBody, setEditBody] = useState("");
    const [editVersion, setEditVersion] = useState("");
    const [saving, setSaving] = useState(false);

    const loadAgreements = async () => {
        setLoading(true);
        const supabase = createClient();
        const { data, error } = await (supabase
            .from("agreement_templates" as any) as any)
            .select("*")
            .order("agreement_key");
        if (error) {
            toast({ title: "Failed to load agreements", description: error.message, variant: "destructive" });
        } else {
            setAgreements((data as AgreementTemplate[]) || []);
        }
        setLoading(false);
    };

    useEffect(() => { loadAgreements(); }, []);

    const openEditor = (agreement: AgreementTemplate) => {
        setEditTarget(agreement);
        setEditBody(agreement.body_text || "");
        setEditVersion(agreement.version || "1.0");
    };

    const handleSave = async () => {
        if (!editTarget) return;
        setSaving(true);
        try {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            const { error } = await (supabase
                .from("agreement_templates" as any) as any)
                .update({
                    body_text: editBody,
                    version: editVersion,
                    updated_at: new Date().toISOString(),
                    updated_by: user?.id || null,
                })
                .eq("id", editTarget.id);
            if (error) throw error;
            toast({ title: "Agreement Saved ✓", description: `${editTarget.display_name} (v${editVersion}) updated.`, variant: "success" });
            setEditTarget(null);
            await loadAgreements();
        } catch (err: any) {
            toast({ title: "Save Failed", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-text-tertiary mr-2" />
                <span className="text-sm text-text-secondary">Loading agreement templates...</span>
            </div>
        );
    }

    if (agreements.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
                <FileText className="h-10 w-10 text-gray-300" />
                <p className="text-sm text-text-secondary">No agreement templates found.</p>
                <p className="text-xs text-text-tertiary">Run the Legal.md schema migration to seed the default templates.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200">
                <Info className="h-4 w-4 text-blue-600 shrink-0" />
                <p className="text-xs text-blue-800">
                    Changes to agreement text take effect for <strong>new acceptances only</strong>. Existing recorded agreements are not retroactively changed. Bump the version number when making substantive changes.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {agreements.map(agreement => (
                    <Card key={agreement.id} className="shadow-sm border-card-border hover:shadow-md transition-shadow cursor-pointer" onClick={() => openEditor(agreement)}>
                        <CardContent className="p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3 flex-1 min-w-0">
                                    <div className="h-9 w-9 rounded-lg bg-primary/8 text-primary border border-primary/15 flex items-center justify-center shrink-0">
                                        <FileText size={16} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-sm font-bold text-gray-900">{agreement.display_name}</p>
                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-100 text-gray-600 border-gray-200 font-mono hover:bg-gray-100">
                                                {agreement.agreement_key}
                                            </Badge>
                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-blue-50 text-blue-700 border-blue-200 font-mono hover:bg-blue-50">
                                                v{agreement.version}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                                            {AGREEMENT_DESCRIPTIONS[agreement.agreement_key] || "—"}
                                        </p>
                                        {agreement.available_variables.length > 0 && (
                                            <div className="flex flex-wrap gap-1 mt-2">
                                                {agreement.available_variables.slice(0, 3).map(v => (
                                                    <span key={v} className="inline-flex items-center gap-0.5 text-[10px] bg-amber-50 text-amber-800 border border-amber-200 rounded px-1.5 py-0.5 font-mono">
                                                        <Tag size={9} className="shrink-0" />{`{{${v}}}`}
                                                    </span>
                                                ))}
                                                {agreement.available_variables.length > 3 && (
                                                    <span className="text-[10px] text-text-tertiary">+{agreement.available_variables.length - 3} more</span>
                                                )}
                                            </div>
                                        )}
                                        <p className="text-[10px] text-text-tertiary mt-2">
                                            {agreement.body_text?.length > 0
                                                ? `${agreement.body_text.length.toLocaleString()} characters · Last updated ${new Date(agreement.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                                                : "No text configured yet — click to add."}
                                        </p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="sm" className="shrink-0 h-8 w-8 p-0 text-gray-400 hover:text-primary hover:bg-blue-50 cursor-pointer">
                                    <ChevronRight size={15} />
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Editor Modal */}
            <Dialog open={!!editTarget} onOpenChange={(v) => { if (!v) setEditTarget(null); }}>
                <DialogContent className="sm:max-w-4xl bg-white p-6 max-h-[90vh] flex flex-col gap-0">
                    <DialogHeader className="pb-4 border-b border-gray-100">
                        <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                            <Edit2 size={16} className="text-primary" />
                            Edit: {editTarget?.display_name}
                            <Badge variant="outline" className="ml-1 text-[10px] px-1.5 py-0 bg-gray-100 text-gray-600 border-gray-200 font-mono hover:bg-gray-100">{editTarget?.agreement_key}</Badge>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            {AGREEMENT_DESCRIPTIONS[editTarget?.agreement_key || ""] || "Edit the text of this agreement."}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex gap-4 pt-4 flex-1 min-h-0 overflow-hidden">
                        {/* Main editor */}
                        <div className="flex-1 flex flex-col space-y-3 min-w-0">
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold text-gray-700">Agreement Text</Label>
                                <p className="text-[10px] text-gray-400">Write the full legal text. Use {`{{variable_name}}`} for dynamic substitutions (see Variables panel).</p>
                            </div>
                            <textarea
                                value={editBody}
                                onChange={(e) => setEditBody(e.target.value)}
                                className="flex-1 min-h-[400px] w-full rounded-xl border border-gray-200 bg-gray-50/50 p-4 text-sm text-gray-800 font-mono leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                                placeholder="Enter the agreement text here..."
                            />
                        </div>

                        {/* Right sidebar: version + variables */}
                        <div className="w-64 shrink-0 flex flex-col space-y-4">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">Version Number</Label>
                                <Input
                                    value={editVersion}
                                    onChange={(e) => setEditVersion(e.target.value)}
                                    placeholder="1.0"
                                    className="h-8 text-sm bg-white font-mono"
                                />
                                <p className="text-[10px] text-gray-400">Increment when making substantive changes (e.g. 1.0 → 1.1).</p>
                            </div>

                            {editTarget && editTarget.available_variables.length > 0 && (
                                <div className="space-y-2">
                                    <Label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                        <Tag size={12} className="text-amber-600" /> Available Variables
                                    </Label>
                                    <p className="text-[10px] text-gray-400">Click to copy. These are substituted at runtime when the document is generated.</p>
                                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                                        {editTarget.available_variables.map(v => (
                                            <button
                                                key={v}
                                                type="button"
                                                onClick={() => {
                                                    const tag = `{{${v}}}`;
                                                    navigator.clipboard.writeText(tag).catch(() => {});
                                                    toast({ title: "Copied", description: tag, variant: "success" });
                                                }}
                                                className="w-full text-left px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[10px] text-amber-800 font-mono transition-colors"
                                            >
                                                {`{{${v}}}`}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-4 border-t border-gray-100 mt-4">
                        <Button type="button" variant="outline" size="sm" onClick={() => setEditTarget(null)} className="cursor-pointer text-xs">
                            Cancel
                        </Button>
                        <Button type="button" size="sm" disabled={saving} onClick={handleSave} className="cursor-pointer text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm">
                            {saving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Save size={14} className="mr-1.5" />}
                            {saving ? "Saving..." : "Save Agreement"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
