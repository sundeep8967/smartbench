"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Search,
    Users,
    Briefcase,
    MapPin,
    PenSquare,
    LayoutGrid,
    List,
    Mail,
    BadgeCheck,
    Loader2,
    MoreVertical,
    Trash2,
    CheckSquare,
    Globe,
    CalendarDays,
    LogOut,
    ChevronDown,
    X
} from "lucide-react";
import { InviteEmployeeDialog } from "@/components/employees/invite-employee-dialog";
import { BulkInviteEmployeeDialog } from "@/components/employees/bulk-invite-employee-dialog";
import { ListEmployeeDialog } from "@/components/employees/list-employee-dialog";
import { UnlistEmployeeButton } from "@/components/employees/unlist-employee-button";
import { ManageAvailabilityDialog } from "@/components/employees/manage-employee-availability-dialog";
import { EditEmployeeDialog } from "@/components/employees/edit-employee-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DeleteEmployeeButton } from "@/components/employees/delete-employee-button";
import { ResendInviteButton } from "@/components/employees/resend-invite-button";
import { DeleteInviteButton } from "@/components/employees/delete-invite-button";
import { useSWRConfig } from "swr";
import { BulkDeleteEmployeesDialog } from "@/components/employees/bulk-delete-employees-dialog";
import { deleteEmployeeAction } from "@/app/app/employees/actions";
import { useToast } from "@/components/ui/use-toast";

interface EmployeeMember {
    id: string;
    user_id: string;
    name: string;
    email: string;
    user_state: string;
    roles: string[];
    status: string;
    deployment_status: "Hired" | "Available" | "Listed" | "Invite Sent" | "Pending Approval" | "Not Submitted" | "Profile Incomplete" | "Profile Rejected";
    trade: string | null;
    skills: string[];
    certifications?: any[];
    tools_equipment?: string | null;
    max_travel_distance_miles?: number | null;
    photo_url: string | null;
    hourly_rate: number | null;
    base_pay_rate?: number | null;
    labor_burden_rate?: number | null;
    markup_rate?: number | null;
    home_zip_code: string | null;
    is_invitation?: boolean;
    primary_role?: { role_name: string; trade_name: string; years_of_experience?: number; specialties?: any[] } | null;
    secondary_roles?: string[];
}

interface Invitation {
    id: string;
    email: string;
    role: string;
    status: string;
}

interface Metrics {
    totalEmployees: number;
    deployed: number;
    bench: number;
}

export default function EmployeesPage() {
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const router = useRouter();
    const [view, setView] = useState<"card" | "table">("table");
    const [selectedEmployees, setSelectedEmployees] = useState<Set<string>>(new Set());
    const [selectionMode, setSelectionMode] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const pressTimer = useRef<NodeJS.Timeout | null>(null);
    const isLongPressTriggered = useRef(false);
    const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
    const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
    const [rejectNote, setRejectNote] = useState("");
    const [rejectSubmitting, setRejectSubmitting] = useState(false);
    const { toast } = useToast();

    const handleSelectAll = (e?: React.ChangeEvent<HTMLInputElement>) => {
        if (selectedEmployees.size === filteredEmployees.length) {
            setSelectedEmployees(new Set());
            setSelectionMode(false);
        } else {
            setSelectedEmployees(new Set(filteredEmployees.map(emp => emp.user_id)));
            setSelectionMode(true);
        }
    };

    const toggleEmployeeSelect = (id: string) => {
        const newSelected = new Set(selectedEmployees);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedEmployees(newSelected);
    };

    useEffect(() => {
        if (selectedEmployees.size === 0) {
            setSelectionMode(false);
        }
    }, [selectedEmployees.size]);

    const handlePressStart = (id: string, e: React.MouseEvent | React.TouchEvent) => {
        if (selectionMode) return;
        isLongPressTriggered.current = false;
        pressTimer.current = setTimeout(() => {
            isLongPressTriggered.current = true;
            setSelectionMode(true);
            toggleEmployeeSelect(id);
            if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
                window.navigator.vibrate(50);
            }
        }, 500);
    };

    const handlePressEnd = () => {
        if (pressTimer.current) {
            clearTimeout(pressTimer.current);
            pressTimer.current = null;
        }
        setTimeout(() => {
            isLongPressTriggered.current = false;
        }, 300);
    };

    const handleItemClick = (employee: EmployeeMember, e: React.MouseEvent) => {
        if (isLongPressTriggered.current) {
            e.preventDefault();
            isLongPressTriggered.current = false;
            return;
        }
        if (selectionMode) {
            e.preventDefault();
            toggleEmployeeSelect(employee.user_id);
            return;
        }
        if (!employee.is_invitation && navigatingTo === null) {
            setNavigatingTo(employee.user_id);
            router.push('/app/employee/' + employee.user_id);
        }
    };

    const handleBulkDelete = async () => {
        setIsDeleting(true);
        try {
            await Promise.all(
                Array.from(selectedEmployees).map(id => deleteEmployeeAction(id))
            );
            toast({
                title: "Employees Removed",
                description: `${selectedEmployees.size} employee${selectedEmployees.size > 1 ? 's' : ''} removed successfully.`,
            });
            mutate("/api/employees");
            setSelectedEmployees(new Set());
            setSelectionMode(false);
        } catch (error: any) {
            console.error('Failed to bulk delete employees:', error);
            toast({
                title: "Error",
                description: error.message || "Failed to remove some employees.",
                variant: "destructive"
            });
        } finally {
            setIsDeleting(false);
        }
    };

    const rejectEmployee = (employeeId: string, employeeName: string) => {
        setRejectNote("");
        setRejectTarget({ id: employeeId, name: employeeName });
    };

    const submitReject = async () => {
        if (!rejectTarget) return;
        setRejectSubmitting(true);
        try {
            const res = await fetch("/api/employees/edit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ workerId: rejectTarget.id, reject: true, rejectNote: rejectNote.trim() }),
            });
            if (!res.ok) throw new Error("Failed to return profile");
            toast({ title: "Profile Returned", description: `${rejectTarget.name}'s profile has been sent back for revision.` });
            mutate("/api/employees");
            setRejectTarget(null);
        } catch (err: any) {
            toast({ title: "Error", description: err.message || "Could not return profile.", variant: "destructive" });
        } finally {
            setRejectSubmitting(false);
        }
    };

    useEffect(() => {
        const savedView = localStorage.getItem("roster_view_preference");
        if (savedView === "card" || savedView === "table") {
            setView(savedView);
        }
    }, []);

    const handleViewChange = (newView: "card" | "table") => {
        setView(newView);
        localStorage.setItem("roster_view_preference", newView);
    };

    const { data, isLoading: loading } = useSWR('/api/employees', fetcher, {
        revalidateOnFocus: true,
        dedupingInterval: 0, // Disabled cache for immediate updates
    });
    const { mutate } = useSWRConfig();

    const employees: EmployeeMember[] = data?.employees || [];
    const invitations: Invitation[] = data?.invitations || [];
    const metrics: Metrics = data?.metrics || { totalEmployees: 0, deployed: 0, bench: 0 };
    const companySettings = data?.companySettings || { minimum_shift_length_hours: 8 };

    const handleListSuccess = () => {
        mutate("/api/employees");
    };

    const getInitials = (name: string) => {
        return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
    };

    // Client-side filtering
    const filteredEmployees = employees.filter(employee => {
        const matchesSearch = !searchTerm ||
            employee.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (employee.primary_role?.trade_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            (employee.primary_role?.role_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            employee.email.toLowerCase().includes(searchTerm.toLowerCase());

        const matchesStatus = statusFilter === "All" ||
            employee.deployment_status === statusFilter;

        return matchesSearch && matchesStatus;
    });

    if (loading) {
        return (
            <div className="flex items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
                <span className="ml-3 text-text-secondary">Loading employees...</span>
            </div>
        );
    }

    return (
        <div className="w-full space-y-dynamic">


            {/* Unified Filter Bar */}
            <div className="flex items-stretch bg-white rounded-lg border border-card-border shadow-sm overflow-hidden overflow-x-auto">
                {/* Search */}
                <div className="flex items-center flex-1 min-w-[200px] px-3">
                    <Search className="h-4 w-4 text-text-tertiary flex-shrink-0" size={16} />
                    <input
                        type="text"
                        placeholder="Search Employees..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-transparent focus:outline-none"
                    />
                </div>

                {/* Divider */}
                <div className="w-px bg-gray-200 self-stretch" />

                {/* Status Filter */}
                <div className="flex items-center">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className="flex items-center h-full px-4 py-2.5 gap-2 text-sm text-text-tertiary bg-transparent hover:text-text-secondary transition-colors focus:outline-none">
                                <span>{statusFilter === "All" ? "All Statuses" : statusFilter}</span>
                                <ChevronDown size={14} className="text-text-secondary" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 bg-white border border-card-border rounded-lg shadow-lg py-1">
                            {["All", "Hired", "Available", "Pending Approval", "Not Submitted", "Profile Incomplete", "Invite Sent"].map(status => (
                                <DropdownMenuItem 
                                    key={status}
                                    onSelect={() => setStatusFilter(status)}
                                    className="flex items-center w-full px-3 py-2 text-sm text-text-secondary hover:bg-gray-100 transition-colors cursor-pointer"
                                >
                                    {status === "All" ? "All Statuses" : status}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Divider */}
                <div className="w-px bg-gray-200 self-stretch" />

                {/* View Toggle */}
                <div className="flex items-center">
                    <button
                        onClick={() => handleViewChange("card")}
                        className={`p-2.5 transition-colors ${view === "card" ? "text-primary bg-primary/5" : "text-text-tertiary hover:text-text-tertiary"}`}
                        title="Card view"
                    >
                        <LayoutGrid className="h-4 w-4" />
                    </button>
                    <div className="w-px bg-gray-200 self-stretch" />
                    <button
                        onClick={() => handleViewChange("table")}
                        className={`p-2.5 transition-colors ${view === "table" ? "text-primary bg-primary/5" : "text-text-tertiary hover:text-text-tertiary"}`}
                        title="Table view"
                    >
                        <List className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Select All (Top) - shown when in selection mode */}
            {filteredEmployees.length > 0 && selectionMode && (
                <div className="flex items-center justify-between text-sm">
                    <button onClick={() => handleSelectAll()} className="flex items-center text-text-secondary hover:text-gray-900 focus:outline-none cursor-pointer">
                        <CheckSquare className="h-4 w-4 mr-1.5" />
                        {selectedEmployees.size === filteredEmployees.length ? "Deselect All" : "Select All"}
                    </button>
                </div>
            )}

            {view === "card" ? (
                <div className="grid gap-dynamic grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredEmployees.map((employee) => (
                        <Card
                            key={employee.id}
                            noPadding={true}
                            className={`p-dynamic border-card-border shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 ease-out cursor-pointer hover:border-primary/50 group relative bg-white rounded-xl flex flex-col h-full ${navigatingTo === employee.user_id ? 'opacity-60 scale-[0.98]' : ''} ${selectedEmployees.has(employee.user_id) ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''}`}
                            onClick={(e) => handleItemClick(employee, e as any)}
                            onMouseDown={(e) => handlePressStart(employee.user_id, e)}
                            onMouseUp={handlePressEnd}
                            onMouseLeave={handlePressEnd}
                            onTouchStart={(e) => handlePressStart(employee.user_id, e)}
                            onTouchEnd={handlePressEnd}
                        >
                            {selectionMode && (
                                <div className="absolute top-3 left-3 z-10 animate-in zoom-in spin-in-12 duration-200">
                                    <input
                                        type="checkbox"
                                        checked={selectedEmployees.has(employee.user_id)}
                                        onChange={() => { }}
                                        className="h-4 w-4 rounded border-table-border text-primary focus:ring-primary shadow-sm cursor-pointer pointer-events-none transition-transform duration-200 active:scale-90"
                                    />
                                </div>
                            )}
                            {navigatingTo === employee.user_id && (
                                <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 rounded-xl flex items-center justify-center">
                                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                </div>
                            )}

                            {/* Action Menu (Top Right) */}
                            <div className="absolute top-4 right-4 z-30" onClick={(e) => e.stopPropagation()}>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="p-1.5 rounded-md hover:bg-gray-100 text-text-secondary transition-colors">
                                            <MoreVertical className="h-4 w-4" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                        {employee.is_invitation ? (
                                            <>
                                                <ResendInviteButton
                                                    inviteId={employee.id}
                                                    email={employee.email}
                                                    trigger={
                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="cursor-pointer">
                                                            <Mail className="mr-2 h-4 w-4" /> Resend Invite
                                                        </DropdownMenuItem>
                                                    }
                                                />
                                                <DeleteInviteButton
                                                    inviteId={employee.id}
                                                    email={employee.email}
                                                    trigger={
                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-red-600 focus:text-red-600 cursor-pointer">
                                                            <Trash2 className="mr-2 h-4 w-4" /> Cancel Invite
                                                        </DropdownMenuItem>
                                                    }
                                                />
                                            </>
                                        ) : (
                                            <>
                                                <EditEmployeeDialog
                                                    employeeId={employee.user_id}
                                                    employeeName={employee.name}
                                                    trade={employee.trade}
                                                    currentRate={employee.hourly_rate}
                                                    basePayRate={employee.base_pay_rate}
                                                    laborBurdenRate={employee.labor_burden_rate}
                                                    markupRate={employee.markup_rate}
                                                    currentRole={employee.roles && employee.roles.length > 0 ? employee.roles[0] : "worker"}
                                                    photoUrl={employee.photo_url}
                                                    email={employee.email}
                                                    primaryRole={employee.primary_role}
                                                    secondaryRoles={employee.secondary_roles}
                                                    skills={employee.skills}
                                                    certifications={employee.certifications}
                                                    toolsEquipment={employee.tools_equipment}
                                                    homeZipCode={employee.home_zip_code}
                                                    maxTravelDistance={employee.max_travel_distance_miles}
                                                    userState={employee.user_state}
                                                    isListed={employee.deployment_status === "Listed"}
                                                    onEditSuccess={handleListSuccess}
                                                    trigger={
                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="cursor-pointer">
                                                            <PenSquare className="mr-2 h-4 w-4" /> Edit
                                                        </DropdownMenuItem>
                                                    }
                                                />
                                                <DeleteEmployeeButton
                                                    employeeId={employee.user_id}
                                                    employeeName={employee.name}
                                                    trigger={
                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-red-600 focus:text-red-600 cursor-pointer">
                                                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                        </DropdownMenuItem>
                                                    }
                                                />
                                            </>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {/* Header row: Avatar + Name + Rate */}
                            <div className={`flex items-start gap-3 mb-2.5 pr-6 ${selectionMode ? 'pl-8' : ''}`}>
                                <div className="h-10 w-10 rounded-full bg-gray-900 overflow-hidden flex items-center justify-center flex-shrink-0">
                                    {employee.photo_url ? (
                                        <img src={employee.photo_url} alt={employee.name} className="h-full w-full object-cover" />
                                    ) : (
                                        <span className="font-bold text-white text-sm">{getInitials(employee.name)}</span>
                                    )}
                                </div>
                                <div className="pt-0.5 space-y-0.5 min-w-0 flex flex-col w-full">
                                    {!employee.is_invitation ? (
                                        <Link href={`/app/employee/${employee.user_id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-[16px] text-gray-900 group-hover:text-primary transition-colors leading-snug truncate w-fit">
                                            {employee.name}
                                        </Link>
                                    ) : (
                                        <h3 className="font-bold text-[16px] text-gray-900 leading-snug truncate">{employee.name}</h3>
                                    )}
                                    <div className="flex items-center gap-2">
                                        {employee.hourly_rate ? (
                                            <span className="text-sm font-bold text-primary">${Number(employee.hourly_rate).toFixed(2)}/hr</span>
                                        ) : (
                                            <span className="text-xs font-medium text-text-tertiary">Rate not set</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Primary Role (Fixed min-height slot for uniform card alignment) */}
                            <div className="min-h-[58px] mb-2 flex flex-col justify-start">
                                {(employee.primary_role || employee.trade) ? (
                                    <>
                                        <p className="text-[13.5px] font-bold text-gray-900 mb-0.5 leading-tight truncate">{(employee.primary_role as any)?.role_name || employee.trade}</p>
                                        {(employee.primary_role as any)?.specialties?.length > 0 ? (
                                            <p className="text-[11.5px] text-text-secondary mb-0.5 leading-snug truncate">
                                                {(employee.primary_role as any).specialties.map((s: any) => s.name).join(", ")}
                                            </p>
                                        ) : (
                                            <p className="text-[11.5px] text-text-tertiary italic">General</p>
                                        )}
                                        {(employee.primary_role as any)?.years_of_experience !== undefined && (
                                            <p className="text-[11px] font-medium text-text-secondary">{(employee.primary_role as any).years_of_experience} Yrs Exp</p>
                                        )}
                                    </>
                                ) : (
                                    <div className="pt-1">
                                        <p className="text-[13px] font-medium text-text-tertiary italic">No role specified</p>
                                        <p className="text-[11px] text-text-tertiary">Edit profile to configure trade</p>
                                    </div>
                                )}
                            </div>

                            {/* Secondary Roles (Fixed min-height slot) */}
                            <div className="border-t border-gray-100 pt-2 min-h-[46px]">
                                <p className="text-[10px] text-text-secondary font-bold mb-1 tracking-wider">Secondary Roles</p>
                                <div className="flex flex-wrap gap-1.5 items-center">
                                    {employee.secondary_roles && employee.secondary_roles.length > 0 ? (
                                        <>
                                            {employee.secondary_roles.slice(0, 1).map((roleName, idx) => (
                                                <span key={idx} className="bg-gray-100 text-text-secondary border border-card-border text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
                                                    {roleName}
                                                </span>
                                            ))}
                                            {employee.secondary_roles.length > 1 && (
                                                <TooltipProvider>
                                                    <Tooltip delayDuration={200}>
                                                        <TooltipTrigger asChild>
                                                            <span className="bg-primary/5 text-primary border border-primary/20 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap cursor-help">
                                                                +{employee.secondary_roles.length - 1} More
                                                            </span>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="bg-slate-800 text-white p-2.5 text-xs space-y-1.5 rounded-lg shadow-xl max-w-[250px]" side="bottom">
                                                            {employee.secondary_roles.slice(1).map((hr, idx) => (
                                                                <div key={idx} className="border-b border-slate-700 pb-1.5 mb-1.5 last:border-0 last:pb-0 font-medium text-slate-200">
                                                                    {hr}
                                                                </div>
                                                            ))}
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            )}
                                        </>
                                    ) : (
                                        <span className="text-text-tertiary text-xs font-normal">None</span>
                                    )}
                                </div>
                            </div>

                            {/* Metrics Row */}
                            <div className="grid grid-cols-3 gap-2 mt-2 pt-2.5 border-t border-gray-100 items-start">
                                <div>
                                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">Shifts</p>
                                    <p className="font-bold text-gray-900 text-base leading-none">{(employee as any).shifts_worked ?? 0}</p>
                                </div>
                                <div>
                                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">On-Time</p>
                                    <p className="font-semibold text-text-secondary text-base leading-none">
                                        {(employee as any).on_time_rating != null ? `${Math.round((employee as any).on_time_rating)}%` : "New"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[9px] tracking-wider font-bold text-text-tertiary mb-1">Rating</p>
                                    <p className="font-semibold text-text-secondary text-base leading-none">
                                        {(employee as any).overall_rating != null ? Number((employee as any).overall_rating).toFixed(1) : "New"}
                                    </p>
                                </div>
                            </div>

                            {/* Status Badge & CTA Footer — consistent 2-button layout across all cards */}
                            <div className="mt-auto pt-3 border-t border-gray-100 flex flex-col gap-2.5">
                                {/* Status Badge */}
                                <div className="flex items-center">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${employee.deployment_status === "Hired"
                                        ? "bg-green-50 text-green-700 border border-green-200 shadow-2xs"
                                        : employee.deployment_status === "Listed"
                                            ? "bg-primary/5 text-primary border border-primary/20 shadow-2xs"
                                            : employee.deployment_status === "Profile Rejected"
                                                ? "bg-red-50 text-red-700 border border-red-200 shadow-2xs"
                                                : employee.deployment_status === "Invite Sent"
                                                    ? "bg-yellow-50 text-yellow-700 border border-yellow-200 shadow-2xs"
                                                    : "bg-orange-50 text-orange-600 border border-orange-200 shadow-2xs"
                                        }`}>{employee.deployment_status}</span>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                                    {employee.is_invitation ? (
                                        <>
                                            <ResendInviteButton
                                                inviteId={employee.id}
                                                email={employee.email}
                                                trigger={
                                                    <Button variant="outline" size="sm" className="flex-1 font-semibold h-9 rounded-lg text-xs flex items-center justify-center">
                                                        <Mail size={13} className="mr-1.5" /> Resend
                                                    </Button>
                                                }
                                            />
                                            <DeleteInviteButton
                                                inviteId={employee.id}
                                                email={employee.email}
                                                trigger={
                                                    <Button variant="ghost" size="sm" className="flex-1 font-semibold h-9 rounded-lg text-xs text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center">
                                                        <Trash2 size={13} className="mr-1.5" /> Cancel
                                                    </Button>
                                                }
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <Button
                                                variant="outline"
                                                className="flex-1 font-semibold h-9 rounded-lg text-xs"
                                                onClick={() => router.push('/app/employee/' + employee.user_id)}
                                            >
                                                View Profile
                                            </Button>

                                            {/* Show List button ONLY when worker is Available and has Primary Role */}
                                            {employee.deployment_status === "Available" &&
                                                employee.user_state === "Profile_Complete" &&
                                                Boolean(employee.trade || employee.primary_role) && (
                                                <ListEmployeeDialog
                                                    employeeId={employee.user_id}
                                                    employeeName={employee.name}
                                                    trade={employee.trade}
                                                    rate={employee.hourly_rate}
                                                    homeZipCode={employee.home_zip_code}
                                                    userState={employee.user_state}
                                                    defaultMinShiftLength={companySettings.minimum_shift_length_hours}
                                                    hasInsurance={'has_all_insurance' in companySettings ? (companySettings as any).has_all_insurance : true}
                                                    onListSuccess={handleListSuccess}
                                                    trigger={
                                                        <Button size="sm" className="flex-1 font-semibold h-9 rounded-lg text-xs shadow-sm flex items-center justify-center bg-primary text-white hover:bg-primary/90">
                                                            <Globe size={13} className="mr-1.5" /> List
                                                        </Button>
                                                    }
                                                />
                                            )}
                                            {/* Show Approve/Reject ONLY when worker explicitly submitted for review AND is a pure worker role */}
                                            {employee.user_state === "Pending_Review" &&
                                                (employee.roles || []).some((r: string) => r.toLowerCase() === 'worker') &&
                                                !(employee.roles || []).some((r: string) => ['admin','superadmin','manager','supervisor'].includes(r.toLowerCase())) && (
                                                <>
                                                    <EditEmployeeDialog
                                                        employeeId={employee.user_id}
                                                        employeeName={employee.name}
                                                        trade={employee.trade}
                                                        currentRate={employee.hourly_rate}
                                                        basePayRate={employee.base_pay_rate}
                                                        laborBurdenRate={employee.labor_burden_rate}
                                                        markupRate={employee.markup_rate}
                                                        currentRole={employee.roles && employee.roles.length > 0 ? employee.roles[0] : "worker"}
                                                        photoUrl={employee.photo_url}
                                                        email={employee.email}
                                                        primaryRole={employee.primary_role}
                                                        secondaryRoles={employee.secondary_roles}
                                                        skills={employee.skills}
                                                        certifications={employee.certifications}
                                                        toolsEquipment={employee.tools_equipment}
                                                        homeZipCode={employee.home_zip_code}
                                                        maxTravelDistance={employee.max_travel_distance_miles}
                                                        userState={employee.user_state}
                                                        isListed={false}
                                                        onEditSuccess={handleListSuccess}
                                                        trigger={
                                                            <Button size="sm" className="font-semibold h-9 rounded-lg text-xs shadow-sm flex items-center justify-center bg-amber-600 hover:bg-amber-700 text-white px-3">
                                                                <BadgeCheck size={13} className="mr-1.5" /> Approve
                                                            </Button>
                                                        }
                                                    />
                                                    <Button
                                                        size="sm"
                                                        disabled={rejectSubmitting && rejectTarget?.id === employee.user_id}
                                                        onClick={(e) => { e.stopPropagation(); rejectEmployee(employee.user_id, employee.name); }}
                                                        className="font-semibold h-9 rounded-lg text-xs shadow-sm flex items-center justify-center border border-red-200 text-red-600 bg-red-50 hover:bg-red-100 px-3"
                                                    >
                                                        {rejectSubmitting && rejectTarget?.id === employee.user_id ? <Loader2 size={13} className="animate-spin mr-1" /> : <X size={13} className="mr-1" />}
                                                        Reject
                                                    </Button>
                                                </>
                                            )}

                                            {employee.deployment_status === "Listed" && (
                                                <ManageAvailabilityDialog
                                                    employeeId={employee.user_id}
                                                    employeeName={employee.name}
                                                    trigger={
                                                        <Button size="sm" className="flex-1 font-semibold h-9 rounded-lg text-xs shadow-sm flex items-center justify-center">
                                                            <CalendarDays size={13} className="mr-1.5" /> Availability
                                                        </Button>
                                                    }
                                                />
                                            )}

                                            {employee.deployment_status === "Hired" && (
                                                <Button variant="outline" size="sm" disabled className="flex-1 font-semibold h-9 rounded-lg text-xs opacity-60">
                                                    On Job
                                                </Button>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        </Card>
                    ))}
                    {filteredEmployees.length === 0 && (
                        <div className="col-span-full text-center py-12 bg-gray-50 rounded-lg border border-dashed">
                            <p className="text-muted-foreground">{employees.length === 0 ? "No employees added yet." : "No employees match your search."}</p>
                        </div>
                    )}
                </div>
            ) : (
                <Card noPadding={true} className="border border-gray-100 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-table-header border-b border-card-border text-xs font-semibold text-text-secondary">
                                <tr>
                                    <th className="px-dynamic py-3 w-10 text-center">
                                        {filteredEmployees.length > 0 && (
                                            <input
                                                type="checkbox"
                                                checked={selectedEmployees.size === filteredEmployees.length && filteredEmployees.length > 0}
                                                onChange={handleSelectAll}
                                                className="h-4 w-4 rounded border-table-border text-primary focus:ring-primary shadow-sm cursor-pointer"
                                            />
                                        )}
                                    </th>
                                    <th className="px-dynamic py-3 w-1/4 whitespace-nowrap">Employee</th>
                                    <th className="px-dynamic py-3 text-left w-1/5 whitespace-nowrap">Primary Role</th>
                                    <th className="px-dynamic py-3 text-left w-[24%] whitespace-nowrap">Secondary Roles</th>
                                    <th className="px-dynamic py-3 text-center w-24 whitespace-nowrap">Status</th>
                                    <th className="px-dynamic py-3 text-center w-32 whitespace-nowrap">Lending Rate</th>
                                    <th className="px-dynamic py-3 w-12 text-right"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-table-border bg-white">
                                {filteredEmployees.map((employee) => (
                                    <tr key={employee.id} className={`hover:bg-gray-50 transition-colors ${selectedEmployees.has(employee.user_id) ? 'bg-primary/5' : ''}`}>
                                        <td className="px-dynamic py-3 text-center">
                                            <input
                                                type="checkbox"
                                                checked={selectedEmployees.has(employee.user_id)}
                                                onChange={() => toggleEmployeeSelect(employee.user_id)}
                                                className="h-4 w-4 rounded border-table-border text-primary focus:ring-primary shadow-sm cursor-pointer"
                                            />
                                        </td>
                                        <td className="px-dynamic py-3">
                                            <div className="flex items-center space-x-3">
                                                <div className="h-9 w-9 rounded-full bg-gray-800 text-white border-2 border-white shadow-sm flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
                                                    {employee.photo_url ? (
                                                        <img src={employee.photo_url} alt={employee.name} className="h-full w-full object-cover" />
                                                    ) : (
                                                        getInitials(employee.name)
                                                    )}
                                                </div>
                                                <div className="flex flex-col">
                                                    {!employee.is_invitation ? (
                                                        <Link href={`/app/employee/${employee.user_id}`} className="font-bold text-gray-900 hover:text-primary hover:underline transition-colors w-fit">
                                                            {employee.name}
                                                        </Link>
                                                    ) : (
                                                        <p className="font-bold text-gray-900">{employee.name}</p>
                                                    )}
                                                    <p className="text-xs text-text-secondary">{employee.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-dynamic py-3">
                                            {employee.primary_role ? (
                                                <div>
                                                    <p className="font-semibold text-gray-900">{employee.primary_role.role_name}</p>
                                                    <p className="text-xs text-text-secondary">{employee.primary_role.trade_name}</p>
                                                </div>
                                            ) : (
                                                <span className="text-text-tertiary">—</span>
                                            )}
                                        </td>
                                        <td className="px-dynamic py-3">
                                            {employee.secondary_roles && employee.secondary_roles.length > 0 ? (
                                                <TooltipProvider>
                                                    <div className="flex flex-wrap gap-1.5 items-center max-w-[220px]">
                                                        {employee.secondary_roles.slice(0, 2).map((roleName, idx) => (
                                                            <span key={idx} className="bg-gray-100 text-text-secondary border border-card-border text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
                                                                {roleName}
                                                            </span>
                                                        ))}
                                                        {employee.secondary_roles.length > 2 && (
                                                            <Tooltip delayDuration={200}>
                                                                <TooltipTrigger asChild>
                                                                    <span className="bg-primary/5 text-primary border border-primary/20 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap cursor-help">
                                                                        +{employee.secondary_roles.length - 2} More
                                                                    </span>
                                                                </TooltipTrigger>
                                                                <TooltipContent className="bg-slate-800 text-white p-2.5 text-xs space-y-1.5 rounded-lg shadow-xl max-w-[250px]" side="bottom">
                                                                    {employee.secondary_roles.slice(2).map((hr, idx) => (
                                                                        <div key={idx} className="border-b border-slate-700 pb-1.5 mb-1.5 last:border-0 last:pb-0 font-medium text-slate-200">
                                                                            {hr}
                                                                        </div>
                                                                    ))}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        )}
                                                    </div>
                                                </TooltipProvider>
                                            ) : (
                                                <span className="text-text-tertiary">—</span>
                                            )}
                                        </td>
                                        <td className="px-dynamic py-3 text-center">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                                employee.deployment_status === "Hired"
                                                    ? "bg-green-50 text-green-700 border border-green-200 shadow-2xs"
                                                    : employee.deployment_status === "Listed"
                                                        ? "bg-primary/5 text-primary border border-primary/20 shadow-2xs"
                                                        : employee.deployment_status === "Pending Approval"
                                                            ? "bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs"
                                                            : employee.deployment_status === "Not Submitted"
                                                                ? "bg-slate-100 text-slate-700 border border-slate-300 shadow-2xs"
                                                                : employee.deployment_status === "Profile Rejected"
                                                                    ? "bg-red-50 text-red-700 border border-red-200 shadow-2xs"
                                                                    : employee.deployment_status === "Invite Sent"
                                                                        ? "bg-yellow-50 text-yellow-700 border border-yellow-200 shadow-2xs"
                                                                        : "bg-orange-50 text-orange-600 border border-orange-200 shadow-2xs"
                                            }`}>
                                                {employee.deployment_status}
                                            </span>
                                        </td>
                                        <td className="px-dynamic py-3 text-center font-bold text-gray-900">
                                            {employee.hourly_rate ? `$${Number(employee.hourly_rate).toFixed(2)}/hr` : "—"}
                                        </td>
                                        <td className="px-dynamic py-3 text-right">
                                            <div className="flex items-center justify-end space-x-2">
                                                {/* Show List button ONLY when worker is Available and has Primary Role */}
                                                {!employee.is_invitation &&
                                                    employee.deployment_status === "Available" &&
                                                    employee.user_state === "Profile_Complete" &&
                                                    Boolean(employee.trade || employee.primary_role) && (
                                                    <ListEmployeeDialog
                                                        employeeId={employee.user_id}
                                                        employeeName={employee.name}
                                                        trade={employee.trade}
                                                        rate={employee.hourly_rate}
                                                        homeZipCode={employee.home_zip_code}
                                                        userState={employee.user_state}
                                                        defaultMinShiftLength={companySettings.minimum_shift_length_hours}
                                                        hasInsurance={'has_all_insurance' in companySettings ? (companySettings as any).has_all_insurance : true}
                                                        onListSuccess={handleListSuccess}
                                                    />
                                                )}
                                                {/* Show Approve/Reject ONLY when worker explicitly submitted for review AND is a pure worker role */}
                                                {!employee.is_invitation && employee.user_state === "Pending_Review" &&
                                                    (employee.roles || []).some((r: string) => r.toLowerCase() === 'worker') &&
                                                    !(employee.roles || []).some((r: string) => ['admin','superadmin','manager','supervisor'].includes(r.toLowerCase())) && (
                                                    <>
                                                        <EditEmployeeDialog
                                                            employeeId={employee.user_id}
                                                            employeeName={employee.name}
                                                            trade={employee.trade}
                                                            currentRate={employee.hourly_rate}
                                                            basePayRate={employee.base_pay_rate}
                                                            laborBurdenRate={employee.labor_burden_rate}
                                                            markupRate={employee.markup_rate}
                                                            currentRole={employee.roles && employee.roles.length > 0 ? employee.roles[0] : "worker"}
                                                            photoUrl={employee.photo_url}
                                                            email={employee.email}
                                                            primaryRole={employee.primary_role}
                                                            secondaryRoles={employee.secondary_roles}
                                                            skills={employee.skills}
                                                            certifications={employee.certifications}
                                                            toolsEquipment={employee.tools_equipment}
                                                            homeZipCode={employee.home_zip_code}
                                                            maxTravelDistance={employee.max_travel_distance_miles}
                                                            userState={employee.user_state}
                                                            isListed={false}
                                                            onEditSuccess={handleListSuccess}
                                                            trigger={
                                                                <Button size="sm" className="font-semibold h-8 rounded-lg text-xs shadow-sm flex items-center justify-center bg-amber-600 hover:bg-amber-700 text-white">
                                                                    <BadgeCheck size={13} className="mr-1" /> Approve
                                                                </Button>
                                                            }
                                                        />
                                                        <Button
                                                            size="sm"
                                                            disabled={rejectSubmitting && rejectTarget?.id === employee.user_id}
                                                            onClick={() => rejectEmployee(employee.user_id, employee.name)}
                                                            className="font-semibold h-8 rounded-lg text-xs flex items-center justify-center border border-red-200 text-red-600 bg-red-50 hover:bg-red-100"
                                                        >
                                                            {rejectSubmitting && rejectTarget?.id === employee.user_id ? <Loader2 size={12} className="animate-spin mr-1" /> : <X size={12} className="mr-1" />}
                                                            Reject
                                                        </Button>
                                                    </>
                                                )}
                                                {employee.deployment_status === "Listed" && (
                                                    <>
                                                        <ManageAvailabilityDialog
                                                            employeeId={employee.user_id}
                                                            employeeName={employee.name}
                                                        />
                                                        <UnlistEmployeeButton
                                                            employeeId={employee.user_id}
                                                            employeeName={employee.name}
                                                            onUnlistSuccess={handleListSuccess}
                                                        />
                                                    </>
                                                )}
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <button className="p-1.5 ml-2 rounded-md hover:bg-gray-200 text-text-secondary transition-colors">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        {employee.is_invitation ? (
                                                            <>
                                                                <ResendInviteButton
                                                                    inviteId={employee.id}
                                                                    email={employee.email}
                                                                    trigger={
                                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="cursor-pointer">
                                                                            <Mail className="mr-2 h-4 w-4" /> Resend Invite
                                                                        </DropdownMenuItem>
                                                                    }
                                                                />
                                                                <DeleteInviteButton
                                                                    inviteId={employee.id}
                                                                    email={employee.email}
                                                                    trigger={
                                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-red-600 focus:text-red-600 cursor-pointer">
                                                                            <Trash2 className="mr-2 h-4 w-4" /> Cancel Invite
                                                                        </DropdownMenuItem>
                                                                    }
                                                                />
                                                            </>
                                                        ) : (
                                                            <>
                                                                <EditEmployeeDialog
                                                                    employeeId={employee.user_id}
                                                                    employeeName={employee.name}
                                                                    trade={employee.trade}
                                                                    currentRate={employee.hourly_rate}
                                                                    basePayRate={employee.base_pay_rate}
                                                                    laborBurdenRate={employee.labor_burden_rate}
                                                                    markupRate={employee.markup_rate}
                                                                    currentRole={employee.roles && employee.roles.length > 0 ? employee.roles[0] : "worker"}
                                                                    photoUrl={employee.photo_url}
                                                                    email={employee.email}
                                                                    primaryRole={employee.primary_role}
                                                                    secondaryRoles={employee.secondary_roles}
                                                                    skills={employee.skills}
                                                                    certifications={employee.certifications}
                                                                    toolsEquipment={employee.tools_equipment}
                                                                    homeZipCode={employee.home_zip_code}
                                                                    maxTravelDistance={employee.max_travel_distance_miles}
                                                                    userState={employee.user_state}
                                                                    isListed={employee.deployment_status === "Listed"}
                                                                    onEditSuccess={handleListSuccess}
                                                                    trigger={
                                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="cursor-pointer">
                                                                            <PenSquare className="mr-2 h-4 w-4" /> Edit
                                                                        </DropdownMenuItem>
                                                                    }
                                                                />
                                                                <DeleteEmployeeButton
                                                                    employeeId={employee.user_id}
                                                                    employeeName={employee.name}
                                                                    trigger={
                                                                        <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-red-600 focus:text-red-600 cursor-pointer">
                                                                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                                        </DropdownMenuItem>
                                                                    }
                                                                />
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {filteredEmployees.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="px-dynamic py-12 text-center text-text-tertiary">
                                            {employees.length === 0 ? "No employees added yet. Invite employees to get started." : "No employees match your search."}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                </Card>
            )}

            {/* Floating Bulk Action Bar */}
            {selectedEmployees.size > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white rounded-full shadow-lg border border-card-border px-6 py-3 flex items-center space-x-6 z-50 animate-in slide-in-from-bottom-5 fade-in duration-200">
                    <span className="text-sm font-medium text-text-secondary">
                        {selectedEmployees.size} selected
                    </span>
                    <div className="h-5 w-px bg-gray-200" />
                    <BulkDeleteEmployeesDialog
                        selectedCount={selectedEmployees.size}
                        onConfirm={handleBulkDelete}
                        isDeleting={isDeleting}
                    />
                    <button
                        onClick={() => setSelectedEmployees(new Set())}
                        className="text-sm text-text-secondary hover:text-text-secondary transition-colors"
                    >
                        Cancel
                    </button>
                </div>
            )}

            {/* Reject with Note Modal — rendered via portal to escape sticky header stacking context */}
            {rejectTarget && typeof document !== "undefined" && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => !rejectSubmitting && setRejectTarget(null)}>
                    <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-start justify-between mb-4">
                            <div>
                                <h3 className="text-base font-bold text-gray-900">Return Profile for Revision</h3>
                                <p className="text-sm text-text-secondary mt-0.5">{rejectTarget.name}</p>
                            </div>
                            <button onClick={() => setRejectTarget(null)} disabled={rejectSubmitting} className="text-gray-400 hover:text-gray-600 transition-colors ml-4">
                                <X size={18} />
                            </button>
                        </div>
                        <p className="text-sm text-text-secondary mb-3">
                            Add a note explaining what needs to be updated. This will be sent to the employee as a notification.
                        </p>
                        <textarea
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            placeholder="e.g. Please add your Primary Role and upload a profile photo before resubmitting."
                            rows={4}
                            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
                        />
                        <div className="flex gap-2 mt-4">
                            <button
                                onClick={() => setRejectTarget(null)}
                                disabled={rejectSubmitting}
                                className="flex-1 h-9 rounded-lg border border-gray-200 text-sm font-semibold text-text-secondary hover:bg-gray-50 transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={submitReject}
                                disabled={rejectSubmitting}
                                className="flex-1 h-9 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition"
                            >
                                {rejectSubmitting ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                                Send &amp; Return Profile
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
