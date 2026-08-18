"use client";

import { useState, useRef } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Dialog, DialogContent, DialogTrigger, DialogTitle,
} from "@/components/ui/dialog";
import {
    Loader2, FileText, X, AlertCircle, CheckCircle2, ZoomIn, ZoomOut, Trash2,
} from "lucide-react";

export interface CertState {
    id?: string;
    system_certification_id: string | null;
    custom_name: string;
    expiration_date: string;
    document_url: string;
    isNew?: boolean;
}

interface CertificationRowProps {
    cert: CertState;
    systemCerts: { id: string; name: string }[];
    workerId: string;
    onChange: (c: CertState) => void;
    onDelete: () => void;
    isGlobalDragging?: boolean;
}

export function CertificationRow({
    cert, systemCerts, workerId, onChange, onDelete, isGlobalDragging,
}: CertificationRowProps) {
    const [uploading, setUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [imageZoom, setImageZoom] = useState(1);
    const fileRef = useRef<HTMLInputElement>(null);

    const isExpired = cert.expiration_date && new Date(cert.expiration_date) < new Date();
    const isExpiringSoon = cert.expiration_date && !isExpired &&
        new Date(cert.expiration_date) < new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const isGlobalHighlight = isGlobalDragging && !cert.document_url;

    const documentExtension = cert.document_url?.split('.').pop()?.split('?')[0].toLowerCase() || 'pdf';
    const documentBaseName = cert.custom_name
        ? cert.custom_name.replace(/[^a-zA-Z0-9_\- ]/g, "").replace(/\s+/g, "_")
        : "Certification_Document";
    const documentDisplayName = `${documentBaseName}.${documentExtension}`;
    const isImage = ["jpg", "jpeg", "png", "gif", "webp"].includes(documentExtension);

    const handleDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
    const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
    const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFileUpload(f);
    };

    const handleFileUpload = async (file: File) => {
        setUploading(true);
        try {
            const extension = file.name.split('.').pop() || 'pdf';
            const baseName = (cert.custom_name || "Certification_Document")
                .replace(/[^a-zA-Z0-9_\- ]/g, "").replace(/\s+/g, "_");
            const formData = new FormData();
            formData.append("file", file, `${baseName}.${extension}`);
            formData.append("worker_id", workerId);
            const res = await fetch("/api/upload/certification", { method: "POST", body: formData });
            if (!res.ok) throw new Error((await res.json()).error || "Upload failed");
            const { url } = await res.json();
            onChange({ ...cert, document_url: url });
        } catch (e: unknown) {
            alert(e instanceof Error ? e.message : "Upload failed");
        } finally {
            setUploading(false);
        }
    };

    return (
        <div
            className={`grid grid-cols-1 sm:grid-cols-[2fr_1.5fr_2fr_auto] gap-3 items-end p-dynamic rounded-lg relative transition-all duration-200 ${
                isDragging ? "border border-primary ring-2 ring-blue-400 bg-blue-50/50 scale-[1.01]" :
                isGlobalHighlight ? "animate-marching-ants bg-blue-50/20" :
                "border border-gray-100 bg-gray-50/50"
            }`}
            onDragEnter={cert.document_url ? undefined : handleDragEnter}
            onDragOver={cert.document_url ? undefined : handleDragOver}
            onDragLeave={cert.document_url ? undefined : handleDragLeave}
            onDrop={cert.document_url ? undefined : handleDrop}
        >
            {isDragging && <div className="absolute inset-0 z-10 rounded-lg" />}

            {/* Cert Name */}
            <div className="space-y-1">
                {cert.isNew ? (
                    <div>
                        <Label className="text-xs text-text-secondary">Certification Name</Label>
                        <Select
                            value={cert.system_certification_id || "__custom__"}
                            onValueChange={v => {
                                if (v === "__custom__") {
                                    onChange({ ...cert, system_certification_id: null, custom_name: "" });
                                } else {
                                    const sc = systemCerts.find(c => c.id === v);
                                    onChange({ ...cert, system_certification_id: v, custom_name: sc?.name || "" });
                                }
                            }}
                        >
                            <SelectTrigger className="bg-white h-9">
                                <SelectValue placeholder="Select or type..." />
                            </SelectTrigger>
                            <SelectContent>
                                {systemCerts.map(sc => (
                                    <SelectItem key={sc.id} value={sc.id}>{sc.name}</SelectItem>
                                ))}
                                <SelectItem value="__custom__">Custom...</SelectItem>
                            </SelectContent>
                        </Select>
                        {cert.system_certification_id === null && (
                            <Input
                                placeholder="Enter certification name"
                                value={cert.custom_name}
                                onChange={e => onChange({ ...cert, custom_name: e.target.value })}
                                className="bg-white mt-1.5 h-9 text-sm"
                            />
                        )}
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        {isExpired ? (
                            <AlertCircle size={14} className="text-red-500 shrink-0" />
                        ) : isExpiringSoon ? (
                            <AlertCircle size={14} className="text-amber-500 shrink-0" />
                        ) : (
                            <CheckCircle2 size={14} className="text-green-500 shrink-0" />
                        )}
                        <span className="text-sm font-medium text-gray-800">{cert.custom_name}</span>
                    </div>
                )}
            </div>

            {/* Expiration */}
            <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Expiration Date</Label>
                <Input
                    type="date"
                    value={cert.expiration_date}
                    onChange={e => onChange({ ...cert, expiration_date: e.target.value })}
                    className={`bg-white h-9 text-sm ${isExpired ? "border-red-300 text-red-600" : ""}`}
                />
            </div>

            {/* Document Upload */}
            <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Certification Document</Label>
                {cert.document_url ? (
                    <div className="flex items-center gap-2 border border-green-200 bg-green-50 rounded-md px-3 py-1.5">
                        <FileText size={14} className="text-green-600 shrink-0" />
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-xs text-green-700 truncate hover:underline flex-1 text-left">
                                    {documentDisplayName}
                                </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-6xl h-[90vh] p-0 flex flex-col gap-0 border-none bg-transparent shadow-none" onCloseAutoFocus={() => setImageZoom(1)}>
                                <DialogTitle className="sr-only">View Document</DialogTitle>
                                <div className="flex-1 w-full bg-black/90 backdrop-blur-xl rounded-2xl overflow-hidden relative shadow-2xl border border-white/20 flex flex-col">
                                    {isImage ? (
                                        <>
                                            <div className="absolute bottom-6 right-6 z-50 flex items-center gap-1 bg-black/70 border border-white/10 backdrop-blur-md rounded-xl p-1.5 shadow-xl">
                                                <Button type="button" variant="ghost" size="icon" className="h-10 w-10 hover:bg-white/20 rounded-lg" onClick={() => setImageZoom(z => Math.max(0.5, z - 0.25))}>
                                                    <ZoomOut size={18} />
                                                </Button>
                                                <div className="flex items-center text-sm font-mono text-white/90 px-3 min-w-[70px] justify-center select-none">
                                                    {Math.round(imageZoom * 100)}%
                                                </div>
                                                <Button type="button" variant="ghost" size="icon" className="h-10 w-10 hover:bg-white/20 rounded-lg" onClick={() => setImageZoom(z => Math.min(5, z + 0.25))}>
                                                    <ZoomIn size={18} />
                                                </Button>
                                            </div>
                                            <div className="flex-1 overflow-auto flex items-center justify-center p-6 relative">
                                                <div
                                                    style={{ transform: `scale(${imageZoom})`, transformOrigin: 'center center', transition: 'transform 0.15s cubic-bezier(0.4, 0, 0.2, 1)' }}
                                                    className="flex items-center justify-center min-w-full min-h-full"
                                                >
                                                    <img
                                                        src={cert.document_url}
                                                        alt={documentDisplayName}
                                                        className="max-w-full max-h-full object-contain pointer-events-none drop-shadow-2xl"
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <iframe
                                            src={cert.document_url}
                                            className="absolute inset-0 w-full h-full border-0 bg-white"
                                            title={documentDisplayName}
                                        />
                                    )}
                                </div>
                            </DialogContent>
                        </Dialog>
                        <button onClick={() => onChange({ ...cert, document_url: "" })} className="ml-auto shrink-0">
                            <X size={12} className="text-green-600 hover:text-red-500" />
                        </button>
                    </div>
                ) : (
                    <div className="flex gap-2 relative">
                        <input
                            ref={fileRef}
                            type="file"
                            accept="application/pdf,image/*"
                            className="hidden"
                            onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
                        />
                        <Button
                            type="button" variant="outline" size="sm"
                            className={`h-9 flex-1 border-dashed transition-colors ${isDragging ? "border-primary text-primary bg-blue-50/50" : "border-table-border hover:border-primary hover:text-primary"}`}
                            onClick={() => fileRef.current?.click()}
                            disabled={uploading}
                        >
                            {uploading
                                ? <><Loader2 size={13} className="mr-1.5 animate-spin" />Uploading...</>
                                : <><FileText size={13} className="mr-1.5" />{isDragging ? "Drop here!" : "Upload PDF (Drag & Drop)"}</>
                            }
                        </Button>
                    </div>
                )}
            </div>

            <Button variant="ghost" size="sm" onClick={onDelete} className="hover:text-red-500 hover:bg-red-50 h-9 w-9 p-0 shrink-0">
                <Trash2 size={15} />
            </Button>
        </div>
    );
}
