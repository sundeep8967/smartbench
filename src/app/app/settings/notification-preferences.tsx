"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Save, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface NotificationMatrix {
    [eventName: string]: {
        email: boolean;
        sms: boolean;
    };
}

const defaultMatrix: NotificationMatrix = {
    "Booking Updates": { email: true, sms: true },
    "Insurance Warnings": { email: true, sms: true },
    "Saved Search Alerts": { email: false, sms: true },
    "Timesheet Activity": { email: false, sms: true },
    "Shift Reminders": { email: true, sms: false },
    "Direct Messages": { email: true, sms: true },
    "Team Invitations": { email: false, sms: true },
};

export function NotificationPreferencesForm({ initialData }: { initialData?: any }) {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    const initialPrefs = initialData?.notification_settings || defaultMatrix;
    const [prefs, setPrefs] = useState<NotificationMatrix>(initialPrefs);

    const isDirty = JSON.stringify(prefs) !== JSON.stringify(initialPrefs);

    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    const togglePref = (event: string, channel: 'email' | 'sms') => {
        setPrefs(prev => ({
            ...prev,
            [event]: {
                ...prev[event],
                [channel]: !prev[event][channel]
            }
        }));
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not authenticated");

            const { error } = await supabase.from('user_preferences').upsert({
                user_id: user.id,
                notification_settings: prefs,
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });

            if (error) throw error;
            toast({ title: "Preferences Saved ✓", description: "Your notification settings have been updated.", variant: "success" });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    const renderToggle = (event: string, channel: 'email' | 'sms') => {
        if (channel === 'sms') {
            return (
                <div title="Upcoming Feature: SMS is currently locked" className="relative inline-flex h-6 w-11 items-center rounded-full bg-gray-200 cursor-not-allowed opacity-60">
                    <span className="inline-block h-4 w-4 transform rounded-full bg-white shadow translate-x-1 flex items-center justify-center">
                    </span>
                </div>
            );
        }

        const enabled = prefs[event][channel];
        return (
            <button
                type="button"
                onClick={() => togglePref(event, channel)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${enabled ? "bg-primary" : "bg-gray-300"}`}
                role="switch"
                aria-checked={enabled}
            >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
        );
    };

    return (
        <form id="profile-notifications-form" onSubmit={handleSave} className="space-y-6 animate-in fade-in duration-300">
            <Card className="shadow-sm border-card-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50/80 text-gray-900 border-b border-card-border">
                            <tr>
                                <th className="px-6 py-4 font-semibold text-text-secondary whitespace-nowrap">Notification Type</th>
                                <th className="px-6 py-4 font-semibold text-center w-32 whitespace-nowrap">Email</th>
                                <th className="px-6 py-4 font-semibold text-center w-32 whitespace-nowrap">SMS / Text</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-card-border">
                            {Object.entries(prefs).map(([eventName, channels]) => (
                                <tr key={eventName} className="hover:bg-gray-50/40 transition-colors">
                                    <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">
                                        {eventName}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center">
                                            {renderToggle(eventName, 'email')}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center">
                                            {renderToggle(eventName, 'sms')}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </form>
    );
}
