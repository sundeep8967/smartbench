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
    Download, ArrowLeft, ArrowRight, Layers, Eye, FileSpreadsheet,
    AlertTriangle, CheckCircle2, Sparkles, CheckCheck, Maximize2, Minimize2,
    ChevronDown, ChevronUp, Lock, SlidersHorizontal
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
    const [tierValidation, setTierValidation] = useState<{
        hasTierColumn: boolean;
        requiredCount: number;
        optionalCount: number;
        missingCount: number;
    } | null>(null);
    const [detectedSheets, setDetectedSheets] = useState<{
        fileName: string;
        tradesCount: number;
        rolesCount: number;
        specsCount: number;
        credsCount: number;
        equipCount: number;
    } | null>(null);
    const [importSummaryData, setImportSummaryData] = useState<any>(null);
    const [showImportSuccessModal, setShowImportSuccessModal] = useState(false);
    const [importing, setImporting] = useState(false);
    const [isImportFullScreen, setIsImportFullScreen] = useState(true);
    const [overrideTierWarning, setOverrideTierWarning] = useState(false);
    const [showMappingConfig, setShowMappingConfig] = useState(false);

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
                    const tradesSheetName = sheetNames.find(s => s.toLowerCase().includes("trade"));
                    const rolesSheetName = sheetNames.find(s => s.toLowerCase().includes("role")) || sheetNames[0];
                    const specsSheetName = sheetNames.find(s => s.toLowerCase().includes("specialt"));
                    const credsSheetName = sheetNames.find(s => s.toLowerCase().includes("cred") || s.toLowerCase().includes("cert"));
                    const equipSheetName = sheetNames.find(s => s.toLowerCase().includes("equip"));

                    const rawTrades: any[] = tradesSheetName ? XLSX.utils.sheet_to_json(wb.Sheets[tradesSheetName]) : [];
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

                    // Check whether Tier column was provided in the Excel sheet
                    const hasCredTierCol = rawCreds.some((r: any) => r["Tier"] !== undefined || r.tier !== undefined);
                    const hasEquipTierCol = rawEquip.some((r: any) => r["Tier"] !== undefined || r.tier !== undefined);
                    const hasTierColumn = hasCredTierCol || hasEquipTierCol;

                    let fileReqCount = 0;
                    let fileOptCount = 0;
                    let fileMissingCount = 0;

                    rawCreds.forEach((r: any) => {
                        const raw = (r["Tier"] || r.tier || "").toString().trim().toLowerCase();
                        if (!raw) fileMissingCount++;
                        else if (raw.includes("req") || raw.includes("mandat")) fileReqCount++;
                        else fileOptCount++;
                    });

                    rawEquip.forEach((r: any) => {
                        const raw = (r["Tier"] || r.tier || "").toString().trim().toLowerCase();
                        if (!raw) fileMissingCount++;
                        else if (raw.includes("req") || raw.includes("mandat")) fileReqCount++;
                        else fileOptCount++;
                    });

                    setTierValidation({
                        hasTierColumn,
                        requiredCount: fileReqCount,
                        optionalCount: fileOptCount,
                        missingCount: fileMissingCount,
                    });

                    setDetectedSheets({
                        fileName: file.name,
                        tradesCount: rawTrades.length,
                        rolesCount: rawRoles.length,
                        specsCount: rawSpecs.length,
                        credsCount: rawCreds.length,
                        equipCount: rawEquip.length,
                    });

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
                    handleParseResult({ meta: { fields: headers }, data: jsonData }, file.name);
                }
            } catch (err: any) {
                toast({ title: "Excel Parse Error", description: err.message || "Failed to parse Excel file", variant: "destructive" });
            }
        } else {
            // CSV Fallback
            Papa.parse(file, { header: true, skipEmptyLines: true, complete: (res) => handleParseResult(res, file.name) });
        }
    };

    const handleParseResult = (results: any, fileName?: string) => {
        const headers = results.meta.fields || [];
        if (headers.length === 0) { toast({ title: "Invalid Data", description: "Could not parse headers.", variant: "destructive" }); return; }
        setCsvHeaders(headers);
        setCsvData(results.data);

        // Check for Tier column in flat/single-sheet data
        const hasTierCol = headers.some((h: string) => h.toLowerCase().trim() === 'tier');
        if (hasTierCol) {
            let fileReqCount = 0;
            let fileOptCount = 0;
            let fileMissingCount = 0;
            const credTierObj: Record<string, string> = {};
            results.data.forEach((r: any) => {
                const tier = (r.Tier || r.tier || "").toString().trim().toLowerCase();
                if (!tier) fileMissingCount++;
                else if (tier.includes("req") || tier.includes("mandat")) fileReqCount++;
                else fileOptCount++;

                const cName = (r.Certification || r.credential || r.Name || r.name || "").trim();
                if (cName) {
                    credTierObj[cName.toLowerCase()] = (tier.includes("req") || tier.includes("mandat")) ? "required" : "optional";
                }
            });
            setTierValidation({
                hasTierColumn: true,
                requiredCount: fileReqCount,
                optionalCount: fileOptCount,
                missingCount: fileMissingCount,
            });
            setImportCredTierMap(credTierObj);
        } else {
            setTierValidation({
                hasTierColumn: false,
                requiredCount: 0,
                optionalCount: results.data.length,
                missingCount: results.data.length,
            });
        }

        setDetectedSheets({
            fileName: fileName || "Catalog Spreadsheet",
            tradesCount: 0,
            rolesCount: results.data.length,
            specsCount: 0,
            credsCount: 0,
            equipCount: 0,
        });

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
        if (tierValidation && !tierValidation.hasTierColumn && !overrideTierWarning) {
            toast({
                title: "Import Blocked",
                description: "Please acknowledge the missing Tier column or re-upload a spreadsheet with tiers defined.",
                variant: "destructive",
            });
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
            
            // Trigger visual, colorful graphical summary modal
            setImportSummaryData({
                ...result,
                totalRecords: csvData.length,
                tierColumnFound: result.tierColumnFound !== false && (tierValidation?.hasTierColumn ?? false),
                requiredCount: result.requiredCount || tierValidation?.requiredCount || 0,
                optionalCount: result.optionalCount || tierValidation?.optionalCount || 0,
            });
            setShowImportModal(false);
            setShowImportSuccessModal(true);
            setImportFile(null);
            setCsvHeaders([]);
            setCsvData([]);
            setImportCredTierMap({});
            setTierValidation(null);
            setDetectedSheets(null);
            setOverrideTierWarning(false);
            setShowMappingConfig(false);
        } catch (e: any) {
            toast({ title: "Import Failed", description: e.message, variant: "destructive" });
        } finally {
            setImporting(false);
        }
    };

    const handleResetFile = () => {
        setCsvHeaders([]);
        setCsvData([]);
        setImportFile(null);
        setTierValidation(null);
        setDetectedSheets(null);
        setImportCredTierMap({});
        setOverrideTierWarning(false);
        setShowMappingConfig(false);
    };

    const renderPreviewSpecialties = (specsStr: string) => {
        if (!specsStr) return <span className="text-gray-400 italic text-[11px]">—</span>;
        const items = specsStr.split(",").map(s => s.trim()).filter(Boolean);
        if (!items.length) return <span className="text-gray-400 italic text-[11px]">—</span>;
        return (
            <div className="flex flex-wrap gap-1.5 py-0.5">
                {items.map((item, idx) => (
                    <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-2xs shrink-0"
                    >
                        <span>🌿</span>
                        <span>{item}</span>
                    </span>
                ))}
            </div>
        );
    };

    const renderPreviewCreds = (row: any, tradeName: string, roleName: string) => {
        const catDefs = [
            { field: mapping.license, icon: "🏛️", label: "License", bg: "bg-blue-50 text-blue-900 border-blue-200/90" },
            { field: mapping.trade_cert, icon: "📜", label: "Trade Cert", bg: "bg-purple-50 text-purple-900 border-purple-200/90" },
            { field: mapping.training_cert, icon: "🎓", label: "Safety Cert", bg: "bg-amber-50 text-amber-950 border-amber-200/90" },
            { field: mapping.equipment, icon: "🚜", label: "Equipment", bg: "bg-orange-50 text-orange-950 border-orange-200/90" },
            { field: mapping.designation, icon: "🛡️", label: "Designation", bg: "bg-rose-50 text-rose-900 border-rose-200/90" },
        ];

        const pills: { name: string; icon: string; label: string; bg: string; tier: string }[] = [];

        catDefs.forEach(cat => {
            if (cat.field && row[cat.field]) {
                const raw = String(row[cat.field]);
                const items = raw.split(",").map(s => s.trim()).filter(Boolean);
                items.forEach(name => {
                    const cKey = `${(tradeName || "").toLowerCase()}::${(roleName || "").toLowerCase()}::${name.toLowerCase()}`;
                    const tier = importCredTierMap[cKey] || importCredTierMap[name.toLowerCase()] || "optional";
                    pills.push({ name, icon: cat.icon, label: cat.label, bg: cat.bg, tier });
                });
            }
        });

        if (!pills.length) return <span className="text-gray-400 italic text-[11px]">—</span>;

        return (
            <div className="flex flex-wrap gap-1.5 py-0.5">
                {pills.map((pill, idx) => (
                    <span
                        key={idx}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border shadow-2xs shrink-0 ${pill.bg}`}
                        title={`${pill.label}: ${pill.name} (${pill.tier === 'required' ? 'Required / Mandatory' : 'Optional / Recommended'})`}
                    >
                        <span>{pill.icon}</span>
                        <span className="font-semibold">{pill.name}</span>
                        {pill.tier === "required" ? (
                            <span className="ml-1 px-1.5 py-0.2 text-[8px] font-black rounded bg-red-600 text-white tracking-wider">
                                REQ
                            </span>
                        ) : (
                            <span className="ml-1 px-1.5 py-0.2 text-[8px] font-bold rounded bg-gray-200 text-gray-700 tracking-wider">
                                OPT
                            </span>
                        )}
                    </span>
                ))}
            </div>
        );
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

            {/* ── EXCEL IMPORT MODAL WITH PREVIEW (VERY BIG & INTUITIVE) ── */}
            <Dialog open={showImportModal} onOpenChange={setShowImportModal}>
                <DialogContent className={`bg-white flex flex-col p-4 sm:p-6 shadow-2xl border-gray-200/80 transition-all duration-200 overflow-hidden ${
                    isImportFullScreen
                        ? "w-[99vw] max-w-[99vw] h-[98vh] max-h-[98vh] rounded-2xl"
                        : "max-w-6xl w-[95vw] max-h-[92vh] rounded-2xl"
                }`}>
                    <DialogHeader className="pb-2.5 border-b border-gray-100 shrink-0">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <DialogTitle className="flex items-center gap-2.5 text-xl font-black text-gray-900 tracking-tight">
                                    <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                        <UploadCloud size={20} />
                                    </div>
                                    Import Catalog Workbook
                                </DialogTitle>
                                <DialogDescription className="text-sm text-text-secondary mt-0.5">
                                    Review data mapping and tier validations before importing your multi-tab Excel spreadsheet.
                                </DialogDescription>
                            </div>
                            <div className="flex items-center gap-2 self-start sm:self-auto">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsImportFullScreen(!isImportFullScreen)}
                                    className="h-8 px-2.5 text-xs text-gray-700 hover:text-gray-900 bg-white border-gray-200 hover:bg-gray-50 rounded-xl flex items-center gap-1.5 shadow-2xs font-semibold"
                                    title={isImportFullScreen ? "Restore Normal Size" : "Expand Fullscreen"}
                                >
                                    {isImportFullScreen ? (
                                        <>
                                            <Minimize2 size={14} className="text-gray-600" />
                                            <span className="hidden sm:inline">Normal Size</span>
                                        </>
                                    ) : (
                                        <>
                                            <Maximize2 size={14} className="text-gray-600" />
                                            <span className="hidden sm:inline">Full Screen</span>
                                        </>
                                    )}
                                </Button>
                                {csvData.length > 0 && (
                                    <Badge variant="outline" className="text-xs py-1 px-3 bg-blue-50/80 text-blue-800 border-blue-200 font-bold flex items-center gap-1.5 shadow-2xs">
                                        <Eye size={13} className="text-blue-600" />
                                        {csvData.length} Roles Ready to Import
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </DialogHeader>

                    {!csvHeaders.length ? (
                        <div className="py-8 space-y-6">
                            {/* Modern Dropzone Card */}
                            <div className="relative border-2 border-dashed border-blue-200 hover:border-primary rounded-3xl p-10 text-center transition-all bg-gradient-to-b from-blue-50/40 via-white to-indigo-50/20 hover:from-blue-50/70 hover:to-indigo-50/40 cursor-pointer group shadow-sm hover:shadow-md">
                                <label className="cursor-pointer block">
                                    <input
                                        type="file"
                                        accept=".xlsx,.xls,.csv"
                                        onChange={handleFileUpload}
                                        className="hidden"
                                    />
                                    <div className="h-20 w-20 mx-auto mb-4 rounded-3xl bg-gradient-to-br from-primary/10 via-blue-500/10 to-indigo-500/10 border border-primary/20 flex items-center justify-center text-primary group-hover:scale-110 group-hover:border-primary/40 transition-all duration-300 shadow-sm">
                                        <FileSpreadsheet size={38} className="text-primary" />
                                    </div>
                                    <h3 className="text-lg font-black text-gray-900 mb-1 tracking-tight group-hover:text-primary transition-colors">
                                        Upload Catalog Spreadsheet
                                    </h3>
                                    <p className="text-xs text-gray-500 max-w-md mx-auto mb-4 leading-relaxed">
                                        Drag &amp; drop your Multi-Tab Excel workbook here, or click to browse files on your computer.
                                    </p>
                                    <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white font-bold text-xs shadow-md group-hover:shadow-lg group-hover:bg-primary/95 transition-all">
                                        <UploadCloud size={16} />
                                        Choose File (.xlsx, .xls, .csv)
                                    </div>
                                </label>
                            </div>

                            {/* Informational feature cards strip */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-gray-200/80 flex items-start gap-3">
                                    <div className="h-8 w-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
                                        <Layers size={16} />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-gray-900">5-Tab Multi-Sheet Support</h4>
                                        <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                                            Auto-detects <strong>Trades</strong>, <strong>Roles</strong>, <strong>Specialties</strong>, <strong>Credentials</strong>, and <strong>Equipment</strong> sheets.
                                        </p>
                                    </div>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-gray-200/80 flex items-start gap-3">
                                    <div className="h-8 w-8 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5">
                                        <Award size={16} />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-gray-900">2-Tier Credential Validation</h4>
                                        <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                                            Detects 🔴 <strong>Required</strong> (Mandatory) and ⚪ <strong>Optional</strong> tiers automatically.
                                        </p>
                                    </div>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-gray-200/80 flex items-start gap-3">
                                    <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                                        <ShieldCheck size={16} />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-gray-900">Safe &amp; Non-Destructive</h4>
                                        <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                                            Idempotent Postgres upsert safely updates existing tiers without erasing catalog records.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3 pt-2 flex-1 flex flex-col min-h-0 overflow-y-auto pr-1">

                            {/* ── DETECTED SHEETS SUMMARY STRIP ── */}
                            {detectedSheets && (
                                <div className="flex flex-wrap items-center gap-2 p-2.5 bg-gradient-to-r from-blue-50/60 via-indigo-50/40 to-slate-50 rounded-2xl border border-blue-100 text-xs shadow-2xs">
                                    <span className="text-[11px] font-bold text-gray-700 flex items-center gap-1.5 mr-1">
                                        <FileSpreadsheet size={15} className="text-emerald-600" />
                                        <span className="truncate max-w-[200px] text-gray-900 font-bold">{detectedSheets.fileName}</span>
                                        <span className="text-gray-400 font-normal">| Tabs Detected:</span>
                                    </span>
                                    <Badge variant="outline" className="bg-white border-blue-200 text-blue-900 text-[11px] font-semibold py-0.5 px-2 flex items-center gap-1 shadow-2xs">
                                        🏢 Trades <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-900 text-[10px] font-bold">{detectedSheets.tradesCount}</span>
                                    </Badge>
                                    <Badge variant="outline" className="bg-white border-indigo-200 text-indigo-900 text-[11px] font-semibold py-0.5 px-2 flex items-center gap-1 shadow-2xs">
                                        💼 Roles <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-bold">{detectedSheets.rolesCount}</span>
                                    </Badge>
                                    <Badge variant="outline" className="bg-white border-emerald-200 text-emerald-900 text-[11px] font-semibold py-0.5 px-2 flex items-center gap-1 shadow-2xs">
                                        🌿 Specialties <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-bold">{detectedSheets.specsCount}</span>
                                    </Badge>
                                    <Badge variant="outline" className="bg-white border-amber-200 text-amber-950 text-[11px] font-semibold py-0.5 px-2 flex items-center gap-1 shadow-2xs">
                                        📜 Credentials <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-950 text-[10px] font-bold">{detectedSheets.credsCount}</span>
                                    </Badge>
                                    <Badge variant="outline" className="bg-white border-orange-200 text-orange-950 text-[11px] font-semibold py-0.5 px-2 flex items-center gap-1 shadow-2xs">
                                        🚜 Equipment <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-orange-100 text-orange-950 text-[10px] font-bold">{detectedSheets.equipCount}</span>
                                    </Badge>
                                </div>
                            )}

                            {/* ── TIER VALIDATION BANNER & STRICT GATE ── */}
                            {tierValidation && (
                                tierValidation.hasTierColumn ? (
                                    <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-emerald-50/60 to-white p-3.5 text-emerald-950 shadow-2xs">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                                                    <CheckCircle2 size={20} />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="text-xs font-black text-emerald-950">
                                                            Tier Column Detected &amp; Validated
                                                        </h4>
                                                        <Badge className="bg-emerald-600 text-white text-[10px] py-0 px-2 font-bold">Verified ✓</Badge>
                                                    </div>
                                                    <p className="text-[11px] text-emerald-800 mt-0.5">
                                                        Spreadsheet defines required &amp; optional credentials per role:
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-100 text-red-900 border border-red-200 shadow-2xs">
                                                    <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse" />
                                                    <span className="text-xs font-bold">{tierValidation.requiredCount} Required</span>
                                                    <span className="text-[10px] text-red-700 font-medium">(Mandatory)</span>
                                                </div>
                                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white text-gray-800 border border-gray-300 shadow-2xs">
                                                    <span className="h-2 w-2 rounded-full bg-gray-400" />
                                                    <span className="text-xs font-bold">{tierValidation.optionalCount} Optional</span>
                                                    <span className="text-[10px] text-gray-500 font-medium">(Recommended)</span>
                                                </div>
                                                {tierValidation.missingCount > 0 && (
                                                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-[11px]">
                                                        ⚠️ {tierValidation.missingCount} blank &rarr; defaulted to Optional
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50/95 via-amber-50/70 to-white p-4 text-amber-950 shadow-xs space-y-3">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3">
                                                <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                                                    <AlertTriangle size={22} />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="text-sm font-black text-amber-950">
                                                            Warning: &quot;Tier&quot; Column Missing in Spreadsheet
                                                        </h4>
                                                        <Badge className="bg-amber-600 text-white text-[10px] py-0.5 px-2 font-bold flex items-center gap-1">
                                                            <Lock size={10} /> Import Locked
                                                        </Badge>
                                                    </div>
                                                    <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                                                        Your spreadsheet has no <strong>&quot;Tier&quot;</strong> column. Without tiers, all credentials will default to <strong className="bg-white px-1.5 py-0.5 rounded border border-amber-300 text-gray-900">Optional</strong> instead of Required.
                                                    </p>
                                                </div>
                                            </div>

                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={handleResetFile}
                                                className="shrink-0 text-xs font-semibold h-8 px-3 rounded-xl border-amber-300 text-amber-900 hover:bg-amber-100/60 bg-white shadow-2xs"
                                            >
                                                Upload File with Tiers
                                            </Button>
                                        </div>

                                        {/* Strict Gate Acknowledgment Checkbox */}
                                        <label className={`flex items-start sm:items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                                            overrideTierWarning
                                                ? "bg-emerald-50/80 border-emerald-300 text-emerald-950 shadow-2xs"
                                                : "bg-white/90 border-amber-300 text-amber-950 hover:bg-white"
                                        }`}>
                                            <input
                                                type="checkbox"
                                                checked={overrideTierWarning}
                                                onChange={(e) => setOverrideTierWarning(e.target.checked)}
                                                className="h-4 w-4 mt-0.5 sm:mt-0 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer shrink-0"
                                            />
                                            <div className="text-xs font-semibold">
                                                <span>I understand the Tier column is missing. </span>
                                                <span className="font-bold underline decoration-amber-400">
                                                    Confirm defaulting all credentials to Optional for this import.
                                                </span>
                                            </div>
                                        </label>
                                    </div>
                                )
                            )}

                            {/* ── SLEEK COLLAPSIBLE COLUMN MAPPING STRIP ── */}
                            <div className="rounded-2xl border border-gray-200/90 bg-gradient-to-r from-gray-50/80 via-white to-gray-50/80 p-2.5 shadow-2xs">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-xs">
                                        <div className="h-5 w-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[11px] font-black">
                                            ✓
                                        </div>
                                        <span className="font-bold text-gray-900">
                                            {Object.values(mapping).filter(Boolean).length} of 8 Columns Auto-Mapped
                                        </span>
                                        <span className="text-gray-400 text-[11px] hidden sm:inline">
                                            (Trade, Role, Specialty, 5 Credential categories)
                                        </span>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setShowMappingConfig(!showMappingConfig)}
                                        className="h-7 text-xs font-bold text-primary hover:text-primary hover:bg-primary/10 flex items-center gap-1 px-2.5 rounded-xl transition-colors"
                                    >
                                        <SlidersHorizontal size={13} />
                                        <span>{showMappingConfig ? "Hide Column Mapping" : "Customize Mapping"}</span>
                                        {showMappingConfig ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                    </Button>
                                </div>

                                {showMappingConfig && (
                                    <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-1 lg:grid-cols-12 gap-3 animate-in fade-in-50 duration-150">
                                        {/* Group 1: Core Hierarchy (Trade, Role, Specialties) */}
                                        <div className="lg:col-span-5 p-3 rounded-xl bg-blue-50/30 border border-blue-100 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <h5 className="text-[11px] font-extrabold text-blue-950 uppercase tracking-wider flex items-center gap-1.5">
                                                    <Briefcase size={13} className="text-blue-600" />
                                                    Core Hierarchy
                                                </h5>
                                                <span className="text-[10px] font-bold text-blue-700 bg-blue-100/70 px-2 py-0.2 rounded-full">
                                                    3 core fields
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2">
                                                {([
                                                    { field: 'trade',     label: 'Trade',       icon: '🏢' },
                                                    { field: 'role',      label: 'Role',        icon: '💼' },
                                                    { field: 'specialty', label: 'Specialties', icon: '🌿' },
                                                ] as const).map(({ field, label, icon }) => {
                                                    const isMapped = Boolean((mapping as any)[field]);
                                                    return (
                                                        <div key={field}>
                                                            <div className="flex items-center justify-between mb-1">
                                                                <label className="block text-[11px] font-bold text-gray-800 truncate">
                                                                    {icon} {label}
                                                                </label>
                                                                {isMapped && (
                                                                    <span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-1 py-0.2 rounded leading-none">
                                                                        ✓
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <Select
                                                                value={(mapping as any)[field] || "__skip__"}
                                                                onValueChange={v => setMapping((m: any) => ({ ...m, [field]: v === "__skip__" ? "" : v }))}
                                                            >
                                                                <SelectTrigger className={`h-7 text-xs bg-white font-medium shadow-2xs transition-colors ${
                                                                    isMapped ? "border-blue-300 text-blue-950 font-semibold" : "border-gray-200 text-gray-600"
                                                                }`}>
                                                                    <SelectValue placeholder="— skip —" />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="__skip__">— skip —</SelectItem>
                                                                    {csvHeaders.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Group 2: Credential Types (5 Subtypes) */}
                                        <div className="lg:col-span-7 p-3 rounded-xl bg-purple-50/30 border border-purple-100 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <h5 className="text-[11px] font-extrabold text-purple-950 uppercase tracking-wider flex items-center gap-1.5">
                                                    <Award size={13} className="text-purple-600" />
                                                    Credential Sub-Types
                                                </h5>
                                                <span className="text-[10px] font-bold text-purple-700 bg-purple-100/70 px-2 py-0.2 rounded-full">
                                                    5 categories
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                                {([
                                                    { field: 'license',       label: 'Licenses',     icon: '🏛️' },
                                                    { field: 'trade_cert',    label: 'Trade Certs',  icon: '📜' },
                                                    { field: 'training_cert', label: 'Safety Certs', icon: '🎓' },
                                                    { field: 'equipment',     label: 'Equipment',    icon: '🚜' },
                                                    { field: 'designation',   label: 'Designations', icon: '🛡️' },
                                                ] as const).map(({ field, label, icon }) => {
                                                    const isMapped = Boolean((mapping as any)[field]);
                                                    return (
                                                        <div key={field}>
                                                            <div className="flex items-center justify-between mb-1">
                                                                <label className="block text-[11px] font-bold text-gray-800 truncate" title={label}>
                                                                    {icon} {label}
                                                                </label>
                                                                {isMapped && (
                                                                    <span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-1 py-0.2 rounded leading-none">
                                                                        ✓
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <Select
                                                                value={(mapping as any)[field] || "__skip__"}
                                                                onValueChange={v => setMapping((m: any) => ({ ...m, [field]: v === "__skip__" ? "" : v }))}
                                                            >
                                                                <SelectTrigger className={`h-7 text-xs bg-white font-medium shadow-2xs transition-colors ${
                                                                    isMapped ? "border-purple-300 text-purple-950 font-semibold" : "border-gray-200 text-gray-600"
                                                                }`}>
                                                                    <SelectValue placeholder="— skip —" />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="__skip__">— skip —</SelectItem>
                                                                    {csvHeaders.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* ── BIG SPACIOUS DATA PREVIEW TABLE ── */}
                            <div className="space-y-1.5 flex-1 flex flex-col min-h-0 pt-0.5">
                                <div className="flex items-center justify-between shrink-0">
                                    <h5 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                                        <Eye size={14} className="text-primary" />
                                        Data Preview (Showing First 8 Rows)
                                    </h5>
                                    <span className="text-xs font-semibold text-gray-500">
                                        {csvData.length} total records ready to import
                                    </span>
                                </div>
                                <div className="flex-1 min-h-[350px] border border-gray-200 rounded-2xl overflow-auto shadow-2xs bg-white">
                                    <table className="min-w-full divide-y divide-gray-200 text-xs text-left">
                                        <thead className="bg-gradient-to-r from-gray-50 via-slate-50 to-gray-50 text-gray-800 font-extrabold sticky top-0 z-10 border-b border-gray-200 shadow-2xs">
                                            <tr>
                                                <th className="px-4 py-2.5 text-[11px] w-12 text-gray-500 font-bold">#</th>
                                                <th className="px-4 py-2.5 text-[11px] w-48 text-gray-800 font-bold whitespace-nowrap">Trade</th>
                                                <th className="px-4 py-2.5 text-[11px] w-52 text-gray-800 font-bold whitespace-nowrap">Role</th>
                                                <th className="px-4 py-2.5 text-[11px] w-80 text-gray-800 font-bold">Specialties</th>
                                                <th className="px-4 py-2.5 text-[11px] text-gray-800 font-bold">Credentials &amp; Equipment (Color-Coded with Tiers)</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {csvData.slice(0, 8).map((row: any, i: number) => {
                                                const tradeVal = mapping.trade ? row[mapping.trade] : "";
                                                const roleVal = mapping.role ? row[mapping.role] : "";
                                                const specVal = mapping.specialty ? row[mapping.specialty] : "";

                                                return (
                                                    <tr key={i} className="hover:bg-blue-50/40 transition-colors">
                                                        <td className="px-4 py-3 text-gray-400 font-mono text-[11px] align-top">{i + 1}</td>
                                                        <td className="px-4 py-3 align-top font-extrabold text-gray-900 whitespace-nowrap">
                                                            {tradeVal || <span className="text-gray-400 italic font-normal">—</span>}
                                                        </td>
                                                        <td className="px-4 py-3 align-top font-bold text-gray-800 whitespace-nowrap">
                                                            {roleVal || <span className="text-gray-400 italic font-normal">—</span>}
                                                        </td>
                                                        <td className="px-4 py-3 align-top">
                                                            {renderPreviewSpecialties(specVal)}
                                                        </td>
                                                        <td className="px-4 py-3 align-top">
                                                            {renderPreviewCreds(row, tradeVal, roleVal)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* ── BIG ACTION BAR WITH STRICT GATE ── */}
                            {(() => {
                                const isImportBlocked = Boolean(tierValidation && !tierValidation.hasTierColumn && !overrideTierWarning);
                                return (
                                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-gray-100 shrink-0">
                                        <div className="text-xs text-gray-500 flex items-center gap-2">
                                            <FileSpreadsheet size={16} className="text-emerald-600" />
                                            <span>
                                                {isImportBlocked
                                                    ? "Import locked: Check acknowledgment above to confirm Optional tier, or upload file with Tiers."
                                                    : "Workbook parsed successfully. Safe & non-destructive import."}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                                            <Button
                                                variant="outline"
                                                size="default"
                                                onClick={handleResetFile}
                                                className="text-xs font-semibold h-10 px-4 rounded-xl border-gray-300 hover:bg-gray-50"
                                            >
                                                Reset File
                                            </Button>
                                            <Button
                                                size="default"
                                                onClick={handleImport}
                                                disabled={importing || isImportBlocked}
                                                className={`text-xs font-bold h-10 px-6 rounded-xl transition-all shadow-md ${
                                                    isImportBlocked
                                                        ? "bg-gray-200 hover:bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-300 shadow-none"
                                                        : "bg-primary hover:bg-primary/90 text-white hover:shadow-lg"
                                                }`}
                                            >
                                                {importing ? (
                                                    <>
                                                        <Loader2 size={15} className="animate-spin mr-2" />
                                                        Importing {csvData.length} Records...
                                                    </>
                                                ) : isImportBlocked ? (
                                                    <>
                                                        <Lock size={15} className="mr-2 text-amber-600" />
                                                        Import Locked — Acknowledge Warning Above
                                                    </>
                                                ) : (
                                                    <>
                                                        <UploadCloud size={15} className="mr-2" />
                                                        Import {csvData.length} Records {tierValidation?.hasTierColumn ? "to Catalog" : "as Optional"}
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* ── POST-IMPORT GRAPHICAL & VISUAL SUMMARY MODAL ── */}
            <Dialog open={showImportSuccessModal} onOpenChange={setShowImportSuccessModal}>
                <DialogContent className="max-w-xl bg-white p-6 rounded-2xl shadow-2xl">
                    <DialogHeader className="text-center sm:text-left">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                                <CheckCheck className="h-5 w-5 text-emerald-600" />
                            </div>
                            <div>
                                <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                    Catalog Import Complete!
                                    <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] py-0 px-2">Live</Badge>
                                </DialogTitle>
                                <DialogDescription className="text-xs text-text-secondary mt-0.5">
                                    {importSummaryData?.totalRecords || 0} catalog records successfully processed.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    {importSummaryData && (
                        <div className="space-y-4 pt-2">
                            {/* Colorful Metric Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
                                    <span className="text-lg font-extrabold text-blue-900 block">
                                        +{importSummaryData.insertedTrades || 0}
                                    </span>
                                    <span className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">Trades</span>
                                </div>
                                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-center">
                                    <span className="text-lg font-extrabold text-indigo-900 block">
                                        +{importSummaryData.insertedRoles || 0}
                                    </span>
                                    <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wide">Roles</span>
                                </div>
                                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
                                    <span className="text-lg font-extrabold text-emerald-900 block">
                                        +{importSummaryData.insertedSpecialties || 0}
                                    </span>
                                    <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wide">Specialties</span>
                                </div>
                                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100 text-center">
                                    <span className="text-lg font-extrabold text-amber-900 block">
                                        {importSummaryData.linkedRoleCerts || 0}
                                    </span>
                                    <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">Creds Linked</span>
                                </div>
                            </div>

                            {/* Tier Distribution Card with Visual Ratio Bar */}
                            {(() => {
                                const totalCreds = (importSummaryData.requiredCount || 0) + (importSummaryData.optionalCount || 0);
                                const reqPercent = totalCreds > 0 ? Math.round(((importSummaryData.requiredCount || 0) / totalCreds) * 100) : 0;
                                const optPercent = totalCreds > 0 ? 100 - reqPercent : 0;

                                return (
                                    <div className="p-4 rounded-xl border border-gray-200/90 bg-gradient-to-b from-gray-50/80 to-white space-y-3 shadow-xs">
                                        <div className="flex items-center justify-between">
                                            <h6 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                                                <Sparkles size={13} className="text-primary" />
                                                Credential Tier Breakdown
                                            </h6>
                                            <span className="text-[11px] font-medium text-gray-500">
                                                {totalCreds} Total Linked
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="p-3 rounded-xl bg-red-50/70 border border-red-200/80 flex items-center justify-between hover:shadow-xs transition-shadow">
                                                <div>
                                                    <span className="text-[11px] font-bold text-red-900 block flex items-center gap-1">
                                                        <span className="h-2 w-2 rounded-full bg-red-500 inline-block" /> Required
                                                    </span>
                                                    <span className="text-[10px] text-red-600 font-medium">Mandatory for roles</span>
                                                </div>
                                                <span className="text-base font-black text-red-700 bg-white px-2.5 py-0.5 rounded-lg border border-red-200 shadow-xs">
                                                    {importSummaryData.requiredCount || 0}
                                                </span>
                                            </div>
                                            <div className="p-3 rounded-xl bg-gray-100/70 border border-gray-300/80 flex items-center justify-between hover:shadow-xs transition-shadow">
                                                <div>
                                                    <span className="text-[11px] font-bold text-gray-900 block flex items-center gap-1">
                                                        <span className="h-2 w-2 rounded-full bg-gray-400 inline-block" /> Optional
                                                    </span>
                                                    <span className="text-[10px] text-gray-600 font-medium">Recommended / Add-on</span>
                                                </div>
                                                <span className="text-base font-black text-gray-700 bg-white px-2.5 py-0.5 rounded-lg border border-gray-300 shadow-xs">
                                                    {importSummaryData.optionalCount || 0}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Segmented Dual-Color Ratio Progress Bar */}
                                        {totalCreds > 0 && (
                                            <div className="space-y-1.5 pt-1">
                                                <div className="flex items-center justify-between text-[10px] font-bold">
                                                    <span className="text-red-700">{reqPercent}% Required</span>
                                                    <span className="text-gray-600">{optPercent}% Optional</span>
                                                </div>
                                                <div className="h-2.5 w-full bg-gray-200 rounded-full overflow-hidden flex shadow-inner">
                                                    <div
                                                        style={{ width: `${reqPercent}%` }}
                                                        className="bg-gradient-to-r from-red-500 to-rose-600 transition-all duration-700"
                                                    />
                                                    <div
                                                        style={{ width: `${optPercent}%` }}
                                                        className="bg-gradient-to-r from-gray-400 to-slate-500 transition-all duration-700"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            {/* Status Callout / Validation Feedback */}
                            {importSummaryData.tierColumnFound ? (
                                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900">
                                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-bold text-emerald-950">Tier Validation: Complete</p>
                                        <p className="text-emerald-800 text-[11px] mt-0.5 leading-relaxed">
                                            All credential tiers were explicitly parsed and synchronized from your spreadsheet.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                                    <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-bold text-amber-950">Notice: Tier Column Was Missing</p>
                                        <p className="text-amber-800 text-[11px] mt-0.5 leading-relaxed">
                                            Because no <strong>Tier</strong> column was found, credentials were set to <strong>Optional</strong> by default. You can change any credential to <strong>Required</strong> anytime by clicking its <strong>OPT</strong> chip in the Catalog Manager.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Modal Footer */}
                            <div className="flex justify-end pt-2">
                                <Button
                                    onClick={() => setShowImportSuccessModal(false)}
                                    className="bg-primary hover:bg-primary/90 text-white font-semibold text-xs h-9 px-6 rounded-lg shadow-sm"
                                >
                                    Done — View Updated Catalog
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
