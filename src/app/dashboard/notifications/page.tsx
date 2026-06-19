"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    CheckCircle2,
    AlertCircle,
    Info,
    MoreHorizontal,
    BellOff,
    ExternalLink,
    XCircle
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

interface Notification {
    id: string;
    title: string;
    message: string;
    created_at: string;
    type: 'success' | 'warning' | 'info' | 'error';
    read: boolean;
    action_url?: string;
}

function timeAgo(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + "y";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + "mo";
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + "d";
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + "h";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + "m";
    return "now";
}

function getGroup(dateString: string) {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    
    const diffTime = Math.abs(today.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    if (diffDays <= 7) return "Previous 7 Days";

    return "Older";
}

export default function NotificationsPage() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const supabase = createClient();

    useEffect(() => {
        let isMounted = true;

        async function fetchNotifications() {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                if (isMounted) setLoading(false);
                return;
            }

            const { data } = await supabase
                .from("notifications")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });

            if (data && isMounted) {
                setNotifications(data as Notification[]);
                
                // Automatically mark all as read when the page is opened
                const hasUnread = data.some(n => !n.read);
                if (hasUnread) {
                    // Mark as read in the database immediately
                    supabase
                        .from("notifications")
                        .update({ read: true })
                        .eq("user_id", user.id)
                        .eq("read", false)
                        .then();

                    // Delay the UI update slightly so the user can see which ones were new
                    setTimeout(() => {
                        if (isMounted) {
                            setNotifications(prev => prev.map(n => ({ ...n, read: true })));
                            if (typeof window !== 'undefined') window.dispatchEvent(new Event('notificationsRead'));
                        }
                    }, 2000);
                }
            }
            if (isMounted) setLoading(false);
        }

        fetchNotifications();

        const channel = supabase
            .channel('notifications_db_changes')
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'notifications' },
                (payload) => {
                    if (isMounted) {
                        setNotifications((prev) => [payload.new as Notification, ...prev]);
                    }
                }
            )
            .subscribe();

        return () => {
            isMounted = false;
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    const markAllAsRead = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        setNotifications((prev) => prev.map(n => ({ ...n, read: true })));
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('notificationsRead'));

        await supabase
            .from("notifications")
            .update({ read: true })
            .eq("user_id", user.id)
            .eq("read", false);
    };

    const markAsRead = async (id: string) => {
        setNotifications((prev) => prev.map(n => n.id === id ? { ...n, read: true } : n));
        await supabase.from("notifications").update({ read: true }).eq("id", id);
    };
    
    useEffect(() => {
        const handleMarkAllRead = () => markAllAsRead();
        window.addEventListener('triggerMarkAllRead', handleMarkAllRead);
        return () => window.removeEventListener('triggerMarkAllRead', handleMarkAllRead);
    }, [notifications]);

    // Group notifications
    const groups: { [key: string]: Notification[] } = {
        "Today": [],
        "Yesterday": [],
        "Previous 7 Days": [],
        "Older": []
    };
    
    notifications.forEach(n => {
        groups[getGroup(n.created_at)].push(n);
    });

    const getIcon = (type: string) => {
        switch(type) {
            case 'success': return <CheckCircle2 size={20} className="text-emerald-600" />;
            case 'warning': return <AlertCircle size={20} className="text-amber-600" />;
            case 'error': return <XCircle size={20} className="text-rose-600" />;
            default: return <Info size={20} className="text-primary" />;
        }
    };

    const getIconBg = (type: string) => {
        switch(type) {
            case 'success': return "bg-emerald-50 border-emerald-100 shadow-emerald-100/50";
            case 'warning': return "bg-amber-50 border-amber-100 shadow-amber-100/50";
            case 'error': return "bg-rose-50 border-rose-100 shadow-rose-100/50";
            default: return "bg-primary/5 border-primary/20 shadow-blue-100/50";
        }
    };

    return (
        <div className="w-full space-y-dynamic animate-in fade-in duration-500">
            {/* Header Block */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-card-border pb-6 mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Notifications</h1>
                    <p className="text-text-secondary mt-1.5 text-sm">Stay updated on your marketplace activity and alerts.</p>
                </div>
                {notifications.some(n => !n.read) && (
                    <Button onClick={markAllAsRead} variant="outline" className="shrink-0 flex items-center text-text-secondary h-9 px-3 font-medium">
                        <CheckCircle2 size={16} className="mr-2" />
                        Mark All As Read
                    </Button>
                )}
            </div>

            {loading ? (
                <div className="flex flex-col gap-4">
                    {[1, 2, 3, 4].map(i => (
                        <Card key={i} className="p-6 h-28 animate-pulse bg-white border-gray-100 shadow-sm rounded-2xl" />
                    ))}
                </div>
            ) : notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-32 px-4 text-center">
                    <div className="h-24 w-24 bg-gray-50 rounded-full flex items-center justify-center mb-6 shadow-inner border border-gray-100">
                        <BellOff className="h-10 w-10 text-gray-300" />
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">You're all caught up!</h3>
                    <p className="text-text-secondary max-w-sm">When you get notifications about bookings, messages, or timesheets, they'll show up here.</p>
                </div>
            ) : (
                <div className="space-y-10">
                    {Object.entries(groups).map(([groupName, groupNotifications]) => {
                        if (groupNotifications.length === 0) return null;
                        return (
                            <div key={groupName} className="space-y-4">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-text-tertiary ml-2">{groupName}</h4>
                                <div className="space-y-3">
                                    {groupNotifications.map((notification) => (
                                        <Card
                                            key={notification.id}
                                            onClick={() => { if (!notification.read) markAsRead(notification.id) }}
                                            className={`group relative overflow-hidden transition-all duration-300 rounded-2xl cursor-pointer border
                                                ${!notification.read 
                                                    ? "bg-white shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border-primary/20 hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.1)]" 
                                                    : "bg-gray-50/50 border-gray-100 shadow-sm hover:shadow-md hover:bg-white hover:border-card-border"}`}
                                        >
                                            {/* Unread Indicator Line */}
                                            {!notification.read && (
                                                <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-primary shadow-[0_0_8px_var(--primary-foreground)]" />
                                            )}

                                            <div className="p-5 sm:p-6 flex gap-4 sm:gap-6 items-start">
                                                {/* Icon */}
                                                <div className={`mt-0.5 p-3 rounded-2xl border flex-shrink-0 shadow-sm transition-transform group-hover:scale-105 ${getIconBg(notification.type)}`}>
                                                    {getIcon(notification.type)}
                                                </div>

                                                {/* Content */}
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex justify-between items-start gap-4 mb-1.5">
                                                        <h3 className={`text-base truncate tracking-tight ${!notification.read ? "font-semibold text-gray-900" : "font-medium text-text-secondary"}`}>
                                                            {notification.title}
                                                        </h3>
                                                        <span className="text-[11px] sm:text-xs font-medium text-text-tertiary whitespace-nowrap pt-1">
                                                            {timeAgo(notification.created_at)}
                                                        </span>
                                                    </div>
                                                    <p className={`text-[13px] sm:text-sm leading-relaxed pr-6 ${!notification.read ? "text-text-tertiary" : "text-text-secondary"}`}>
                                                        {notification.message}
                                                    </p>

                                                    {notification.action_url && (
                                                        <div className="mt-4">
                                                            <Link href={notification.action_url} className="inline-flex items-center text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 px-4 py-2 rounded-lg transition-colors">
                                                                View Details
                                                                <ExternalLink size={14} className="ml-2" />
                                                            </Link>
                                                        </div>
                                                    )}
                                                </div>
                                                
                                                {/* Unread Dot Indicator */}
                                                {!notification.read && (
                                                    <div className="flex-shrink-0 mt-3 h-2.5 w-2.5 rounded-full bg-primary shadow-[0_0_12px_var(--primary-foreground)]" />
                                                )}
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
