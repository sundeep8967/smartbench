"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
    ShieldCheck,
    Search,
    Star,
    Plus,
    Check,
    Lock,
    ChevronDown
} from "lucide-react";

interface RoleDef {
    id: string;
    name: string;
    badgeColor: string;
    isSystemDefault?: boolean;
    description: string;
}

interface PermissionRow {
    feature: string;
    view: "all" | "assigned" | "none";
    add: boolean;
    edit: boolean;
    delete: boolean;
    isKeyCapability?: boolean;
}

interface PermissionSection {
    section: string;
    rows: PermissionRow[];
}

const ROLES: RoleDef[] = [
    { id: "admin", name: "Admin", badgeColor: "bg-red-50 text-red-700 border-red-200", isSystemDefault: true, description: "Full company administration and all financial settings" },
    { id: "manager", name: "Office Manager", badgeColor: "bg-orange-50 text-orange-700 border-orange-200", isSystemDefault: true, description: "Crew management, marketplace borrowing, and timesheets" },
    { id: "supervisor", name: "Field Supervisor", badgeColor: "bg-blue-50 text-blue-700 border-blue-200", description: "Job site oversight, GPS punches, and timesheet approvals" },
    { id: "worker", name: "Field Worker", badgeColor: "bg-gray-100 text-gray-700 border-gray-200", description: "Personal schedule, GPS mobile punch clock, and weekly timesheets" },
    { id: "member", name: "Member", badgeColor: "bg-slate-100 text-slate-600 border-slate-200", description: "Standard member with limited read-only and personal profile access" },
];

const PERMISSIONS_BY_ROLE: Record<string, PermissionSection[]> = {
    admin: [
        {
            section: "FINANCIAL & BILLING",
            rows: [
                { feature: "Company Estimates & Invoices", view: "all", add: true, edit: true, delete: true, isKeyCapability: true },
                { feature: "Purchase Orders & Subcontracts", view: "all", add: true, edit: true, delete: true },
                { feature: "Bills & Payouts (Stripe Connect)", view: "all", add: true, edit: true, delete: true, isKeyCapability: true },
                { feature: "Company Budget & Margins", view: "all", add: true, edit: true, delete: false, isKeyCapability: true },
                { feature: "Bid Requests & Marketplace Rates", view: "all", add: true, edit: true, delete: true },
                { feature: "Lending Markup & Burden Calculator", view: "all", add: true, edit: true, delete: true },
            ]
        },
        {
            section: "CREW & EMPLOYEE MANAGEMENT",
            rows: [
                { feature: "Team Members & Roster", view: "all", add: true, edit: true, delete: true },
                { feature: "Approve Worker Profiles", view: "all", add: true, edit: true, delete: true, isKeyCapability: true },
                { feature: "Marketplace Listings", view: "all", add: true, edit: true, delete: true },
                { feature: "Availability & Scheduling", view: "all", add: true, edit: true, delete: true },
            ]
        },
        {
            section: "TIMESHEETS & TIME CLOCK",
            rows: [
                { feature: "All Crew GPS Punches & Live Status", view: "all", add: true, edit: true, delete: true },
                { feature: "Timesheet Approvals (Lender & Borrower)", view: "all", add: true, edit: true, delete: true, isKeyCapability: true },
                { feature: "Manual Time Entry with Reason", view: "all", add: true, edit: true, delete: true },
            ]
        }
    ],
    manager: [
        {
            section: "FINANCIAL & BILLING",
            rows: [
                { feature: "Company Estimates & Invoices", view: "all", add: true, edit: true, delete: false },
                { feature: "Purchase Orders & Subcontracts", view: "all", add: true, edit: true, delete: false },
                { feature: "Bills & Payouts (Stripe Connect)", view: "none", add: false, edit: false, delete: false },
                { feature: "Company Budget & Margins", view: "all", add: false, edit: false, delete: false },
                { feature: "Bid Requests & Marketplace Rates", view: "all", add: true, edit: true, delete: false },
                { feature: "Lending Markup & Burden Calculator", view: "all", add: true, edit: true, delete: false },
            ]
        },
        {
            section: "CREW & EMPLOYEE MANAGEMENT",
            rows: [
                { feature: "Team Members & Roster", view: "all", add: true, edit: true, delete: false },
                { feature: "Approve Worker Profiles", view: "all", add: true, edit: true, delete: false, isKeyCapability: true },
                { feature: "Marketplace Listings", view: "all", add: true, edit: true, delete: false },
                { feature: "Availability & Scheduling", view: "all", add: true, edit: true, delete: false },
            ]
        },
        {
            section: "TIMESHEETS & TIME CLOCK",
            rows: [
                { feature: "All Crew GPS Punches & Live Status", view: "all", add: true, edit: true, delete: false },
                { feature: "Timesheet Approvals (Lender & Borrower)", view: "all", add: true, edit: true, delete: false, isKeyCapability: true },
                { feature: "Manual Time Entry with Reason", view: "all", add: true, edit: true, delete: false },
            ]
        }
    ],
    supervisor: [
        {
            section: "FINANCIAL & BILLING",
            rows: [
                { feature: "Company Estimates & Invoices", view: "none", add: false, edit: false, delete: false },
                { feature: "Purchase Orders & Subcontracts", view: "none", add: false, edit: false, delete: false },
                { feature: "Bills & Payouts (Stripe Connect)", view: "none", add: false, edit: false, delete: false },
                { feature: "Company Budget & Margins", view: "none", add: false, edit: false, delete: false },
                { feature: "Bid Requests & Marketplace Rates", view: "none", add: false, edit: false, delete: false },
                { feature: "Lending Markup & Burden Calculator", view: "none", add: false, edit: false, delete: false },
            ]
        },
        {
            section: "CREW & EMPLOYEE MANAGEMENT",
            rows: [
                { feature: "Team Members & Roster", view: "all", add: false, edit: false, delete: false },
                { feature: "Approve Worker Profiles", view: "none", add: false, edit: false, delete: false },
                { feature: "Marketplace Listings", view: "none", add: false, edit: false, delete: false },
                { feature: "Availability & Scheduling", view: "all", add: false, edit: false, delete: false },
            ]
        },
        {
            section: "TIMESHEETS & TIME CLOCK",
            rows: [
                { feature: "Assigned Job Site GPS Punches", view: "assigned", add: true, edit: true, delete: false, isKeyCapability: true },
                { feature: "Timesheet Approvals (Assigned Shifts)", view: "assigned", add: true, edit: true, delete: false, isKeyCapability: true },
                { feature: "Manual Time Entry with Reason", view: "assigned", add: true, edit: true, delete: false },
            ]
        }
    ],
    worker: [
        {
            section: "FINANCIAL & BILLING",
            rows: [
                { feature: "Company Estimates & Invoices", view: "none", add: false, edit: false, delete: false },
                { feature: "Purchase Orders & Subcontracts", view: "none", add: false, edit: false, delete: false },
                { feature: "Bills & Payouts (Stripe Connect)", view: "none", add: false, edit: false, delete: false },
                { feature: "Company Budget & Margins", view: "none", add: false, edit: false, delete: false },
                { feature: "Bid Requests & Marketplace Rates", view: "none", add: false, edit: false, delete: false },
                { feature: "Lending Markup & Burden Calculator", view: "none", add: false, edit: false, delete: false },
            ]
        },
        {
            section: "CREW & EMPLOYEE MANAGEMENT",
            rows: [
                { feature: "Team Members & Roster", view: "none", add: false, edit: false, delete: false },
                { feature: "Personal Profile, Skills & Avatar", view: "assigned", add: true, edit: true, delete: false, isKeyCapability: true },
                { feature: "Submit Profile for Approval", view: "assigned", add: true, edit: false, delete: false },
                { feature: "Marketplace Listings", view: "none", add: false, edit: false, delete: false },
            ]
        },
        {
            section: "TIMESHEETS & TIME CLOCK",
            rows: [
                { feature: "GPS Mobile Time Clock (Punch In/Out)", view: "assigned", add: true, edit: false, delete: false, isKeyCapability: true },
                { feature: "Record Paid / Unpaid Breaks", view: "assigned", add: true, edit: false, delete: false },
                { feature: "Submit Weekly Timesheet", view: "assigned", add: true, edit: false, delete: false, isKeyCapability: true },
            ]
        }
    ],
    member: [
        {
            section: "FINANCIAL & BILLING",
            rows: [
                { feature: "Company Estimates & Invoices", view: "none", add: false, edit: false, delete: false },
                { feature: "Purchase Orders & Subcontracts", view: "none", add: false, edit: false, delete: false },
                { feature: "Bills & Payouts (Stripe Connect)", view: "none", add: false, edit: false, delete: false },
                { feature: "Company Budget & Margins", view: "none", add: false, edit: false, delete: false },
                { feature: "Bid Requests & Marketplace Rates", view: "none", add: false, edit: false, delete: false },
                { feature: "Lending Markup & Burden Calculator", view: "none", add: false, edit: false, delete: false },
            ]
        },
        {
            section: "CREW & EMPLOYEE MANAGEMENT",
            rows: [
                { feature: "Team Members & Roster", view: "none", add: false, edit: false, delete: false },
                { feature: "Personal Profile, Skills & Avatar", view: "assigned", add: true, edit: true, delete: false },
                { feature: "Marketplace Listings", view: "none", add: false, edit: false, delete: false },
            ]
        },
        {
            section: "TIMESHEETS & TIME CLOCK",
            rows: [
                { feature: "GPS Mobile Time Clock (Punch In/Out)", view: "assigned", add: true, edit: false, delete: false },
                { feature: "Submit Weekly Timesheet", view: "assigned", add: true, edit: false, delete: false },
            ]
        }
    ]
};

export function RolesMatrixTab() {
    const [selectedRoleId, setSelectedRoleId] = useState<string>("admin");
    const [searchQuery, setSearchQuery] = useState("");

    const filteredRoles = ROLES.filter(r => 
        r.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const activeRole = ROLES.find(r => r.id === selectedRoleId) || ROLES[0];
    const sections = PERMISSIONS_BY_ROLE[selectedRoleId] || PERMISSIONS_BY_ROLE.admin;

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-gray-900 tracking-tight">Roles &amp; Permissions</h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                        Manage permissions, operational access, and administrative capabilities for each role.
                    </p>
                </div>
            </div>

            {/* Main Master-Detail Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* ─── Left Sidebar: Team Roles ─── */}
                <Card className="lg:col-span-4 shadow-sm border-card-border bg-white overflow-hidden">
                    <div className="p-3.5 border-b border-card-border bg-gray-50/50 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-text-tertiary">Team Roles</span>
                        </div>
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-tertiary" />
                            <Input
                                placeholder="Search for a role"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-8 pl-8 text-xs bg-white"
                            />
                        </div>
                    </div>

                    <div className="divide-y divide-card-border/60">
                        {filteredRoles.map((role) => {
                            const isSelected = role.id === selectedRoleId;
                            return (
                                <button
                                    key={role.id}
                                    type="button"
                                    onClick={() => setSelectedRoleId(role.id)}
                                    className={`w-full text-left p-3.5 transition-colors flex items-center justify-between cursor-pointer ${
                                        isSelected 
                                            ? "bg-blue-50/70 border-l-4 border-l-primary text-primary font-bold" 
                                            : "hover:bg-gray-50 text-gray-700"
                                    }`}
                                >
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs">{role.name}</span>
                                        {role.isSystemDefault && (
                                            <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                                        )}
                                    </div>
                                    <Badge variant="outline" className={`text-[10px] ${role.badgeColor}`}>
                                        {role.id.toUpperCase()}
                                    </Badge>
                                </button>
                            );
                        })}
                    </div>
                </Card>

                {/* ─── Right Panel: Permissions Detail Table ─── */}
                <div className="lg:col-span-8 space-y-4">
                    {/* Role Header Banner */}
                    <div className="p-4 bg-white rounded-xl border border-card-border shadow-xs flex items-center justify-between">
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold text-gray-900">{activeRole.name}</span>
                                {activeRole.isSystemDefault && (
                                    <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                                )}
                            </div>
                            <p className="text-xs text-text-secondary mt-0.5">{activeRole.description}</p>
                        </div>
                        <span className="text-xs text-text-tertiary bg-gray-100 px-2.5 py-1 rounded-md font-medium">
                            System Role (Preset)
                        </span>
                    </div>

                    {/* Permissions Sections */}
                    {sections.map((sec) => (
                        <Card key={sec.section} className="shadow-sm border-card-border overflow-hidden bg-white">
                            <div className="px-5 py-3 border-b border-card-border bg-gray-50/70 flex items-center justify-between">
                                <span className="text-xs font-bold tracking-wider uppercase text-gray-700">
                                    {sec.section}
                                </span>
                                <div className="grid grid-cols-4 gap-6 text-center text-xs font-bold text-gray-600 w-64 pr-2">
                                    <span>View</span>
                                    <span>Add</span>
                                    <span>Edit</span>
                                    <span>Delete</span>
                                </div>
                            </div>

                            <div className="divide-y divide-card-border/60">
                                {sec.rows.map((row) => (
                                    <div key={row.feature} className="px-5 py-3 flex items-center justify-between hover:bg-gray-50/40 transition-colors">
                                        <div className="flex items-center gap-2 flex-1 pr-4">
                                            <span className="text-xs font-medium text-gray-800">{row.feature}</span>
                                        </div>

                                        <div className="grid grid-cols-4 gap-6 items-center text-center w-64 pr-2">
                                            {/* View Column */}
                                            <div className="flex justify-center">
                                                {row.view === "all" ? (
                                                    <span className="h-4 w-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                                                        <Check className="h-3 w-3 stroke-[3]" />
                                                    </span>
                                                ) : row.view === "assigned" ? (
                                                    <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 flex items-center gap-0.5">
                                                        Can view <ChevronDown className="h-2.5 w-2.5" />
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-300">—</span>
                                                )}
                                            </div>

                                            {/* Add Column */}
                                            <div className="flex justify-center">
                                                {row.add ? (
                                                    <span className="h-4 w-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                                                        <Check className="h-3 w-3 stroke-[3]" />
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-300">—</span>
                                                )}
                                            </div>

                                            {/* Edit Column */}
                                            <div className="flex justify-center">
                                                {row.edit ? (
                                                    <span className="h-4 w-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                                                        <Check className="h-3 w-3 stroke-[3]" />
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-300">—</span>
                                                )}
                                            </div>

                                            {/* Delete Column */}
                                            <div className="flex justify-center">
                                                {row.delete ? (
                                                    <span className="h-4 w-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px] shadow-2xs">
                                                        <Check className="h-3 w-3 stroke-[3]" />
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-300">—</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    ))}
                </div>
            </div>
        </div>
    );
}

