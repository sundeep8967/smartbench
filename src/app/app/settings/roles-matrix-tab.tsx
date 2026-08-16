"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ShieldCheck } from "lucide-react";

interface RoleSection {
    section: string;
    rows: {
        feature: string;
        access: string[]; // [Admin, Office Manager, Field Supervisor, Field Worker, Member]
    }[];
}

const ROLES = ["Admin", "Office Manager", "Field Supervisor", "Field Worker", "Member"];

const ROLE_COLORS = [
    "bg-red-50 text-red-700 border-red-200",
    "bg-orange-50 text-orange-700 border-orange-200",
    "bg-blue-50 text-blue-700 border-blue-200",
    "bg-gray-100 text-gray-700 border-gray-200",
    "bg-slate-100 text-slate-600 border-slate-200",
];

const SECTIONS: RoleSection[] = [
    {
        section: "Company & Settings",
        rows: [
            { feature: "Company Profile & Address", access: ["Full Access", "Full Access", "View", "No Access", "No Access"] },
            { feature: "Insurance Vault & Certificates", access: ["Full Access", "Full Access", "View", "No Access", "No Access"] },
            { feature: "Billing, Plans & Stripe Payouts", access: ["Full Access", "No Access", "No Access", "No Access", "No Access"] },
            { feature: "Company Policies & Penalties", access: ["Full Access", "Full Access", "View", "No Access", "No Access"] },
            { feature: "Break & Lunch Policy Builder", access: ["Full Access", "Full Access", "View", "No Access", "No Access"] },
            { feature: "Manage Team & Roles", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Delete / Cancel Company Account", access: ["Full Access", "No Access", "No Access", "No Access", "No Access"] },
        ]
    },
    {
        section: "Employee & Crew Management",
        rows: [
            { feature: "View Employee Roster", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
            { feature: "Invite New Employees / Workers", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Edit Skills, Certifications & Rates", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Approve Worker Onboarding Profile", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "List Employee to Marketplace", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Set Availability Calendar", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
            { feature: "Deactivate / Archive Employee", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
        ]
    },
    {
        section: "Marketplace & Borrowing",
        rows: [
            { feature: "Browse & Search Marketplace", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
            { feature: "Request Booking (Borrow Tradesperson)", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Approve Inbound Booking (Lending)", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Cancel Active Booking / Shift", access: ["Full Access", "Full Access", "No Access", "No Access", "No Access"] },
            { feature: "Report Dispute / No-Show", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
            { feature: "Review & Rate Borrowed Tradesperson", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
        ]
    },
    {
        section: "Shifts, Time Clock & Timesheets",
        rows: [
            { feature: "View Job Site & Shift Details", access: ["Full Access", "Full Access", "Full Access", "Assigned", "Assigned"] },
            { feature: "GPS Mobile Time Clock (Punch In/Out)", access: ["No Access", "No Access", "Assigned", "Assigned", "Assigned"] },
            { feature: "Record Paid / Unpaid Breaks", access: ["No Access", "No Access", "Assigned", "Assigned", "Assigned"] },
            { feature: "Submit Timesheet for Week", access: ["No Access", "No Access", "Assigned", "Assigned", "Assigned"] },
            { feature: "Approve Timesheets (Lender Side)", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
            { feature: "Approve Timesheets (Borrower Side)", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
            { feature: "Manual Time Entry / Edit with Reason", access: ["Full Access", "Full Access", "Full Access", "No Access", "No Access"] },
        ]
    },
    {
        section: "Profile & Personal Settings",
        rows: [
            { feature: "Edit Personal Name, Phone & Avatar", access: ["Own", "Own", "Own", "Own", "Own"] },
            { feature: "Edit Trade Skills & Experience", access: ["Own", "Own", "Own", "Own", "Own"] },
            { feature: "Submit Profile for Approval", access: ["No Access", "No Access", "No Access", "Own", "Own"] },
            { feature: "Travel Radius & Proximity", access: ["Own", "Own", "Own", "Own", "Own"] },
            { feature: "Notification Preferences", access: ["Own", "Own", "Own", "Own", "Own"] },
        ]
    }
];

function getAccessColor(val: string): string {
    if (val === "Full Access") return "text-emerald-700 font-semibold bg-emerald-50/70";
    if (val === "View") return "text-blue-700 font-medium bg-blue-50/50";
    if (val === "Own" || val === "Assigned") return "text-orange-700 font-medium bg-orange-50/50";
    return "text-gray-400 font-normal";
}

export function RolesMatrixTab() {
    return (
        <div className="space-y-4">
            <Card className="shadow-sm border-card-border overflow-hidden bg-white">
                <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                    <div className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-primary" />
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Roles &amp; Permissions Matrix</CardTitle>
                            <CardDescription className="text-xs text-text-secondary mt-0.5">
                                Overview of features, screens, and administrative capabilities accessible to each team role.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                            <thead>
                                <tr className="border-b border-card-border bg-gray-50/80">
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-900 w-1/3">Feature / Capability</th>
                                    {ROLES.map((role, i) => (
                                        <th key={role} className="px-4 py-3.5 text-center font-bold">
                                            <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full border ${ROLE_COLORS[i]}`}>
                                                {role}
                                            </span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {SECTIONS.map((sec) => (
                                    <React.Fragment key={sec.section}>
                                        <tr className="bg-gray-50 border-t border-card-border">
                                            <td colSpan={ROLES.length + 1} className="px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
                                                {sec.section}
                                            </td>
                                        </tr>
                                        {sec.rows.map((row, ri) => (
                                            <tr 
                                                key={row.feature} 
                                                className={`border-t border-card-border/60 ${ri % 2 === 0 ? "bg-white" : "bg-gray-50/30"} hover:bg-blue-50/20 transition-colors`}
                                            >
                                                <td className="px-5 py-3 text-xs font-medium text-gray-700">{row.feature}</td>
                                                {row.access.map((val, vi) => (
                                                    <td key={`${row.feature}-${ROLES[vi]}`} className={`px-4 py-3 text-center text-xs ${getAccessColor(val)}`}>
                                                        {val}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="px-5 py-3 border-t border-card-border bg-gray-50/50 flex flex-wrap gap-4 text-[11px] text-text-secondary">
                        <span className="flex items-center gap-1.5"><span className="font-semibold text-emerald-700">Full Access</span> — can view, create, edit &amp; delete</span>
                        <span className="flex items-center gap-1.5"><span className="font-semibold text-blue-600">View</span> — read-only access</span>
                        <span className="flex items-center gap-1.5"><span className="font-semibold text-orange-600">Own/Assigned</span> — limited to their own or assigned records</span>
                        <span className="flex items-center gap-1.5"><span className="font-semibold text-gray-400">No Access</span> — feature is hidden</span>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
