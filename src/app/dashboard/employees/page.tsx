"use client";

import { useState, useEffect, useRef } from "react";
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
    LogOut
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
import { deleteEmployeeAction } from "@/app/dashboard/employees/actions";
import { useToast } from "@/components/ui/use-toast";

interface EmployeeMember {
    id: string;
    user_id: string;
    name: string;
    email: string;
    user_state: string;
    roles: string[];
    status: string;
    deployment_status: "Hired" | "Available" | "Listed" | "Invite Sent";
    trade: string | null;
    skills: string[];
    photo_url: string | null;
    hourly_rate: number | null;
    home_zip_code: string | null;
    is_invitation?: boolean;
    primary_role?: { role_name: string; trade_name: string; } | null;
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
            router.push('/dashboard/employee/' + employee.user_id);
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
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                <span className="ml-3 text-gray-500">Loading employees...</span>
            </div>
        );
    }

    return (
        <div className="w-full space-y-dynamic">


            {/* Unified Filter Bar */}
            <div className="flex flex-wrap items-stretch bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                {/* Search */}
                <div className="flex items-center flex-1 min-w-[200px] px-3">
                    <Search className="h-4 w-4 text-gray-400 flex-shrink-0" size={16} />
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
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="h-full px-4 py-2.5 text-sm text-gray-600 bg-transparent border-none focus:outline-none focus:ring-0 cursor-pointer appearance-none"
                        style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.25em 1.25em', paddingRight: '2rem' }}
                    >
                        <option value="All">All Statuses</option>
                        <option value="Hired">Hired</option>
                        <option value="Available">Available</option>
                        <option value="Invite Sent">Invite Sent</option>
                    </select>
                </div>

                {/* Divider */}
                <div className="w-px bg-gray-200 self-stretch" />

                {/* View Toggle */}
                <div className="flex items-center">
                    <button
                        onClick={() => handleViewChange("card")}
                        className={`p-2.5 transition-colors ${view === "card" ? "text-primary bg-primary/5" : "text-gray-400 hover:text-gray-600"}`}
                        title="Card view"
                    >
                        <LayoutGrid className="h-4 w-4" />
                    </button>
                    <div className="w-px bg-gray-200 self-stretch" />
                    <button
                        onClick={() => handleViewChange("table")}
                        className={`p-2.5 transition-colors ${view === "table" ? "text-primary bg-primary/5" : "text-gray-400 hover:text-gray-600"}`}
                        title="Table view"
                    >
                        <List className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Select All (Top) - shown when in selection mode */}
            {filteredEmployees.length > 0 && selectionMode && (
                <div className="flex items-center justify-between text-sm">
                    <button onClick={() => handleSelectAll()} className="flex items-center text-gray-500 hover:text-gray-900 focus:outline-none cursor-pointer">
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
                            className={`p-dynamic border-gray-200 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 ease-out cursor-pointer hover:border-primary/50 group relative bg-white rounded-xl flex flex-col h-full ${navigatingTo === employee.user_id ? 'opacity-60 scale-[0.98]' : ''} ${selectedEmployees.has(employee.user_id) ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''}`}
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
                                        className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary shadow-sm cursor-pointer pointer-events-none transition-transform duration-200 active:scale-90"
                                    />
                                </div>
                            )}
                            {navigatingTo === employee.user_id && (
                                <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 rounded-xl flex items-center justify-center">
                                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                </div>
                            )}

                            {/* Action Menu (Top Right) */}
                            <div className="absolute top-4 right-4 z-30 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="p-1.5 rounded-md bg-white/80 backdrop-blur-sm border border-gray-200 shadow-sm hover:bg-white text-gray-500 transition-colors">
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
                                                    currentMinShiftLength={companySettings.minimum_shift_length_hours}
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
                            <div className={`flex items-start gap-3 mb-2 pr-2 ${selectionMode ? 'pl-8' : ''}`}>
                                <div className="h-10 w-10 rounded-full bg-gray-900 overflow-hidden flex items-center justify-center flex-shrink-0">
                                    {employee.photo_url ? (
                                        <img src={employee.photo_url} alt={employee.name} className="h-full w-full object-cover" />
                                    ) : (
                                        <span className="font-bold text-white text-sm">{getInitials(employee.name)}</span>
                                    )}
                                </div>
                                <div className="pt-0.5 space-y-0.5 min-w-0 flex flex-col w-full">
                                    {!employee.is_invitation ? (
                                        <Link href={`/dashboard/employee/${employee.user_id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-[16px] text-gray-900 group-hover:text-primary transition-colors leading-none truncate w-fit">
                                            {employee.name}
                                        </Link>
                                    ) : (
                                        <h3 className="font-bold text-[16px] text-gray-900 leading-none truncate">{employee.name}</h3>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-bold text-primary">{employee.hourly_rate ? `$${Number(employee.hourly_rate).toFixed(2)}/hr` : "—"}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Primary Role */}
                            {(employee.primary_role || employee.trade) && (
                                <div className="mb-3">
                                    <p className="text-[14px] font-bold text-gray-900 mb-0.5 leading-snug">{(employee.primary_role as any)?.role_name || employee.trade}</p>
                                    {(employee.primary_role as any)?.specialties?.length > 0 && (
                                        <p className="text-[12px] text-gray-500 mb-0.5 leading-snug truncate">
                                            {(employee.primary_role as any).specialties.map((s: any) => s.name).join(", ")}
                                        </p>
                                    )}
                                    {(employee.primary_role as any)?.years_of_experience !== undefined && (
                                        <p className="text-[11px] font-medium text-gray-500">{(employee.primary_role as any).years_of_experience} Yrs Exp</p>
                                    )}
                                </div>
                            )}

                            {/* Secondary Roles */}
                            <div className="border-t border-gray-100 pt-2 mt-2">
                                <p className="text-[10px] text-gray-500 font-bold mb-1 uppercase tracking-wider">Secondary Roles</p>
                                <div className="flex flex-wrap gap-1.5 items-center">
                                    {employee.secondary_roles && employee.secondary_roles.length > 0 ? (
                                        <>
                                            {employee.secondary_roles.slice(0, 1).map((roleName, idx) => (
                                                <span key={idx} className="bg-gray-100 text-gray-700 border border-gray-200 text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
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
                                        <span className="text-gray-400 text-sm">—</span>
                                    )}
                                </div>
                            </div>

                            {/* Metrics Row — matches Marketplace */}
                            <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-gray-100 items-start">
                                <div>
                                    <p className="text-[9px] uppercase tracking-wider font-bold text-gray-400 mb-1">Shifts</p>
                                    <p className="font-bold text-gray-900 text-base leading-none">{(employee as any).shifts_worked ?? 0}</p>
                                </div>
                                <div>
                                    <p className="text-[9px] uppercase tracking-wider font-bold text-gray-400 mb-1">On-Time</p>
                                    <p className="font-semibold text-gray-500 text-base leading-none">
                                        {(employee as any).on_time_rating != null ? `${Math.round((employee as any).on_time_rating)}%` : "New"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[9px] uppercase tracking-wider font-bold text-gray-400 mb-1">Rating</p>
                                    <p className="font-semibold text-gray-500 text-base leading-none">
                                        {(employee as any).overall_rating != null ? Number((employee as any).overall_rating).toFixed(1) : "New"}
                                    </p>
                                </div>
                            </div>

                            {/* Status Badge & CTA Footer — matches Marketplace layout */}
                            <div className="mt-auto pt-4 border-t border-gray-100 flex flex-col gap-3">
                                {/* Status Badge */}
                                <div className="flex items-center">
                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${employee.deployment_status === "Hired"
                                        ? "bg-green-50 text-green-700 border border-green-200 shadow-sm"
                                        : employee.deployment_status === "Listed"
                                            ? "bg-primary/5 text-primary border border-primary/20 shadow-sm"
                                            : employee.deployment_status === "Invite Sent"
                                                ? "bg-yellow-50 text-yellow-700 border border-yellow-200 shadow-sm"
                                                : "bg-orange-50 text-orange-600 border border-orange-200 shadow-sm"
                                        }`}>{employee.deployment_status}</span>
                                </div>

                                {/* Action Buttons — View Profile (outline) + Primary action (solid blue) */}
                                <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                                    {!employee.is_invitation && (
                                        <Button
                                            variant="outline"
                                            className="flex-1 border-gray-200 hover:bg-gray-50 font-semibold h-9 rounded-lg text-xs"
                                            onClick={() => router.push('/dashboard/employee/' + employee.user_id)}
                                        >
                                            View Profile
                                        </Button>
                                    )}
                                    {employee.deployment_status === "Available" && !employee.is_invitation && (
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
                                                <Button size="sm" className="flex-1 bg-primary hover:bg-primary/90 text-white font-semibold h-9 rounded-lg text-xs shadow-sm flex items-center justify-center">
                                                    <Globe size={13} className="mr-1.5" /> List
                                                </Button>
                                            }
                                        />
                                    )}
                                    {employee.deployment_status === "Listed" && (
                                        <>
                                            <ManageAvailabilityDialog
                                                employeeId={employee.user_id}
                                                employeeName={employee.name}
                                                trigger={
                                                    <Button variant="outline" size="sm" className="flex-1 border-gray-200 hover:bg-gray-50 font-semibold h-9 rounded-lg text-xs flex items-center justify-center">
                                                        <CalendarDays size={13} className="mr-1.5" /> Availability
                                                    </Button>
                                                }
                                            />
                                            <UnlistEmployeeButton
                                                employeeId={employee.user_id}
                                                employeeName={employee.name}
                                                onUnlistSuccess={handleListSuccess}
                                                trigger={
                                                    <Button size="sm" className="flex-1 bg-primary hover:bg-primary/90 text-white font-semibold h-9 rounded-lg text-xs shadow-sm flex items-center justify-center">
                                                        <LogOut size={13} className="mr-1.5" /> Unlist
                                                    </Button>
                                                }
                                            />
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
                <Card noPadding={true} className="border border-gray-200 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 border-b border-gray-300 text-xs uppercase font-semibold text-gray-500">
                                <tr>
                                    <th className="px-dynamic py-3 w-10 text-center">
                                        {filteredEmployees.length > 0 && (
                                            <input
                                                type="checkbox"
                                                checked={selectedEmployees.size === filteredEmployees.length && filteredEmployees.length > 0}
                                                onChange={handleSelectAll}
                                                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary shadow-sm cursor-pointer"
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
                            <tbody className="divide-y divide-gray-200 bg-white">
                                {filteredEmployees.map((employee) => (
                                    <tr key={employee.id} className={`hover:bg-gray-50 transition-colors ${selectedEmployees.has(employee.user_id) ? 'bg-primary/5' : ''}`}>
                                        <td className="px-dynamic py-3 text-center">
                                            <input
                                                type="checkbox"
                                                checked={selectedEmployees.has(employee.user_id)}
                                                onChange={() => toggleEmployeeSelect(employee.user_id)}
                                                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary shadow-sm cursor-pointer"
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
                                                        <Link href={`/dashboard/employee/${employee.user_id}`} className="font-bold text-gray-900 hover:text-primary hover:underline transition-colors w-fit">
                                                            {employee.name}
                                                        </Link>
                                                    ) : (
                                                        <p className="font-bold text-gray-900">{employee.name}</p>
                                                    )}
                                                    <p className="text-xs text-gray-500">{employee.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-dynamic py-3">
                                            {employee.primary_role ? (
                                                <div>
                                                    <p className="font-semibold text-gray-900">{employee.primary_role.role_name}</p>
                                                    <p className="text-xs text-gray-500">{employee.primary_role.trade_name}</p>
                                                </div>
                                            ) : (
                                                <span className="text-gray-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-dynamic py-3">
                                            {employee.secondary_roles && employee.secondary_roles.length > 0 ? (
                                                <TooltipProvider>
                                                    <div className="flex flex-wrap gap-1.5 items-center max-w-[220px]">
                                                        {employee.secondary_roles.slice(0, 2).map((roleName, idx) => (
                                                            <span key={idx} className="bg-gray-100 text-gray-700 border border-gray-200 text-[10.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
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
                                                <span className="text-gray-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-dynamic py-3 text-center">
                                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${employee.deployment_status === "Hired"
                                                ? "bg-green-50 text-green-600 border border-green-100"
                                                : employee.deployment_status === "Listed"
                                                    ? "bg-primary/5 text-primary border border-primary/20"
                                                    : employee.deployment_status === "Invite Sent"
                                                        ? "bg-yellow-50 text-yellow-600 border border-yellow-100"
                                                        : "bg-orange-50 text-orange-500 border border-orange-100"
                                                }`}>
                                                {employee.deployment_status}
                                            </span>
                                        </td>
                                        <td className="px-dynamic py-3 text-center font-bold text-gray-900">
                                            {employee.hourly_rate ? `$${Number(employee.hourly_rate).toFixed(2)}/hr` : "—"}
                                        </td>
                                        <td className="px-dynamic py-3 text-right">
                                            <div className="flex items-center justify-end space-x-2">
                                                {employee.deployment_status === "Available" && !employee.is_invitation && (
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
                                                        <button className="p-1.5 ml-2 rounded-md hover:bg-gray-200 text-gray-500 transition-colors">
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
                                                                    currentMinShiftLength={companySettings.minimum_shift_length_hours}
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
                                        <td colSpan={6} className="px-dynamic py-12 text-center text-gray-400">
                                            {employees.length === 0 ? "No employees added yet. Invite employees to get started." : "No employees match your search."}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>


                    <div className="border-t border-gray-200 p-dynamic flex items-center justify-between">
                        <p className="text-sm text-gray-500">
                            Showing {filteredEmployees.length} of {employees.length} employees
                        </p>
                    </div>
                </Card>
            )}

            {/* Floating Bulk Action Bar */}
            {selectedEmployees.size > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white rounded-full shadow-lg border border-gray-200 px-6 py-3 flex items-center space-x-6 z-50 animate-in slide-in-from-bottom-5 fade-in duration-200">
                    <span className="text-sm font-medium text-gray-700">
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
                        className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                    >
                        Cancel
                    </button>
                </div>
            )}
        </div>
    );
}
