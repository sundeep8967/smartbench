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
    MoreVertical,
    Settings,
    X,
    ShieldAlert,
    BarChart3,
    MessageSquare,
    UserCircle2,
    Sun,
    Moon,
    HardHat,
} from "lucide-react";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useSidebar } from "@/lib/contexts/SidebarContext";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const mainNav = [
    { name: "Dashboard", href: "/app", icon: LayoutDashboard },
    { name: "Projects", href: "/app/projects", icon: Briefcase },
    { name: "Marketplace", href: "/app/marketplace", icon: Store },
    { name: "Employees", href: "/app/employees", icon: Users },
    { name: "Bookings", href: "/app/bookings", icon: Calendar },
    { name: "Time Clock", href: "/app/time-clock", icon: Clock },
    { name: "Supervisor", href: "/app/supervisor", icon: HardHat },
    { name: "Time Sheets", href: "/app/timesheets", icon: ShieldCheck },
    { name: "Financials", href: "/app/financials", icon: DollarSign },
    { name: "Analytics", href: "/app/analytics", icon: BarChart3 },
    { name: "Messages", href: "/app/messages", icon: MessageSquare },
    { name: "Notifications", href: "/app/notifications", icon: Bell },
    { name: "Super Admin", href: "/app/admin", icon: ShieldAlert },
    { name: "God Mode", href: "/app/godmode", icon: ShieldAlert },
];

const workerNav = [
    { name: "My Profile", href: "/app/profile", icon: UserCircle2 },
    { name: "My Bookings", href: "/app/bookings", icon: Calendar },
    { name: "Time Clock", href: "/app/time-clock", icon: Clock },
    { name: "Messages", href: "/app/messages", icon: MessageSquare },
    { name: "Notifications", href: "/app/notifications", icon: Bell },
];

const supervisorNav = [
    { name: "Dashboard", href: "/app", icon: LayoutDashboard },
    { name: "Marketplace", href: "/app/marketplace", icon: Store },
    { name: "Bookings", href: "/app/bookings", icon: Calendar },
    { name: "Time Clock", href: "/app/time-clock", icon: Clock },
    { name: "Supervisor", href: "/app/supervisor", icon: HardHat },
    { name: "Time Sheets", href: "/app/timesheets", icon: ShieldCheck },
    { name: "Messages", href: "/app/messages", icon: MessageSquare },
    { name: "Notifications", href: "/app/notifications", icon: Bell },
];

export function Sidebar() {
    const pathname = usePathname();
    const { user, loading, logout, isSuperAdmin, isAdmin, isManager, isSupervisor, isWorker } = useAuth();
    const { isOpen, close } = useSidebar();
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [unreadNotifications, setUnreadNotifications] = useState(0);
    const [pendingBookingsCount, setPendingBookingsCount] = useState(0);
    const [pendingTimesheetsCount, setPendingTimesheetsCount] = useState(0);
    const [avatarUrl, setAvatarUrl] = useState("");
    const [displayName, setDisplayName] = useState("");
    const [canSeeCompanySettings, setCanSeeCompanySettings] = useState(false);
    const [isDark, setIsDark] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const supabase = createClient();

    // Dark mode — persist in localStorage, default is always light
    useEffect(() => {
        const saved = localStorage.getItem("sb-theme");
        const dark = saved === "dark"; // only dark if user explicitly chose it
        setIsDark(dark);
        document.documentElement.classList.toggle("dark", dark);
    }, []);

    const toggleDark = () => {
        const next = !isDark;
        setIsDark(next);
        localStorage.setItem("sb-theme", next ? "dark" : "light");
        document.documentElement.classList.toggle("dark", next);
    };

    useEffect(() => {
        if (!user) {
            setAvatarUrl("");
            setDisplayName("");
            return;
        }

        const authName = user.user_metadata?.full_name || user.user_metadata?.name || "";
        if (authName && !displayName) {
            setDisplayName(authName);
        }

        // Fetch latest name & avatar using the exact same fallback chain as ProfilePage
        Promise.all([
            supabase
                .from("users")
                .select("full_name, avatar_url")
                .eq("id", user.id)
                .maybeSingle(),
            supabase
                .from("worker_profiles")
                .select("photo_url")
                .eq("user_id", user.id)
                .maybeSingle(),
        ]).then(([userRes, profileRes]) => {
            const dbName = (userRes.data as any)?.full_name;
            if (dbName) {
                setDisplayName(dbName);
            }
            const currentAvatar =
                profileRes.data?.photo_url ||
                (userRes.data as any)?.avatar_url ||
                user.user_metadata?.avatar_url ||
                user.user_metadata?.picture ||
                "";
            setAvatarUrl(currentAvatar);
        });
    }, [user?.id, user?.user_metadata?.full_name, user?.user_metadata?.name, user?.user_metadata?.avatar_url, user?.user_metadata?.picture]);

    // Company Owner, manager role, or SuperAdmin can see Company Settings
    useEffect(() => {
        if (!user) {
            setCanSeeCompanySettings(false);
            return;
        }

        if (isSuperAdmin) {
            setCanSeeCompanySettings(true);
            return;
        }

        supabase
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active")
            .then(({ data, error }) => {
                if (error || !data || data.length === 0) {
                    setCanSeeCompanySettings(isSuperAdmin);
                    return;
                }
                const allRoles = data.flatMap((m: any) => m.roles || []);
                const rolesLower = allRoles.map((r: string) => r.toLowerCase());
                const qualifies = rolesLower.some((r: string) =>
                    ["superadmin", "admin", "manager"].includes(r)
                );
                setCanSeeCompanySettings(qualifies || isSuperAdmin);
            });

    }, [user?.id, isSuperAdmin]);

    useEffect(() => {
        const handlePhotoUpdated = (e: any) => {
            if (e.detail && 'url' in e.detail) {
                setAvatarUrl(e.detail.url || "");
            }
        };
        const handleNameUpdated = (e: any) => {
            if (e.detail && typeof e.detail.name === 'string') {
                setDisplayName(e.detail.name);
            }
        };
        window.addEventListener('profilePhotoUpdated', handlePhotoUpdated);
        window.addEventListener('profileNameUpdated', handleNameUpdated);
        return () => {
            window.removeEventListener('profilePhotoUpdated', handlePhotoUpdated);
            window.removeEventListener('profileNameUpdated', handleNameUpdated);
        };
    }, []);

    useEffect(() => {
        let isCancelled = false;

        async function fetchUnread() {
            try {
                const res = await fetch("/api/messages");
                if (!res.ok) return;
                const data = await res.json();
                if (!isCancelled) setUnreadMessages(data.total_unread || 0);
            } catch {}
        }
        fetchUnread();

        // Listen for direct window events from chat tabs
        window.addEventListener('messagesUpdated', fetchUnread);

        // Supabase Realtime channel for instant message updates (0 Vercel polling)
        const channel = supabase
            .channel('sidebar-messages-changes')
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'messages' },
                () => {
                    if (!isCancelled) fetchUnread();
                }
            )
            .subscribe();

        return () => {
            isCancelled = true;
            window.removeEventListener('messagesUpdated', fetchUnread);
            supabase.removeChannel(channel);
        };
    }, [supabase]);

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

        const handleNotificationsRead = () => setUnreadNotifications(0);
        window.addEventListener('notificationsRead', handleNotificationsRead);

        // Supabase Realtime channel for notifications (0 Vercel polling)
        const channel = supabase
            .channel('sidebar-notifications-changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'notifications' },
                () => {
                    if (!cancelled) fetchNotifCount();
                }
            )
            .subscribe();

        return () => { 
            cancelled = true; 
            window.removeEventListener('notificationsRead', handleNotificationsRead);
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    useEffect(() => {
        let isCancelled = false;

        async function fetchPendingBookings() {
            try {
                const res = await fetch("/api/bookings");
                if (!res.ok) return;
                const data = await res.json();
                const bookings: any[] = Array.isArray(data) ? data : [];

                const count = bookings.filter((b: any) => {
                    const statusLower = (b.status || '').toLowerCase();

                    // 1. Lender Company Admin / Manager:
                    // Alert for incoming requests awaiting company approval/review
                    const isLenderPending = Boolean(b.is_lender && statusLower === 'pending');

                    // 2. Dispatched Worker / Employee:
                    // Alert for assignments requested for this worker awaiting acceptance (pending or confirmed)
                    const isWorkerPendingAcceptance = Boolean(
                        b.is_worker &&
                        !b.worker_signed &&
                        (statusLower === 'pending' || statusLower === 'confirmed')
                    );

                    return isLenderPending || isWorkerPendingAcceptance;
                }).length;

                if (!isCancelled) {
                    setPendingBookingsCount(count);
                }
            } catch {}
        }

        fetchPendingBookings();
        window.addEventListener('bookingsUpdated', fetchPendingBookings);

        // Supabase Realtime channel for bookings updates (0 Vercel polling)
        const channel = supabase
            .channel('sidebar-bookings-changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'bookings' },
                () => {
                    if (!isCancelled) fetchPendingBookings();
                }
            )
            .subscribe();

        return () => {
            isCancelled = true;
            window.removeEventListener('bookingsUpdated', fetchPendingBookings);
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    // Timesheet badge count for supervisors / managers / admins (Needs My Approval)
    useEffect(() => {
        let isCancelled = false;

        async function fetchPendingTimesheets() {
            // Worker-only role does not approve company timesheets
            if (isWorker && !isAdmin && !isManager && !isSupervisor && !isSuperAdmin) {
                if (!isCancelled) setPendingTimesheetsCount(0);
                return;
            }

            try {
                // Fetch timesheets awaiting approval for borrowed workers
                const res = await fetch("/api/timesheets?perspective=borrowed&status=Pending");
                if (!res.ok) return;
                const data = await res.json();
                const count = typeof data?.counts?.Pending === "number" ? data.counts.Pending : 0;
                if (!isCancelled) {
                    setPendingTimesheetsCount(count);
                }
            } catch {
                // Ignore network error
            }
        }

        fetchPendingTimesheets();
        window.addEventListener('timesheetsUpdated', fetchPendingTimesheets);

        // Supabase Realtime channel for time_entries changes (0 Vercel polling)
        const channel = supabase
            .channel('sidebar-timesheets-changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'time_entries' },
                () => {
                    if (!isCancelled) fetchPendingTimesheets();
                }
            )
            .subscribe();

        return () => {
            isCancelled = true;
            window.removeEventListener('timesheetsUpdated', fetchPendingTimesheets);
            supabase.removeChannel(channel);
        };
    }, [isWorker, isAdmin, isManager, isSupervisor, isSuperAdmin, supabase]);

    const effectiveName = displayName || user?.user_metadata?.full_name || user?.user_metadata?.name || 'User';
    const userInitials = (displayName || user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || 'U')
        .trim().split(/\s+/).map((w: string) => w[0]?.toUpperCase() || '').slice(0, 2).join('');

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
                    {loading ? (
                        <div className="space-y-2 px-2 animate-pulse">
                            {[1, 2, 3, 4].map((i) => (
                                <div key={i} className="h-9 bg-gray-100 rounded-md w-full" />
                            ))}
                        </div>
                    ) : (
                        <nav className="space-y-1">
                            {((isSuperAdmin || isAdmin || isManager) ? mainNav : (isSupervisor ? supervisorNav : workerNav)).map((item) => {
                            if (item.name === "Super Admin" && !isSuperAdmin) {
                                return null;
                            }
                            if (item.name === "God Mode" && !isSuperAdmin) {
                                return null;
                            }
                            const isActive = item.href === "/app"
                                ? pathname === "/app"
                                : pathname.startsWith(item.href) ||
                                  (item.name === "Employees" && pathname.startsWith("/app/employee"));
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
                                    {(item.name === "Bookings" || item.name === "My Bookings" || item.href === "/app/bookings") && pendingBookingsCount > 0 && (
                                        <span className="ml-auto h-5 min-w-[20px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                                            {pendingBookingsCount > 99 ? "99+" : pendingBookingsCount}
                                        </span>
                                    )}
                                    {(item.name === "Time Sheets" || item.href === "/app/timesheets") && pendingTimesheetsCount > 0 && (
                                        <span className="ml-auto h-5 min-w-[20px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                                            {pendingTimesheetsCount > 99 ? "99+" : pendingTimesheetsCount}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </nav>
                    )}
                </div>

                {/* User Profile */}
                <div className="p-4 border-t border-gray-100">
                    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                        <DropdownMenuTrigger asChild>
                            <div className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer group">
                                <div className="flex items-center min-w-0">
                                    <div className="relative h-9 w-9 rounded-full ring-2 ring-gray-200 shadow-sm flex-shrink-0 overflow-hidden bg-primary flex items-center justify-center">
                                        <span className="text-xs font-bold text-white">
                                            {userInitials}
                                        </span>
                                        {avatarUrl && (
                                            <img
                                                src={avatarUrl}
                                                alt={effectiveName}
                                                className="absolute inset-0 h-full w-full object-cover"
                                                onError={(e) => {
                                                    // Fire once — hide the broken img, the circle bg shows through
                                                    (e.target as HTMLImageElement).onerror = null;
                                                    (e.target as HTMLImageElement).style.display = 'none';
                                                }}
                                            />
                                        )}
                                    </div>
                                    <div className="ml-3 overflow-hidden">
                                        <p className="text-sm font-semibold text-gray-900 truncate">{effectiveName}</p>
                                        <p className="text-xs text-text-secondary truncate">{user?.email}</p>
                                    </div>
                                </div>
                                <MoreVertical size={16} className="text-text-tertiary group-hover:text-text-tertiary" />
                            </div>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent
                            side="top"
                            align="start"
                            sideOffset={8}
                            className="w-56 p-0 overflow-hidden rounded-xl border border-gray-200 shadow-xl bg-white"
                        >
                            {/* Header */}
                            <div className="px-4 py-3 border-b border-gray-100">
                                <p className="text-sm font-bold text-gray-900">My Account</p>
                            </div>

                            {/* Nav items */}
                            <div className="py-1">
                                <DropdownMenuItem asChild>
                                    <Link
                                        href="/app/profile"
                                        prefetch={true}
                                        onClick={() => {
                                            setMenuOpen(false);
                                            close();
                                        }}
                                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors cursor-pointer w-full"
                                    >
                                        <UserCircle2 size={18} className="text-gray-500 shrink-0" />
                                        <span className="text-sm font-medium text-gray-800">My Profile</span>
                                    </Link>
                                </DropdownMenuItem>
                                {canSeeCompanySettings && (
                                    <DropdownMenuItem asChild>
                                        <Link
                                            href="/app/settings"
                                            prefetch={true}
                                            onClick={() => {
                                                setMenuOpen(false);
                                                close();
                                            }}
                                            className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors cursor-pointer w-full"
                                        >
                                            <Settings size={18} className="text-gray-500 shrink-0" />
                                            <span className="text-sm font-medium text-gray-800">Company Settings</span>
                                        </Link>
                                    </DropdownMenuItem>
                                )}
                            </div>

                            {/* Light/Dark toggle + Sign Out */}
                            <div className="border-t border-gray-100 py-1">
                                {/* Dark mode toggle row */}
                                <div className="flex items-center justify-between px-4 py-2.5">
                                    <div className="flex items-center gap-3">
                                        {isDark ? <Moon size={18} className="text-gray-500 shrink-0" /> : <Sun size={18} className="text-gray-500 shrink-0" />}
                                        <span className="text-sm font-medium text-gray-800">Light / Dark</span>
                                    </div>
                                    {/* Toggle switch */}
                                    <button
                                        onClick={toggleDark}
                                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                                            isDark ? "bg-primary" : "bg-gray-300"
                                        }`}
                                        aria-label="Toggle dark mode"
                                    >
                                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                            isDark ? "translate-x-6" : "translate-x-1"
                                        }`} />
                                    </button>
                                </div>

                                {/* Sign out */}
                                <DropdownMenuItem asChild>
                                    <button
                                        onClick={() => {
                                            setMenuOpen(false);
                                            logout();
                                        }}
                                        className="flex items-center gap-3 w-full px-4 py-2.5 hover:bg-red-50 transition-colors cursor-pointer group"
                                    >
                                        <LogOut size={18} className="text-red-500 shrink-0" />
                                        <span className="text-sm font-semibold text-red-500">Sign Out</span>
                                    </button>
                                </DropdownMenuItem>
                            </div>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </aside>
        </>
    );
}
