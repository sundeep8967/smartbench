"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    LayoutDashboard,
    Store,
    Users,
    Calendar,
    Clock,
    ShieldCheck,
    DollarSign,
    Briefcase,
    Bell,
    LogOut,
    Shield,
    BookOpen,
    MoreVertical,
    Settings,
    X,
    ShieldAlert,
    BarChart3,
    MessageSquare,
} from "lucide-react";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useSidebar } from "@/lib/contexts/SidebarContext";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const mainNav = [
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Projects", href: "/dashboard/projects", icon: Briefcase },
    { name: "Marketplace", href: "/dashboard/marketplace", icon: Store },
    { name: "Employees", href: "/dashboard/employees", icon: Users },
    { name: "Bookings", href: "/dashboard/bookings", icon: Calendar },
    { name: "Time Clock", href: "/dashboard/time-clock", icon: Clock },
    { name: "Time Sheets", href: "/dashboard/timesheets", icon: ShieldCheck },
    { name: "Financials", href: "/dashboard/financials", icon: DollarSign },
    { name: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
    { name: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    { name: "Notifications", href: "/dashboard/notifications", icon: Bell },
    { name: "Super Admin", href: "/dashboard/admin", icon: ShieldAlert },
    { name: "God Mode", href: "/dashboard/godmode", icon: ShieldAlert },
];

const dropdownNav = [
    { name: "My Profile", href: "/dashboard/profile", icon: Users },
    { name: "Insurance", href: "/dashboard/insurance", icon: Shield },
    { name: "Policies", href: "/dashboard/settings/policies", icon: BookOpen },
    { name: "Settings", href: "/dashboard/settings", icon: Settings },
];

export function Sidebar() {
    const pathname = usePathname();
    const { user, loading, logout, isSuperAdmin } = useAuth();
    const { isOpen, close } = useSidebar();
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [unreadNotifications, setUnreadNotifications] = useState(0);
    const [pendingLendingBookings, setPendingLendingBookings] = useState(0);
    const [avatarUrl, setAvatarUrl] = useState("");
    const supabase = createClient();

    useEffect(() => {
        setAvatarUrl(user?.user_metadata?.avatar_url || "");
    }, [user?.user_metadata?.avatar_url]);

    useEffect(() => {
        const handlePhotoUpdated = (e: any) => {
            if (e.detail?.url) setAvatarUrl(e.detail.url);
        };
        window.addEventListener('profilePhotoUpdated', handlePhotoUpdated);
        return () => window.removeEventListener('profilePhotoUpdated', handlePhotoUpdated);
    }, []);

    useEffect(() => {
        async function fetchUnread() {
            try {
                const res = await fetch("/api/messages");
                const data = await res.json();
                setUnreadMessages(data.total_unread || 0);
            } catch {}
        }
        fetchUnread();
        const interval = setInterval(fetchUnread, 30000); // poll every 30s
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        let cancelled = false;
        async function fetchNotifCount() {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user || cancelled) return;
            const { count } = await supabase
                .from("notifications")
                .select("*", { count: "exact", head: true })
                .eq("user_id", user.id)
                .eq("read", false);
            if (!cancelled) setUnreadNotifications(count || 0);
        }
        fetchNotifCount();
        const interval = setInterval(fetchNotifCount, 30000);

        const handleNotificationsRead = () => setUnreadNotifications(0);
        window.addEventListener('notificationsRead', handleNotificationsRead);

        return () => { 
            cancelled = true; 
            clearInterval(interval); 
            window.removeEventListener('notificationsRead', handleNotificationsRead);
        };
    }, [supabase]);

    useEffect(() => {
        async function fetchPendingBookings() {
            try {
                const res = await fetch("/api/bookings");
                const data = await res.json();
                const bookings: any[] = Array.isArray(data) ? data : [];
                const count = bookings.filter(b => b.is_lender && b.status === 'Pending').length;
                setPendingLendingBookings(count);
            } catch {}
        }
        fetchPendingBookings();
        const interval = setInterval(fetchPendingBookings, 30000);
        return () => clearInterval(interval);
    }, []);

    return (
        <>
            {/* Mobile overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                    onClick={close}
                />
            )}

            <aside
                style={{ top: 'var(--banner-height, 0px)', height: 'calc(100vh - var(--banner-height, 0px))' }}
                className={`
                    w-64 bg-white border-r border-card-border fixed left-0 flex flex-col z-50
                    transition-transform duration-300 ease-in-out
                    ${isOpen ? "translate-x-0" : "-translate-x-full"}
                    lg:translate-x-0
                `}
            >
                {/* Logo */}
                <div className="h-16 flex items-center px-6 border-b border-card-border justify-between">
                    <div className="flex items-center space-x-2.5">
                        <img src="/Logo.png" alt="SmartBench" className="h-8 w-8" />
                        <span className="text-xl font-bold text-gray-900 tracking-tight">SmartBench</span>
                    </div>
                    {/* Close button on mobile */}
                    <button
                        onClick={close}
                        className="text-text-tertiary hover:text-text-tertiary transition-colors lg:hidden block"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Scrollable Nav */}
                <div className="flex-1 overflow-y-auto py-6 px-3 space-y-8 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                    <nav className="space-y-1">
                        {mainNav.map((item) => {
                            if (item.name === "Super Admin" && !isSuperAdmin) {
                                return null;
                            }
                            if (item.name === "God Mode" && !user?.email?.startsWith("sundeep8967")) {
                                return null;
                            }
                            const isActive = item.href === "/dashboard"
                                ? pathname === "/dashboard"
                                : pathname.startsWith(item.href) ||
                                  (item.name === "Employees" && pathname.startsWith("/dashboard/employee"));
                            return (
                                <Link
                                    key={item.name}
                                    href={item.href}
                                    prefetch={true}
                                    className={`group flex items-center w-full px-3 py-2.5 text-sm font-medium rounded-md transition-all duration-200 ${isActive
                                        ? "bg-primary text-primary-foreground shadow-sm"
                                        : "text-text-tertiary hover:bg-gray-50 hover:text-gray-900"
                                        }`}
                                >
                                    <item.icon
                                        size={20}
                                        className={`mr-3 transition-colors ${isActive ? "text-white" : "text-text-tertiary group-hover:text-text-secondary"
                                            }`}
                                    />
                                    {item.name}
                                    {item.name === "Messages" && unreadMessages > 0 && (
                                        <span className="ml-auto h-5 min-w-[20px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                                            {unreadMessages > 99 ? "99+" : unreadMessages}
                                        </span>
                                    )}
                                    {item.name === "Notifications" && unreadNotifications > 0 && (
                                        <span className="ml-auto h-5 min-w-[20px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                                            {unreadNotifications > 99 ? "99+" : unreadNotifications}
                                        </span>
                                    )}
                                    {item.name === "Bookings" && pendingLendingBookings > 0 && (
                                        <span className="ml-auto h-5 min-w-[20px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                                            {pendingLendingBookings > 99 ? "99+" : pendingLendingBookings}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                {/* User Profile */}
                <div className="p-4 border-t border-gray-100">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <div className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer group">
                                <div className="flex items-center min-w-0">
                                    <img
                                        src={avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.user_metadata?.full_name || user?.email || 'User')}&background=111827&color=fff`}
                                        alt={user?.user_metadata?.full_name || "User"}
                                        className="h-9 w-9 rounded-full ring-2 ring-white shadow-sm flex-shrink-0"
                                    />
                                    <div className="ml-3 overflow-hidden">
                                        <p className="text-sm font-semibold text-gray-900 truncate">{user?.user_metadata?.full_name || 'User'}</p>
                                        <p className="text-xs text-text-secondary truncate">{user?.email}</p>
                                    </div>
                                </div>
                                <MoreVertical size={16} className="text-text-tertiary group-hover:text-text-tertiary" />
                            </div>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuLabel>My Account</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {dropdownNav.map((item) => (
                                <Link key={item.name} href={item.href} prefetch={true}>
                                    <DropdownMenuItem className="cursor-pointer">
                                        <item.icon className="mr-2 h-4 w-4" />
                                        <span>{item.name}</span>
                                    </DropdownMenuItem>
                                </Link>
                            ))}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={logout} className="text-red-600 cursor-pointer focus:text-red-600 focus:bg-red-50">
                                <LogOut className="mr-2 h-4 w-4" />
                                <span>Sign Out</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </aside>
        </>
    );
}
