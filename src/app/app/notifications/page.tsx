"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    CheckCircle2,
    AlertCircle,
    Info,
    MoreHorizontal,
    BellOff,
    ExternalLink,
    XCircle,
    ChevronRight,
    Calendar,
    ArrowRight
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog";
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
    const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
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
    
    notifications.forEach((n) => {
        const group = getGroup(n.created_at);
        if (groups[group]) {
            groups[group].push(n);
        }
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

    const handleOpenDetail = (notification: Notification) => {
        if (!notification.read) {
            markAsRead(notification.id);
        }
        setSelectedNotification(notification);
    };

    return (
        <div className="w-full space-y-dynamic animate-in fade-in duration-500">            {loading ? (
                <div className="flex flex-col gap-4">
                    {[1, 2, 3, 4].map(i => (
                        <Card noPadding key={i} className="p-6 h-28 animate-pulse bg-white border-gray-100 shadow-sm rounded-2xl" />
                    ))}
                </div>
            ) : notifications.length === 0 ? (
                <div className="w-full flex items-center justify-center py-12 px-4">
                    <Card className="w-full max-w-lg shadow-sm border-card-border">
                        <CardContent className="pt-dynamic py-12">
                            <div className="flex flex-col items-center justify-center text-center">
                                <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                                    <BellOff size={32} className="text-text-tertiary" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-2">You're All Caught Up</h2>
                                <p className="text-text-secondary mb-6 max-w-xs text-sm">
                                    When you receive notifications about bookings, messages, shift reminders, or timesheet approvals, they'll show up here.
                                </p>
                                <Link href="/app/dashboard">
                                    <Button variant="outline" className="gap-2">
                                        Go to Dashboard
                                        <ChevronRight size={15} />
                                    </Button>
                                </Link>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            ) : (
                <div className="space-y-10">
                    {Object.entries(groups).map(([groupName, groupNotifications]) => {
                        if (groupNotifications.length === 0) return null;
                        return (
                            <div key={groupName} className="space-y-4">
                                <h4 className="text-xs font-bold tracking-wider text-text-tertiary ml-2">{groupName}</h4>
                                <div className="space-y-3">
                                    {groupNotifications.map((notification) => (
                                        <div
                                            key={notification.id}
                                            onClick={() => handleOpenDetail(notification)}
                                            className="group bg-white rounded-2xl border border-gray-200/80 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.05)] hover:shadow-md hover:border-gray-300 transition-all duration-200 cursor-pointer p-4 sm:p-5 flex items-center justify-between gap-4"
                                        >
                                            <div className="flex items-start gap-4 min-w-0 flex-1">
                                                {/* Left Icon Badge */}
                                                <div className="w-10 h-10 rounded-2xl bg-[#f0f4fc] border border-[#e0e8f6] flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    {notification.type === 'success' ? (
                                                        <CheckCircle2 size={18} className="text-[#2b59c3]" />
                                                    ) : notification.type === 'warning' ? (
                                                        <AlertCircle size={18} className="text-[#2b59c3]" />
                                                    ) : notification.type === 'error' ? (
                                                        <XCircle size={18} className="text-[#2b59c3]" />
                                                    ) : (
                                                        <Info size={18} className="text-[#2b59c3]" />
                                                    )}
                                                </div>

                                                {/* Title, Time & Message */}
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-baseline gap-2.5 flex-wrap">
                                                        <h3 className="text-[15px] font-semibold text-gray-900 tracking-tight">
                                                            {notification.title}
                                                        </h3>
                                                        <span className="text-[13px] text-gray-400 font-normal">
                                                            {timeAgo(notification.created_at)}
                                                        </span>
                                                    </div>
                                                    <p className="text-[13px] text-gray-500 mt-1 line-clamp-1 leading-normal">
                                                        {notification.message}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* View Details Dark Button */}
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleOpenDetail(notification);
                                                    }}
                                                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-[13px] font-medium transition-all shadow-xs cursor-pointer"
                                                >
                                                    <span>View Details</span>
                                                    <ExternalLink size={14} className="opacity-90 stroke-[2.2]" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Notification Detail Dialog */}
            <Dialog open={!!selectedNotification} onOpenChange={(open) => { if (!open) setSelectedNotification(null); }}>
                <DialogContent className="max-w-lg p-6 bg-white rounded-2xl shadow-xl">
                    {selectedNotification && (
                        <div className="space-y-5">
                            <DialogHeader>
                                <div className="flex items-center gap-3 mb-1">
                                    <div className={`p-2.5 rounded-full border ${getIconBg(selectedNotification.type)}`}>
                                        {getIcon(selectedNotification.type)}
                                    </div>
                                    <div>
                                        <DialogTitle className="text-base font-bold text-gray-900">
                                            {selectedNotification.title}
                                        </DialogTitle>
                                        <DialogDescription className="text-xs text-text-tertiary flex items-center gap-1.5 mt-0.5">
                                            <Calendar size={12} />
                                            {new Date(selectedNotification.created_at).toLocaleString(undefined, {
                                                dateStyle: "medium",
                                                timeStyle: "short"
                                            })}
                                        </DialogDescription>
                                    </div>
                                </div>
                            </DialogHeader>

                            <div className="p-4 bg-gray-50/80 rounded-xl border border-gray-100 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                                {selectedNotification.message}
                            </div>

                            <DialogFooter className="flex items-center justify-between sm:justify-between gap-3 pt-2">
                                <Button
                                    variant="outline"
                                    onClick={() => setSelectedNotification(null)}
                                    className="text-xs font-semibold"
                                >
                                    Close
                                </Button>
                                {selectedNotification.action_url && (
                                    <Link href={selectedNotification.action_url} onClick={() => setSelectedNotification(null)}>
                                        <Button className="text-xs font-bold gap-1.5 bg-primary hover:bg-primary/90 text-white">
                                            Go to Page
                                            <ArrowRight size={14} />
                                        </Button>
                                    </Link>
                                )}
                            </DialogFooter>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
