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
    Plus, Trash2, Loader2, ChevronRight, Award, Briefcase, Tag, ShieldCheck, UploadCloud, Star, ArrowUp, ArrowDown, GripVertical, Search
} from "lucide-react";
import Papa from "papaparse";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";

export function TradesManagement() {
    const { toast } = useToast();
    const { data, mutate, isLoading } = useSWR("/api/admin/trades", fetcher, { revalidateOnFocus: false });
    const [saving, setSaving] = useState(false);
    const [draggedRoleId, setDraggedRoleId] = useState<string | null>(null);
    const [draggedSpecId, setDraggedSpecId] = useState<string | null>(null);
    const [draggedCertId, setDraggedCertId] = useState<string | null>(null);
    const [roleSearchQuery, setRoleSearchQuery] = useState("");
    const [tradeSearchQuery, setTradeSearchQuery] = useState("");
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

    // CSV Import State
    const [importFile, setImportFile] = useState<File | null>(null);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [csvData, setCsvData] = useState<any[]>([]);
    const [mapping, setMapping] = useState({
        trade: "",
        role: "",
        specialty: "",
        certification: ""
    });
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
        
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: handleParseResult
        });
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const text = e.clipboardData.getData("Text");
        if (!text.trim()) return;
        
        Papa.parse(text, {
            header: true,
            skipEmptyLines: true,
            complete: handleParseResult
        });
    };

    const handleParseResult = (results: any) => {
        const headers = results.meta.fields || [];
        if (headers.length === 0) {
            toast({ title: "Invalid Data", description: "Could not parse headers from the pasted data.", variant: "destructive" });
            return;
        }
        setCsvHeaders(headers);
        setCsvData(results.data);
        
        // Auto-map logic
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
            toast({ title: "Mapping Required", description: "Please map at least one column to import data.", variant: "destructive" });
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
            toast({ 
                title: "Import Successful", 
                description: `Imported ${result.insertedTrades || 0} trades, ${result.insertedRoles || 0} roles, ${result.insertedSpecialties || 0} specialties, and ${result.insertedCerts || 0} certifications.`,
                variant: "success" as any
            });
            // Reset state
            setImportFile(null);
            setCsvHeaders([]);
            setCsvData([]);
        } catch (e: any) {
            toast({ title: "Import Failed", description: e.message, variant: "destructive" });
        } finally {
            setImporting(false);
        }
    };

    return (
        <Tabs defaultValue="trades" className="space-y-6">
            <TabsList>
                <TabsTrigger value="trades"><Briefcase size={14} className="mr-1.5" />Trades</TabsTrigger>
                <TabsTrigger value="roles"><Tag size={14} className="mr-1.5" />Roles</TabsTrigger>
                <TabsTrigger value="specialties"><ChevronRight size={14} className="mr-1.5" />Specialties</TabsTrigger>
                <TabsTrigger value="certs"><ShieldCheck size={14} className="mr-1.5" />Certifications</TabsTrigger>
                <TabsTrigger value="import"><UploadCloud size={14} className="mr-1.5" />Import Data</TabsTrigger>
            </TabsList>

            {/* ── Trades ── */}
            <TabsContent value="trades">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Manage Trades</CardTitle>
                            <p className="text-sm text-text-secondary">{trades.length} active trades in the system.</p>
                        </div>
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input 
                                placeholder="Search trades..." 
                                className="pl-9 h-9"
                                value={tradeSearchQuery}
                                onChange={e => setTradeSearchQuery(e.target.value)}
                            />
                        </div>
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
                            <Button onClick={() => { if (newTrade.trim()) { apiCall("create", "trade", { name: newTrade.trim() }); setNewTrade(""); } }}
                                disabled={saving || !newTrade.trim()}
                                className="bg-primary hover:bg-primary/90 shrink-0"
                            >
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        {/* List */}
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {(() => {
                                const filteredTrades = tradeSearchQuery 
                                    ? trades.filter((t: any) => t.name.toLowerCase().includes(tradeSearchQuery.toLowerCase()))
                                    : trades;
                                
                                if (filteredTrades.length === 0) return <p className="text-sm text-text-tertiary text-center py-6">No trades found.</p>;
                                
                                return filteredTrades.map((t: any) => (
                                    <div key={t.id} className="flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50">
                                    <div className="flex items-center gap-2">
                                        <button 
                                            onClick={() => apiCall("toggle_favorite", "trade", { id: t.id, is_favorite: !t.is_favorite })}
                                            disabled={saving}
                                            className={`p-1 rounded-full transition-colors ${t.is_favorite ? 'text-yellow-500 hover:bg-yellow-50' : 'text-gray-300 hover:text-gray-500 hover:bg-gray-100'}`}
                                            title={t.is_favorite ? "Remove from favorites" : "Mark as favorite (shows at top)"}
                                        >
                                            <Star size={16} fill={t.is_favorite ? "currentColor" : "none"} />
                                        </button>
                                        <Briefcase size={14} className="text-text-tertiary ml-1" />
                                        <span className="font-medium text-gray-900 text-sm">{t.name}</span>
                                        <Badge variant="outline" className="text-[10px]">
                                            {roles.filter((r: any) => r.trade_id === t.id).length} roles
                                        </Badge>
                                    </div>
                                    <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0" onClick={() => apiCall("delete", "trade", { id: t.id })}
                                        disabled={saving}
                                    >
                                        <Trash2 size={13} />
                                    </Button>
                                </div>
                                ));
                            })()}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── Roles ── */}
            <TabsContent value="roles">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Manage Roles</CardTitle>
                            <p className="text-sm text-text-secondary">{roles.length} active roles across all trades.</p>
                        </div>
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input 
                                placeholder="Search roles..." 
                                className="pl-9 h-9"
                                value={roleSearchQuery}
                                onChange={e => setRoleSearchQuery(e.target.value)}
                            />
                        </div>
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
                            <Button onClick={() => {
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
                                const filteredRoles = roleSearchQuery 
                                    ? tradeRoles.filter((r: any) => r.name.toLowerCase().includes(roleSearchQuery.toLowerCase()))
                                    : tradeRoles;

                                if (filteredRoles.length === 0) return null;
                                return (
                                    <div key={t.id}>
                                        <p className="text-xs font-bold text-text-tertiary tracking-wider mb-2">{t.name}</p>
                                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                                            {filteredRoles.map((r: any) => (
                                                <div 
                                                    key={r.id} 
                                                    draggable 
                                                    onDragStart={() => setDraggedRoleId(r.id)}
                                                    onDragOver={(e) => e.preventDefault()}
                                                    onDrop={(e) => {
                                                        e.preventDefault();
                                                        if (!draggedRoleId || draggedRoleId === r.id) return;
                                                        
                                                        const fromIdx = tradeRoles.findIndex((role: any) => role.id === draggedRoleId);
                                                        const toIdx = tradeRoles.findIndex((role: any) => role.id === r.id);
                                                        
                                                        if (fromIdx !== -1 && toIdx !== -1) {
                                                            const newRoles = [...tradeRoles];
                                                            const [movedRole] = newRoles.splice(fromIdx, 1);
                                                            newRoles.splice(toIdx, 0, movedRole);
                                                            
                                                            const updated = newRoles.map((role, i) => ({ id: role.id, display_order: i }));
                                                            apiCall("reorder", "role", { items: updated });
                                                        }
                                                        setDraggedRoleId(null);
                                                    }}
                                                    onDragEnd={() => setDraggedRoleId(null)}
                                                    className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedRoleId === r.id ? 'border-primary opacity-50' : 'border-transparent'}`}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <GripVertical size={14} className="text-gray-400" />
                                                        <span className="font-medium text-gray-900 text-sm">{r.name}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1">
                                                        <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700 h-7 w-7 p-0" 
                                                            disabled={saving || tradeRoles.indexOf(r) === 0}
                                                            onClick={() => {
                                                                const idx = tradeRoles.indexOf(r);
                                                                const newRoles = [...tradeRoles];
                                                                [newRoles[idx-1], newRoles[idx]] = [newRoles[idx], newRoles[idx-1]];
                                                                const updated = newRoles.map((role, i) => ({ id: role.id, display_order: i }));
                                                                apiCall("reorder", "role", { items: updated });
                                                            }}
                                                        >
                                                            <ArrowUp size={14} />
                                                        </Button>
                                                        <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700 h-7 w-7 p-0" 
                                                            disabled={saving || tradeRoles.indexOf(r) === tradeRoles.length - 1}
                                                            onClick={() => {
                                                                const idx = tradeRoles.indexOf(r);
                                                                const newRoles = [...tradeRoles];
                                                                [newRoles[idx+1], newRoles[idx]] = [newRoles[idx], newRoles[idx+1]];
                                                                const updated = newRoles.map((role, i) => ({ id: role.id, display_order: i }));
                                                                apiCall("reorder", "role", { items: updated });
                                                            }}
                                                        >
                                                            <ArrowDown size={14} />
                                                        </Button>
                                                        <div className="w-px h-4 bg-gray-200 mx-1"></div>
                                                        <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0" onClick={() => apiCall("delete", "role", { id: r.id })}
                                                            disabled={saving}
                                                        >
                                                            <Trash2 size={13} />
                                                        </Button>
                                                    </div>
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
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Manage Specialties</CardTitle>
                            <p className="text-sm text-text-secondary">{specialties.length} active specialties in the system.</p>
                        </div>
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input 
                                placeholder="Search specialties..." 
                                className="pl-9 h-9"
                                value={specSearchQuery}
                                onChange={e => setSpecSearchQuery(e.target.value)}
                            />
                        </div>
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
                            <Button onClick={() => {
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
                            {(() => {
                                const filteredSpecs = specSearchQuery
                                    ? specialties.filter((s: any) => s.name.toLowerCase().includes(specSearchQuery.toLowerCase()))
                                    : specialties;
                                    
                                if (filteredSpecs.length === 0) return <p className="text-sm text-text-tertiary text-center py-6">No specialties found.</p>;
                                
                                return filteredSpecs.map((s: any) => {
                                    const trade = trades.find((t: any) => t.id === s.trade_id);
                                    const role = roles.find((r: any) => r.id === s.role_id);
                                    return (
                                        <div 
                                            key={s.id} 
                                            draggable 
                                            onDragStart={() => setDraggedSpecId(s.id)}
                                            onDragOver={(e) => e.preventDefault()}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                if (!draggedSpecId || draggedSpecId === s.id) return;
                                                const fromIdx = filteredSpecs.findIndex((x: any) => x.id === draggedSpecId);
                                                const toIdx = filteredSpecs.findIndex((x: any) => x.id === s.id);
                                                if (fromIdx !== -1 && toIdx !== -1) {
                                                    const newSpecs = [...filteredSpecs];
                                                    const [moved] = newSpecs.splice(fromIdx, 1);
                                                    newSpecs.splice(toIdx, 0, moved);
                                                    const updated = newSpecs.map((x, i) => ({ id: x.id, display_order: i }));
                                                    apiCall("reorder", "specialty", { items: updated });
                                                }
                                                setDraggedSpecId(null);
                                            }}
                                            onDragEnd={() => setDraggedSpecId(null)}
                                            className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedSpecId === s.id ? 'border-primary opacity-50' : 'border-transparent'}`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <GripVertical size={14} className="text-gray-400 shrink-0" />
                                                <div>
                                                    <span className="font-medium text-gray-900 text-sm">{s.name}</span>
                                                    <p className="text-xs text-text-tertiary mt-0.5">
                                                        {trade?.name}{role ? ` › ${role.name}` : ""}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700 h-7 w-7 p-0" 
                                                    disabled={saving || filteredSpecs.indexOf(s) === 0}
                                                    onClick={() => {
                                                        const idx = filteredSpecs.indexOf(s);
                                                        const newSpecs = [...filteredSpecs];
                                                        [newSpecs[idx-1], newSpecs[idx]] = [newSpecs[idx], newSpecs[idx-1]];
                                                        const updated = newSpecs.map((x, i) => ({ id: x.id, display_order: i }));
                                                        apiCall("reorder", "specialty", { items: updated });
                                                    }}
                                                >
                                                    <ArrowUp size={14} />
                                                </Button>
                                                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700 h-7 w-7 p-0" 
                                                    disabled={saving || filteredSpecs.indexOf(s) === filteredSpecs.length - 1}
                                                    onClick={() => {
                                                        const idx = filteredSpecs.indexOf(s);
                                                        const newSpecs = [...filteredSpecs];
                                                        [newSpecs[idx+1], newSpecs[idx]] = [newSpecs[idx], newSpecs[idx+1]];
                                                        const updated = newSpecs.map((x, i) => ({ id: x.id, display_order: i }));
                                                        apiCall("reorder", "specialty", { items: updated });
                                                    }}
                                                >
                                                    <ArrowDown size={14} />
                                                </Button>
                                                <div className="w-px h-4 bg-gray-200 mx-1"></div>
                                                <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0" onClick={() => apiCall("delete", "specialty", { id: s.id })}
                                                    disabled={saving}
                                                >
                                                    <Trash2 size={13} />
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── Certifications ── */}
            <TabsContent value="certs">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">System Certifications</CardTitle>
                            <p className="text-sm text-text-secondary">{certs.length} certifications available platform-wide.</p>
                        </div>
                        <div className="relative w-64">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input 
                                placeholder="Search certifications..." 
                                className="pl-9 h-9"
                                value={certSearchQuery}
                                onChange={e => setCertSearchQuery(e.target.value)}
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                        {/* Add new */}
                        <div className="flex gap-2 flex-wrap">
                            <Select value={newCertTradeId} onValueChange={v => { setNewCertTradeId(v); setNewCertRoleId(""); }}>
                                <SelectTrigger className="w-40 shrink-0">
                                    <SelectValue placeholder="Trade" />
                                </SelectTrigger>
                                <SelectContent>
                                    {trades.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Select value={newCertRoleId} onValueChange={setNewCertRoleId} disabled={certFilteredRoles.length === 0}>
                                <SelectTrigger className="w-48 shrink-0">
                                    <SelectValue placeholder="Role (required)" />
                                </SelectTrigger>
                                <SelectContent>
                                    {certFilteredRoles.map((r: any) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Input
                                placeholder="Certification name (e.g. OSHA 10)"
                                value={newCertName}
                                onChange={e => setNewCertName(e.target.value)}
                                className="flex-1 min-w-[160px]"
                            />
                            <Button onClick={() => {
                                    if (newCertName.trim() && newCertTradeId && newCertRoleId) {
                                        apiCall("create", "certification", {
                                            name: newCertName.trim(),
                                            trade_id: newCertTradeId,
                                            role_id: newCertRoleId,
                                        });
                                        setNewCertName("");
                                    }
                                }}
                                disabled={saving || !newCertName.trim() || !newCertTradeId || !newCertRoleId}
                                className="bg-primary hover:bg-primary/90 shrink-0"
                            >
                                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            </Button>
                        </div>
                        {/* List */}
                        <div className="divide-y divide-table-border rounded-lg border border-card-border overflow-hidden">
                            {(() => {
                                const filteredCerts = certSearchQuery
                                    ? certs.filter((c: any) => c.name.toLowerCase().includes(certSearchQuery.toLowerCase()))
                                    : certs;
                                
                                if (filteredCerts.length === 0) return <p className="text-sm text-text-tertiary text-center py-6">No certifications found.</p>;
                                
                                return filteredCerts.map((c: any) => {
                                    const trade = trades.find((t: any) => t.id === c.trade_id);
                                    const role = roles.find((r: any) => r.id === c.role_id);
                                    return (
                                        <div 
                                            key={c.id} 
                                            draggable 
                                            onDragStart={() => setDraggedCertId(c.id)}
                                            onDragOver={(e) => e.preventDefault()}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                if (!draggedCertId || draggedCertId === c.id) return;
                                                const fromIdx = certs.findIndex((x: any) => x.id === draggedCertId);
                                                const toIdx = certs.findIndex((x: any) => x.id === c.id);
                                                if (fromIdx !== -1 && toIdx !== -1) {
                                                    const newCerts = [...certs];
                                                    const [moved] = newCerts.splice(fromIdx, 1);
                                                    newCerts.splice(toIdx, 0, moved);
                                                    const updated = newCerts.map((x, i) => ({ id: x.id, display_order: i }));
                                                    apiCall("reorder", "certification", { items: updated });
                                                }
                                                setDraggedCertId(null);
                                            }}
                                            onDragEnd={() => setDraggedCertId(null)}
                                            className={`flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50 cursor-grab active:cursor-grabbing border-l-2 ${draggedCertId === c.id ? 'border-primary opacity-50' : 'border-transparent'}`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <GripVertical size={14} className="text-gray-400 shrink-0" />
                                                <div>
                                                    <span className="font-medium text-gray-900 text-sm">{c.name}</span>
                                                    <p className="text-xs text-text-tertiary mt-0.5">
                                                        {trade?.name}{role ? ` › ${role.name}` : ""}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700 h-7 w-7 p-0" 
                                                    disabled={saving || certs.indexOf(c) === 0}
                                                    onClick={() => {
                                                        const idx = certs.indexOf(c);
                                                        const newCerts = [...certs];
                                                        [newCerts[idx-1], newCerts[idx]] = [newCerts[idx], newCerts[idx-1]];
                                                        const updated = newCerts.map((x, i) => ({ id: x.id, display_order: i }));
                                                        apiCall("reorder", "certification", { items: updated });
                                                    }}
                                                >
                                                    <ArrowUp size={14} />
                                                </Button>
                                                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700 h-7 w-7 p-0" 
                                                    disabled={saving || certs.indexOf(c) === certs.length - 1}
                                                    onClick={() => {
                                                        const idx = certs.indexOf(c);
                                                        const newCerts = [...certs];
                                                        [newCerts[idx+1], newCerts[idx]] = [newCerts[idx], newCerts[idx+1]];
                                                        const updated = newCerts.map((x, i) => ({ id: x.id, display_order: i }));
                                                        apiCall("reorder", "certification", { items: updated });
                                                    }}
                                                >
                                                    <ArrowDown size={14} />
                                                </Button>
                                                <div className="w-px h-4 bg-gray-200 mx-1"></div>
                                                <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 w-7 p-0" onClick={() => apiCall("delete", "certification", { id: c.id })}
                                                    disabled={saving}
                                                >
                                                    <Trash2 size={13} />
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ── Import Data ── */}
            <TabsContent value="import">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Bulk Import Catalog Data</CardTitle>
                        <p className="text-sm text-text-secondary">Upload a CSV file and map the columns to import Trades, Roles, Specialties, or Certifications.</p>
                    </CardHeader>
                    <CardContent className="p-6 space-y-6">
                        
                        {!csvHeaders.length ? (
                            <div className="space-y-4">
                                <div className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center hover:bg-gray-50 transition-colors">
                                    <UploadCloud className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                                    <h3 className="text-lg font-medium text-gray-900 mb-1">Upload CSV</h3>
                                    <p className="text-sm text-gray-500 mb-4">Upload a .csv file containing your catalog data.</p>
                                    <label className="cursor-pointer inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-950 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2">
                                        Select File
                                        <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
                                    </label>
                                </div>
                                <div className="relative">
                                    <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-gray-200" /></div>
                                    <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-gray-500">Or Paste Raw Data</span></div>
                                </div>
                                <div>
                                    <textarea 
                                        className="w-full min-h-[100px] border border-gray-200 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                                        placeholder="Paste your CSV or Excel data here (Ctrl+V)..."
                                        onPaste={handlePaste}
                                        onChange={(e) => {
                                            // Optional: handle if they type/paste and then we parse it
                                            if (e.target.value.trim().length > 20) {
                                                Papa.parse(e.target.value, { header: true, skipEmptyLines: true, complete: handleParseResult });
                                                e.target.value = "";
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="text-lg font-medium text-gray-900">Map Columns</h3>
                                        <p className="text-sm text-text-secondary">We've auto-mapped columns where possible. Please verify.</p>
                                    </div>
                                    <Button variant="outline" onClick={() => { setCsvHeaders([]); setCsvData([]); setImportFile(null); }}>
                                        Cancel
                                    </Button>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg border border-gray-100">
                                    {[
                                        { key: "trade", label: "Trade Name" },
                                        { key: "role", label: "Role Name" },
                                        { key: "specialty", label: "Specialty Name" },
                                        { key: "certification", label: "Certification Name" }
                                    ].map(field => (
                                        <div key={field.key} className="space-y-1">
                                            <label className="text-sm font-medium text-gray-700">{field.label}</label>
                                            <Select 
                                                value={mapping[field.key as keyof typeof mapping] || "unmapped"} 
                                                onValueChange={(val) => setMapping(prev => ({ ...prev, [field.key]: val === "unmapped" ? "" : val }))}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="-- Not Mapped --" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="unmapped">-- Not Mapped --</SelectItem>
                                                    {csvHeaders.map(h => (
                                                        <SelectItem key={h} value={h}>{h}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                </div>

                                <div className="space-y-3">
                                    <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 text-sm text-blue-800">
                                        <strong>Preview:</strong> You are about to import {csvData.length} rows of data. 
                                        The system will safely merge new items and ignore exact duplicates.
                                    </div>
                                    
                                    {csvData.length > 0 && (
                                        <div className="border border-gray-200 rounded-lg overflow-hidden">
                                            <div className="bg-gray-50 px-4 py-2 border-b border-gray-200 text-xs font-medium text-gray-500 uppercase">
                                                Data Preview (First 5 Rows)
                                            </div>
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-sm text-left text-gray-600">
                                                    <thead className="bg-gray-50 text-xs uppercase text-gray-700">
                                                        <tr>
                                                            {mapping.trade && <th className="px-4 py-3 border-b">Trade</th>}
                                                            {mapping.role && <th className="px-4 py-3 border-b">Role</th>}
                                                            {mapping.specialty && <th className="px-4 py-3 border-b">Specialty</th>}
                                                            {mapping.certification && <th className="px-4 py-3 border-b">Certification</th>}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {csvData.slice(0, 5).map((row, idx) => (
                                                            <tr key={idx} className="border-b last:border-0 hover:bg-gray-50">
                                                                {mapping.trade && <td className="px-4 py-2">{row[mapping.trade]}</td>}
                                                                {mapping.role && <td className="px-4 py-2">{row[mapping.role]}</td>}
                                                                {mapping.specialty && <td className="px-4 py-2">{row[mapping.specialty]}</td>}
                                                                {mapping.certification && <td className="px-4 py-2">{row[mapping.certification]}</td>}
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <Button 
                                    onClick={handleImport} 
                                    disabled={importing || (!mapping.trade && !mapping.role && !mapping.specialty && !mapping.certification)}
                                    className="w-full"
                                >
                                    {importing ? (
                                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing Import...</>
                                    ) : (
                                        <><UploadCloud className="mr-2 h-4 w-4" /> Import Data</>
                                    )}
                                </Button>
                            </div>
                        )}
                        
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
    );
}
