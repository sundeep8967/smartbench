"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Bell,
    CheckCircle,
    AlertTriangle,
    Info,
    Settings,
    MoreHorizontal,
    BellOff
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface Notification {
    id: string;
    title: string;
    message: string;
    created_at: string;
    type: 'success' | 'warning' | 'info' | 'error';
    read: boolean;
    action_url?: string;
}

// Helper to format timestamps gracefully
function timeAgo(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + " years ago";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + " months ago";
    interval = seconds / 86400;
    if (interval > 1) {
        if (Math.floor(interval) === 1) return "1 day ago";
        return Math.floor(interval) + " days ago";
    }
    interval = seconds / 3600;
    if (interval > 1) {
        if (Math.floor(interval) === 1) return "1 hour ago";
        return Math.floor(interval) + " hours ago";
    }
    interval = seconds / 60;
    if (interval > 1) {
        if (Math.floor(interval) === 1) return "1 minute ago";
        return Math.floor(interval) + " minutes ago";
    }
    return "Just now";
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

            const { data, error } = await supabase
                .from("notifications")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });

            if (data && isMounted) {
                setNotifications(data as Notification[]);
            }
            if (isMounted) setLoading(false);
        }

        fetchNotifications();

        // Optional: Listen for real-time notification drops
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

        // Optimistically update the UI to feel instant
        setNotifications((prev) => prev.map(n => ({ ...n, read: true })));

        await supabase
            .from("notifications")
            .update({ read: true })
            .eq("user_id", user.id)
            .eq("read", false);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <div className="text-sm text-gray-500 mb-1">System → Notifications</div>
                    <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Notifications</h1>
                </div>
                <div className="flex space-x-2">
                    <Button variant="outline" size="sm" className="text-gray-600">
                        <Settings size={14} className="mr-2" /> Settings
                    </Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className="text-gray-600"
                        onClick={markAllAsRead}
                        disabled={loading || notifications.every(n => n.read)}
                    >
                        Mark all as read
                    </Button>
                </div>
            </div>

            {/* Notifications List */}
            <div className="space-y-3">
                {loading ? (
                    <div className="text-center py-10 text-gray-500 animate-pulse">
                        Loading notifications...
                    </div>
                ) : notifications.length === 0 ? (
                    <Card className="text-center py-16 bg-gray-50 border-dashed border-gray-200">
                        <BellOff className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                        <h3 className="text-lg font-medium text-gray-900">No notifications</h3>
                        <p className="text-gray-500">You're all caught up! Check back later.</p>
                    </Card>
                ) : (
                    notifications.map((notification) => (
                        <Card
                            key={notification.id}
                            className={`shadow-sm border border-gray-100 p-5 transition-all hover:bg-gray-50 ${!notification.read ? "bg-white border-l-4 border-l-blue-500" : "bg-gray-50/50 opacity-75"
                                }`}
                        >
                            <div className="flex items-start gap-4">
                                {/* Icon Based on Type */}
                                <div className={`p-2 rounded-full flex-shrink-0 ${notification.type === "warning" ? "bg-yellow-100 text-yellow-600" :
                                        notification.type === "success" ? "bg-green-100 text-green-600" :
                                        notification.type === "error" ? "bg-red-100 text-red-600" :
                                        "bg-blue-100 text-blue-600"
                                    }`}>
                                    {notification.type === "warning" ? <AlertTriangle size={20} /> :
                                        notification.type === "success" ? <CheckCircle size={20} /> :
                                            <Info size={20} />}
                                </div>

                                <div className="flex-1">
                                    <div className="flex justify-between items-start">
                                        <h3 className={`text-base font-semibold ${!notification.read ? "text-gray-900" : "text-gray-700"}`}>
                                            {notification.title}
                                        </h3>
                                        <span className="text-xs text-gray-400 whitespace-nowrap">
                                            {timeAgo(notification.created_at)}
                                        </span>
                                    </div>
                                    <p className="text-sm text-gray-600 mt-1">{notification.message}</p>
                                </div>

                                <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-gray-400">
                                    <MoreHorizontal size={16} />
                                </Button>
                            </div>
                        </Card>
                    ))
                )}
            </div>

            {notifications.length > 0 && (
                <div className="flex justify-center pt-4">
                    <Button variant="ghost" className="text-gray-500 text-sm">Load older notifications</Button>
                </div>
            )}
        </div>
    );
}
