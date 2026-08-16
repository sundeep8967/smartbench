"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Calendar, Clock, FileText, Shield, MessageSquare, Search, Users, ChevronDown, ChevronRight } from "lucide-react";

interface ChannelPref {
    email: boolean;
    sms: boolean;
}

interface NotificationSubItem {
    id: string;
    title: string;
    description: string;
    trigger: string;
    defaultPref: ChannelPref;
}

interface NotificationCategory {
    id: string;
    name: string;
    description: string;
    icon: any;
    items: NotificationSubItem[];
}

const NOTIFICATION_SECTIONS: NotificationCategory[] = [
    {
        id: "bookings",
        name: "Bookings & Hiring",
        description: "Hiring requests, approvals, cancellations, and shift extension notices.",
        icon: Calendar,
        items: [
            {
                id: "booking_requested",
                title: "New Booking Requests",
                description: "Alerts when a borrowing company requests to hire your listed employee.",
                trigger: "Immediate when borrower completes checkout.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "booking_confirmed",
                title: "Booking Confirmations & Approvals",
                description: "Confirmation when a hire request is approved and scheduled.",
                trigger: "Immediate when lender confirms the booking.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "booking_declined",
                title: "Declined or Canceled Bookings",
                description: "Notice if a booking request is declined or canceled.",
                trigger: "Immediate upon decline or schedule cancellation.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "booking_extended",
                title: "Booking Extensions & Date Changes",
                description: "Requests for additional shift days or schedule modifications.",
                trigger: "Immediate when extension is requested or approved.",
                defaultPref: { email: true, sms: true },
            },
        ],
    },
    {
        id: "shift_reminders",
        name: "Shift Reminders & Check-Ins",
        description: "Pre-shift briefings, navigation directions, and departure confirmation.",
        icon: Clock,
        items: [
            {
                id: "shift_reminder_16h",
                title: "Day-Before Shift Briefing (T-16h)",
                description: "Shift start time, job site address, report instructions, and required PPE.",
                trigger: "16 hours prior to scheduled shift start (day before).",
                defaultPref: { email: true, sms: false },
            },
            {
                id: "shift_reminder_1h",
                title: "Morning-Of Reminder & Directions (T-1h)",
                description: "Urgent reminder with live navigation directions to the project site.",
                trigger: "1 hour prior to scheduled shift start.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "shift_checkin_confirmation",
                title: "Pre-Shift Departure Confirmation",
                description: "Interactive check-in confirming worker is en route to reassure borrower.",
                trigger: "1 to 2 hours before shift start.",
                defaultPref: { email: true, sms: true },
            },
        ],
    },
    {
        id: "timesheets",
        name: "Timesheets & Shift Hours",
        description: "Clock-out summaries, supervisor review prompts, approvals, and disputes.",
        icon: FileText,
        items: [
            {
                id: "timesheet_submitted",
                title: "Shift Hours Submitted",
                description: "Worker clock-out summary ready for site supervisor review.",
                trigger: "Immediate upon worker clock-out.",
                defaultPref: { email: false, sms: false },
            },
            {
                id: "timesheet_supervisor_prompt",
                title: "Supervisor Verification Reminders",
                description: "Prompts to review and verify reported shift hours before auto-approval.",
                trigger: "1 hour and 3 hours post-shift.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "timesheet_approved_paid",
                title: "Timesheet Approved & Payout Processed",
                description: "Confirmation that shift hours are verified and payout is released.",
                trigger: "Immediate upon approval or 4-hour auto-approval.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "timesheet_disputed",
                title: "Timesheet Flagged or Disputed",
                description: "Discrepancy notice when hours are adjusted with a review thread.",
                trigger: "Immediate when supervisor flags reported time.",
                defaultPref: { email: true, sms: true },
            },
        ],
    },
    {
        id: "insurance",
        name: "Insurance & Compliance",
        description: "Advance renewal warnings and critical expiration hard-stop alerts.",
        icon: Shield,
        items: [
            {
                id: "insurance_14d_warning",
                title: "14-Day Advance Expiration Notice",
                description: "Advance reminder to request renewal certificate from your broker.",
                trigger: "14 days before General Liability or Workers' Comp expiry.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "insurance_7d_urgent",
                title: "7-Day Urgent Renewal Notice",
                description: "Urgent alert if renewed COI has not yet been uploaded.",
                trigger: "7 days before policy expiration.",
                defaultPref: { email: true, sms: true },
            },
            {
                id: "insurance_expired_hard_stop",
                title: "Policy Expiration & Listing Hard Stop",
                description: "Critical alert when policy expires; pauses active marketplace listings.",
                trigger: "Immediate upon expiration date.",
                defaultPref: { email: true, sms: true },
            },
        ],
    },
    {
        id: "messages",
        name: "Direct Messages",
        description: "New direct chat messages and project inquiries from lenders or borrowers.",
        icon: MessageSquare,
        items: [
            {
                id: "direct_message_received",
                title: "New Direct Message",
                description: "Chat inquiries and coordination messages from borrowers or lenders.",
                trigger: "Immediate when an unread message is received.",
                defaultPref: { email: true, sms: true },
            },
        ],
    },
    {
        id: "talent",
        name: "Saved Search Alerts",
        description: "Talent discovery alerts when new workers match your saved filters.",
        icon: Search,
        items: [
            {
                id: "saved_search_talent_match",
                title: "Saved Search Matching Talent",
                description: "Alerts when newly available workers match your saved trade & location filters.",
                trigger: "Daily when new qualified talent is listed.",
                defaultPref: { email: false, sms: false },
            },
        ],
    },
    {
        id: "team",
        name: "Team & Onboarding",
        description: "Alerts when an invited employee completes their profile and joins your roster.",
        icon: Users,
        items: [
            {
                id: "employee_onboarding_completed",
                title: "Employee Onboarding Completed",
                description: "Alerts when an invited team member completes profile setup and joins roster.",
                trigger: "Immediate upon invited employee finishing signup.",
                defaultPref: { email: true, sms: false },
            },
        ],
    },
];

export function NotificationPreferencesForm({ initialData }: { initialData?: any }) {
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    
    // Collapsed by default for a clean, non-overwhelming initial view
    const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
        bookings: false,
        shift_reminders: false,
        timesheets: false,
        insurance: false,
        messages: false,
        talent: false,
        team: false,
    });

    const defaultPrefs: Record<string, ChannelPref> = {};
    NOTIFICATION_SECTIONS.forEach(cat => {
        cat.items.forEach(item => {
            defaultPrefs[item.id] = item.defaultPref;
        });
    });

    const initialPrefs = {
        ...defaultPrefs,
        ...(initialData?.notification_settings || {})
    };

    const [prefs, setPrefs] = useState<Record<string, ChannelPref>>(initialPrefs);
    const isDirty = JSON.stringify(prefs) !== JSON.stringify(initialPrefs);

    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    const toggleCategoryExpand = (catId: string) => {
        setExpandedCategories(prev => ({
            ...prev,
            [catId]: !prev[catId]
        }));
    };

    const togglePref = (itemId: string, channel: 'email' | 'sms') => {
        setPrefs(prev => {
            const current = prev[itemId] || { email: true, sms: false };
            return {
                ...prev,
                [itemId]: {
                    ...current,
                    [channel]: !current[channel]
                }
            };
        });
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

    const renderToggle = (itemId: string, channel: 'email' | 'sms') => {
        const itemPref = prefs[itemId] || defaultPrefs[itemId] || { email: true, sms: false };

        if (channel === 'sms') {
            return (
                <div title="Upcoming Feature: SMS is currently in preview" className="relative inline-flex h-5 w-9 items-center rounded-full bg-gray-200 cursor-not-allowed opacity-60">
                    <span className="inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow translate-x-0.5" />
                </div>
            );
        }

        const enabled = itemPref[channel] !== false;
        return (
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    togglePref(itemId, channel);
                }}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${enabled ? "bg-primary" : "bg-gray-300"}`}
                role="switch"
                aria-checked={enabled}
            >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-4.5" : "translate-x-0.5"}`} />
            </button>
        );
    };

    return (
        <form id="profile-notifications-form" onSubmit={handleSave} className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between px-1">
                <p className="text-xs text-text-secondary">
                    Configure your delivery channels for every individual notification event.
                </p>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            const allOpen = Object.values(expandedCategories).every(v => v);
                            const nextState: Record<string, boolean> = {};
                            NOTIFICATION_SECTIONS.forEach(c => nextState[c.id] = !allOpen);
                            setExpandedCategories(nextState);
                        }}
                        className="text-xs text-primary font-semibold hover:underline cursor-pointer"
                    >
                        {Object.values(expandedCategories).every(v => v) ? "Collapse All" : "Expand All"}
                    </button>
                </div>
            </div>

            <Card className="shadow-sm border-card-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-50/80 text-gray-900 border-b border-card-border">
                            <tr>
                                <th className="px-5 py-3.5 font-semibold text-xs text-text-secondary">Notification Event & Trigger</th>
                                <th className="px-4 py-3.5 font-semibold text-center w-28 text-xs whitespace-nowrap">Email</th>
                                <th className="px-4 py-3.5 font-semibold text-center w-28 text-xs whitespace-nowrap">SMS / Text</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {NOTIFICATION_SECTIONS.map((section) => {
                                const isExpanded = expandedCategories[section.id] ?? true;
                                return (
                                    <React.Fragment key={section.id}>
                                        {/* Category Header Row */}
                                        <tr 
                                            onClick={() => toggleCategoryExpand(section.id)}
                                            className="bg-gray-50/60 hover:bg-gray-100/60 transition-colors cursor-pointer select-none"
                                        >
                                            <td colSpan={3} className="px-5 py-2.5">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <div className="text-primary">
                                                            <section.icon className="h-4 w-4" />
                                                        </div>
                                                        <span className="font-bold text-gray-900 text-xs tracking-wide">
                                                            {section.name}
                                                        </span>
                                                        <span className="text-[11px] text-text-secondary">
                                                            ({section.items.length} {section.items.length === 1 ? 'event' : 'events'})
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-1 text-xs text-text-secondary">
                                                        <span>{isExpanded ? "Hide" : "Show"}</span>
                                                        {isExpanded ? (
                                                            <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                                                        ) : (
                                                            <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>

                                        {/* Sub-items Rows */}
                                        {isExpanded && section.items.map((item) => (
                                            <tr key={item.id} className="hover:bg-gray-50/40 transition-colors">
                                                <td className="px-5 py-3 pl-9">
                                                    <div className="space-y-0.5">
                                                        <p className="font-semibold text-gray-900 text-xs">{item.title}</p>
                                                        <p className="text-[11.5px] text-text-secondary leading-snug">{item.description}</p>
                                                        <p className="text-[10.5px] text-primary font-medium flex items-center gap-1">
                                                            <span className="font-bold text-gray-500">Trigger:</span> {item.trigger}
                                                        </p>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-center align-middle">
                                                    <div className="flex justify-center">
                                                        {renderToggle(item.id, 'email')}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-center align-middle">
                                                    <div className="flex justify-center">
                                                        {renderToggle(item.id, 'sms')}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>
        </form>
    );
}

// React fragment helper
import React from "react";
