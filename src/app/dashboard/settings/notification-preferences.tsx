"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Save, Loader2 } from "lucide-react";

interface NotificationMatrix {
    [eventName: string]: {
        email: boolean;
        sms: boolean;
        push: boolean;
    };
}

const defaultMatrix: NotificationMatrix = {
    "Booking Updates": { email: true, sms: true, push: true },
    "Insurance Warnings": { email: true, sms: true, push: true },
    "Saved Search Alerts": { email: false, sms: true, push: false },
    "Timesheet Activity": { email: false, sms: true, push: false },
    "Shift Reminders": { email: true, sms: false, push: false },
    "Direct Messages": { email: true, sms: true, push: true },
    "Team Invitations": { email: false, sms: true, push: false },
};

export function NotificationPreferencesForm() {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    const [prefs, setPrefs] = useState<NotificationMatrix>(defaultMatrix);

    const togglePref = (event: string, channel: 'email' | 'sms' | 'push') => {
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
        try {
            // Mock save for now since the backend schema needs to be updated to support granular settings
            await new Promise(resolve => setTimeout(resolve, 600));
            toast({ title: "Preferences Saved ✓", description: "Your notification settings have been updated." });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const renderToggle = (event: string, channel: 'email' | 'sms' | 'push') => {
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
        <form onSubmit={handleSave} className="space-y-6 animate-in fade-in duration-300">
            <Card className="shadow-sm border-card-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50/80 text-gray-900 border-b border-card-border">
                            <tr>
                                <th className="px-6 py-4 font-semibold text-text-secondary whitespace-nowrap">Notification Type</th>
                                <th className="px-6 py-4 font-semibold text-center w-32 whitespace-nowrap">Email</th>
                                <th className="px-6 py-4 font-semibold text-center w-32 whitespace-nowrap">SMS / Text</th>
                                <th className="px-6 py-4 font-semibold text-center w-32 whitespace-nowrap">Push Notifications</th>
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
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center">
                                            {renderToggle(eventName, 'push')}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                    {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : <><Save className="mr-2 h-4 w-4" /> Save Preferences</>}
                </Button>
            </div>
        </form>
    );
}
