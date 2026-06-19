"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import {
    Plus, Trash2, Loader2, ChevronRight, Award, Briefcase, Tag, ShieldCheck
} from "lucide-react";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";

export function TradesManagement() {
    const { toast } = useToast();
    const { data, mutate, isLoading } = useSWR("/api/admin/trades", fetcher, { revalidateOnFocus: false });
    const [saving, setSaving] = useState(false);

    // New item forms
    const [newTrade, setNewTrade] = useState("");
    const [newRoleName, setNewRoleName] = useState("");
    const [newRoleTradeId, setNewRoleTradeId] = useState("");
    const [newSpecName, setNewSpecName] = useState("");
    const [newSpecTradeId, setNewSpecTradeId] = useState("");
    const [newSpecRoleId, setNewSpecRoleId] = useState("");
    const [newCertName, setNewCertName] = useState("");

    const trades = data?.trades?.filter((t: any) => t.is_active !== false) || [];
    const roles = data?.roles?.filter((r: any) => r.is_active !== false) || [];
    const specialties = data?.specialties?.filter((s: any) => s.is_active !== false) || [];
    const certs = data?.certifications?.filter((c: any) => c.is_active !== false) || [];

    const filteredRoles = newSpecTradeId ? roles.filter((r: any) => r.trade_id === newSpecTradeId) : roles;

    const apiCall = async (action: string, type: string, itemData: any) => {
        setSaving(true);
        try {
            const res = await fetch("/api/admin/trades", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, type, data: itemData }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            await mutate();
            toast({ title: action === "delete" ? "Deleted" : "Saved", variant: "success" as any });
        } catch (e: any) {
            toast({ title: "Error", description: e.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    if (isLoading) return (
        <div className="flex items-center justify-center py-12">
            <Loader2 className="animate-spin h-6 w-6 text-text-tertiary mr-2" />
            <span className="text-text-secondary text-sm">Loading catalog...</span>
        </div>
    );

    return (
        <Tabs defaultValue="trades" className="space-y-6">
            <TabsList>
                <TabsTrigger value="trades"><Briefcase size={14} className="mr-1.5" />Trades</TabsTrigger>
                <TabsTrigger value="roles"><Tag size={14} className="mr-1.5" />Roles</TabsTrigger>
                <TabsTrigger value="specialties"><ChevronRight size={14} className="mr-1.5" />Specialties</TabsTrigger>
                <TabsTrigger value="certs"><ShieldCheck size={14} className="mr-1.5" />Certifications</TabsTrigger>
            </TabsList>

            {/* ── Trades ── */}
            <TabsContent value="trades">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Manage Trades</CardTitle>
                        <p className="text-sm text-text-secondary">{trades.length} active trades in the system.</p>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        {/* Add new */}
                        <div className="flex gap-2">
                            <Input
                                placeholder="New trade name (e.g. Electrical)"
                                value={newTrade}
                                onChange={e => setNewTrade(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter" && newTrade.trim()) { apiCall("create", "trade", { name: newTrade.trim() }); setNewTrade(""); } }}
                            />
                            <Button
                                onClick={() => { if (newTrade.trim()) { apiCall("create", "trade", { name: newTrade.trim() }); setNewTrade(""); } }}
                                disabled={saving || !newTrade.trim()}
                                className="bg-primary hover:bg-primary/90 shrink-0"
                            >
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        {/* List */}
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {trades.length === 0 && <p className="text-sm text-text-tertiary text-center py-6">No trades yet.</p>}
                            {trades.map((t: any) => (
                                <div key={t.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50">
                                    <div className="flex items-center gap-2">
                                        <Briefcase size={14} className="text-text-tertiary" />
                                        <span className="font-medium text-gray-900 text-sm">{t.name}</span>
                                        <Badge variant="outline" className="text-[10px]">
                                            {roles.filter((r: any) => r.trade_id === t.id).length} roles
                                        </Badge>
                                    </div>
                                    <Button
                                        variant="ghost" size="sm"
                                        className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0"
                                        onClick={() => apiCall("delete", "trade", { id: t.id })}
                                        disabled={saving}
                                    >
                                        <Trash2 size={13} />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── Roles ── */}
            <TabsContent value="roles">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Manage Roles</CardTitle>
                        <p className="text-sm text-text-secondary">{roles.length} active roles across all trades.</p>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        {/* Add new */}
                        <div className="flex gap-2">
                            <Select value={newRoleTradeId} onValueChange={setNewRoleTradeId}>
                                <SelectTrigger className="w-48 shrink-0">
                                    <SelectValue placeholder="Select Trade" />
                                </SelectTrigger>
                                <SelectContent>
                                    {trades.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Input
                                placeholder="Role name (e.g. Journeyman Electrician)"
                                value={newRoleName}
                                onChange={e => setNewRoleName(e.target.value)}
                            />
                            <Button
                                onClick={() => {
                                    if (newRoleName.trim() && newRoleTradeId) {
                                        apiCall("create", "role", { name: newRoleName.trim(), trade_id: newRoleTradeId });
                                        setNewRoleName("");
                                    }
                                }}
                                disabled={saving || !newRoleName.trim() || !newRoleTradeId}
                                className="bg-primary hover:bg-primary/90 shrink-0"
                            >
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        {/* List grouped by trade */}
                        <div className="space-y-4">
                            {trades.map((t: any) => {
                                const tradeRoles = roles.filter((r: any) => r.trade_id === t.id);
                                if (tradeRoles.length === 0) return null;
                                return (
                                    <div key={t.id}>
                                        <p className="text-xs font-bold text-text-tertiary uppercase tracking-wider mb-2">{t.name}</p>
                                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                                            {tradeRoles.map((r: any) => (
                                                <div key={r.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50">
                                                    <span className="font-medium text-gray-900 text-sm">{r.name}</span>
                                                    <Button
                                                        variant="ghost" size="sm"
                                                        className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0"
                                                        onClick={() => apiCall("delete", "role", { id: r.id })}
                                                        disabled={saving}
                                                    >
                                                        <Trash2 size={13} />
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── Specialties ── */}
            <TabsContent value="specialties">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Manage Specialties</CardTitle>
                        <p className="text-sm text-text-secondary">{specialties.length} active specialties in the system.</p>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        {/* Add new */}
                        <div className="flex gap-2 flex-wrap">
                            <Select value={newSpecTradeId} onValueChange={v => { setNewSpecTradeId(v); setNewSpecRoleId(""); }}>
                                <SelectTrigger className="w-40 shrink-0">
                                    <SelectValue placeholder="Trade" />
                                </SelectTrigger>
                                <SelectContent>
                                    {trades.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Select value={newSpecRoleId} onValueChange={setNewSpecRoleId} disabled={filteredRoles.length === 0}>
                                <SelectTrigger className="w-48 shrink-0">
                                    <SelectValue placeholder="Role (required)" />
                                </SelectTrigger>
                                <SelectContent>
                                    {filteredRoles.map((r: any) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Input
                                placeholder="Specialty name"
                                value={newSpecName}
                                onChange={e => setNewSpecName(e.target.value)}
                                className="flex-1 min-w-[160px]"
                            />
                            <Button
                                onClick={() => {
                                    if (newSpecName.trim() && newSpecTradeId && newSpecRoleId) {
                                        apiCall("create", "specialty", {
                                            name: newSpecName.trim(),
                                            trade_id: newSpecTradeId,
                                            role_id: newSpecRoleId,
                                        });
                                        setNewSpecName("");
                                    }
                                }}
                                disabled={saving || !newSpecName.trim() || !newSpecTradeId || !newSpecRoleId}
                                className="bg-primary hover:bg-primary/90 shrink-0"
                            >
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        {/* List */}
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {specialties.length === 0 && <p className="text-sm text-text-tertiary text-center py-6">No specialties yet.</p>}
                            {specialties.map((s: any) => {
                                const trade = trades.find((t: any) => t.id === s.trade_id);
                                const role = roles.find((r: any) => r.id === s.role_id);
                                return (
                                    <div key={s.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50">
                                        <div>
                                            <span className="font-medium text-gray-900 text-sm">{s.name}</span>
                                            <p className="text-xs text-text-tertiary mt-0.5">
                                                {trade?.name}{role ? ` › ${role.name}` : ""}
                                            </p>
                                        </div>
                                        <Button
                                            variant="ghost" size="sm"
                                            className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0"
                                            onClick={() => apiCall("delete", "specialty", { id: s.id })}
                                            disabled={saving}
                                        >
                                            <Trash2 size={13} />
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── Certifications ── */}
            <TabsContent value="certs">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">System Certifications</CardTitle>
                        <p className="text-sm text-text-secondary">{certs.length} certifications available platform-wide.</p>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        {/* Add new */}
                        <div className="flex gap-2">
                            <Input
                                placeholder="Certification name (e.g. OSHA 10)"
                                value={newCertName}
                                onChange={e => setNewCertName(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter" && newCertName.trim()) { apiCall("create", "certification", { name: newCertName.trim() }); setNewCertName(""); } }}
                            />
                            <Button
                                onClick={() => { if (newCertName.trim()) { apiCall("create", "certification", { name: newCertName.trim() }); setNewCertName(""); } }}
                                disabled={saving || !newCertName.trim()}
                                className="bg-primary hover:bg-primary/90 shrink-0"
                            >
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        {/* List */}
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {certs.length === 0 && <p className="text-sm text-text-tertiary text-center py-6">No certifications yet.</p>}
                            {certs.map((c: any) => (
                                <div key={c.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50">
                                    <div className="flex items-center gap-2">
                                        <Award size={14} className="text-primary" />
                                        <span className="font-medium text-gray-900 text-sm">{c.name}</span>
                                    </div>
                                    <Button
                                        variant="ghost" size="sm"
                                        className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0"
                                        onClick={() => apiCall("delete", "certification", { id: c.id })}
                                        disabled={saving}
                                    >
                                        <Trash2 size={13} />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
    );
}
