"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Lock, Unlock, Plus, Trash2, ShieldCheck, Loader2, CheckCircle2, AlertCircle, Users, UserCheck } from "lucide-react";

export function BetaAccessManager() {
    const [enabled, setEnabled] = useState<boolean>(true);
    const [allowedEmails, setAllowedEmails] = useState<string[]>([]);
    const [newEmail, setNewEmail] = useState<string>("");
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/admin/beta-access");
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to load beta settings");
            setEnabled(data.enabled);
            setAllowedEmails(data.allowedEmails || []);
        } catch (err: any) {
            setMessage({ type: "error", text: err.message });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleSave = async (updatedEnabled: boolean, updatedEmails: string[]) => {
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/beta-access", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ enabled: updatedEnabled, allowedEmails: updatedEmails }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to update settings");
            setEnabled(data.enabled);
            setAllowedEmails(data.allowedEmails);
            setMessage({ type: "success", text: "Beta access configuration saved." });
        } catch (err: any) {
            setMessage({ type: "error", text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const handleToggle = (checked: boolean) => {
        setEnabled(checked);
        handleSave(checked, allowedEmails);
    };

    const handleAddEmail = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newEmail.trim().toLowerCase();
        if (!trimmed) return;
        if (!trimmed.includes("@") || !trimmed.includes(".")) {
            setMessage({ type: "error", text: "Please enter a valid email address." });
            return;
        }
        if (allowedEmails.includes(trimmed)) {
            setMessage({ type: "error", text: "This email is already in the approved list." });
            return;
        }

        const updated = [...allowedEmails, trimmed];
        setAllowedEmails(updated);
        setNewEmail("");
        handleSave(enabled, updated);
    };

    const handleRemoveEmail = (emailToRemove: string) => {
        const updated = allowedEmails.filter(e => e !== emailToRemove);
        setAllowedEmails(updated);
        handleSave(enabled, updated);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
                <span className="ml-3 text-text-secondary text-sm">Loading Beta Access control...</span>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">Beta Access Control</h2>
                    <p className="text-sm text-text-secondary mt-1">
                        Restrict public Google sign-ins to approved emails during pre-launch, or disable to open globally.
                    </p>
                </div>
                <div className="flex items-center gap-3 bg-white border border-gray-100 shadow-sm px-4 py-2.5 rounded-xl">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                        Whitelist Mode
                    </span>
                    <Switch checked={enabled} onCheckedChange={handleToggle} disabled={saving} />
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        enabled ? "bg-amber-50 text-amber-700 border border-amber-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    }`}>
                        {enabled ? "ACTIVE (BETA)" : "OFF (PUBLIC)"}
                    </span>
                </div>
            </div>

            {/* Notification message */}
            {message && (
                <div className={`flex items-center gap-2 p-4 rounded-xl text-sm font-medium border ${
                    message.type === "success" 
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200" 
                        : "bg-rose-50 text-rose-800 border-rose-200"
                }`}>
                    {message.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                    {message.text}
                </div>
            )}

            {/* Overview Stats Cards */}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <Card className="shadow-sm border-gray-100 hover:shadow-md transition-shadow">
                    <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-sm font-medium text-text-secondary">Current Status</p>
                                <p className="text-2xl font-extrabold text-gray-900 mt-1 tracking-tight">
                                    {enabled ? "Beta Restricted" : "Public Access"}
                                </p>
                                <p className="text-xs text-text-tertiary mt-1">
                                    {enabled ? "Google OAuth restricted to list" : "Open for all Google logins"}
                                </p>
                            </div>
                            <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${
                                enabled ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
                            }`}>
                                {enabled ? <Lock size={20} /> : <Unlock size={20} />}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="shadow-sm border-gray-100 hover:shadow-md transition-shadow">
                    <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-sm font-medium text-text-secondary">Approved Accounts</p>
                                <p className="text-2xl font-extrabold text-gray-900 mt-1 tracking-tight">
                                    {allowedEmails.length}
                                </p>
                                <p className="text-xs text-text-tertiary mt-1">Friends & Family whitelisted</p>
                            </div>
                            <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-primary/10 text-primary">
                                <UserCheck size={20} />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="shadow-sm border-gray-100 hover:shadow-md transition-shadow">
                    <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-sm font-medium text-text-secondary">System Rule</p>
                                <p className="text-2xl font-extrabold text-gray-900 mt-1 tracking-tight">
                                    {enabled ? "Strict Guard" : "Bypassed"}
                                </p>
                                <p className="text-xs text-text-tertiary mt-1">Enforced at OAuth callback</p>
                            </div>
                            <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-blue-50 text-blue-600">
                                <ShieldCheck size={20} />
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Management Section */}
            <Card className="shadow-sm border-gray-100">
                <CardContent className="p-6 space-y-6">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">Add Approved Account</h3>
                        <p className="text-sm text-text-secondary mt-0.5">
                            Enter the Google account email address of a friend or family member to grant access.
                        </p>
                    </div>

                    <form onSubmit={handleAddEmail} className="flex gap-3 max-w-xl">
                        <Input
                            type="email"
                            placeholder="e.g. friend@gmail.com"
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            disabled={saving}
                            className="h-11 rounded-xl border-gray-200 text-sm focus-visible:ring-primary"
                        />
                        <Button
                            type="submit"
                            disabled={saving || !newEmail.trim()}
                            className="h-11 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold gap-2 shrink-0 shadow-sm"
                        >
                            {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={17} />}
                            Add Email
                        </Button>
                    </form>

                    <div className="pt-4 border-t border-gray-100 space-y-4">
                        <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                                Whitelisted Email List ({allowedEmails.length})
                            </h4>
                        </div>

                        {allowedEmails.length === 0 ? (
                            <div className="text-center py-10 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                                <Users className="mx-auto h-8 w-8 text-gray-300 mb-2" />
                                <p className="text-sm text-text-secondary font-medium">No emails added yet.</p>
                                <p className="text-xs text-text-tertiary mt-1">Add emails above to populate your beta access list.</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100 rounded-xl border border-gray-100 bg-white overflow-hidden shadow-sm">
                                {allowedEmails.map((email) => {
                                    const initial = email.charAt(0).toUpperCase();
                                    const isAdmin = email === "sundeep8967@gmail.com" || email === "peter.wegier@gmail.com";

                                    return (
                                        <div key={email} className="flex items-center justify-between px-5 py-3.5 hover:bg-gray-50/60 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center border border-primary/15">
                                                    {initial}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-semibold text-gray-900">{email}</span>
                                                        {isAdmin && (
                                                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                                                                Super Admin
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-text-tertiary">Approved for Google OAuth login</span>
                                                </div>
                                            </div>

                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleRemoveEmail(email)}
                                                disabled={saving}
                                                className="text-gray-400 hover:text-rose-600 hover:bg-rose-50 h-9 w-9 p-0 rounded-lg transition-colors"
                                                title="Remove email"
                                            >
                                                <Trash2 size={16} />
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
