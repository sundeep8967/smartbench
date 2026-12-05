"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ShieldAlert, Edit2, Loader2, RefreshCw, CheckCircle2, AlertTriangle, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface CancellationTier {
    id: string;
    name: string;
    level: number;
    tier_level: number;
    fee_pct_lt_12h?: number;
    fee_pct_12_24h?: number;
    fee_pct_24_48h?: number;
    fee_pct_48_72h?: number;
    fee_pct_gt_72h?: number;
    fee_percent_lt_12h?: number;
    fee_percent_12_24h?: number;
    fee_percent_24_48h?: number;
    fee_percent_48_72h?: number;
    fee_percent_gt_72h?: number;
    min_notice_hours?: number;
    recall_notice_window?: string;
    is_active?: boolean;
}

export function CancellationTiersManager() {
    const { toast } = useToast();
    const { data, isLoading, error, mutate } = useSWR<{ tiers: CancellationTier[] }>("/api/cancellation-tiers", fetcher);
    const [editingTier, setEditingTier] = useState<CancellationTier | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Form inputs for edit modal
    const [formName, setFormName] = useState("");
    const [feeLt12, setFeeLt12] = useState<number>(0);
    const [fee1224, setFee1224] = useState<number>(0);
    const [fee2448, setFee2448] = useState<number>(0);
    const [fee4872, setFee4872] = useState<number>(0);
    const [feeGt72, setFeeGt72] = useState<number>(0);
    const [minNotice, setMinNotice] = useState<number>(0);

    const handleOpenEdit = (tier: CancellationTier) => {
        setIsCreating(false);
        setEditingTier(tier);
        setFormName(tier.name);
        setFeeLt12(Number(tier.fee_pct_lt_12h ?? tier.fee_percent_lt_12h ?? 0));
        setFee1224(Number(tier.fee_pct_12_24h ?? tier.fee_percent_12_24h ?? 0));
        setFee2448(Number(tier.fee_pct_24_48h ?? tier.fee_percent_24_48h ?? 0));
        setFee4872(Number(tier.fee_pct_48_72h ?? tier.fee_percent_48_72h ?? 0));
        setFeeGt72(Number(tier.fee_pct_gt_72h ?? tier.fee_percent_gt_72h ?? 0));
        setMinNotice(Number(tier.min_notice_hours ?? 24));
    };

    const handleOpenCreate = () => {
        setEditingTier(null);
        setIsCreating(true);
        setFormName("");
        setFeeLt12(50);
        setFee1224(25);
        setFee2448(0);
        setFee4872(0);
        setFeeGt72(0);
        setMinNotice(24);
    };

    const handleDelete = async (tier: CancellationTier) => {
        if (!window.confirm(`Delete cancellation tier "${tier.name}"?`)) return;
        setDeletingId(tier.id);
        try {
            const res = await fetch(`/api/cancellation-tiers?id=${encodeURIComponent(tier.id)}`, {
                method: "DELETE",
            });
            const result = await res.json();
            if (!res.ok) {
                throw new Error(result.error || "Failed to delete cancellation tier");
            }
            toast({
                title: "Tier Deleted",
                description: `Removed ${tier.name}`,
                variant: "success",
            });
            mutate();
        } catch (err: any) {
            toast({
                title: "Delete Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setDeletingId(null);
        }
    };

    const handleSave = async () => {
        if (!editingTier && !isCreating) return;
        if (!formName.trim()) {
            toast({
                title: "Name Required",
                description: "Please enter a tier name.",
                variant: "destructive",
            });
            return;
        }
        setSaving(true);
        try {
            const res = await fetch("/api/cancellation-tiers", {
                method: isCreating ? "POST" : "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(editingTier ? {
                        id: editingTier.id,
                        tier_level: editingTier.level ?? editingTier.tier_level,
                    } : {}),
                    name: formName.trim(),
                    fee_pct_lt_12h: feeLt12,
                    fee_pct_12_24h: fee1224,
                    fee_pct_24_48h: fee2448,
                    fee_pct_48_72h: fee4872,
                    fee_pct_gt_72h: feeGt72,
                    min_notice_hours: minNotice,
                }),
            });

            const result = await res.json();
            if (!res.ok) {
                throw new Error(result.error || `Failed to ${isCreating ? "create" : "update"} cancellation tier`);
            }

            toast({
                title: isCreating ? "Tier Created ✓" : "Tier Updated ✓",
                description: `Successfully ${isCreating ? "created" : "updated"} ${formName.trim()}`,
                variant: "success",
            });

            setEditingTier(null);
            setIsCreating(false);
            mutate();
        } catch (err: any) {
            toast({
                title: isCreating ? "Create Failed" : "Update Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const tiers = data?.tiers || [];

    return (
        <div className="space-y-6">
            <Card className="border border-card-border shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-gray-100">
                    <div>
                        <div className="flex items-center gap-2">
                            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
                                <ShieldAlert className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <CardTitle className="text-lg font-bold text-gray-900">Cancellation Tiers Management</CardTitle>
                                <CardDescription className="text-xs text-text-secondary mt-0.5">
                                    Configure named cancellation fee schedules and penalty percentages across 5 timeline windows.
                                </CardDescription>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            onClick={handleOpenCreate}
                            className="gap-1.5 h-8 text-xs font-semibold"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Tier
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => mutate()}
                            disabled={isLoading}
                            className="gap-1.5 h-8 text-xs font-semibold"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
                            Refresh
                        </Button>
                    </div>
                </CardHeader>

                <CardContent className="pt-6">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                            <Loader2 className="h-8 w-8 animate-spin mb-3 text-primary" />
                            <p className="text-sm">Loading cancellation tiers...</p>
                        </div>
                    ) : error ? (
                        <div className="flex items-center gap-3 p-4 bg-red-50 text-red-700 rounded-xl border border-red-200">
                            <AlertTriangle className="h-5 w-5 shrink-0" />
                            <p className="text-sm">Failed to load cancellation tiers: {error.message}</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-xl border border-gray-200">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                                    <tr>
                                        <th className="py-3 px-4">Tier / Level</th>
                                        <th className="py-3 px-3 text-center">&lt; 12h</th>
                                        <th className="py-3 px-3 text-center">12 – 24h</th>
                                        <th className="py-3 px-3 text-center">24 – 48h</th>
                                        <th className="py-3 px-3 text-center">48 – 72h</th>
                                        <th className="py-3 px-3 text-center">&gt; 72h</th>
                                        <th className="py-3 px-4 text-center">Recall Notice</th>
                                        <th className="py-3 px-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {tiers.map((t) => {
                                        const lt12 = t.fee_pct_lt_12h ?? t.fee_percent_lt_12h ?? 0;
                                        const f1224 = t.fee_pct_12_24h ?? t.fee_percent_12_24h ?? 0;
                                        const f2448 = t.fee_pct_24_48h ?? t.fee_percent_24_48h ?? 0;
                                        const f4872 = t.fee_pct_48_72h ?? t.fee_percent_48_72h ?? 0;
                                        const gt72 = t.fee_pct_gt_72h ?? t.fee_percent_gt_72h ?? 0;
                                        const notice = t.min_notice_hours ?? 24;

                                        return (
                                            <tr key={t.id} className="hover:bg-gray-50/70 transition-colors">
                                                <td className="py-3.5 px-4">
                                                    <div className="font-semibold text-gray-900 flex items-center gap-2">
                                                        <Badge variant="outline" className="font-bold border-gray-300">
                                                            L{t.level ?? t.tier_level}
                                                        </Badge>
                                                        <span>{t.name}</span>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-3 text-center font-semibold text-red-600 bg-red-50/30">
                                                    {lt12}%
                                                </td>
                                                <td className="py-3.5 px-3 text-center font-medium text-amber-700 bg-amber-50/20">
                                                    {f1224}%
                                                </td>
                                                <td className="py-3.5 px-3 text-center font-medium text-amber-600">
                                                    {f2448}%
                                                </td>
                                                <td className="py-3.5 px-3 text-center font-medium text-gray-700">
                                                    {f4872}%
                                                </td>
                                                <td className="py-3.5 px-3 text-center font-medium text-emerald-700 bg-emerald-50/30">
                                                    {gt72}%
                                                </td>
                                                <td className="py-3.5 px-4 text-center">
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                                        {notice} Hours
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-4 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleOpenEdit(t)}
                                                            className="h-8 gap-1.5 text-xs font-semibold hover:border-primary hover:text-primary"
                                                        >
                                                            <Edit2 className="h-3.5 w-3.5" />
                                                            Edit
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleDelete(t)}
                                                            disabled={deletingId === t.id}
                                                            className="h-8 gap-1 text-xs font-semibold text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                                                        >
                                                            {deletingId === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                                            Delete
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Create / Edit Tier Modal */}
            <Dialog open={Boolean(editingTier) || isCreating} onOpenChange={(open) => { if (!open) { setEditingTier(null); setIsCreating(false); } }}>
                <DialogContent className="max-w-lg bg-white">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                            {isCreating ? <Plus className="h-4 w-4 text-primary" /> : <Edit2 className="h-4 w-4 text-primary" />}
                            {isCreating ? "Add Cancellation Tier" : `Edit Level ${editingTier?.level ?? editingTier?.tier_level} Cancellation Tier`}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Modify penalty percentages assessed to the borrower when cancelling within each time window.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Display Name</Label>
                            <Input
                                value={formName}
                                onChange={(e) => setFormName(e.target.value)}
                                className="h-9 text-sm"
                                placeholder="e.g. Level 1 (Flexible)"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Minimum Recall Notice (Hours)</Label>
                            <Input
                                type="number"
                                min={0}
                                max={168}
                                value={minNotice}
                                onChange={(e) => setMinNotice(Number(e.target.value))}
                                className="h-9 text-sm"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Minimum notice in hours required before recall/cancellation without penalty.
                            </p>
                        </div>

                        <div className="pt-2">
                            <Label className="text-xs font-bold text-gray-900 block mb-2">
                                Cancellation Penalty Percentages (%)
                            </Label>
                            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-semibold text-red-700">&lt; 12 Hours (%)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={feeLt12}
                                        onChange={(e) => setFeeLt12(Number(e.target.value))}
                                        className="h-8 text-xs bg-white"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-semibold text-amber-700">12 – 24 Hours (%)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={fee1224}
                                        onChange={(e) => setFee1224(Number(e.target.value))}
                                        className="h-8 text-xs bg-white"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-semibold text-gray-700">24 – 48 Hours (%)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={fee2448}
                                        onChange={(e) => setFee2448(Number(e.target.value))}
                                        className="h-8 text-xs bg-white"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-semibold text-gray-700">48 – 72 Hours (%)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={fee4872}
                                        onChange={(e) => setFee4872(Number(e.target.value))}
                                        className="h-8 text-xs bg-white"
                                    />
                                </div>
                                <div className="col-span-2 space-y-1">
                                    <Label className="text-[11px] font-semibold text-emerald-700">&gt; 72 Hours (%)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={feeGt72}
                                        onChange={(e) => setFeeGt72(Number(e.target.value))}
                                        className="h-8 text-xs bg-white"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => { setEditingTier(null); setIsCreating(false); }}
                            disabled={saving}
                            className="h-9 text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleSave}
                            disabled={saving}
                            className="h-9 text-xs font-semibold gap-1.5"
                        >
                            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                            {isCreating ? "Create Tier" : "Save Tier Changes"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
