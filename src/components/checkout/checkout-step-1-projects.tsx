"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { MapPin, User, Phone, ArrowRight, Pencil } from "lucide-react";
import Link from "next/link";

import { PixelatedImage } from "@/components/ui/pixelated-image";

export interface SupervisorOption {
    id: string;
    name: string;
    phone: string;
    email?: string;
    role?: string;
}

export interface ProjectAssignment {
    projectId: string;
    projectName: string;
    siteAddress: string;
    supervisorId?: string;
    supervisorName: string;
    supervisorPhone: string;
}

interface Step1ProjectsProps {
    cartItems: any[];
    projects: any[];
    supervisors?: SupervisorOption[];
    assignments: Record<string, ProjectAssignment>;
    onUpdateAssignment: (workerId: string, updates: Partial<ProjectAssignment>) => void;
    onNext: () => void;
    onEditSchedule?: (item: any) => void;
}

export function CheckoutStep1Projects({
    cartItems,
    projects,
    supervisors = [],
    assignments,
    onUpdateAssignment,
    onNext,
    onEditSchedule,
}: Step1ProjectsProps) {
    // Check if all workers have project, supervisor name, and supervisor phone
    const isStepComplete = cartItems.every((item) => {
        const a = assignments[item.id];
        return a && a.projectId && a.supervisorName?.trim() && a.supervisorPhone?.trim();
    });

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
            <div>
                <h2 className="text-xl font-extrabold text-gray-900">
                    1. Assign Workers to Projects / Job Sites
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                    Select a job site and provide on-site field supervisor contact details for each dispatched worker.
                </p>
            </div>

            <div className="space-y-6">
                {cartItems.map((item) => {
                    const rawName = item.employee_user?.full_name || item.employee_profile?.trade || 'Worker';
                    const parts = rawName.trim().split(/\s+/);
                    const toTitle = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
                    const firstName = toTitle(parts[0] || 'Worker');
                    const lastInitial = parts.length > 1 ? `${parts[parts.length - 1][0].toUpperCase()}.` : '';
                    const displayName = `${firstName} ${lastInitial}`.trim();
                    const photoUrl = item.employee_profile?.photo_url || item.employee_user?.avatar_url || null;

                    const initials = (
                        (parts[0]?.[0] || 'W') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
                    ).toUpperCase().slice(0, 2);

                    const colorThemes = [
                        { bg: "bg-blue-100", text: "text-blue-700", border: "border-blue-200" },
                        { bg: "bg-amber-100", text: "text-amber-800", border: "border-amber-200" },
                        { bg: "bg-emerald-100", text: "text-emerald-800", border: "border-emerald-200" },
                        { bg: "bg-purple-100", text: "text-purple-800", border: "border-purple-200" },
                    ];
                    const themeIdx = (rawName.charCodeAt(0) || 0) % colorThemes.length;
                    const theme = colorThemes[themeIdx];

                    const trade = item.role_title || item.employee_roles?.[0]?.role_name || item.employee_profile?.trade || 'Tradesperson';

                    const currentAssignment = assignments[item.id] || {
                        projectId: '',
                        projectName: '',
                        siteAddress: '',
                        supervisorId: '',
                        supervisorName: '',
                        supervisorPhone: '',
                    };

                    return (
                        <div
                            key={item.id}
                            className="p-5 rounded-2xl border border-gray-200 bg-gray-50/40 space-y-4"
                        >
                            {/* Worker Header & Avatar */}
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="h-11 w-11 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs ring-1 ring-slate-200/80 shadow-xs overflow-hidden shrink-0 relative flex items-center justify-center">
                                        {photoUrl ? (
                                            <PixelatedImage src={photoUrl} alt={displayName} sampleSize={12} className="w-full h-full object-cover" />
                                        ) : (
                                            <div className={`h-full w-full ${theme.bg} ${theme.text} flex items-center justify-center font-black text-xs`}>
                                                {initials}
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        <h3 className="font-extrabold text-sm text-gray-900">
                                            {displayName}
                                        </h3>
                                        <p className="text-xs text-gray-500 font-medium">{trade}</p>
                                    </div>
                                </div>
                                {onEditSchedule ? (
                                    <button
                                        type="button"
                                        onClick={() => onEditSchedule(item)}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline transition-all cursor-pointer"
                                    >
                                        <Pencil size={12} />
                                        <span>Edit Schedule</span>
                                    </button>
                                ) : (
                                    <Link
                                        href="/app/cart"
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline transition-all"
                                    >
                                        <Pencil size={12} />
                                        <span>Edit Schedule</span>
                                    </Link>
                                )}
                            </div>

                            {/* Form Fields: Row 1 (Project & Address), Row 2 (Supervisor Dropdown & Auto Phone) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                {/* Assigned Project (Read-Only) */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1">
                                        <span>Assigned Project</span>
                                    </label>
                                    <Input
                                        readOnly
                                        value={currentAssignment.projectName || item.project?.name || 'Assigned Project'}
                                        className="bg-gray-100/80 text-xs h-10 border-gray-200 text-gray-800 font-semibold cursor-not-allowed rounded-xl"
                                    />
                                </div>

                                {/* Site Address (Auto-filled) */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-gray-600">
                                        Site Address <span className="text-[10px] text-gray-400 font-normal">(Auto-filled from project)</span>
                                    </label>
                                    <div className="relative">
                                        <MapPin size={15} className="absolute left-3 top-3 text-gray-400" />
                                        <Input
                                            readOnly
                                            value={currentAssignment.siteAddress || 'Site address on file'}
                                            placeholder="Site address will appear here"
                                            className="pl-8 bg-gray-100/80 text-xs h-10 border-gray-200 text-gray-700 cursor-not-allowed font-mono rounded-xl"
                                        />
                                    </div>
                                </div>

                                {/* Assign Field Supervisor (Dropdown) */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1">
                                        <span>Assign Field Supervisor</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <Select
                                            value={currentAssignment.supervisorId || (supervisors.find(s => s.name === currentAssignment.supervisorName)?.id || "")}
                                            onValueChange={(selectedId) => {
                                                const sup = supervisors.find(s => s.id === selectedId);
                                                if (sup) {
                                                    onUpdateAssignment(item.id, {
                                                        supervisorId: sup.id,
                                                        supervisorName: sup.name,
                                                        supervisorPhone: sup.phone,
                                                    });
                                                }
                                            }}
                                        >
                                            <SelectTrigger className="w-full bg-white text-xs h-10 border-gray-300 rounded-xl pl-8 font-medium">
                                                <User size={15} className="absolute left-3 top-3 text-gray-400" />
                                                <SelectValue placeholder="Select Field Supervisor" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-white border-gray-200 rounded-xl shadow-lg z-50">
                                                {supervisors.length === 0 ? (
                                                    <div className="p-3 text-xs text-gray-500 text-center">
                                                        No supervisors or team members found
                                                    </div>
                                                ) : (
                                                    supervisors.map((sup) => (
                                                        <SelectItem key={sup.id} value={sup.id} className="text-xs cursor-pointer py-2">
                                                            <div className="flex flex-col text-left">
                                                                <span className="font-semibold text-gray-900">{sup.name}</span>
                                                                <span className="text-[11px] text-gray-500">
                                                                    {sup.role ? `${sup.role} • ` : ''}{sup.phone || sup.email || 'No phone in profile'}
                                                                </span>
                                                            </div>
                                                        </SelectItem>
                                                    ))
                                                )}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                {/* Field Supervisor Phone (Auto-filled from profile) */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                                        <span>Field Supervisor Phone</span>
                                        <span className="text-[10px] text-gray-400 font-normal">(Auto-filled from profile)</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <Phone size={15} className="absolute left-3 top-3 text-gray-400" />
                                        <Input
                                            readOnly
                                            value={currentAssignment.supervisorPhone || ''}
                                            placeholder="Auto-filled from supervisor profile"
                                            className="pl-8 bg-gray-100/80 text-xs h-10 border-gray-200 text-gray-700 cursor-not-allowed font-mono rounded-xl"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Next Step Action */}
            <div className="pt-4 flex justify-end">
                <Button
                    size="lg"
                    disabled={!isStepComplete}
                    onClick={onNext}
                    className="h-11 px-6 bg-[#1e3a8a] hover:bg-[#172554] text-white font-bold rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                >
                    <span>Next: Review Insurance</span>
                    <ArrowRight size={14} />
                </Button>
            </div>
        </Card>
    );
}
