"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus, Download, Upload, ShoppingCart, Bookmark, UserPlus, Menu, ChevronRight, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/contexts/CartContext";
import { useSidebar } from "@/lib/contexts/SidebarContext";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { BulkInviteEmployeeDialog } from "@/components/employees/bulk-invite-employee-dialog";
import { InviteEmployeeDialog } from "@/components/employees/invite-employee-dialog";
import useSWR, { mutate } from "swr";

const routeConfig: Record<string, { section: string; page: string }> = {
  "/dashboard": { section: "Dashboard", page: "Overview" },
  "/dashboard/marketplace": { section: "Marketplace", page: "Search" },
  "/dashboard/bookings": { section: "Bookings", page: "Management" },
  "/dashboard/employees": { section: "Employees", page: "Team" },
  "/dashboard/time-clock": { section: "Time Clock", page: "Tracker" },
  "/dashboard/timesheets": { section: "Verification", page: "Queue" },
  "/dashboard/financials": { section: "Financials", page: "Overview" },
  "/dashboard/projects": { section: "Projects", page: "Active" },
  "/dashboard/cart": { section: "Cart", page: "Review" },
  "/dashboard/checkout": { section: "Checkout", page: "Confirm" },
  "/dashboard/saved-searches": { section: "System", page: "Saved Searches" },
  "/dashboard/notifications": { section: "System", page: "Notifications" },
  "/dashboard/messages": { section: "Messages", page: "Inbox" },
  "/dashboard/settings": { section: "System", page: "Settings" },
  "/dashboard/profile": { section: "My Profile", page: "Details" },
};

export function Header() {
  const pathname = usePathname() || "";
  let config = routeConfig[pathname] || { section: "Dashboard", page: "Overview" };

  if (pathname.match(/^\/dashboard\/projects\/[a-zA-Z0-9-]+$/)) {
    config = { section: "Projects", page: "View" };
  }

  if (pathname.match(/^\/dashboard\/employee\/[a-zA-Z0-9-]+$/)) {
    config = { section: "Employees", page: "Profile" };
  }

  if (pathname.match(/^\/dashboard\/marketplace\/worker\/[a-zA-Z0-9-]+$/)) {
    config = { section: "Marketplace", page: "Worker Profile" };
  }

  const isMarketplace = pathname.includes("/marketplace");
  const isMessages = pathname.includes("/messages");
  const workerMatch = pathname.match(/^\/dashboard\/marketplace\/worker\/([a-zA-Z0-9-]+)$/);
  const workerId = workerMatch ? workerMatch[1] : null;
  const { data: workerData } = useSWR(
      workerId ? `/api/marketplace/workers/${workerId}` : null,
      (url) => fetch(url).then(res => res.json())
  );
  const workerName = workerData?.worker?.display_name || "Profile";
  const isEmployees = pathname.includes("/employees");
  const { cartCount } = useCart();
  const { toggle } = useSidebar();

  // Unread message count for header badge
  const [unreadMessages, setUnreadMessages] = useState(0);
  useEffect(() => {
    async function pollUnread() {
      try {
        const res = await fetch("/api/messages");
        const data = await res.json();
        setUnreadMessages(data.total_unread || 0);
      } catch {}
    }
    pollUnread();
    const interval = setInterval(pollUnread, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="min-h-[4rem] py-2 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-40">
      {/* Left: hamburger + breadcrumbs */}
      <div className="flex items-center gap-3">
        {/* Mobile hamburger */}
        <button
          onClick={toggle}
          className="lg:hidden p-2 -ml-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
          aria-label="Open menu"
        >
          <Menu size={22} />
        </button>

        {/* Page Title */}
        <div className="flex flex-col py-1">
          {pathname.includes("/settings") ? (
            <>
              <h1 className="text-base md:text-lg font-bold text-gray-900 leading-none mb-1">Settings</h1>
              <p className="text-[10px] md:text-xs text-gray-500 leading-none hidden sm:block">Manage company profile, insurance requirements, and billing details.</p>
            </>
          ) : (
            <div className="flex items-center text-sm">
              <span className="text-gray-900 font-semibold">
                {config.section}
              </span>
              {pathname.match(/^\/dashboard\/projects\/[a-zA-Z0-9-]+$/) && (
                <>
                  <ChevronRight className="h-4 w-4 mx-1 text-gray-400" />
                  <span className="text-gray-600 font-medium">Details</span>
                </>
              )}
              {pathname.match(/^\/dashboard\/employee\/[a-zA-Z0-9-]+$/) && (
                <>
                  <ChevronRight className="h-4 w-4 mx-1 text-gray-400" />
                  <span className="text-gray-600 font-medium">Profile</span>
                </>
              )}
              {pathname.match(/^\/dashboard\/marketplace\/worker\/[a-zA-Z0-9-]+$/) && (
                <>
                  <ChevronRight className="h-4 w-4 mx-1 text-gray-400" />
                  <span className="text-gray-600 font-medium">{workerName}</span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        {/* Message icon — always visible */}
        {!isMessages && (
          <Link href="/dashboard/messages">
            <button className="relative p-2 text-gray-500 hover:text-blue-900 hover:bg-gray-100 rounded-lg transition-colors">
              <MessageSquare size={20} />
              {unreadMessages > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </button>
          </Link>
        )}
        {isMarketplace ? (
          <>
            <Link href="/dashboard/cart">
              <Button size="sm" className="bg-blue-900 hover:bg-blue-800 text-white flex items-center shadow-sm relative h-9 px-3 sm:px-4">
                <ShoppingCart size={16} className="sm:mr-2" />
                <span className="hidden sm:inline">Cart</span>
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-5 w-5 bg-orange-500 text-white text-[10px] flex items-center justify-center rounded-full font-bold border-2 border-white">
                    {cartCount}
                  </span>
                )}
              </Button>
            </Link>
          </>
        ) : isEmployees ? (
          <>
            <BulkInviteEmployeeDialog onInvitesSent={() => mutate("/api/employees")} />
            <InviteEmployeeDialog onInviteSent={() => mutate("/api/employees")} />
          </>
        ) : pathname.includes("/projects") ? (
          <>
            <Button
              variant="outline"
              size="sm"
              className="hidden md:flex items-center text-gray-700 h-9"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('triggerProjectsExport'));
                }
              }}
            >
              <Download size={16} className="mr-2" />
              Export
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="hidden md:flex items-center text-gray-700 h-9"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('triggerProjectsImport'));
                }
              }}
            >
              <Upload size={16} className="mr-2" />
              Import
            </Button>
            <CreateProjectDialog />
          </>
        ) : pathname.includes("/bookings") ? (
          <>
            <Button
              variant="outline"
              size="sm"
              className="hidden md:flex items-center text-gray-700 h-9"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('triggerBookingsExport'));
                }
              }}
            >
              <Download size={16} className="mr-2" />
              Export Report
            </Button>
            <Link href="/dashboard/marketplace">
              <Button size="sm" className="bg-blue-900 hover:bg-blue-800 text-white flex items-center shadow-sm h-9 px-3 sm:px-4">
                <Plus size={16} className="sm:mr-2" />
                <span className="hidden sm:inline">New Booking</span>
              </Button>
            </Link>
          </>
        ) : pathname.includes("/notifications") ? (
          <>
            <Button 
                variant="outline" 
                size="sm" 
                className="hidden md:flex items-center text-gray-700 h-9"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new Event('triggerMarkAllRead'));
                  }
                }}
            >
              Mark all as read
            </Button>
          </>
        ) : (
          null
        )}
      </div>
    </header>
  );
}
