"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Download, Upload, ShoppingCart, Bookmark, UserPlus, Menu, ChevronRight, Loader2, ShieldCheck, ChevronDown, Search, Save, X, CheckCheck, PenSquare, Trash2, ArrowRight, BadgeCheck, CheckCircle2, XCircle } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/contexts/CartContext";
import { useSidebar } from "@/lib/contexts/SidebarContext";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { EditProjectDialog } from "@/components/projects/edit-project-dialog";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { createClient } from "@/lib/supabase/client";
import { BulkInviteEmployeeDialog } from "@/components/employees/bulk-invite-employee-dialog";
import { InviteEmployeeDialog } from "@/components/employees/invite-employee-dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import useSWR, { mutate } from "swr";

const routeConfig: Record<string, { section: string; page: string }> = {
  "/app": { section: "Dashboard", page: "Overview" },
  "/app/marketplace": { section: "Marketplace", page: "Search" },
  "/app/bookings": { section: "Bookings", page: "Management" },
  "/app/employees": { section: "Employees", page: "Team" },
  "/app/time-clock": { section: "Time Clock", page: "Tracker" },
  "/app/supervisor": { section: "Supervisor", page: "Jobsite Oversight" },
  "/app/timesheets": { section: "Time Sheets", page: "All Records" },
  "/app/financials": { section: "Financials", page: "Overview" },
  "/app/projects": { section: "Projects", page: "Active" },
  "/app/cart": { section: "Cart", page: "Review" },
  "/app/checkout": { section: "Checkout", page: "Confirm" },
  "/app/saved-searches": { section: "System", page: "Saved Searches" },
  "/app/notifications": { section: "Notifications", page: "Alerts" },
  "/app/messages": { section: "Messages", page: "Inbox" },
  "/app/settings": { section: "System", page: "Settings" },
  "/app/profile": { section: "My Profile", page: "Details" },
  "/app/admin": { section: "Super Admin", page: "Platform Overview" },
  "/app/godmode": { section: "God Mode", page: "System" },
};

const safeFetcher = (url: string) =>
  fetch(url)
    .then((res) => (res.ok ? res.json() : null))
    .catch((err) => {
      if (err?.name === "AbortError") return null;
      return null;
    });

export function Header() {
  const router = useRouter();
  const pathname = usePathname() || "";
  let config = routeConfig[pathname] || { section: "Dashboard", page: "Overview" };

  if (pathname.match(/^\/app\/projects\/[a-zA-Z0-9-]+$/)) {
    config = { section: "Projects", page: "View" };
  }

  if (pathname.match(/^\/app\/employee\/[a-zA-Z0-9-]+$/)) {
    config = { section: "Employees", page: "Profile" };
  }

  if (pathname.match(/^\/app\/marketplace\/worker\/[a-zA-Z0-9-]+$/)) {
    config = { section: "Marketplace", page: "Worker Profile" };
  }

  const isMarketplace = pathname.includes("/marketplace");
  const workerMatch = pathname.match(/^\/app\/marketplace\/worker\/([a-zA-Z0-9-]+)$/);
  const workerId = workerMatch ? workerMatch[1] : null;
  const { data: workerData } = useSWR(
      workerId ? `/api/marketplace/workers/${workerId}` : null,
      safeFetcher
  );
  const workerName = workerData?.worker?.display_name || "Profile";
  
  const projectMatch = pathname.match(/^\/app\/projects\/([a-zA-Z0-9-]+)$/);
  const projectId = projectMatch ? projectMatch[1] : null;
  const { data: projectData } = useSWR(
    projectId ? `project-${projectId}` : null,
    async () => {
      const supabase = createClient();
      const { data, error } = await supabase.from('projects').select('*').eq('id', projectId!).single();
      if (error) throw error;
      return data;
    }
  );

  const isEmployees = pathname.includes("/employees");
  const employeeMatch = pathname.match(/^\/app\/employee\/([a-zA-Z0-9-]+)$/);
  const targetEmployeeId = employeeMatch ? employeeMatch[1] : null;
  const isEmployeeProfile = Boolean(targetEmployeeId);
  const { data: employeeData } = useSWR(
    targetEmployeeId ? `/api/employees/${targetEmployeeId}` : null,
    safeFetcher
  );
  const targetEmployee = employeeData?.employee || employeeData;

  const searchParams = useSearchParams();
  const settingsTab = searchParams?.get("tab")?.toLowerCase().replace(/[-_]/g, " ");
  const isTeamMembersTab = pathname === "/app/settings" && (settingsTab === "team members" || settingsTab === "team");
  const isPoliciesTab = pathname === "/app/settings" && (settingsTab === "policies");
  const isMarketplaceTab = pathname === "/app/settings" && (settingsTab === "marketplace");
  const isCompanyProfileTab = pathname === "/app/settings" && (!settingsTab || settingsTab === "company profile" || settingsTab === "company");
  
  const { cartCount } = useCart();
  const { toggle } = useSidebar();
  
  const [isEmployeeProfileSaving, setIsEmployeeProfileSaving] = useState(false);
  const [isEmployeeProfileDirty, setIsEmployeeProfileDirty] = useState(false);
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [isProfileDirty, setIsProfileDirty] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isCurrentAdmin, setIsCurrentAdmin] = useState(false);
  const [userState, setUserState] = useState<string | null>(null);
  const [isWorkerOnly, setIsWorkerOnly] = useState(false);
  const [isProfileComplete, setIsProfileComplete] = useState(false);
  const [isSubmittingApproval, setIsSubmittingApproval] = useState(false);
  const [isPendingEmployeeApproval, setIsPendingEmployeeApproval] = useState(false);
  const [isEmployeeProfileComplete, setIsEmployeeProfileComplete] = useState(true);
  const [employeeMissingFields, setEmployeeMissingFields] = useState<string[]>([]);
  const [isApprovingEmployee, setIsApprovingEmployee] = useState(false);
  const [isRejectingEmployee, setIsRejectingEmployee] = useState(false);
  // Ref so event listener closures can read current approval state without going stale
  const isApprovingEmployeeRef = useRef(false);
  const isRejectingEmployeeRef = useRef(false);

  useEffect(() => {
    const fetchCurrentViewer = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      const { data: member } = await supabase
        .from("company_members")
        .select("roles")
        .eq("user_id", user.id)
        .eq("status", "Active")
        .maybeSingle();

      const roles: string[] = Array.isArray(member?.roles)
        ? member.roles.map((r: any) => String(r).toLowerCase())
        : [];

      setIsCurrentAdmin(roles.some((r) => ["admin", "manager", "superadmin"].includes(r)));
      const workerOnly = roles.length > 0 && roles.every((r) => r === "worker" || r === "employee");
      setIsWorkerOnly(workerOnly);

      // Fetch user_state for the Submit for Approval button
      const { data: userRow } = await (supabase.from("users") as any)
        .select("user_state")
        .eq("id", user.id)
        .maybeSingle();
      setUserState((userRow as any)?.user_state || null);
    };
    fetchCurrentViewer();
  }, []);


  useEffect(() => {
    const handleSaveStatus = (e: any) => {
      // Don't let a form-submit triggered by Approve/Reject bleed into the Save Profile spinner
      if (isApprovingEmployeeRef.current || isRejectingEmployeeRef.current) return;
      setIsEmployeeProfileSaving(e.detail?.isSaving || false);
    };
    const handleDirtyStatus = (e: any) => {
      setIsEmployeeProfileDirty(e.detail?.isDirty || false);
    };
    const handleProfileSave = (e: any) => {
      if (isApprovingEmployeeRef.current || isRejectingEmployeeRef.current) return;
      const isSaving = Boolean(e.detail?.isSaving);
      setIsProfileSaving(isSaving);
      setIsEmployeeProfileSaving(isSaving);
    };
    const handleProfileDirty = (e: any) => {
      const dirty = Boolean(e.detail?.isDirty);
      setIsProfileDirty(dirty);
      setIsEmployeeProfileDirty(dirty);
      if (!dirty) {
        setIsProfileSaving(false);
        setIsEmployeeProfileSaving(false);
      }
    };

    window.addEventListener("employeeProfileSaveStatus", handleSaveStatus);
    window.addEventListener("employeeProfileDirtyStatus", handleDirtyStatus);
    window.addEventListener("profileSaveStatus", handleProfileSave);
    window.addEventListener("profileDirtyStatus", handleProfileDirty);

    return () => {
      window.removeEventListener("employeeProfileSaveStatus", handleSaveStatus);
      window.removeEventListener("employeeProfileDirtyStatus", handleDirtyStatus);
      window.removeEventListener("profileSaveStatus", handleProfileSave);
      window.removeEventListener("profileDirtyStatus", handleProfileDirty);
    };
  }, []);

  useEffect(() => {
    setIsEmployeeProfileDirty(false);
    setIsProfileDirty(false);
    setIsEmployeeProfileSaving(false);
    setIsProfileSaving(false);
    setIsSubmittingApproval(false);
    if (!pathname.startsWith("/app/employee/")) {
      setIsPendingEmployeeApproval(false);
      setIsEmployeeProfileComplete(true);
      setEmployeeMissingFields([]);
    }
    setIsApprovingEmployee(false);
    setIsRejectingEmployee(false);
  }, [pathname, settingsTab]);

  // Safety watchdog: ensure isProfileSaving never stays stuck indefinitely
  useEffect(() => {
    if (!isProfileSaving) return;
    const timer = setTimeout(() => {
      setIsProfileSaving(false);
    }, 8000);
    return () => clearTimeout(timer);
  }, [isProfileSaving]);

  // Listen for profile approval submission results to reset spinner
  useEffect(() => {
    const handleApprovalDone = () => setIsSubmittingApproval(false);
    window.addEventListener("approvalSubmitDone", handleApprovalDone);
    return () => window.removeEventListener("approvalSubmitDone", handleApprovalDone);
  }, []);

  // Listen for employee pending approval state from the employee profile page
  useEffect(() => {
    const handlePendingApproval = (e: any) => {
      setIsPendingEmployeeApproval(Boolean(e.detail?.isPending));
      if (e.detail?.isComplete !== undefined) {
        setIsEmployeeProfileComplete(Boolean(e.detail.isComplete));
      }
      if (e.detail?.missingFields !== undefined) {
        setEmployeeMissingFields(Array.isArray(e.detail.missingFields) ? e.detail.missingFields : []);
      }
      // Reset spinners AND refs when approval status changes (e.g. after approve/reject)
      if (!e.detail?.isPending) {
        isApprovingEmployeeRef.current = false;
        isRejectingEmployeeRef.current = false;
        setIsApprovingEmployee(false);
        setIsRejectingEmployee(false);
        setIsEmployeeProfileSaving(false);
      }
    };

    const handleApprovalActionDone = () => {
      isApprovingEmployeeRef.current = false;
      isRejectingEmployeeRef.current = false;
      setIsApprovingEmployee(false);
      setIsRejectingEmployee(false);
      setIsEmployeeProfileSaving(false);
    };

    window.addEventListener("employeePendingApproval", handlePendingApproval);
    window.addEventListener("employeeApprovalActionDone", handleApprovalActionDone);
    return () => {
      window.removeEventListener("employeePendingApproval", handlePendingApproval);
      window.removeEventListener("employeeApprovalActionDone", handleApprovalActionDone);
    };
  }, []);

  // Listen for userState + isWorkerOnly + isProfileComplete broadcast from the profile page
  // This is more reliable than the one-time mount fetch
  useEffect(() => {
    const handleWorkerState = (e: any) => {
      if (e.detail?.userState !== undefined) setUserState(e.detail.userState);
      if (e.detail?.isWorkerOnly !== undefined) setIsWorkerOnly(Boolean(e.detail.isWorkerOnly));
      if (e.detail?.isProfileComplete !== undefined) setIsProfileComplete(Boolean(e.detail.isProfileComplete));
    };
    window.addEventListener("profileWorkerState", handleWorkerState);
    return () => window.removeEventListener("profileWorkerState", handleWorkerState);
  }, []);

  return (
    <header className="min-h-[4rem] py-2 bg-white border-b border-card-border flex items-center justify-between px-dynamic sticky top-0 z-40">
      {/* Left: hamburger + breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Mobile hamburger */}
        <button
          onClick={toggle}
          className="lg:hidden p-2 -ml-2 text-text-tertiary hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors shrink-0"
          aria-label="Open menu"
        >
          <Menu size={22} />
        </button>

        {/* Page Title */}
        <div className="flex flex-col py-1 min-w-0">
          {pathname.includes("/settings") ? (
            <>
              <h1 className="text-base md:text-lg font-bold text-gray-900 leading-none mb-1">Settings</h1>
              <p className="text-[10px] md:text-xs text-text-secondary leading-none hidden sm:block">Manage company profile, insurance requirements, and billing details.</p>
            </>
          ) : (
            <div className="flex items-center text-sm min-w-0">
              <span className="flex items-center text-gray-900 font-semibold shrink-0">
                {config.section === "Super Admin" && <ShieldCheck size={16} className="text-primary mr-1.5" />}
                <span className={config.section === "Super Admin" ? "text-primary tracking-wider text-xs font-bold" : ""}>
                    {config.section}
                </span>
              </span>
              {pathname.match(/^\/app\/projects\/[a-zA-Z0-9-]+$/) && (
                <>
                  <ChevronRight className="h-4 w-4 mx-1 text-text-tertiary shrink-0" />
                  <span className="text-text-tertiary font-medium truncate">Details</span>
                </>
              )}
              {pathname.match(/^\/app\/employee\/[a-zA-Z0-9-]+$/) && (
                <>
                  <ChevronRight className="h-4 w-4 mx-1 text-text-tertiary shrink-0" />
                  <span className="text-text-tertiary font-medium truncate">Profile</span>
                </>
              )}
              {pathname.match(/^\/app\/marketplace\/worker\/[a-zA-Z0-9-]+$/) && (
                <>
                  <ChevronRight className="h-4 w-4 mx-1 text-text-tertiary shrink-0" />
                  <span className="text-text-tertiary font-medium truncate block">{workerName}</span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center space-x-2 sm:space-x-3" id="header-actions-portal">
        {/* Quick Actions Dropdown */}
        {pathname === "/app" && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="flex items-center h-9 px-3 gap-1.5 font-medium text-xs sm:text-sm">
                <span>Quick Actions</span>
                <ChevronDown size={14} className="text-text-secondary" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 bg-white border border-card-border rounded-lg shadow-lg py-1">
              <DropdownMenuItem asChild>
                <Link href="/app/employees" className="flex items-center w-full px-3 py-2 text-xs sm:text-sm text-text-secondary hover:bg-gray-100 transition-colors cursor-pointer">
                  <Search size={14} className="mr-2 text-text-secondary" />
                  <span>Search Employees</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/app/projects?action=create" className="flex items-center w-full px-3 py-2 text-xs sm:text-sm text-text-secondary hover:bg-gray-100 transition-colors cursor-pointer">
                  <Plus size={14} className="mr-2 text-text-secondary" />
                  <span>Create Project</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/app/employees?action=add" className="flex items-center w-full px-3 py-2 text-xs sm:text-sm text-text-secondary hover:bg-gray-100 transition-colors cursor-pointer">
                  <UserPlus size={14} className="mr-2 text-text-secondary" />
                  <span>Add Employee</span>
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {isEmployeeProfile ? (
          <>
            {/* Reject / Approve Profile buttons — shown when worker has submitted for approval */}
            {isCurrentAdmin && isPendingEmployeeApproval && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isRejectingEmployee || isApprovingEmployee}
                  className="flex items-center h-9 px-3.5 text-red-600 border-red-200 hover:bg-red-50 font-semibold cursor-pointer"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      // Set ref SYNCHRONOUSLY before dispatch so the save-status guard
                      // in handleSaveStatus sees it before the form-submit event fires
                      isRejectingEmployeeRef.current = true;
                      setIsRejectingEmployee(true);
                      window.dispatchEvent(new Event('triggerEmployeeReject'));
                    }
                  }}
                >
                  {isRejectingEmployee ? <Loader2 size={15} className="mr-1.5 animate-spin" /> : <XCircle size={15} className="mr-1.5" />}
                  Reject
                </Button>
                <Button
                  size="sm"
                  disabled={isApprovingEmployee || isRejectingEmployee || !isEmployeeProfileComplete}
                  title={!isEmployeeProfileComplete && employeeMissingFields.length > 0 ? `Cannot approve: Worker is missing required fields (${employeeMissingFields.join(', ')})` : undefined}
                  className={`flex items-center h-9 px-4 font-bold shadow-sm ${
                    !isEmployeeProfileComplete
                      ? "bg-emerald-600/50 text-white/80 cursor-not-allowed hover:bg-emerald-600/50"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  }`}
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      // Set ref SYNCHRONOUSLY before dispatch so the save-status guard
                      // in handleSaveStatus sees it before the form-submit event fires
                      isApprovingEmployeeRef.current = true;
                      setIsApprovingEmployee(true);
                      window.dispatchEvent(new Event('triggerEmployeeApprove'));
                    }
                  }}
                >
                  {isApprovingEmployee ? <Loader2 size={15} className="mr-1.5 animate-spin" /> : <CheckCircle2 size={15} className="mr-1.5" />}
                  Approve Profile
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" className="hidden md:flex items-center h-9 px-3" onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('triggerEmployeeProfileCancel'));
                }
              }}
            >
              <X size={16} className="mr-2" /> Cancel
            </Button>
            <Button
              size="sm"
              disabled={isEmployeeProfileSaving || !isEmployeeProfileDirty}
              className="flex items-center shadow-sm h-9 px-4 font-semibold"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  setIsEmployeeProfileSaving(true);
                  window.dispatchEvent(new Event('triggerEmployeeProfileSave'));
                }
              }}
            >
              {isEmployeeProfileSaving ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Save size={16} className="mr-2" />}
              Save Profile
            </Button>
          </>
        ) : isEmployees ? (
          <>
            <BulkInviteEmployeeDialog onInvitesSent={() => mutate("/api/employees")} />
            <InviteEmployeeDialog onInviteSent={() => mutate("/api/employees")} />
          </>
        ) : projectId ? (
          <>
            {projectData ? (
              <EditProjectDialog
                project={projectData}
                trigger={
                  <Button variant="outline" size="sm" className="hidden md:flex items-center h-9 px-3">
                    <PenSquare size={16} className="mr-2" /> Edit
                  </Button>
                }
              />
            ) : (
              <Button variant="outline" size="sm" className="hidden md:flex items-center h-9 px-3" disabled>
                <PenSquare size={16} className="mr-2" /> Edit
              </Button>
            )}
            <DeleteProjectButton
              projectId={projectId}
              trigger={
                <Button variant="outline" size="sm" className="hidden md:flex items-center h-9 px-3 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700">
                  <Trash2 size={16} className="mr-2" /> Delete
                </Button>
              }
            />
          </>
        ) : pathname === "/app/projects" ? (
          <div className="flex items-center space-x-2">
            <CreateProjectDialog />
          </div>
        ) : pathname.includes("/bookings") ? (
          <>
            <Button variant="outline" size="sm" className="hidden md:flex items-center h-9" onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('triggerBookingsExport'));
                }
              }}
            >
              <Download size={16} className="mr-2" />
              Export Report
            </Button>
            <Link href="/app/marketplace">
              <Button size="sm" className="flex items-center shadow-sm h-9 px-3 sm:px-4">
                <Plus size={16} className="sm:mr-2" />
                <span className="hidden sm:inline">New Booking</span>
              </Button>
            </Link>
          </>
        ) : pathname.includes("/notifications") ? (
          <>
            <Button variant="outline" size="sm" className="hidden md:flex items-center h-9 px-3" onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new Event('triggerMarkAllRead'));
                  }
                }}
            >
              <CheckCheck size={16} className="mr-2" /> Mark All As Read
            </Button>
          </>
        ) : pathname.includes("/financials") ? (
          <Button variant="outline" size="sm" className="hidden md:flex items-center h-9 px-3" onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('triggerFinancialsExport'));
              }
            }}
          >
            <Download size={16} className="mr-2" />
            Export Data
          </Button>
        ) : pathname === "/app/cart" ? (
          <Link href="/app/marketplace">
            <Button variant="outline" size="sm" className="flex items-center h-9 px-3">
              <ArrowRight className="rotate-180 h-4 w-4 mr-2" />
              Continue Shopping
            </Button>
          </Link>
        ) : (pathname === "/app/profile" || isPoliciesTab || isMarketplaceTab || isCompanyProfileTab) ? (
          <>
            {/* Submit / Resubmit for Approval — always shown to eligible workers; disabled until profile is complete */}
            {pathname === "/app/profile" && isWorkerOnly && (userState !== "Profile_Complete" && userState !== "Listed" && userState !== "Pending_Review" && userState !== "Profile_Rejected" || (!isProfileComplete && (userState === "Profile_Complete" || userState === "Listed"))) && (
              <Button
                size="sm"
                disabled={isSubmittingApproval || !isProfileComplete}
                title={!isProfileComplete ? "Complete all required fields marked with * across the tabs to submit for approval" : undefined}
                className="flex items-center shadow-sm h-9 px-4 font-semibold bg-primary text-white hover:bg-primary/90"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    setIsSubmittingApproval(true);
                    window.dispatchEvent(new Event('triggerApprovalSubmit'));
                  }
                }}
              >
                {isSubmittingApproval ? (
                  <Loader2 size={16} className="mr-2 animate-spin" />
                ) : (
                  <BadgeCheck size={16} className="mr-2" />
                )}
                Submit for Approval
              </Button>
            )}
            {pathname === "/app/profile" && isWorkerOnly && userState === "Profile_Rejected" && (
              <Button
                size="sm"
                disabled={isSubmittingApproval || !isProfileComplete}
                title={!isProfileComplete ? "Complete all required fields marked with * across the tabs to resubmit for approval" : undefined}
                className="flex items-center shadow-sm h-9 px-4 font-semibold bg-primary text-white hover:bg-primary/90"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    setIsSubmittingApproval(true);
                    window.dispatchEvent(new Event('triggerApprovalSubmit'));
                  }
                }}
              >
                {isSubmittingApproval ? (
                  <Loader2 size={16} className="mr-2 animate-spin" />
                ) : (
                  <Save size={16} className="mr-2" />
                )}
                Resubmit for Approval
              </Button>
            )}
            <Button
              size="sm"
              disabled={isProfileSaving || !isProfileDirty}
              className="flex items-center shadow-sm h-9 px-4 font-semibold"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  setIsProfileSaving(true);
                  window.dispatchEvent(new Event('triggerProfileSave'));
                }
              }}
            >
              {isProfileSaving ? (
                <Loader2 size={16} className="mr-2 animate-spin" />
              ) : (
                <Save size={16} className="mr-2" />
              )}
              {isMarketplaceTab ? "Save Marketplace Settings" : isPoliciesTab ? "Save Profile" : "Save Changes"}
            </Button>
          </>
        ) : isTeamMembersTab ? (
          <Button
            size="sm"
            className="flex items-center shadow-sm h-9 px-3 sm:px-4 font-semibold"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('openTeamInviteModal'));
              }
            }}
          >
            <UserPlus size={16} className="mr-1.5" />
            Invite Member
          </Button>
        ) : (
          null
        )}

        {/* Global Cart Button: Always shown on Marketplace, or on any page when cartCount > 0 (except on /app/cart itself) */}
        {(isMarketplace || (cartCount > 0 && pathname !== "/app/cart")) && (
          <Link href="/app/cart">
            <Button size="sm" className="flex items-center shadow-sm relative h-9 px-3 sm:px-4">
              <ShoppingCart size={16} className="sm:mr-2" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 h-5 w-5 bg-orange-500 text-white text-[10px] flex items-center justify-center rounded-full font-bold border-2 border-white">
                  {cartCount}
                </span>
              )}
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
}
