"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { MapPin, User, Phone, ArrowRight, Pencil } from "lucide-react";
import Link from "next/link";

interface ProjectAssignment {
    projectId: string;
    projectName: string;
    siteAddress: string;
    supervisorName: string;
    supervisorPhone: string;
}

interface Step1ProjectsProps {
    cartItems: any[];
    projects: any[];
    assignments: Record<string, ProjectAssignment>;
    onUpdateAssignment: (workerId: string, updates: Partial<ProjectAssignment>) => void;
    onNext: () => void;
}

export function CheckoutStep1Projects({
    cartItems,
    projects,
    assignments,
    onUpdateAssignment,
    onNext,
}: Step1ProjectsProps) {
    // Check if all workers have project, supervisor name, and supervisor phone
    const isStepComplete = cartItems.every((item) => {
        const a = assignments[item.id];
        return a && a.projectId && a.supervisorName.trim() && a.supervisorPhone.trim();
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
                    const fullName = item.employee_user?.full_name || 'Worker';
                    const parts = fullName.trim().split(/\s+/);
                    const displayName = `${parts[0]} ${parts[1] ? `${parts[1][0]}.` : ''}`;
                    const trade = item.role_title || item.employee_roles?.[0]?.role_name || item.employee_profile?.trade || 'Tradesperson';
                    const initials = (parts[0]?.[0] || 'W') + (parts[1]?.[0] || '');

                    const currentAssignment = assignments[item.id] || {
                        projectId: '',
                        projectName: '',
                        siteAddress: '',
                        supervisorName: '',
                        supervisorPhone: '',
                    };

                    const handleProjectChange = (projId: string) => {
                        const proj = projects.find(p => p.id === projId);
                        const addressStr = proj
                            ? `${proj.address_line1 || proj.address || ''}${proj.city ? `, ${proj.city}` : ''}${proj.state ? `, ${proj.state}` : ''}${proj.postal_code ? ` ${proj.postal_code}` : ''}`
                            : '';
                        onUpdateAssignment(item.id, {
                            projectId: projId,
                            projectName: proj?.name || 'Assigned Project',
                            siteAddress: addressStr,
                        });
                    };

                    return (
                        <div
                            key={item.id}
                            className="p-5 rounded-2xl border border-gray-200 bg-gray-50/40 space-y-4"
                        >
                            {/* Worker Header & Locked Configuration Tag */}
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-xl bg-blue-100 border border-blue-200 text-blue-800 flex items-center justify-center font-black text-xs shrink-0">
                                        {initials}
                                    </div>
                                    <div>
                                        <h3 className="font-extrabold text-sm text-gray-900">
                                            {displayName}
                                        </h3>
                                        <p className="text-xs text-gray-500 font-medium">{trade}</p>
                                    </div>
                                </div>
                                <Link
                                    href="/app/cart"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline transition-all"
                                >
                                    <Pencil size={12} />
                                    <span>Edit Schedule / Scope</span>
                                </Link>
                            </div>

                            {/* Form Fields: Row 1 (Project & Address), Row 2 (Supervisor Name & Phone) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                {/* Assign Project */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1">
                                        <span>Assign Project</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <Select
                                        value={currentAssignment.projectId}
                                        onValueChange={handleProjectChange}
                                    >
                                        <SelectTrigger className="w-full bg-white text-xs h-10 border-gray-300 rounded-xl">
                                            <SelectValue placeholder="Select Project" />
                                        </SelectTrigger>
                                        <SelectContent className="z-[1000] bg-white border border-gray-200 rounded-xl">
                                            {projects.map((p) => (
                                                <SelectItem key={p.id} value={p.id} className="text-xs cursor-pointer">
                                                    {p.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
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
                                            value={currentAssignment.siteAddress || 'Select a project to load site address'}
                                            placeholder="Site address will appear here"
                                            className="pl-8 bg-gray-100/80 text-xs h-10 border-gray-200 text-gray-700 cursor-not-allowed font-mono rounded-xl"
                                        />
                                    </div>
                                </div>

                                {/* Field Supervisor Name */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1">
                                        <span>Field Supervisor Name</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <User size={15} className="absolute left-3 top-3 text-gray-400" />
                                        <Input
                                            value={currentAssignment.supervisorName}
                                            onChange={(e) => onUpdateAssignment(item.id, { supervisorName: e.target.value })}
                                            placeholder="e.g. Mike Vance"
                                            className="pl-8 bg-white text-xs h-10 border-gray-300 rounded-xl"
                                        />
                                    </div>
                                </div>

                                {/* Field Supervisor Phone */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1">
                                        <span>Field Supervisor Phone</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <Phone size={15} className="absolute left-3 top-3 text-gray-400" />
                                        <Input
                                            value={currentAssignment.supervisorPhone}
                                            onChange={(e) => onUpdateAssignment(item.id, { supervisorPhone: e.target.value })}
                                            placeholder="e.g. (651) 555-0192"
                                            className="pl-8 bg-white text-xs h-10 border-gray-300 rounded-xl"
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
