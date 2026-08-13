"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import {
    Plus, Trash2, Loader2, ChevronRight, Award, Briefcase, Tag, ShieldCheck,
    UploadCloud, Star, GripVertical, Search, Pencil, Check, X
} from "lucide-react";
import Papa from "papaparse";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// ─── Inline-edit state helpers ────────────────────────────────────────────────

function useInlineEdit() {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState("");
    const startEdit = (id: string, currentName: string) => { setEditingId(id); setEditValue(currentName); };
    const cancelEdit = () => { setEditingId(null); setEditValue(""); };
    return { editingId, editValue, setEditValue, startEdit, cancelEdit };
}

export function TradesManagement() {
    const { toast } = useToast();
    const { data, mutate, isLoading } = useSWR("/api/admin/trades", fetcher, { revalidateOnFocus: false });
    const [saving, setSaving] = useState(false);

    // Drag state
    const [draggedTradeId, setDraggedTradeId] = useState<string | null>(null);
    const [draggedRoleId, setDraggedRoleId] = useState<string | null>(null);
    const [draggedSpecId, setDraggedSpecId] = useState<string | null>(null);
    const [draggedCertId, setDraggedCertId] = useState<string | null>(null);

    // Search state
    const [tradeSearchQuery, setTradeSearchQuery] = useState("");
    const [roleSearchQuery, setRoleSearchQuery] = useState("");
    const [specSearchQuery, setSpecSearchQuery] = useState("");
    const [certSearchQuery, setCertSearchQuery] = useState("");

    // New item forms
    const [newTrade, setNewTrade] = useState("");
    const [newRoleName, setNewRoleName] = useState("");
    const [newRoleTradeId, setNewRoleTradeId] = useState("");
    const [newSpecName, setNewSpecName] = useState("");
    const [newSpecTradeId, setNewSpecTradeId] = useState("");
    const [newSpecRoleId, setNewSpecRoleId] = useState("");
    const [newCertName, setNewCertName] = useState("");
    const [newCertTradeId, setNewCertTradeId] = useState("");
    const [newCertRoleId, setNewCertRoleId] = useState("");

    // Inline edit hooks
    const tradeEdit = useInlineEdit();
    const roleEdit = useInlineEdit();
    const specEdit = useInlineEdit();
    const certEdit = useInlineEdit();

    // CSV Import
    const [importFile, setImportFile] = useState<File | null>(null);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [csvData, setCsvData] = useState<any[]>([]);
    const [mapping, setMapping] = useState({ trade: "", role: "", specialty: "", certification: "" });
    const [importing, setImporting] = useState(false);

    const trades = data?.trades?.filter((t: any) => t.is_active !== false) || [];
    const roles = data?.roles?.filter((r: any) => r.is_active !== false) || [];
    const specialties = data?.specialties?.filter((s: any) => s.is_active !== false) || [];
    const certs = data?.certifications?.filter((c: any) => c.is_active !== false) || [];

    const filteredRoles = newSpecTradeId ? roles.filter((r: any) => r.trade_id === newSpecTradeId) : roles;
    const certFilteredRoles = newCertTradeId ? roles.filter((r: any) => r.trade_id === newCertTradeId) : roles;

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

    const saveEdit = async (type: string, id: string, name: string, editHook: ReturnType<typeof useInlineEdit>) => {
        if (!name.trim()) return;
        await apiCall("update", type, { id, name: name.trim() });
        editHook.cancelEdit();
    };

    if (isLoading) return (
        <div className="flex items-center justify-center py-12">
            <Loader2 className="animate-spin h-6 w-6 text-text-tertiary mr-2" />
            <span className="text-text-secondary text-sm">Loading catalog...</span>
        </div>
    );

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImportFile(file);
        Papa.parse(file, { header: true, skipEmptyLines: true, complete: handleParseResult });
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const text = e.clipboardData.getData("Text");
        if (!text.trim()) return;
        Papa.parse(text, { header: true, skipEmptyLines: true, complete: handleParseResult });
    };

    const handleParseResult = (results: any) => {
        const headers = results.meta.fields || [];
        if (headers.length === 0) { toast({ title: "Invalid Data", description: "Could not parse headers.", variant: "destructive" }); return; }
        setCsvHeaders(headers);
        setCsvData(results.data);
        const newMapping = { trade: "", role: "", specialty: "", certification: "" };
        headers.forEach((h: string) => {
            const lower = h.toLowerCase();
            if (!newMapping.trade && (lower === "trade" || lower.includes("trade"))) newMapping.trade = h;
            else if (!newMapping.role && (lower === "role" || lower.includes("role") || lower.includes("title"))) newMapping.role = h;
            else if (!newMapping.specialty && (lower === "specialty" || lower.includes("special") || lower.includes("skill"))) newMapping.specialty = h;
            else if (!newMapping.certification && (lower === "certification" || lower.includes("cert") || lower.includes("license"))) newMapping.certification = h;
        });
        setMapping(newMapping);
    };

    const handleImport = async () => {
        if (!mapping.trade && !mapping.role && !mapping.specialty && !mapping.certification) {
            toast({ title: "Mapping Required", description: "Please map at least one column.", variant: "destructive" });
            return;
        }
        setImporting(true);
        try {
            const res = await fetch("/api/admin/import-catalog", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ data: csvData, mapping }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Failed to import");
            await mutate();
            toast({ title: "Import Successful", description: `Imported ${result.insertedTrades || 0} trades, ${result.insertedRoles || 0} roles, ${result.insertedSpecialties || 0} specialties, and ${result.insertedCerts || 0} certifications.`, variant: "success" as any });
            setImportFile(null); setCsvHeaders([]); setCsvData([]);
        } catch (e: any) {
            toast({ title: "Import Failed", description: e.message, variant: "destructive" });
        } finally {
            setImporting(false);
        }
    };

    // ── Shared: inline name cell ─────────────────────────────────────────────
    const NameCell = ({ id, name, editHook, type }: { id: string; name: string; editHook: ReturnType<typeof useInlineEdit>; type: string }) => {
        if (editHook.editingId === id) {
            return (
                <div className="flex items-center gap-1.5 flex-1 mr-2">
                    <Input
                        autoFocus
                        value={editHook.editValue}
                        onChange={e => editHook.setEditValue(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === "Enter") saveEdit(type, id, editHook.editValue, editHook);
                            if (e.key === "Escape") editHook.cancelEdit();
                        }}
                        className="h-7 text-sm py-0 px-2"
                    />
                    <button
                        onClick={() => saveEdit(type, id, editHook.editValue, editHook)}
                        className="p-1 rounded text-green-600 hover:bg-green-50 disabled:opacity-40"
                        disabled={saving}
                    ><Check size={13} /></button>
                    <button
                        onClick={editHook.cancelEdit}
                        className="p-1 rounded text-gray-400 hover:bg-gray-100"
                    ><X size={13} /></button>
                </div>
            );
        }
        return <span className="font-medium text-gray-900 text-sm">{name}</span>;
    };

    // ── Shared: action buttons (edit + delete) ────────────────────────────────
    const ItemActions = ({ id, name, type, editHook, onDelete, extra }: {
        id: string; name: string; type: string;
        editHook: ReturnType<typeof useInlineEdit>;
        onDelete: () => void;
        extra?: React.ReactNode;
    }) => (
        <div className="flex items-center gap-0.5 shrink-0">
            {extra}
            {editHook.editingId !== id && (
                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-blue-600 hover:bg-blue-50 h-7 w-7 p-0"
                    onClick={() => editHook.startEdit(id, name)} disabled={saving} title="Edit name">
                    <Pencil size={13} />
                </Button>
            )}
            <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0"
                onClick={onDelete} disabled={saving} title="Delete">
                <Trash2 size={13} />
            </Button>
        </div>
    );

    return (
        <Tabs defaultValue="trades" className="space-y-6">
            <TabsList>
                <TabsTrigger value="trades"><Briefcase size={14} className="mr-1.5" />Trades</TabsTrigger>
                <TabsTrigger value="roles"><Tag size={14} className="mr-1.5" />Roles</TabsTrigger>
                <TabsTrigger value="specialties"><ChevronRight size={14} className="mr-1.5" />Specialties</TabsTrigger>
                <TabsTrigger value="certs"><ShieldCheck size={14} className="mr-1.5" />Certifications</TabsTrigger>
                <TabsTrigger value="import"><UploadCloud size={14} className="mr-1.5" />Import Data</TabsTrigger>
            </TabsList>

            {/* ── TRADES ── */}
            <TabsContent value="trades">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 py-3 px-5 flex flex-row items-center justify-end">
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input placeholder="Search trades..." className="pl-9 h-9" value={tradeSearchQuery} onChange={e => setTradeSearchQuery(e.target.value)} />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <div className="flex gap-2">
                            <Input
                                placeholder="New trade name (e.g. Electrical)"
                                value={newTrade}
                                onChange={e => setNewTrade(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter" && newTrade.trim()) { apiCall("create", "trade", { name: newTrade.trim() }); setNewTrade(""); } }}
                            />
                            <Button onClick={() => { if (newTrade.trim()) { apiCall("create", "trade", { name: newTrade.trim() }); setNewTrade(""); } }}
                                disabled={saving || !newTrade.trim()} className="bg-primary hover:bg-primary/90 shrink-0">
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {(() => {
                                const filtered = tradeSearchQuery
                                    ? trades.filter((t: any) => t.name.toLowerCase().includes(tradeSearchQuery.toLowerCase()))
                                    : trades;
                                if (filtered.length === 0) return <p className="text-sm text-text-tertiary text-center py-6">No trades found.</p>;
                                return filtered.map((t: any) => (
                                    <div
                                        key={t.id}
                                        draggable
                                        onDragStart={() => setDraggedTradeId(t.id)}
                                        onDragOver={e => e.preventDefault()}
                                        onDrop={e => {
                                            e.preventDefault();
                                            if (!draggedTradeId || draggedTradeId === t.id) return;
                                            const fromIdx = filtered.findIndex((x: any) => x.id === draggedTradeId);
                                            const toIdx = filtered.findIndex((x: any) => x.id === t.id);
                                            if (fromIdx !== -1 && toIdx !== -1) {
                                                const reordered = [...filtered];
                                                const [moved] = reordered.splice(fromIdx, 1);
                                                reordered.splice(toIdx, 0, moved);
                                                apiCall("reorder", "trade", { items: reordered.map((x: any, i: number) => ({ id: x.id, display_order: i })) });
                                            }
                                            setDraggedTradeId(null);
                                        }}
                                        onDragEnd={() => setDraggedTradeId(null)}
                                        className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedTradeId === t.id ? "border-primary opacity-50" : "border-transparent"}`}
                                    >
                                        <div className="flex items-center gap-2 flex-1 min-w-0">
                                            <GripVertical size={14} className="text-gray-400 shrink-0" />
                                            <button
                                                onClick={() => apiCall("toggle_favorite", "trade", { id: t.id, is_favorite: !t.is_favorite })}
                                                disabled={saving}
                                                className={`p-1 rounded-full transition-colors shrink-0 ${t.is_favorite ? "text-yellow-500 hover:bg-yellow-50" : "text-gray-300 hover:text-gray-500 hover:bg-gray-100"}`}
                                                title={t.is_favorite ? "Remove from favorites" : "Mark as favorite"}
                                            >
                                                <Star size={14} fill={t.is_favorite ? "currentColor" : "none"} />
                                            </button>
                                            <Briefcase size={13} className="text-text-tertiary shrink-0" />
                                            <NameCell id={t.id} name={t.name} editHook={tradeEdit} type="trade" />
                                            {tradeEdit.editingId !== t.id && (
                                                <Badge variant="outline" className="text-[10px] shrink-0">
                                                    {roles.filter((r: any) => r.trade_id === t.id).length} roles
                                                </Badge>
                                            )}
                                        </div>
                                        <ItemActions
                                            id={t.id} name={t.name} type="trade" editHook={tradeEdit}
                                            onDelete={() => apiCall("delete", "trade", { id: t.id })}
                                        />
                                    </div>
                                ));
                            })()}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── ROLES ── */}
            <TabsContent value="roles">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 py-3 px-5 flex flex-row items-center justify-end">
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input placeholder="Search roles..." className="pl-9 h-9" value={roleSearchQuery} onChange={e => setRoleSearchQuery(e.target.value)} />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <div className="flex gap-2">
                            <Select value={newRoleTradeId} onValueChange={setNewRoleTradeId}>
                                <SelectTrigger className="w-48 shrink-0"><SelectValue placeholder="Select Trade" /></SelectTrigger>
                                <SelectContent>{trades.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                            </Select>
                            <Input placeholder="Role name (e.g. Journeyman Electrician)" value={newRoleName} onChange={e => setNewRoleName(e.target.value)} />
                            <Button onClick={() => { if (newRoleName.trim() && newRoleTradeId) { apiCall("create", "role", { name: newRoleName.trim(), trade_id: newRoleTradeId }); setNewRoleName(""); } }}
                                disabled={saving || !newRoleName.trim() || !newRoleTradeId} className="bg-primary hover:bg-primary/90 shrink-0">
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        <div className="space-y-4">
                            {trades.map((t: any) => {
                                const tradeRoles = roles.filter((r: any) => r.trade_id === t.id);
                                const filtered = roleSearchQuery
                                    ? tradeRoles.filter((r: any) => r.name.toLowerCase().includes(roleSearchQuery.toLowerCase()))
                                    : tradeRoles;
                                if (filtered.length === 0) return null;
                                return (
                                    <div key={t.id}>
                                        <p className="text-xs font-bold text-text-tertiary tracking-wider mb-2">{t.name}</p>
                                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                                            {filtered.map((r: any) => (
                                                <div
                                                    key={r.id}
                                                    draggable
                                                    onDragStart={() => setDraggedRoleId(r.id)}
                                                    onDragOver={e => e.preventDefault()}
                                                    onDrop={e => {
                                                        e.preventDefault();
                                                        if (!draggedRoleId || draggedRoleId === r.id) return;
                                                        const fromIdx = tradeRoles.findIndex((x: any) => x.id === draggedRoleId);
                                                        const toIdx = tradeRoles.findIndex((x: any) => x.id === r.id);
                                                        if (fromIdx !== -1 && toIdx !== -1) {
                                                            const reordered = [...tradeRoles];
                                                            const [moved] = reordered.splice(fromIdx, 1);
                                                            reordered.splice(toIdx, 0, moved);
                                                            apiCall("reorder", "role", { items: reordered.map((x: any, i: number) => ({ id: x.id, display_order: i })) });
                                                        }
                                                        setDraggedRoleId(null);
                                                    }}
                                                    onDragEnd={() => setDraggedRoleId(null)}
                                                    className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedRoleId === r.id ? "border-primary opacity-50" : "border-transparent"}`}
                                                >
                                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                                        <GripVertical size={14} className="text-gray-400 shrink-0" />
                                                        <NameCell id={r.id} name={r.name} editHook={roleEdit} type="role" />
                                                    </div>
                                                    <ItemActions id={r.id} name={r.name} type="role" editHook={roleEdit}
                                                        onDelete={() => apiCall("delete", "role", { id: r.id })} />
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

            {/* ── SPECIALTIES ── */}
            <TabsContent value="specialties">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 py-3 px-5 flex flex-row items-center justify-end">
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input placeholder="Search specialties..." className="pl-9 h-9" value={specSearchQuery} onChange={e => setSpecSearchQuery(e.target.value)} />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <div className="flex gap-2 flex-wrap">
                            <Select value={newSpecTradeId} onValueChange={v => { setNewSpecTradeId(v); setNewSpecRoleId(""); }}>
                                <SelectTrigger className="w-40 shrink-0"><SelectValue placeholder="Trade" /></SelectTrigger>
                                <SelectContent>{trades.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                            </Select>
                            <Select value={newSpecRoleId} onValueChange={setNewSpecRoleId} disabled={filteredRoles.length === 0}>
                                <SelectTrigger className="w-48 shrink-0"><SelectValue placeholder="Role (required)" /></SelectTrigger>
                                <SelectContent>{filteredRoles.map((r: any) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                            </Select>
                            <Input placeholder="Specialty name" value={newSpecName} onChange={e => setNewSpecName(e.target.value)} className="flex-1 min-w-[160px]" />
                            <Button onClick={() => { if (newSpecName.trim() && newSpecTradeId && newSpecRoleId) { apiCall("create", "specialty", { name: newSpecName.trim(), trade_id: newSpecTradeId, role_id: newSpecRoleId }); setNewSpecName(""); } }}
                                disabled={saving || !newSpecName.trim() || !newSpecTradeId || !newSpecRoleId} className="bg-primary hover:bg-primary/90 shrink-0">
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {(() => {
                                const filtered = specSearchQuery
                                    ? specialties.filter((s: any) => s.name.toLowerCase().includes(specSearchQuery.toLowerCase()))
                                    : specialties;
                                if (filtered.length === 0) return <p className="text-sm text-text-tertiary text-center py-6">No specialties found.</p>;
                                return filtered.map((s: any) => {
                                    const trade = trades.find((t: any) => t.id === s.trade_id);
                                    const role = roles.find((r: any) => r.id === s.role_id);
                                    return (
                                        <div
                                            key={s.id}
                                            draggable
                                            onDragStart={() => setDraggedSpecId(s.id)}
                                            onDragOver={e => e.preventDefault()}
                                            onDrop={e => {
                                                e.preventDefault();
                                                if (!draggedSpecId || draggedSpecId === s.id) return;
                                                const fromIdx = filtered.findIndex((x: any) => x.id === draggedSpecId);
                                                const toIdx = filtered.findIndex((x: any) => x.id === s.id);
                                                if (fromIdx !== -1 && toIdx !== -1) {
                                                    const reordered = [...filtered];
                                                    const [moved] = reordered.splice(fromIdx, 1);
                                                    reordered.splice(toIdx, 0, moved);
                                                    apiCall("reorder", "specialty", { items: reordered.map((x: any, i: number) => ({ id: x.id, display_order: i })) });
                                                }
                                                setDraggedSpecId(null);
                                            }}
                                            onDragEnd={() => setDraggedSpecId(null)}
                                            className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedSpecId === s.id ? "border-primary opacity-50" : "border-transparent"}`}
                                        >
                                            <div className="flex items-center gap-2 flex-1 min-w-0">
                                                <GripVertical size={14} className="text-gray-400 shrink-0" />
                                                <div className="min-w-0">
                                                    <NameCell id={s.id} name={s.name} editHook={specEdit} type="specialty" />
                                                    {specEdit.editingId !== s.id && (
                                                        <p className="text-xs text-text-tertiary mt-0.5">{trade?.name}{role ? ` › ${role.name}` : ""}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <ItemActions id={s.id} name={s.name} type="specialty" editHook={specEdit}
                                                onDelete={() => apiCall("delete", "specialty", { id: s.id })} />
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── CERTIFICATIONS ── */}
            <TabsContent value="certs">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 py-3 px-5 flex flex-row items-center justify-end">
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input placeholder="Search certifications..." className="pl-9 h-9" value={certSearchQuery} onChange={e => setCertSearchQuery(e.target.value)} />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <div className="flex gap-2 flex-wrap">
                            <Select value={newCertTradeId} onValueChange={v => { setNewCertTradeId(v); setNewCertRoleId(""); }}>
                                <SelectTrigger className="w-40 shrink-0"><SelectValue placeholder="Trade" /></SelectTrigger>
                                <SelectContent>{trades.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                            </Select>
                            <Select value={newCertRoleId} onValueChange={setNewCertRoleId} disabled={certFilteredRoles.length === 0}>
                                <SelectTrigger className="w-48 shrink-0"><SelectValue placeholder="Role (required)" /></SelectTrigger>
                                <SelectContent>{certFilteredRoles.map((r: any) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                            </Select>
                            <Input placeholder="Certification name (e.g. OSHA 10)" value={newCertName} onChange={e => setNewCertName(e.target.value)} className="flex-1 min-w-[160px]" />
                            <Button onClick={() => { if (newCertName.trim() && newCertTradeId && newCertRoleId) { apiCall("create", "certification", { name: newCertName.trim(), trade_id: newCertTradeId, role_id: newCertRoleId }); setNewCertName(""); } }}
                                disabled={saving || !newCertName.trim() || !newCertTradeId || !newCertRoleId} className="bg-primary hover:bg-primary/90 shrink-0">
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {(() => {
                                const filtered = certSearchQuery
                                    ? certs.filter((c: any) => c.name.toLowerCase().includes(certSearchQuery.toLowerCase()))
                                    : certs;
                                if (filtered.length === 0) return <p className="text-sm text-text-tertiary text-center py-6">No certifications found.</p>;
                                return filtered.map((c: any) => {
                                    const trade = trades.find((t: any) => t.id === c.trade_id);
                                    const role = roles.find((r: any) => r.id === c.role_id);
                                    return (
                                        <div
                                            key={c.id}
                                            draggable
                                            onDragStart={() => setDraggedCertId(c.id)}
                                            onDragOver={e => e.preventDefault()}
                                            onDrop={e => {
                                                e.preventDefault();
                                                if (!draggedCertId || draggedCertId === c.id) return;
                                                const fromIdx = certs.findIndex((x: any) => x.id === draggedCertId);
                                                const toIdx = certs.findIndex((x: any) => x.id === c.id);
                                                if (fromIdx !== -1 && toIdx !== -1) {
                                                    const reordered = [...certs];
                                                    const [moved] = reordered.splice(fromIdx, 1);
                                                    reordered.splice(toIdx, 0, moved);
                                                    apiCall("reorder", "certification", { items: reordered.map((x: any, i: number) => ({ id: x.id, display_order: i })) });
                                                }
                                                setDraggedCertId(null);
                                            }}
                                            onDragEnd={() => setDraggedCertId(null)}
                                            className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedCertId === c.id ? "border-primary opacity-50" : "border-transparent"}`}
                                        >
                                            <div className="flex items-center gap-2 flex-1 min-w-0">
                                                <GripVertical size={14} className="text-gray-400 shrink-0" />
                                                <div className="min-w-0">
                                                    <NameCell id={c.id} name={c.name} editHook={certEdit} type="certification" />
                                                    {certEdit.editingId !== c.id && (
                                                        <p className="text-xs text-text-tertiary mt-0.5">{trade?.name}{role ? ` › ${role.name}` : ""}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <ItemActions id={c.id} name={c.name} type="certification" editHook={certEdit}
                                                onDelete={() => apiCall("delete", "certification", { id: c.id })} />
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── IMPORT ── */}
            <TabsContent value="import">
                <Card className="shadow-sm border-card-border">
                    <CardContent className="p-6 space-y-6">
                        {!csvHeaders.length ? (
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Upload CSV File</label>
                                    <input type="file" accept=".csv" onChange={handleFileUpload} className="block text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary/5 file:text-primary hover:file:bg-primary/10" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Or Paste CSV / Tab-separated Data</label>
                                    <textarea
                                        className="w-full h-48 border border-card-border rounded-lg p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
                                        placeholder={"Trade,Role,Specialty,Certification\nElectrical,Journeyman,Panel Wiring,OSHA 10"}
                                        onPaste={handlePaste}
                                        readOnly
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <p className="text-sm text-text-secondary">{csvData.length} rows loaded. Map your CSV columns below.</p>
                                <div className="grid grid-cols-2 gap-4">
                                    {(["trade", "role", "specialty", "certification"] as const).map(field => (
                                        <div key={field}>
                                            <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wide mb-1.5">{field}</label>
                                            <Select value={mapping[field]} onValueChange={v => setMapping(m => ({ ...m, [field]: v }))}>
                                                <SelectTrigger><SelectValue placeholder="— skip —" /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="">— skip —</SelectItem>
                                                    {csvHeaders.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex gap-3 pt-2">
                                    <Button onClick={handleImport} disabled={importing} className="bg-primary hover:bg-primary/90">
                                        {importing ? <><Loader2 size={14} className="animate-spin mr-2" />Importing...</> : <><UploadCloud size={14} className="mr-2" />Import Data</>}
                                    </Button>
                                    <Button variant="outline" onClick={() => { setCsvHeaders([]); setCsvData([]); setImportFile(null); }}>Reset</Button>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
    );
}
