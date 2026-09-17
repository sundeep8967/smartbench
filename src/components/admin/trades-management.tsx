"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import {
    Plus, Trash2, Loader2, ChevronRight, Award, Briefcase, Tag, ShieldCheck,
    UploadCloud, Star, GripVertical, Search, Pencil, Check, X, Settings2,
    Download, ArrowLeft, ArrowRight, Layers, Eye, FileSpreadsheet
} from "lucide-react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// ─── Inline-edit state helper ────────────────────────────────────────────────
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

    // Selected items in 3-pane navigation
    const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
    const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);

    // Search filters for columns
    const [tradeSearch, setTradeSearch] = useState("");
    const [roleSearch, setRoleSearch] = useState("");
    const [specSearch, setSpecSearch] = useState("");
    const [certSearch, setCertSearch] = useState("");

    // Quick add inputs
    const [newTradeName, setNewTradeName] = useState("");
    const [newRoleName, setNewRoleName] = useState("");
    const [newSpecInput, setNewSpecInput] = useState("");
    // One input state per credential type
    const [newCertInputs, setNewCertInputs] = useState<Record<string, string>>({
        license: "", trade_cert: "", training_cert: "", equipment: "", designation: "",
    });

    // Role Details Edit state in Pane 3
    const [editingRoleTitle, setEditingRoleTitle] = useState("");
    const [editingRoleTradeId, setEditingRoleTradeId] = useState("");

    // Global tag manager & Import/Export modals
    const [showGlobalTagsModal, setShowGlobalTagsModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showExportModal, setShowExportModal] = useState(false);
    const [activeExportTab, setActiveExportTab] = useState<"trades" | "roles" | "specialties" | "credentials" | "equipment">("trades");

    // Drag state
    const [draggedTradeId, setDraggedTradeId] = useState<string | null>(null);
    const [draggedRoleId, setDraggedRoleId] = useState<string | null>(null);

    // Inline edit hooks
    const tradeEdit = useInlineEdit();
    const roleEdit = useInlineEdit();
    const globalSpecEdit = useInlineEdit();
    const globalCertEdit = useInlineEdit();

    // CSV Import state
    const [importFile, setImportFile] = useState<File | null>(null);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [csvData, setCsvData] = useState<any[]>([]);
    const [mapping, setMapping] = useState({
        trade: "", role: "", specialty: "",
        license: "", trade_cert: "", training_cert: "", equipment: "", designation: "",
    });
    const [importCredTierMap, setImportCredTierMap] = useState<Record<string, string>>({});
    const [importing, setImporting] = useState(false);

    const trades = useMemo(() => data?.trades?.filter((t: any) => t.is_active !== false) || [], [data]);
    const roles = useMemo(() => data?.roles?.filter((r: any) => r.is_active !== false) || [], [data]);
    const specialties = useMemo(() => data?.specialties?.filter((s: any) => s.is_active !== false) || [], [data]);
    const certs = useMemo(() => data?.certifications?.filter((c: any) => c.is_active !== false) || [], [data]);
    const roleCertLinks = useMemo(() => data?.roleCertLinks || [], [data]);

    // De-duplicated views for the Global Library modal (unique by name, case-insensitive)
    const uniqueSpecialties = useMemo(() => {
        const seen = new Set<string>();
        return specialties.filter((s: any) => {
            const key = s.name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }, [specialties]);

    const uniqueCerts = useMemo(() => {
        const seen = new Set<string>();
        return certs.filter((c: any) => {
            const key = c.name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }, [certs]);

    // Auto-select first trade if none selected
    const activeTrade = useMemo(() => {
        if (!trades.length) return null;
        if (selectedTradeId) {
            const found = trades.find((t: any) => t.id === selectedTradeId);
            if (found) return found;
        }
        return trades[0] || null;
    }, [trades, selectedTradeId]);

    // Filter roles for current trade
    const rolesForActiveTrade = useMemo(() => {
        if (!activeTrade) return [];
        return roles.filter((r: any) => r.trade_id === activeTrade.id);
    }, [roles, activeTrade]);

    // Active selected role
    const activeRole = useMemo(() => {
        if (!rolesForActiveTrade.length) return null;
        if (selectedRoleId) {
            const found = rolesForActiveTrade.find((r: any) => r.id === selectedRoleId);
            if (found) return found;
        }
        return rolesForActiveTrade[0] || null;
    }, [rolesForActiveTrade, selectedRoleId]);

    // Sync editing fields when active role changes
    useState(() => {
        if (activeRole) {
            setEditingRoleTitle(activeRole.name);
            setEditingRoleTradeId(activeRole.trade_id);
        }
    });

    // Update active role details on selection
    const handleSelectRole = (r: any) => {
        setSelectedRoleId(r.id);
        setEditingRoleTitle(r.name);
        setEditingRoleTradeId(r.trade_id);
    };

    const handleSelectTrade = (t: any) => {
        setSelectedTradeId(t.id);
        setSelectedRoleId(null); // Will auto-select first role of this trade
    };

    // Specialties and Certifications linked to active role
    const roleSpecialties = useMemo(() => {
        if (!activeRole) return [];
        return specialties.filter((s: any) => s.role_id === activeRole.id || (s.trade_id === activeRole.trade_id && !s.role_id));
    }, [specialties, activeRole]);

    const roleCertifications = useMemo(() => {
        if (!activeRole) return [];
        // Match from role_certifications junction table or legacy direct role_id
        const linkedCertIds = new Set(
            roleCertLinks.filter((l: any) => l.role_id === activeRole.id).map((l: any) => l.system_certification_id)
        );
        return certs.filter((c: any) => linkedCertIds.has(c.id) || c.role_id === activeRole.id);
    }, [certs, roleCertLinks, activeRole]);

    // API helper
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

    // Create a new trade
    const handleAddTrade = async () => {
        if (!newTradeName.trim()) return;
        await apiCall("create", "trade", { name: newTradeName.trim() });
        setNewTradeName("");
    };

    // Create a new role
    const handleAddRole = async () => {
        if (!newRoleName.trim() || !activeTrade) return;
        await apiCall("create", "role", { name: newRoleName.trim(), trade_id: activeTrade.id });
        setNewRoleName("");
    };

    // Add specialty to active role
    const handleAddSpecialtyToRole = async (specName: string) => {
        if (!specName.trim() || !activeTrade || !activeRole) return;
        // Check if already exists in this role
        const exists = roleSpecialties.some((s: any) => s.name.toLowerCase() === specName.trim().toLowerCase());
        if (exists) {
            toast({ title: "Already added", description: "This specialty is already linked to this role.", variant: "default" });
            return;
        }
        await apiCall("create", "specialty", {
            name: specName.trim(),
            trade_id: activeTrade.id,
            role_id: activeRole.id
        });
        setNewSpecInput("");
    };

    // Add certification with explicit type to active role
    const handleAddCertToRole = async (certName: string, credentialType: string) => {
        if (!certName.trim() || !activeTrade || !activeRole) return;
        const exists = roleCertifications.some((c: any) => c.name.toLowerCase() === certName.trim().toLowerCase());
        if (exists) {
            toast({ title: "Already added", description: "This certification is already linked to this role.", variant: "default" });
            return;
        }
        await apiCall("create", "certification", {
            name: certName.trim(),
            trade_id: activeTrade.id,
            role_id: activeRole.id,
            credential_type: credentialType,
        });
        setNewCertInputs((prev) => ({ ...prev, [credentialType]: "" }));
    };

    // Save edited role details
    const handleSaveRoleDetails = async () => {
        if (!activeRole) return;
        await apiCall("update", "role", {
            id: activeRole.id,
            name: (editingRoleTitle || activeRole.name).trim(),
            trade_id: editingRoleTradeId || activeRole.trade_id
        });
    };

    // Build structured datasets for Multi-Tab Excel Export & Preview
    const exportDataset = useMemo(() => {
        const overviewRows: any[] = [];
        const tradesRows = trades.map((t: any) => ({ "Trade Name": t.name }));
        const rolesRows: any[] = [];
        const specialtiesRows: any[] = [];
        const credentialsRows: any[] = [];
        const equipmentRows: any[] = [];

        trades.forEach((t: any) => {
            const tradeRoles = roles.filter((r: any) => r.trade_id === t.id);
            if (!tradeRoles.length) {
                overviewRows.push({
                    Trade: t.name, Role: "", Specialties: "",
                    Licenses: "", Trade_Certifications: "", Training_Certificates: "",
                    Equipment_Experience: "", Employer_Designations: "",
                });
            } else {
                tradeRoles.forEach((r: any) => {
                    rolesRows.push({ Trade: t.name, "Role Title": r.name });

                    const rSpecs = specialties.filter((s: any) => s.role_id === r.id || (s.trade_id === t.id && !s.role_id));
                    rSpecs.forEach((s: any) => {
                        specialtiesRows.push({ Trade: t.name, Role: r.name, Specialty: s.name });
                    });

                    const linkedCertIds = new Set(
                        roleCertLinks
                            .filter((l: any) => l.role_id === r.id)
                            .map((l: any) => l.system_certification_id)
                    );
                    const roleCerts = certs.filter((c: any) => linkedCertIds.has(c.id) || c.role_id === r.id);

                    roleCerts.forEach((c: any) => {
                        const cType = c.credential_type || "training_cert";
                        // Look up the tier from the role→cert link (defaults to 'Optional')
                        const link = roleCertLinks.find((l: any) => l.role_id === r.id && l.system_certification_id === c.id);
                        const tier = (link?.tier === 'required' || link?.tier === 'regulatory') ? 'Required' : 'Optional';
                        if (cType === "equipment") {
                            equipmentRows.push({
                                Trade: t.name,
                                Role: r.name,
                                "Equipment Name": c.name,
                                Tier: tier,
                            });
                        } else {
                            credentialsRows.push({
                                Trade: t.name,
                                Role: r.name,
                                "Credential Name": c.name,
                                "Credential Type": cType,
                                Tier: tier,
                            });
                        }
                    });

                    const certsOfType = (type: string) =>
                        roleCerts.filter((c: any) => (c.credential_type || 'training_cert') === type).map((c: any) => c.name).join(", ");

                    overviewRows.push({
                        Trade: t.name,
                        Role: r.name,
                        Specialties: rSpecs.map((s: any) => s.name).join(", "),
                        Licenses: certsOfType('license'),
                        Trade_Certifications: certsOfType('trade_cert'),
                        Training_Certificates: certsOfType('training_cert'),
                        Equipment_Experience: certsOfType('equipment'),
                        Employer_Designations: certsOfType('designation'),
                    });
                });
            }
        });

        // Ensure all system certifications (including universal equipment & designations) appear in export
        const exportedCertNames = new Set(credentialsRows.map((row) => row["Credential Name"]?.toLowerCase()));
        const exportedEquipNames = new Set(equipmentRows.map((row) => row["Equipment Name"]?.toLowerCase()));
        certs.forEach((c: any) => {
            const cType = c.credential_type || "training_cert";
            if (cType === "equipment") {
                if (c.name && !exportedEquipNames.has(c.name.toLowerCase())) {
                    equipmentRows.push({
                        Trade: "(Universal / All Trades)",
                        Role: "(Universal / All Roles)",
                        "Equipment Name": c.name,
                        Tier: "Optional",
                    });
                }
            } else {
                if (c.name && !exportedCertNames.has(c.name.toLowerCase())) {
                    credentialsRows.push({
                        Trade: "(Universal / All Trades)",
                        Role: "(Universal / All Roles)",
                        "Credential Name": c.name,
                        "Credential Type": cType,
                        Tier: "Optional",
                    });
                }
            }
        });

        return {
            master: overviewRows,
            trades: tradesRows,
            roles: rolesRows,
            specialties: specialtiesRows,
            credentials: credentialsRows,
            equipment: equipmentRows,
        };
    }, [trades, roles, specialties, certs, roleCertLinks]);

    // Download Multi-Tab Excel Workbook (.xlsx)
    const handleDownloadExcel = () => {
        const wb = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportDataset.trades), "Trades");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportDataset.roles), "Roles");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportDataset.specialties), "Specialties");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportDataset.credentials), "Credentials");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportDataset.equipment), "Equipment");

        const dateStr = new Date().toISOString().split("T")[0];
        XLSX.writeFile(wb, `SmartBench_Catalog_MultiTab_${dateStr}.xlsx`);
        toast({
            title: "Excel Export Complete",
            description: "Downloaded clean multi-tab workbook with separate sheets for Trades, Roles, Specialties, Credentials, and Equipment.",
            variant: "success" as any,
        });
    };

    // Download Single-Sheet CSV
    const handleDownloadCSV = () => {
        const csvString = Papa.unparse(exportDataset.master);
        const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `SmartBench_Catalog_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast({
            title: "CSV Export Complete",
            description: "Downloaded single-sheet CSV catalog.",
            variant: "success" as any,
        });
    };

    // File Upload Handler (supports .xlsx, .xls, and .csv)
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImportFile(file);

        const isExcel = file.name.endsWith(".xlsx") || file.name.endsWith(".xls");
        if (isExcel) {
            try {
                const arrayBuffer = await file.arrayBuffer();
                const wb = XLSX.read(arrayBuffer, { type: "array" });

                // Check if it's a multi-tab workbook (like Salesforce) or a single-sheet Excel
                const sheetNames = wb.SheetNames;
                const hasMultiTabs = sheetNames.some(s => ["trades", "roles", "specialties", "credentials", "equipment"].includes(s.toLowerCase().trim()));

                if (hasMultiTabs) {
                    // Normalized multi-tab merge: assemble unified rows from separate sheets
                    const rolesSheetName = sheetNames.find(s => s.toLowerCase().includes("role")) || sheetNames[0];
                    const specsSheetName = sheetNames.find(s => s.toLowerCase().includes("specialt"));
                    const credsSheetName = sheetNames.find(s => s.toLowerCase().includes("cred") || s.toLowerCase().includes("cert"));
                    const equipSheetName = sheetNames.find(s => s.toLowerCase().includes("equip"));

                    const rawRoles: any[] = XLSX.utils.sheet_to_json(wb.Sheets[rolesSheetName]);
                    const rawSpecs: any[] = specsSheetName ? XLSX.utils.sheet_to_json(wb.Sheets[specsSheetName]) : [];
                    const rawCreds: any[] = credsSheetName ? XLSX.utils.sheet_to_json(wb.Sheets[credsSheetName]) : [];
                    const rawEquip: any[] = equipSheetName ? XLSX.utils.sheet_to_json(wb.Sheets[equipSheetName]) : [];

                    // Group specialties by Trade+Role
                    const specMap = new Map<string, string[]>();
                    rawSpecs.forEach((row: any) => {
                        const trade = (row.Trade || row.trade || "").trim();
                        const role = (row.Role || row.role || row["Role Title"] || "").trim();
                        const spec = (row.Specialty || row.specialty || row["Specialty Name"] || "").trim();
                        if (role && spec) {
                            const key = `${trade.toLowerCase()}::${role.toLowerCase()}`;
                            if (!specMap.has(key)) specMap.set(key, []);
                            specMap.get(key)!.push(spec);
                        }
                    });

                    // Group credentials by Trade+Role and Type
                    // Also build a credTierMap so we preserve the Tier column per credential name
                    const credMap = new Map<string, Record<string, string[]>>();
                    const credTierMap = new Map<string, string>(); // credName.toLowerCase() → tier
                    const standaloneCreds: Record<string, string[]> = {
                        license: [],
                        trade_cert: [],
                        training_cert: [],
                        equipment: [],
                        designation: [],
                    };

                    rawCreds.forEach((row: any) => {
                        const trade = (row.Trade || row.trade || "").trim();
                        const role = (row.Role || row.role || row["Role Title"] || "").trim();
                        const credName = (row["Credential Name"] || row.Credential || row.Name || row.name || "").trim();
                        const rawType = (row["Credential Type"] || row.Type || row.type || "training_cert").toLowerCase();
                        const rawTier = (row["Tier"] || row.tier || "optional").toLowerCase().trim();
                        
                        let typeKey = "training_cert";
                        if (rawType.includes("license")) typeKey = "license";
                        else if (rawType.includes("trade")) typeKey = "trade_cert";
                        else if (rawType.includes("equip")) typeKey = "equipment";
                        else if (rawType.includes("designat")) typeKey = "designation";

                        // Normalize tier value — accept 'required', 'req', 'mandatory'
                        const tierVal = (rawTier.includes("req") || rawTier.includes("mandat")) ? "required" : "optional";

                        if (credName) {
                            credTierMap.set(credName.toLowerCase(), tierVal);
                            if (trade && role && !role.startsWith("(") && !trade.startsWith("(")) {
                                credTierMap.set(`${trade.toLowerCase()}::${role.toLowerCase()}::${credName.toLowerCase()}`, tierVal);
                            }
                        }

                        const isUniversal = !role || role.startsWith("(") || !trade || trade.startsWith("(");
                        if (isUniversal && credName) {
                            standaloneCreds[typeKey].push(credName);
                        } else if (role && credName) {
                            const key = `${trade.toLowerCase()}::${role.toLowerCase()}`;
                            if (!credMap.has(key)) credMap.set(key, { license: [], trade_cert: [], training_cert: [], equipment: [], designation: [] });
                            credMap.get(key)![typeKey].push(credName);
                        }
                    });

                    rawEquip.forEach((row: any) => {
                        const trade = (row.Trade || row.trade || "").trim();
                        const role = (row.Role || row.role || row["Role Title"] || "").trim();
                        const equipName = (row["Equipment Name"] || row["Credential Name"] || row.Equipment || row.equipment || row.Name || row.name || "").trim();
                        const rawTier = (row["Tier"] || row.tier || "optional").toLowerCase().trim();

                        const tierVal = (rawTier.includes("req") || rawTier.includes("mandat")) ? "required" : "optional";

                        if (equipName) {
                            credTierMap.set(equipName.toLowerCase(), tierVal);
                            if (trade && role && !role.startsWith("(") && !trade.startsWith("(")) {
                                credTierMap.set(`${trade.toLowerCase()}::${role.toLowerCase()}::${equipName.toLowerCase()}`, tierVal);
                            }
                        }

                        const isUniversal = !role || role.startsWith("(") || !trade || trade.startsWith("(");
                        if (isUniversal && equipName) {
                            standaloneCreds.equipment.push(equipName);
                        } else if (role && equipName) {
                            const key = `${trade.toLowerCase()}::${role.toLowerCase()}`;
                            if (!credMap.has(key)) credMap.set(key, { license: [], trade_cert: [], training_cert: [], equipment: [], designation: [] });
                            credMap.get(key)!.equipment.push(equipName);
                        }
                    });

                    // Assemble composite data rows
                    const matchedKeys = new Set<string>();
                    const consolidatedRows = rawRoles.map((r: any) => {
                        const trade = (r.Trade || r.trade || "").trim();
                        const role = (r.Role || r.role || r["Role Title"] || "").trim();
                        const key = `${trade.toLowerCase()}::${role.toLowerCase()}`;
                        matchedKeys.add(key);
                        const specs = (specMap.get(key) || []).join(", ");
                        const creds = credMap.get(key) || { license: [], trade_cert: [], training_cert: [], equipment: [], designation: [] };

                        return {
                            Trade: trade,
                            Role: role,
                            Specialties: specs,
                            Licenses: creds.license.join(", "),
                            Trade_Certifications: creds.trade_cert.join(", "),
                            Training_Certificates: creds.training_cert.join(", "),
                            Equipment_Experience: creds.equipment.join(", "),
                            Employer_Designations: creds.designation.join(", "),
                        };
                    });

                    // Also append any roles from credMap that were not in rawRoles
                    credMap.forEach((creds, key) => {
                        if (!matchedKeys.has(key)) {
                            const [tradePart, rolePart] = key.split("::");
                            consolidatedRows.push({
                                Trade: tradePart,
                                Role: rolePart,
                                Specialties: (specMap.get(key) || []).join(", "),
                                Licenses: creds.license.join(", "),
                                Trade_Certifications: creds.trade_cert.join(", "),
                                Training_Certificates: creds.training_cert.join(", "),
                                Equipment_Experience: creds.equipment.join(", "),
                                Employer_Designations: creds.designation.join(", "),
                            });
                        }
                    });

                    // Append standalone/universal credentials so they are imported as global library items
                    const hasStandalone = Object.values(standaloneCreds).some((arr) => arr.length > 0);
                    if (hasStandalone) {
                        consolidatedRows.push({
                            Trade: "",
                            Role: "",
                            Specialties: "",
                            Licenses: standaloneCreds.license.join(", "),
                            Trade_Certifications: standaloneCreds.trade_cert.join(", "),
                            Training_Certificates: standaloneCreds.training_cert.join(", "),
                            Equipment_Experience: standaloneCreds.equipment.join(", "),
                            Employer_Designations: standaloneCreds.designation.join(", "),
                        });
                    }

                    // Convert credTierMap to a plain object for JSON serialization
                    const credTierObj: Record<string, string> = {};
                    credTierMap.forEach((tier, name) => { credTierObj[name] = tier; });

                    const headers = ["Trade", "Role", "Specialties", "Licenses", "Trade_Certifications", "Training_Certificates", "Equipment_Experience", "Employer_Designations"];
                    setCsvHeaders(headers);
                    setCsvData(consolidatedRows);
                    setImportCredTierMap(credTierObj);
                    setMapping({
                        trade: "Trade",
                        role: "Role",
                        specialty: "Specialties",
                        license: "Licenses",
                        trade_cert: "Trade_Certifications",
                        training_cert: "Training_Certificates",
                        equipment: "Equipment_Experience",
                        designation: "Employer_Designations",
                    });
                    toast({
                        title: "Multi-Tab Excel Detected",
                        description: `Successfully parsed and consolidated ${consolidatedRows.length} roles from ${sheetNames.length} tabs!`,
                        variant: "success" as any,
                    });
                    return;
                }

                // Single sheet Excel file
                const firstSheet = wb.Sheets[wb.SheetNames[0]];
                const jsonData: any[] = XLSX.utils.sheet_to_json(firstSheet, { defval: "" });
                if (jsonData.length > 0) {
                    const headers = Object.keys(jsonData[0]);
                    handleParseResult({ meta: { fields: headers }, data: jsonData });
                }
            } catch (err: any) {
                toast({ title: "Excel Parse Error", description: err.message || "Failed to parse Excel file", variant: "destructive" });
            }
        } else {
            // CSV Fallback
            Papa.parse(file, { header: true, skipEmptyLines: true, complete: handleParseResult });
        }
    };

    const handleParseResult = (results: any) => {
        const headers = results.meta.fields || [];
        if (headers.length === 0) { toast({ title: "Invalid Data", description: "Could not parse headers.", variant: "destructive" }); return; }
        setCsvHeaders(headers);
        setCsvData(results.data);
        const newMapping = { trade: "", role: "", specialty: "", license: "", trade_cert: "", training_cert: "", equipment: "", designation: "" };
        headers.forEach((h: string) => {
            const lower = h.toLowerCase().replace(/\s/g, '_');
            if (!newMapping.trade         && (lower === 'trade'))                                   newMapping.trade         = h;
            else if (!newMapping.role     && (lower === 'role' || lower.includes('title')))         newMapping.role          = h;
            else if (!newMapping.specialty && (lower.includes('special') || lower.includes('skill'))) newMapping.specialty   = h;
            else if (!newMapping.license  && (lower === 'licenses' || lower.includes('license')))  newMapping.license       = h;
            else if (!newMapping.trade_cert && lower === 'trade_certifications')                    newMapping.trade_cert    = h;
            else if (!newMapping.training_cert && lower === 'training_certificates')                newMapping.training_cert = h;
            else if (!newMapping.equipment && lower === 'equipment_experience')                     newMapping.equipment     = h;
            else if (!newMapping.designation && lower === 'employer_designations')                  newMapping.designation   = h;
            // Legacy fallback: single 'certifications' column → map to training_cert
            else if (!newMapping.training_cert && lower.includes('cert'))                           newMapping.training_cert = h;
        });
        setMapping(newMapping);
    };

    const handleImport = async () => {
        if (!mapping.trade && !mapping.role && !mapping.specialty && !mapping.license && !mapping.trade_cert && !mapping.training_cert && !mapping.equipment && !mapping.designation) {
            toast({ title: "Mapping Required", description: "Please map at least one column.", variant: "destructive" });
            return;
        }
        setImporting(true);
        try {
            const res = await fetch("/api/admin/import-catalog", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ data: csvData, mapping, credTierMap: importCredTierMap }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Failed to import");
            await mutate();
            toast({ title: "Import Successful", description: `Imported ${result.insertedTrades || 0} trades, ${result.insertedRoles || 0} roles, ${result.insertedSpecialties || 0} specialties, and ${result.insertedCerts || 0} certifications.`, variant: "success" as any });
            setImportFile(null); setCsvHeaders([]); setCsvData([]); setImportCredTierMap({}); setShowImportModal(false);
        } catch (e: any) {
            toast({ title: "Import Failed", description: e.message, variant: "destructive" });
        } finally {
            setImporting(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16">
                <Loader2 className="animate-spin h-6 w-6 text-primary mr-2" />
                <span className="text-text-secondary text-sm">Loading Catalog 3-Pane Hierarchy...</span>
            </div>
        );
    }

    const filteredTrades = trades.filter((t: any) =>
        t.name.toLowerCase().includes(tradeSearch.toLowerCase())
    );

    const filteredRolesInPane = rolesForActiveTrade.filter((r: any) =>
        r.name.toLowerCase().includes(roleSearch.toLowerCase())
    );

    // Global list of unique specialty names for autocomplete
    const globalSpecialtySuggestions: string[] = (Array.from(new Set(specialties.map((s: any) => s.name))) as string[])
        .filter((name: string) =>
            Boolean(name) &&
            name.toLowerCase().includes(newSpecInput.toLowerCase()) &&
            !roleSpecialties.some((rs: any) => rs.name.toLowerCase() === name.toLowerCase())
        );

    // Global list of unique cert names for autocomplete — filtered per type
    const globalCertSuggestionsFor = (credType: string, inputVal: string): string[] =>
        (Array.from(new Set(
            certs.filter((c: any) => c.credential_type === credType).map((c: any) => c.name)
        )) as string[]).filter((name: string) =>
            Boolean(name) &&
            name.toLowerCase().includes(inputVal.toLowerCase()) &&
            !roleCertifications.some((rc: any) => rc.name.toLowerCase() === name.toLowerCase())
        );

    return (
        <div className="space-y-4">
            {/* ── Top Header Toolbar ── */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-card-border shadow-xs">
                <div>
                    <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <Layers className="h-4 w-4 text-primary" />
                        Trades & Roles Management (3-Pane Relational View)
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                        Trade → Role → Specialty / Certification relational hierarchy per Catalog.md
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowGlobalTagsModal(true)}
                        className="text-xs gap-1.5 h-8 bg-white"
                    >
                        <Settings2 size={13} />
                        Global Library
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowExportModal(true)}
                        className="text-xs gap-1.5 h-8 bg-white"
                    >
                        <FileSpreadsheet size={13} className="text-emerald-600" />
                        Export Excel
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowImportModal(true)}
                        className="text-xs gap-1.5 h-8 bg-white"
                    >
                        <UploadCloud size={13} />
                        Import Excel
                    </Button>
                </div>
            </div>

            {/* ── 3-PANE MASTER-DETAIL CONTAINER ── */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch min-h-[620px]">
                
                {/* ════ COLUMN 1: TRADES LIST (~25% / 3 cols) ════ */}
                <div className="md:col-span-3 flex flex-col bg-white rounded-xl border border-card-border shadow-xs overflow-hidden">
                    <div className="p-3 border-b border-gray-100 bg-gray-50/50 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                                1. Trades ({trades.length})
                            </span>
                        </div>
                        <div className="relative">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input
                                placeholder="Search trades..."
                                value={tradeSearch}
                                onChange={(e) => setTradeSearch(e.target.value)}
                                className="pl-8 h-8 text-xs bg-white"
                            />
                        </div>
                    </div>

                    {/* Quick Add Trade */}
                    <div className="p-2.5 border-b border-gray-100 flex gap-1.5 bg-white">
                        <Input
                            placeholder="+ New trade name..."
                            value={newTradeName}
                            onChange={(e) => setNewTradeName(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleAddTrade()}
                            className="h-8 text-xs"
                        />
                        <Button
                            size="sm"
                            onClick={handleAddTrade}
                            disabled={saving || !newTradeName.trim()}
                            className="h-8 px-2.5 bg-primary hover:bg-primary/90 shrink-0"
                        >
                            <Plus size={14} />
                        </Button>
                    </div>

                    {/* Trades Scroll Area */}
                    <div className="flex-1 overflow-y-auto divide-y divide-gray-50 max-h-[520px]">
                        {filteredTrades.length === 0 ? (
                            <p className="text-xs text-text-tertiary text-center py-8">No trades found.</p>
                        ) : (
                            filteredTrades.map((t: any) => {
                                const isSelected = activeTrade?.id === t.id;
                                const tradeRolesCount = roles.filter((r: any) => r.trade_id === t.id).length;
                                return (
                                    <div
                                        key={t.id}
                                        onClick={() => handleSelectTrade(t)}
                                        className={`flex items-center justify-between px-3 py-2.5 text-xs font-medium cursor-pointer transition-colors ${
                                            isSelected
                                                ? "bg-primary/10 text-primary font-bold border-l-3 border-primary"
                                                : "text-gray-700 hover:bg-gray-50"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    apiCall("toggle_favorite", "trade", { id: t.id, is_favorite: !t.is_favorite });
                                                }}
                                                className={`p-0.5 rounded transition-colors ${
                                                    t.is_favorite ? "text-amber-500 fill-amber-500" : "text-gray-300 hover:text-amber-400"
                                                }`}
                                            >
                                                <Star size={12} className={t.is_favorite ? "fill-amber-400 text-amber-500" : ""} />
                                            </button>
                                            <span className="truncate">{t.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-gray-100 text-gray-500 font-normal">
                                                {tradeRolesCount}
                                            </Badge>
                                            <ChevronRight size={13} className={isSelected ? "text-primary" : "text-gray-300"} />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* ════ COLUMN 2: ROLES LIST (~25% / 3 cols) ════ */}
                <div className="md:col-span-3 flex flex-col bg-white rounded-xl border border-card-border shadow-xs overflow-hidden">
                    <div className="p-3 border-b border-gray-100 bg-gray-50/50 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                                2. Roles ({rolesForActiveTrade.length})
                            </span>
                            {activeTrade && (
                                <Badge className="text-[9px] bg-primary/10 text-primary border-0 py-0 px-1.5 font-semibold">
                                    {activeTrade.name}
                                </Badge>
                            )}
                        </div>
                        <div className="relative">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <Input
                                placeholder="Search roles..."
                                value={roleSearch}
                                onChange={(e) => setRoleSearch(e.target.value)}
                                className="pl-8 h-8 text-xs bg-white"
                            />
                        </div>
                    </div>

                    {/* Quick Add Role */}
                    <div className="p-2.5 border-b border-gray-100 flex gap-1.5 bg-white">
                        <Input
                            placeholder={`+ New ${activeTrade?.name || ''} role...`}
                            value={newRoleName}
                            onChange={(e) => setNewRoleName(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleAddRole()}
                            className="h-8 text-xs"
                            disabled={!activeTrade}
                        />
                        <Button
                            size="sm"
                            onClick={handleAddRole}
                            disabled={saving || !newRoleName.trim() || !activeTrade}
                            className="h-8 px-2.5 bg-primary hover:bg-primary/90 shrink-0"
                        >
                            <Plus size={14} />
                        </Button>
                    </div>

                    {/* Roles Scroll Area */}
                    <div className="flex-1 overflow-y-auto divide-y divide-gray-50 max-h-[520px]">
                        {!activeTrade ? (
                            <p className="text-xs text-text-tertiary text-center py-8">Select a trade first.</p>
                        ) : filteredRolesInPane.length === 0 ? (
                            <p className="text-xs text-text-tertiary text-center py-8">No roles in this trade.</p>
                        ) : (
                            filteredRolesInPane.map((r: any) => {
                                const isSelected = activeRole?.id === r.id;
                                const specCount = specialties.filter((s: any) => s.role_id === r.id).length;
                                return (
                                    <div
                                        key={r.id}
                                        onClick={() => handleSelectRole(r)}
                                        className={`flex items-center justify-between px-3 py-2.5 text-xs font-medium cursor-pointer transition-colors ${
                                            isSelected
                                                ? "bg-primary/10 text-primary font-bold border-l-3 border-primary"
                                                : "text-gray-700 hover:bg-gray-50"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Tag size={12} className={isSelected ? "text-primary" : "text-gray-400"} />
                                            <span className="truncate">{r.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            {specCount > 0 && (
                                                <Badge variant="outline" className="text-[9px] px-1 py-0 text-emerald-700 border-emerald-200 bg-emerald-50">
                                                    {specCount} spec
                                                </Badge>
                                            )}
                                            <ChevronRight size={13} className={isSelected ? "text-primary" : "text-gray-300"} />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* ════ COLUMN 3: ROLE DETAILS & TAGS EDITOR (~50% / 6 cols) ════ */}
                <div className="md:col-span-6 flex flex-col bg-white rounded-xl border border-card-border shadow-xs overflow-hidden">
                    {activeRole ? (
                        <>
                            {/* Header: Role Details */}
                            <div className="p-4 border-b border-gray-100 bg-gray-50/60">
                                <div className="flex items-center justify-between gap-2 mb-3">
                                    <div>
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">
                                            3. Role Details & Relational Mappings
                                        </span>
                                        <h3 className="text-sm font-bold text-gray-900 mt-0.5">
                                            {activeRole.name}
                                        </h3>
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => apiCall("delete", "role", { id: activeRole.id })}
                                        className="text-xs text-red-600 hover:bg-red-50 hover:text-red-700 h-8 gap-1 border-red-200"
                                    >
                                        <Trash2 size={12} />
                                        Delete Role
                                    </Button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                    <div>
                                        <label className="text-[11px] font-semibold text-gray-700 block mb-1">Role Title</label>
                                        <Input
                                            value={editingRoleTitle || activeRole.name}
                                            onChange={(e) => setEditingRoleTitle(e.target.value)}
                                            className="h-8 text-xs bg-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-semibold text-gray-700 block mb-1">Parent Trade</label>
                                        <Select
                                            value={editingRoleTradeId || activeRole.trade_id}
                                            onValueChange={(val) => setEditingRoleTradeId(val)}
                                        >
                                            <SelectTrigger className="h-8 text-xs bg-white">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {trades.map((t: any) => (
                                                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>

                            {/* Body: Specialties & Certifications */}
                            <div className="flex-1 p-4 space-y-6 overflow-y-auto max-h-[460px]">
                                
                                {/* ── SECTION A: SPECIALTIES (TAG INPUT) ── */}
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                            <Tag size={13} className="text-emerald-600" />
                                            <span className="text-xs font-bold text-gray-900">
                                                Specialties ({roleSpecialties.length})
                                            </span>
                                        </div>
                                        <span className="text-[10px] text-text-tertiary">Type to search existing or add custom</span>
                                    </div>

                                    {/* Tag Input for Specialties */}
                                    <div className="relative">
                                        <div className="flex gap-1.5">
                                            <Input
                                                placeholder="Type to search or add specialty (e.g. Residential, Pipefitter)..."
                                                value={newSpecInput}
                                                onChange={(e) => setNewSpecInput(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter" && newSpecInput.trim()) {
                                                        e.preventDefault();
                                                        handleAddSpecialtyToRole(newSpecInput.trim());
                                                    }
                                                }}
                                                className="h-8 text-xs bg-white"
                                            />
                                            <Button
                                                size="sm"
                                                onClick={() => handleAddSpecialtyToRole(newSpecInput.trim())}
                                                disabled={!newSpecInput.trim()}
                                                className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                                            >
                                                <Plus size={12} className="mr-1" />
                                                Add
                                            </Button>
                                        </div>

                                        {/* Autocomplete Dropdown Suggestions */}
                                        {newSpecInput.trim() && globalSpecialtySuggestions.length > 0 && (
                                            <div className="absolute top-9 left-0 z-20 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-36 overflow-y-auto p-1 space-y-0.5">
                                                {globalSpecialtySuggestions.slice(0, 5).map((suggestion: string) => (
                                                    <div
                                                        key={suggestion}
                                                        onClick={() => handleAddSpecialtyToRole(suggestion)}
                                                        className="px-2.5 py-1.5 text-xs text-gray-700 hover:bg-emerald-50 hover:text-emerald-800 rounded cursor-pointer flex items-center justify-between"
                                                    >
                                                        <span>{suggestion}</span>
                                                        <span className="text-[10px] text-emerald-600 font-semibold">+ Link from library</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Specialty Chips */}
                                    <div className="flex flex-wrap gap-1.5 min-h-[32px] p-2.5 bg-gray-50/60 rounded-lg border border-gray-100">
                                        {roleSpecialties.length === 0 ? (
                                            <span className="text-xs text-text-tertiary italic">
                                                No specialties mapped to this role yet.
                                            </span>
                                        ) : (
                                            roleSpecialties.map((s: any) => (
                                                <Badge
                                                    key={s.id}
                                                    variant="secondary"
                                                    className="text-xs py-1 px-2.5 bg-emerald-50 text-emerald-900 border border-emerald-200 flex items-center gap-1.5 rounded-md font-medium"
                                                >
                                                    <span>{s.name}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => apiCall("delete", "specialty", { id: s.id })}
                                                        className="text-emerald-500 hover:text-red-600 transition-colors p-0.5 rounded-full"
                                                        title="Remove specialty from this role"
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                </Badge>
                                            ))
                                        )}
                                    </div>
                                </div>

                                {/* ── SECTION B: CREDENTIALS (5 TYPED SUB-SECTIONS) ── */}
                                {([
                                    { type: 'license',       label: 'State & Municipal Licenses',  color: 'blue',   icon: '🏛️', hint: 'e.g. Journeyman Electrician License, Master Plumber...' },
                                    { type: 'trade_cert',   label: 'Trade Certifications',         color: 'violet', icon: '📜', hint: 'e.g. NABCEP, NATE, AWS Certified Welder...' },
                                    { type: 'training_cert',label: 'Training Certificates',        color: 'amber',  icon: '🎓', hint: 'e.g. OSHA 10, OSHA 30, First Aid/CPR, Flagger...' },
                                    { type: 'equipment',    label: 'Equipment Experience',         color: 'orange', icon: '🚜', hint: 'e.g. Forklift, Scissor Lift, Excavator...' },
                                    { type: 'designation',  label: 'Employer Designations',        color: 'rose',   icon: '🛡️', hint: 'e.g. Competent Person, Site Safety Officer...' },
                                ] as const).map(({ type, label, color, icon, hint }) => {
                                    const sectionCerts = roleCertifications.filter((c: any) => (c.credential_type || 'training_cert') === type);
                                    const inputVal = newCertInputs[type] || "";
                                    const suggestions = globalCertSuggestionsFor(type, inputVal);
                                    const colorMap: Record<string, string> = {
                                        blue:   'bg-blue-50 text-blue-900 border-blue-200',
                                        violet: 'bg-violet-50 text-violet-900 border-violet-200',
                                        amber:  'bg-amber-50 text-amber-900 border-amber-200',
                                        orange: 'bg-orange-50 text-orange-900 border-orange-200',
                                        rose:   'bg-rose-50 text-rose-900 border-rose-200',
                                    };
                                    const btnColorMap: Record<string, string> = {
                                        blue:   'bg-blue-600 hover:bg-blue-700',
                                        violet: 'bg-violet-600 hover:bg-violet-700',
                                        amber:  'bg-amber-600 hover:bg-amber-700',
                                        orange: 'bg-orange-600 hover:bg-orange-700',
                                        rose:   'bg-rose-600 hover:bg-rose-700',
                                    };
                                    const xColorMap: Record<string, string> = {
                                        blue:   'text-blue-400 hover:text-red-600',
                                        violet: 'text-violet-400 hover:text-red-600',
                                        amber:  'text-amber-500 hover:text-red-600',
                                        orange: 'text-orange-400 hover:text-red-600',
                                        rose:   'text-rose-400 hover:text-red-600',
                                    };
                                    return (
                                        <div key={type} className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-sm">{icon}</span>
                                                    <span className="text-xs font-bold text-gray-900">
                                                        {label} ({sectionCerts.length})
                                                    </span>
                                                </div>
                                                <span className="text-[10px] text-text-tertiary">Search existing or add custom</span>
                                            </div>

                                            {/* Input + Add Button */}
                                            <div className="relative">
                                                <div className="flex gap-1.5">
                                                    <Input
                                                        placeholder={hint}
                                                        value={inputVal}
                                                        onChange={(e) => setNewCertInputs((prev) => ({ ...prev, [type]: e.target.value }))}
                                                        onKeyDown={(e) => {
                                                            if (e.key === "Enter" && inputVal.trim()) {
                                                                e.preventDefault();
                                                                handleAddCertToRole(inputVal.trim(), type);
                                                            }
                                                        }}
                                                        className="h-8 text-xs bg-white"
                                                    />
                                                    <Button
                                                        size="sm"
                                                        onClick={() => handleAddCertToRole(inputVal.trim(), type)}
                                                        disabled={!inputVal.trim()}
                                                        className={`h-8 px-3 text-white text-xs font-semibold shrink-0 ${btnColorMap[color]}`}
                                                    >
                                                        <Plus size={12} className="mr-1" />
                                                        Add
                                                    </Button>
                                                </div>

                                                {/* Autocomplete Dropdown */}
                                                {inputVal.trim() && suggestions.length > 0 && (
                                                    <div className="absolute top-9 left-0 z-20 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-36 overflow-y-auto p-1 space-y-0.5">
                                                        {suggestions.slice(0, 5).map((suggestion: string) => (
                                                            <div
                                                                key={suggestion}
                                                                onClick={() => handleAddCertToRole(suggestion, type)}
                                                                className="px-2.5 py-1.5 text-xs text-gray-700 hover:bg-amber-50 hover:text-amber-800 rounded cursor-pointer flex items-center justify-between"
                                                            >
                                                                <span>{suggestion}</span>
                                                                <span className="text-[10px] text-amber-600 font-semibold">+ Link from library</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Chips */}
                                            <div className="flex flex-wrap gap-1.5 min-h-[28px] p-2.5 bg-gray-50/60 rounded-lg border border-gray-100">
                                                {sectionCerts.length === 0 ? (
                                                    <span className="text-xs text-text-tertiary italic">None mapped yet.</span>
                                                ) : (
                                                    sectionCerts.map((c: any) => {
                                                        // Look up tier from the role_certifications junction (roleCertLinks)
                                                        const link = roleCertLinks.find((l: any) => l.role_id === activeRole?.id && l.system_certification_id === c.id);
                                                        const isRequired = link?.tier === 'required' || link?.tier === 'regulatory';
                                                        const tier = isRequired ? 'required' : 'optional';
                                                        const nextTier = isRequired ? 'optional' : 'required';
                                                        const tierLabel = isRequired ? 'REQ' : 'OPT';
                                                        const tierTitle = isRequired
                                                            ? 'Required credential — click to make Optional'
                                                            : 'Optional credential — click to make Required';
                                                        const tierBadgeClass = isRequired
                                                            ? 'bg-red-100 text-red-700 border border-red-300 hover:bg-red-200'
                                                            : 'bg-gray-100 text-gray-600 border border-gray-300 hover:bg-gray-200';
                                                        return (
                                                            <Badge
                                                                key={c.id}
                                                                variant="secondary"
                                                                className={`text-xs py-0.5 px-2 border flex items-center gap-1.5 rounded-md font-medium ${colorMap[color]}`}
                                                            >
                                                                {/* 2-State Tier Toggle: REQ vs OPT */}
                                                                <button
                                                                    type="button"
                                                                    title={tierTitle}
                                                                    onClick={() => {
                                                                        if (activeRole && link) {
                                                                            apiCall("update_tier", "certification", {
                                                                                id: link.id,
                                                                                tier: nextTier,
                                                                            });
                                                                        }
                                                                    }}
                                                                    className={`text-[9px] font-bold rounded px-1.5 py-0.5 leading-none transition-colors cursor-pointer ${tierBadgeClass}`}
                                                                >
                                                                    {tierLabel}
                                                                </button>
                                                                <span>{c.name}</span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (activeRole) {
                                                                            apiCall("unlink_role_certification", "certification", {
                                                                                role_id: activeRole.id,
                                                                                system_certification_id: c.id,
                                                                            });
                                                                        }
                                                                    }}
                                                                    className={`transition-colors p-0.5 rounded-full cursor-pointer ${xColorMap[color]}`}
                                                                    title="Remove from this role"
                                                                >
                                                                    <X size={11} />
                                                                </button>
                                                            </Badge>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Sticky Footer Save Button */}
                            <div className="p-3 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-2">
                                <Button
                                    size="sm"
                                    onClick={handleSaveRoleDetails}
                                    disabled={saving}
                                    className="bg-primary hover:bg-primary/90 text-white font-semibold text-xs h-8 px-4"
                                >
                                    {saving ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Check size={13} className="mr-1.5" />}
                                    Save Role Changes
                                </Button>
                            </div>
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <Tag size={32} className="text-gray-300 mb-2" />
                            <p className="text-sm font-semibold text-gray-700">No Role Selected</p>
                            <p className="text-xs text-text-tertiary max-w-xs mt-1">
                                Select a trade on the left, then select a role in the middle to edit title, specialties, and certifications.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* ── GLOBAL LIBRARY MODAL ── */}
            <Dialog open={showGlobalTagsModal} onOpenChange={setShowGlobalTagsModal}>
                <DialogContent className="max-w-2xl bg-white">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                            <Settings2 size={16} className="text-primary" />
                            Global Tag & Library Management
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Rename or delete global tags across the entire system. Renaming a tag here automatically updates it across all linked roles.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                        {/* Specialties Library */}
                        <div className="flex flex-col border border-gray-200 rounded-lg p-3 bg-gray-50/50">
                            <h4 className="text-xs font-bold text-gray-900 mb-2 shrink-0">
                                Global Specialties ({uniqueSpecialties.length} unique)
                            </h4>
                            <div className="space-y-1 max-h-[380px] overflow-y-scroll pr-1.5 [scrollbar-width:thin] [scrollbar-color:#94a3b8_#f1f5f9] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full">
                                {uniqueSpecialties.map((s: any) => (
                                    <div key={s.id} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-gray-200 text-xs">
                                        <span className="truncate">{s.name}</span>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => apiCall("delete", "specialty", { id: s.id })}
                                            className="h-6 w-6 p-0 text-red-500 hover:bg-red-50"
                                        >
                                            <Trash2 size={12} />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Certifications Library — grouped by type */}
                        <div className="flex flex-col border border-gray-200 rounded-lg p-3 bg-gray-50/50">
                            <h4 className="text-xs font-bold text-gray-900 mb-2 shrink-0">
                                Global Credentials ({uniqueCerts.length} unique)
                            </h4>
                            <div className="space-y-3 max-h-[380px] overflow-y-scroll pr-1.5 [scrollbar-width:thin] [scrollbar-color:#94a3b8_#f1f5f9] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full">
                                {([
                                    { type: 'license',       label: '🏛️ STATE & MUNICIPAL LICENSES', color: 'blue' },
                                    { type: 'trade_cert',   label: '📜 TRADE CERTIFICATIONS',        color: 'violet' },
                                    { type: 'training_cert',label: '🎓 TRAINING CERTIFICATES',       color: 'amber' },
                                    { type: 'equipment',    label: '🚜 EQUIPMENT EXPERIENCE',        color: 'orange' },
                                    { type: 'designation',  label: '🛡️ EMPLOYER DESIGNATIONS',       color: 'rose' },
                                ] as const).map(({ type, label }) => {
                                    const group = uniqueCerts.filter((c: any) => (c.credential_type || 'training_cert') === type);
                                    if (group.length === 0) return null;
                                    return (
                                        <div key={type} className="space-y-1">
                                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">
                                                {label} ({group.length})
                                            </p>
                                            {group.map((c: any) => (
                                                <div key={c.id} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-gray-200 text-xs gap-2">
                                                    <span className="truncate flex-1">{c.name}</span>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => apiCall("delete", "certification", { id: c.id })}
                                                        className="h-6 w-6 p-0 text-red-500 hover:bg-red-50 shrink-0"
                                                    >
                                                        <Trash2 size={12} />
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })}
                                {uniqueCerts.length === 0 && (
                                    <p className="text-xs text-text-tertiary italic">No credentials in the library yet.</p>
                                )}
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ── EXCEL IMPORT MODAL WITH PREVIEW ── */}
            <Dialog open={showImportModal} onOpenChange={setShowImportModal}>
                <DialogContent className="max-w-3xl bg-white max-h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                            <UploadCloud size={16} className="text-primary" />
                            Import Catalog (Excel)
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Upload a Multi-Tab Excel Workbook (<strong>.xlsx</strong>) with individual rows per item across tabs.
                        </DialogDescription>
                    </DialogHeader>

                    {!csvHeaders.length ? (
                        <div className="space-y-4 pt-2">
                            <div className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center hover:border-primary/50 transition-colors bg-gray-50/50">
                                <FileSpreadsheet className="mx-auto h-10 w-10 text-primary/70 mb-2" />
                                <label className="block text-sm font-semibold text-gray-800 mb-1 cursor-pointer">
                                    Choose Excel (.xlsx) file
                                    <input
                                        type="file"
                                        accept=".xlsx,.xls,.csv"
                                        onChange={handleFileUpload}
                                        className="hidden"
                                    />
                                </label>
                                <p className="text-xs text-gray-400">Click to browse your computer</p>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3 pt-1 flex-1 overflow-y-auto pr-1">
                            <div className="flex items-center justify-between bg-blue-50/70 border border-blue-100 px-3 py-2 rounded-lg">
                                <span className="text-xs font-semibold text-blue-900 flex items-center gap-1.5">
                                    <Eye size={13} className="text-blue-600" />
                                    {csvData.length} records ready to import
                                </span>
                                <span className="text-[11px] text-blue-700">Confirm column mapping below</span>
                            </div>

                            {/* Column Mapping Selectors */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-gray-50/80 p-3 rounded-lg border border-gray-100">
                                {([
                                    { field: 'trade',         label: 'Trade' },
                                    { field: 'role',          label: 'Role' },
                                    { field: 'specialty',     label: 'Specialties' },
                                    { field: 'license',       label: '🏛️ Licenses' },
                                    { field: 'trade_cert',    label: '📜 Trade Certs' },
                                    { field: 'training_cert', label: '🎓 Training Certs' },
                                    { field: 'equipment',     label: '🚜 Equipment' },
                                    { field: 'designation',   label: '🛡️ Designations' },
                                ] as const).map(({ field, label }) => (
                                    <div key={field}>
                                        <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wide mb-1">{label}</label>
                                        <Select
                                            value={(mapping as any)[field] || "__skip__"}
                                            onValueChange={v => setMapping((m: any) => ({ ...m, [field]: v === "__skip__" ? "" : v }))}
                                        >
                                            <SelectTrigger className="h-7 text-xs bg-white"><SelectValue placeholder="— skip —" /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="__skip__">— skip —</SelectItem>
                                                {csvHeaders.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                ))}
                            </div>

                            {/* Live Import Data Preview Table */}
                            <div className="space-y-1.5">
                                <h5 className="text-xs font-bold text-gray-800 flex items-center justify-between">
                                    <span>Data Preview (First 5 Rows)</span>
                                    <span className="text-[10px] text-gray-400 font-normal">Total {csvData.length} rows</span>
                                </h5>
                                <div className="border border-gray-200 rounded-lg overflow-x-auto max-h-[220px]">
                                    <table className="min-w-full divide-y divide-gray-200 text-xs text-left">
                                        <thead className="bg-gray-50 text-gray-700 font-semibold sticky top-0">
                                            <tr>
                                                <th className="px-2.5 py-1.5">#</th>
                                                <th className="px-2.5 py-1.5">Trade</th>
                                                <th className="px-2.5 py-1.5">Role</th>
                                                <th className="px-2.5 py-1.5">Specialties</th>
                                                <th className="px-2.5 py-1.5">Credentials</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {csvData.slice(0, 5).map((row: any, i: number) => (
                                                <tr key={i} className="hover:bg-gray-50/80">
                                                    <td className="px-2.5 py-1 text-gray-400 font-mono text-[10px]">{i + 1}</td>
                                                    <td className="px-2.5 py-1 font-medium text-gray-900">{mapping.trade ? row[mapping.trade] : "—"}</td>
                                                    <td className="px-2.5 py-1 text-gray-800">{mapping.role ? row[mapping.role] : "—"}</td>
                                                    <td className="px-2.5 py-1 text-gray-600 max-w-[200px] truncate" title={mapping.specialty ? row[mapping.specialty] : ""}>
                                                        {mapping.specialty ? row[mapping.specialty] : "—"}
                                                    </td>
                                                    <td className="px-2.5 py-1 text-gray-600 max-w-[200px] truncate">
                                                        {[
                                                            mapping.license && row[mapping.license],
                                                            mapping.trade_cert && row[mapping.trade_cert],
                                                            mapping.training_cert && row[mapping.training_cert],
                                                            mapping.equipment && row[mapping.equipment],
                                                            mapping.designation && row[mapping.designation],
                                                        ].filter(Boolean).join(", ") || "—"}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                                <Button variant="outline" size="sm" onClick={() => { setCsvHeaders([]); setCsvData([]); setImportFile(null); }}>
                                    Reset
                                </Button>
                                <Button size="sm" onClick={handleImport} disabled={importing} className="bg-primary hover:bg-primary/90 text-xs font-semibold">
                                    {importing ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <UploadCloud size={13} className="mr-1.5" />}
                                    Import {csvData.length} Records
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* ── EXCEL EXPORT PREVIEW MODAL ── */}
            <Dialog open={showExportModal} onOpenChange={setShowExportModal}>
                <DialogContent className="max-w-4xl bg-white max-h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                            <FileSpreadsheet size={16} className="text-emerald-600" />
                            Export Catalog (Excel)
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Preview the exact data sheets before downloading your Multi-Tab Excel (.xlsx) workbook.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Preview Tabs Selector */}
                    <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2">
                        <div className="flex items-center gap-1.5 overflow-x-auto">
                            {([
                                { id: 'trades',      label: 'Trades',         count: exportDataset.trades.length },
                                { id: 'roles',       label: 'Roles',          count: exportDataset.roles.length },
                                { id: 'specialties', label: 'Specialties',    count: exportDataset.specialties.length },
                                { id: 'credentials', label: 'Credentials',    count: exportDataset.credentials.length },
                                { id: 'equipment',   label: 'Equipment',      count: exportDataset.equipment.length },
                            ] as const).map(({ id, label, count }) => (
                                <button
                                    key={id}
                                    onClick={() => setActiveExportTab(id)}
                                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                                        activeExportTab === id
                                            ? 'bg-primary text-white shadow-xs'
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                    }`}
                                >
                                    <span>{label}</span>
                                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                        activeExportTab === id ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
                                    }`}>
                                        {count}
                                    </span>
                                </button>
                            ))}
                        </div>

                        {/* Download action buttons */}
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                size="sm"
                                onClick={handleDownloadExcel}
                                className="h-8 text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                            >
                                <FileSpreadsheet size={13} />
                                Download Excel (.xlsx)
                            </Button>
                        </div>
                    </div>

                    {/* Preview Table for Active Tab */}
                    <div className="flex-1 overflow-auto border border-gray-200 rounded-lg max-h-[420px]">
                        <table className="min-w-full divide-y divide-gray-200 text-xs text-left">
                            <thead className="bg-gray-50 text-gray-700 font-semibold sticky top-0 shadow-2xs">
                                <tr>
                                    <th className="px-3 py-2 font-mono text-[10px] text-gray-400">#</th>
                                    {exportDataset[activeExportTab][0] && Object.keys(exportDataset[activeExportTab][0]).map((col) => (
                                        <th key={col} className="px-3 py-2 uppercase text-[10px] tracking-wider text-gray-600 font-bold whitespace-nowrap">
                                            {col.replace(/_/g, ' ')}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 bg-white">
                                {exportDataset[activeExportTab].map((row: any, i: number) => (
                                    <tr key={i} className="hover:bg-gray-50/80 transition-colors">
                                        <td className="px-3 py-1.5 text-gray-400 font-mono text-[10px]">{i + 1}</td>
                                        {Object.values(row).map((val: any, j: number) => (
                                            <td key={j} className="px-3 py-1.5 text-gray-800 max-w-[320px] truncate" title={String(val || '')}>
                                                {val ? String(val) : <span className="text-gray-300 italic">—</span>}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
