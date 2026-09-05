"use client";

import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { TablePagination } from "@/components/ui/table-pagination";
import { Search, Info, Trash2, Crown, AlertTriangle } from "lucide-react";
import { DelegationModal } from "./delegation-modal";

export interface TeamMember {
    id: string;
    user_id: string;
    roles: string[] | string;
    status: string;
    users: {
        full_name: string | null;
        email: string | null;
        mobile_number: string | null;
    } | {
        full_name: string | null;
        email: string | null;
        mobile_number: string | null;
    }[];
}

interface TeamMembersTabProps {
    teamMembers: TeamMember[];
    currentUserId: string | null;
    currentRepDelegationId: string | null;  // company_rep_delegation_id
    updatingMemberId: string | null;
    onRoleChange: (memberId: string, newRole: string) => Promise<void>;
    onRemoveMember: (memberId: string) => Promise<void>;
    onDesignateRep: (memberId: string, typedName: string, isWorker?: boolean) => Promise<void>;
}

const ROLE_MAP: Record<string, { label: string; value: string; color: string }> = {
    superadmin: { label: "Super Admin", value: "superadmin", color: "bg-purple-50 text-purple-700 border-purple-200" },
    admin: { label: "Admin", value: "admin", color: "bg-red-50 text-red-700 border-red-200" },
    manager: { label: "Office Manager", value: "manager", color: "bg-orange-50 text-orange-700 border-orange-200" },
    supervisor: { label: "Field Supervisor", value: "supervisor", color: "bg-blue-50 text-blue-700 border-blue-200" },
    worker: { label: "Field Worker", value: "worker", color: "bg-gray-100 text-gray-700 border-gray-200" },
    employee: { label: "Field Worker", value: "worker", color: "bg-gray-100 text-gray-700 border-gray-200" },
    member: { label: "Member", value: "member", color: "bg-slate-100 text-slate-600 border-slate-200" },
};

export function TeamMembersTab({
    teamMembers,
    currentUserId,
    currentRepDelegationId,
    updatingMemberId,
    onRoleChange,
    onRemoveMember,
    onDesignateRep,
}: TeamMembersTabProps) {
    const [teamSearch, setTeamSearch] = useState("");
    const [teamRoleFilter, setTeamRoleFilter] = useState("All");
    const [teamStatusFilter, setTeamStatusFilter] = useState("All");
    const [teamCurrentPage, setTeamCurrentPage] = useState(1);
    const [showRoleGuideModal, setShowRoleGuideModal] = useState(false);
    const [delegationTarget, setDelegationTarget] = useState<TeamMember | null>(null);
    const [memberToDeactivate, setMemberToDeactivate] = useState<TeamMember | null>(null);
    const [isDeactivating, setIsDeactivating] = useState(false);
    const teamItemsPerPage = 10;

    const filteredMembers = teamMembers.filter((member) => {
        const user = Array.isArray(member.users) ? member.users[0] : member.users;
        const name = user?.full_name || "";
        const email = user?.email || "";
        const phone = user?.mobile_number || "";
        const rawRoles = Array.isArray(member.roles) ? member.roles : (typeof member.roles === "string" ? [member.roles] : []);
        const primaryRole = (rawRoles[0] || "Employee").toString().trim().toLowerCase();

        const matchesSearch = !teamSearch ||
            name.toLowerCase().includes(teamSearch.toLowerCase()) ||
            email.toLowerCase().includes(teamSearch.toLowerCase()) ||
            phone.toLowerCase().includes(teamSearch.toLowerCase()) ||
            primaryRole.toLowerCase().includes(teamSearch.toLowerCase());

        const matchesRole = teamRoleFilter === "All" || primaryRole === teamRoleFilter.toLowerCase();
        const matchesStatus = teamStatusFilter === "All" || member.status === teamStatusFilter;

        return matchesSearch && matchesRole && matchesStatus;
    });

    const totalTeamPages = Math.ceil(filteredMembers.length / teamItemsPerPage);
    const safeTeamPage = Math.min(Math.max(1, teamCurrentPage), Math.max(1, totalTeamPages));
    const paginatedMembers = filteredMembers.slice((safeTeamPage - 1) * teamItemsPerPage, safeTeamPage * teamItemsPerPage);

    return (
        <div className="space-y-4">
            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-2 max-w-lg">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
                        <Input
                            type="text"
                            placeholder="Search by name, email, or role..."
                            value={teamSearch}
                            onChange={(e) => {
                                setTeamSearch(e.target.value);
                                setTeamCurrentPage(1);
                            }}
                            className="pl-9 h-9 text-xs sm:text-sm bg-white"
                        />
                    </div>
                    <Select
                        value={teamRoleFilter}
                        onValueChange={(val) => {
                            setTeamRoleFilter(val);
                            setTeamCurrentPage(1);
                        }}
                    >
                        <SelectTrigger className="w-40 h-9 text-xs bg-white cursor-pointer shrink-0">
                            <SelectValue placeholder="All Roles" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="All">All Roles</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="manager">Office Manager</SelectItem>
                            <SelectItem value="supervisor">Field Supervisor</SelectItem>
                            <SelectItem value="worker">Field Worker</SelectItem>
                            <SelectItem value="member">Member</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select
                        value={teamStatusFilter}
                        onValueChange={(val) => {
                            setTeamStatusFilter(val);
                            setTeamCurrentPage(1);
                        }}
                    >
                        <SelectTrigger className="w-28 h-9 text-xs bg-white cursor-pointer shrink-0">
                            <SelectValue placeholder="All Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="All">All Status</SelectItem>
                            <SelectItem value="Active">Active</SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                            <SelectItem value="Inactive">Inactive</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                        type="button"
                        onClick={() => setShowRoleGuideModal(true)}
                        className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium underline underline-offset-2 cursor-pointer transition-colors"
                    >
                        <Info size={13} /> Role Guide
                    </button>
                    <Badge variant="outline" className="text-xs font-semibold">
                        {filteredMembers.length} member{filteredMembers.length !== 1 ? "s" : ""}
                    </Badge>
                </div>
            </div>

            {/* Table Card */}
            <Card noPadding={true} className="border border-card-border shadow-sm overflow-hidden bg-white">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-gray-50 border-b border-card-border text-xs font-semibold text-text-secondary">
                            <tr>
                                <th className="px-6 py-3.5 text-left whitespace-nowrap">Team Member</th>
                                <th className="px-6 py-3.5 text-left whitespace-nowrap">Contact</th>
                                <th className="px-6 py-3.5 text-left whitespace-nowrap">Dashboard Role</th>
                                <th className="px-6 py-3.5 text-center whitespace-nowrap">Status</th>
                                <th className="px-6 py-3.5 text-right w-16 whitespace-nowrap"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-table-border bg-white">
                            {paginatedMembers.map((member) => {
                                const user = Array.isArray(member.users) ? member.users[0] : member.users;
                                const rawRoles = Array.isArray(member.roles) ? member.roles : (typeof member.roles === "string" ? [member.roles] : []);
                                const firstRole = (rawRoles[0] || "Employee").toString().trim().toLowerCase();
                                const roleConfig = ROLE_MAP[firstRole] || { label: rawRoles[0] || "Employee", value: "Employee", color: "bg-gray-100 text-gray-700 border-gray-200" };
                                const primaryRole = roleConfig.value;
                                const isCurrentUser = member.user_id === currentUserId;

                                return (
                                    <tr key={member.id} className="hover:bg-gray-50/70 transition-colors">
                                        {/* Member Info */}
                                        <td className="px-6 py-3.5">
                                            <div className="flex items-center space-x-3">
                                                <div className="h-9 w-9 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold text-xs shrink-0">
                                                    {user?.full_name?.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2) || "?"}
                                                </div>
                                                <div className="flex flex-col">
                                                    <div className="flex items-center gap-1.5">
                                                        <p className="font-bold text-gray-900 leading-tight">{user?.full_name || "—"}</p>
                                                        {isCurrentUser && (
                                                            <Badge className="text-[9px] bg-blue-50 text-blue-700 border-blue-200 py-0 px-1 font-semibold">
                                                                You
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-text-secondary mt-0.5">{user?.email || "—"}</p>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Contact */}
                                        <td className="px-6 py-3.5">
                                            <div className="flex flex-col text-xs text-text-secondary space-y-0.5">
                                                <span className="truncate">{user?.email || "—"}</span>
                                                {user?.mobile_number && (
                                                    <span className="text-[11px] text-text-tertiary">{user.mobile_number}</span>
                                                )}
                                            </div>
                                        </td>

                                        {/* Role Assignment */}
                                        <td className="px-6 py-3.5">
                                            {isCurrentUser ? (
                                                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border ${roleConfig.color}`}>
                                                    <span>{roleConfig.label}</span>
                                                </div>
                                            ) : (
                                                <Select
                                                    value={primaryRole}
                                                    disabled={updatingMemberId === member.id}
                                                    onValueChange={(val) => onRoleChange(member.id, val)}
                                                >
                                                    <SelectTrigger className="h-8 text-xs font-semibold w-36 bg-white border-card-border cursor-pointer">
                                                        <SelectValue placeholder={roleConfig.label}>
                                                            {roleConfig.label}
                                                        </SelectValue>
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="admin">Admin</SelectItem>
                                                        <SelectItem value="manager">Office Manager</SelectItem>
                                                        <SelectItem value="supervisor">Field Supervisor</SelectItem>
                                                        <SelectItem value="worker">Field Worker</SelectItem>
                                                        <SelectItem value="member" disabled className="opacity-50 cursor-not-allowed">Member (Disabled)</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        </td>

                                        {/* Status Badge */}
                                        <td className="px-6 py-3.5 text-center">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                                member.status === 'Active'
                                                    ? "bg-green-50 text-green-700 border border-green-200"
                                                    : member.status === 'Pending'
                                                        ? "bg-yellow-50 text-yellow-700 border border-yellow-200"
                                                        : "bg-gray-50 text-gray-600 border border-gray-200"
                                            }`}>
                                                {member.status}
                                            </span>
                                        </td>

                                        {/* Actions */}
                                        <td className="px-6 py-3.5 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                {/* Crown icon: current company rep */}
                                                {currentRepDelegationId === member.id && (
                                                    <span title="Current Company Representative" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold mr-1">
                                                        <Crown size={10} className="shrink-0" /> Rep
                                                    </span>
                                                )}
                                                {/* Designate as Rep — visible to admins for any non-current-user */}
                                                {!isCurrentUser && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setDelegationTarget(member)}
                                                        title="Designate as Company Representative"
                                                        className="h-8 px-2 text-[11px] text-gray-500 hover:text-primary hover:bg-blue-50 cursor-pointer"
                                                    >
                                                        <Crown size={13} className="mr-1" />
                                                        {currentRepDelegationId === member.id ? "Reassign" : "Designate"}
                                                    </Button>
                                                )}
                                                {!isCurrentUser ? (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setMemberToDeactivate(member)}
                                                        className="h-8 w-8 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                                        title="Deactivate Member"
                                                    >
                                                        <Trash2 size={14} />
                                                    </Button>
                                                ) : (
                                                    <div className="w-8" />
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}

                            {filteredMembers.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-text-tertiary">
                                        {teamMembers.length === 0 ? "No team members found." : "No team members match your filter criteria."}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Pagination Footer */}
            <TablePagination
                currentPage={safeTeamPage}
                totalPages={totalTeamPages}
                totalItems={filteredMembers.length}
                itemsPerPage={teamItemsPerPage}
                itemLabel="members"
                onPageChange={setTeamCurrentPage}
            />

            {/* Delegation of Authority Modal — Legal.md §4 */}
            {delegationTarget && (() => {
                const user = Array.isArray(delegationTarget.users) ? delegationTarget.users[0] : delegationTarget.users;
                const name = user?.full_name || "this member";
                const rawRoles = Array.isArray(delegationTarget.roles) ? delegationTarget.roles : [delegationTarget.roles];
                const isAlsoWorker = rawRoles.some(r => String(r).toLowerCase() === "worker");
                return (
                    <DelegationModal
                        open={!!delegationTarget}
                        onOpenChange={(open) => { if (!open) setDelegationTarget(null); }}
                        designeeName={name}
                        designeeIsAlsoWorker={isAlsoWorker}
                        onConfirm={async (typedName: string) => {
                            await onDesignateRep(delegationTarget.id, typedName, isAlsoWorker);
                            setDelegationTarget(null);
                        }}
                    />
                );
            })()}

            {/* Role Guide Modal */}
            <Dialog open={showRoleGuideModal} onOpenChange={setShowRoleGuideModal}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                            <Info size={16} className="text-blue-600" />
                            Role Permissions Guide
                        </DialogTitle>
                        <DialogDescription className="text-xs text-text-secondary">
                            Each role defines what a team member can see and do inside your company's dashboard.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {[
                            { label: "Admin", color: "bg-red-50 border-red-200 text-red-800", badge: "bg-red-100 text-red-700", desc: "Full company administration: manages team members, insurance policies, company settings, billing, and payouts. Note: Stripe/billing access is managed separately." },
                            { label: "Office Manager", color: "bg-orange-50 border-orange-200 text-orange-800", badge: "bg-orange-100 text-orange-700", desc: "Operations & talent: creates bookings, manages employee listings and availability, approves timesheets, and views financials." },
                            { label: "Field Supervisor", color: "bg-blue-50 border-blue-200 text-blue-800", badge: "bg-blue-100 text-blue-700", desc: "On-site shift coordination: worker check-ins, verifies post-shift hours, and can approve timesheets for borrowed workers." },
                            { label: "Field Worker", color: "bg-gray-50 border-gray-200 text-gray-800", badge: "bg-gray-100 text-gray-700", desc: "Personal dashboard: punch time clock, view assigned shift schedules, update personal profile, and direct messages." },
                            { label: "Member", color: "bg-slate-50 border-slate-200 text-slate-800", badge: "bg-slate-100 text-slate-700", desc: "Read-only access: can view company data and schedules but cannot make any changes or manage resources." },
                        ].map(role => (
                            <div key={role.label} className={`rounded-lg border px-4 py-3.5 ${role.color}`}>
                                <div className="flex items-center gap-2 mb-1.5">
                                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${role.badge}`}>{role.label}</span>
                                </div>
                                <p className="text-xs leading-relaxed opacity-85">{role.desc}</p>
                            </div>
                        ))}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Deactivate Member Confirmation Dialog */}
            <Dialog open={!!memberToDeactivate} onOpenChange={(open) => { if (!open && !isDeactivating) setMemberToDeactivate(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 mb-2">
                            <AlertTriangle className="h-6 w-6 text-red-600" />
                        </div>
                        <DialogTitle className="text-center text-lg font-bold text-gray-900">
                            Deactivate Team Member?
                        </DialogTitle>
                        <DialogDescription className="text-center text-sm text-text-secondary mt-1">
                            Are you sure you want to deactivate access for{" "}
                            <span className="font-semibold text-gray-900">
                                {(() => {
                                    if (!memberToDeactivate) return "this member";
                                    const u = Array.isArray(memberToDeactivate.users) ? memberToDeactivate.users[0] : memberToDeactivate.users;
                                    return u?.full_name || u?.email || "this member";
                                })()}
                            </span>
                            ? They will immediately lose access to your company dashboard.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="mt-4 sm:justify-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setMemberToDeactivate(null)}
                            disabled={isDeactivating}
                            className="w-full sm:w-auto text-xs sm:text-sm font-medium"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={isDeactivating}
                            onClick={async () => {
                                if (!memberToDeactivate) return;
                                setIsDeactivating(true);
                                try {
                                    await onRemoveMember(memberToDeactivate.id);
                                    setMemberToDeactivate(null);
                                } finally {
                                    setIsDeactivating(false);
                                }
                            }}
                            className="w-full sm:w-auto text-xs sm:text-sm font-medium bg-red-600 hover:bg-red-700 text-white"
                        >
                            {isDeactivating ? "Deactivating..." : "Deactivate Member"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
