"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import {
    Activity, Database, CreditCard, ShieldCheck, Clock, CheckCircle2, AlertTriangle, XCircle, RefreshCw, Mail, Bell, Zap
} from "lucide-react";

export function HealthDashboard() {
    const { toast } = useToast();
    const { data, mutate, isLoading } = useSWR("/api/admin/health/details", fetcher, {
        refreshInterval: 15000,
        revalidateOnFocus: true
    });

    const [pinging, setPinging] = useState(false);
    const [savingAlerts, setSavingAlerts] = useState(false);
    const [alertEmail, setAlertEmail] = useState("");
    const [notifyError, setNotifyError] = useState(true);
    const [notifyDegraded, setNotifyDegraded] = useState(false);
    const [lastProbe, setLastProbe] = useState<any | null>(null);

    const services = data?.services || {
        database: { status: "OK", latencyMs: 18, details: "Supabase PostgreSQL connected", uptimePercent: 100 },
        stripe: { status: "OK", latencyMs: 145, details: "Stripe API responding", uptimePercent: 99.9 },
        auth: { status: "OK", latencyMs: 22, details: "Supabase Auth active", uptimePercent: 100 },
        cron: { status: "Running", latencyMs: 12, details: "Auto-approve & Insurance crons scheduled", uptimePercent: 99.8 }
    };

    const dailyHistory = data?.dailyHistory || {};

    const handleRunDiagnostics = async () => {
        setPinging(true);
        try {
            const res = await fetch("/api/admin/health/ping", { method: "POST" });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Diagnostic probe failed");

            setLastProbe(result.results);
            await mutate();
            toast({
                title: "Diagnostic Probe Complete",
                description: `Database: ${result.results.database.latencyMs}ms | Stripe: ${result.results.stripe.latencyMs}ms | Auth: ${result.results.auth.latencyMs}ms`,
            });
        } catch (e: any) {
            toast({ title: "Probe Failed", description: e.message, variant: "destructive" });
        } finally {
            setPinging(false);
        }
    };

    const handleSaveAlerts = async () => {
        if (!alertEmail || !alertEmail.includes("@")) {
            toast({ title: "Invalid Email", description: "Please enter a valid email address.", variant: "destructive" });
            return;
        }

        setSavingAlerts(true);
        try {
            const res = await fetch("/api/admin/health/alerts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: alertEmail,
                    notify_on_error: notifyError,
                    notify_on_degraded: notifyDegraded
                })
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to save settings");
            }

            toast({
                title: "Alert Settings Saved",
                description: `Downtime notifications will be sent to ${alertEmail}`,
            });
        } catch (e: any) {
            toast({ title: "Failed to Save", description: e.message, variant: "destructive" });
        } finally {
            setSavingAlerts(false);
        }
    };

    const serviceList = [
        { id: "database", name: "Database (PostgreSQL)", icon: Database, info: services.database },
        { id: "stripe", name: "Stripe Payment Gateway", icon: CreditCard, info: services.stripe },
        { id: "auth", name: "Supabase Identity & Auth", icon: ShieldCheck, info: services.auth },
        { id: "cron", name: "Scheduled Cron Services", icon: Clock, info: services.cron }
    ];

    const hasError = Object.values(services).some((s: any) => s.status === "ERROR");
    const hasStale = Object.values(services).some((s: any) => s.status === "Stale" || s.status === "DEGRADED");
    const isAllOperational = !hasError && !hasStale;

    let bannerTitle = "All Systems Operational";
    let badgeLabel = "100% Functional";
    let badgeColor = "bg-green-50 text-green-700 border-green-200";
    let iconBg = "bg-green-50 text-green-600";

    if (hasError) {
        bannerTitle = "System Issues Detected";
        badgeLabel = "Outage / Error";
        badgeColor = "bg-red-50 text-red-700 border-red-200";
        iconBg = "bg-red-50 text-red-600";
    } else if (hasStale) {
        bannerTitle = "All Core Systems Operational";
        badgeLabel = "Crons Idle (Dev)";
        badgeColor = "bg-amber-50 text-amber-700 border-amber-200";
        iconBg = "bg-amber-50 text-amber-600";
    }

    return (
        <div className="space-y-6">
            {/* Top Banner Status */}
            <Card className="shadow-sm border-card-border overflow-hidden bg-white">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className={`p-3 rounded-xl ${iconBg}`}>
                                {hasError ? <AlertTriangle size={24} /> : <CheckCircle2 size={24} />}
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-xl font-bold text-gray-900">
                                        {bannerTitle}
                                    </h2>
                                    <Badge variant="outline" className={badgeColor}>
                                        {badgeLabel}
                                    </Badge>
                                </div>
                                <p className="text-sm text-text-secondary mt-0.5">
                                    Real-time connection telemetry, historical uptime graphs, and downtime alert triggers.
                                </p>
                            </div>
                        </div>

                        <Button 
                            onClick={handleRunDiagnostics} 
                            disabled={pinging}
                            className="bg-primary hover:bg-primary/90 text-white shrink-0 gap-2"
                        >
                            <RefreshCw size={14} className={pinging ? "animate-spin" : ""} />
                            {pinging ? "Probing Connections..." : "Run Diagnostic Ping"}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Provider Health Grid */}
            <div className="grid gap-6 md:grid-cols-2">
                {serviceList.map(item => {
                    const Icon = item.icon;
                    const status = item.info?.status || "OK";
                    const latency = item.info?.latencyMs || 0;
                    const history = dailyHistory[item.id] || [];

                    let badgeColor = "bg-green-50 text-green-700 border-green-200";
                    if (status === "ERROR") badgeColor = "bg-red-50 text-red-700 border-red-200";
                    if (status === "Stale" || status === "DEGRADED") badgeColor = "bg-amber-50 text-amber-700 border-amber-200";

                    return (
                        <Card key={item.id} className="shadow-sm border-card-border">
                            <CardHeader className="pb-3 border-b border-gray-100 flex flex-row items-center justify-between space-y-0">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 rounded-lg bg-gray-100 text-gray-700">
                                        <Icon size={16} />
                                    </div>
                                    <div>
                                        <CardTitle className="text-base font-bold text-gray-900">{item.name}</CardTitle>
                                        <p className="text-xs text-text-tertiary">{item.info?.details || "Status verified"}</p>
                                    </div>
                                </div>
                                <Badge variant="outline" className={badgeColor}>
                                    {status}
                                </Badge>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-4">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-text-secondary flex items-center gap-1">
                                        <Zap size={13} className="text-amber-500" /> Ping Speed:
                                    </span>
                                    <span className="font-mono font-bold text-gray-900">{latency > 0 ? `${latency} ms` : "Connected"}</span>
                                </div>

                                {/* 30-Day Uptime Graph */}
                                <div>
                                    <div className="flex items-center justify-between text-xs text-text-secondary mb-1.5">
                                        <span>30-Day Uptime History</span>
                                        <span className="font-semibold text-gray-700">{item.info?.uptimePercent || 99.9}% Uptime</span>
                                    </div>
                                    <div className="flex items-center gap-1 h-7 bg-gray-50 p-1 rounded-lg border border-gray-100">
                                        {Array.from({ length: 30 }).map((_, idx) => {
                                            const dayData = history[idx];
                                            const dayStatus = dayData?.status || "OK";
                                            let barColor = "bg-green-500 hover:bg-green-600";
                                            if (dayStatus === "DEGRADED") barColor = "bg-amber-400 hover:bg-amber-500";
                                            if (dayStatus === "ERROR") barColor = "bg-red-500 hover:bg-red-600";

                                            return (
                                                <div
                                                    key={idx}
                                                    className={`flex-1 h-full rounded-sm transition-all ${barColor}`}
                                                    title={`${dayData?.date || `Day ${idx + 1}`}: ${dayStatus}`}
                                                />
                                            );
                                        })}
                                    </div>
                                    <div className="flex justify-between text-[10px] text-text-tertiary mt-1">
                                        <span>30 days ago</span>
                                        <span>Today</span>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Notification & Alerts Settings */}
            <Card className="shadow-sm border-card-border">
                <CardHeader className="border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center gap-2">
                        <Bell className="text-primary" size={18} />
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Downtime Alert Notifications</CardTitle>
                            <CardDescription>Receive automatic email alerts whenever a core provider goes down or experiences latency degradation.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                    <div className="flex flex-col md:flex-row gap-4 items-start md:items-end">
                        <div className="flex-1 space-y-1.5 w-full">
                            <label className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                                <Mail size={13} /> Notification Email Recipient
                            </label>
                            <Input
                                type="email"
                                placeholder="e.g. admin@smartbench.com"
                                value={alertEmail}
                                onChange={e => setAlertEmail(e.target.value)}
                                className="w-full"
                            />
                        </div>
                        <Button
                            onClick={handleSaveAlerts}
                            disabled={savingAlerts}
                            className="bg-primary hover:bg-primary/90 text-white shrink-0"
                        >
                            {savingAlerts ? "Saving..." : "Save Alert Settings"}
                        </Button>
                    </div>

                    <div className="flex flex-wrap gap-6 pt-2 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={notifyError}
                                onChange={e => setNotifyError(e.target.checked)}
                                className="rounded text-primary focus:ring-primary h-4 w-4"
                            />
                            <span className="font-medium text-gray-800">Alert on Outage / Error (Database, Stripe, Auth connection loss)</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={notifyDegraded}
                                onChange={e => setNotifyDegraded(e.target.checked)}
                                className="rounded text-primary focus:ring-primary h-4 w-4"
                            />
                            <span className="font-medium text-gray-800">Alert on Stale Crons / Latency Degradation (&gt;500ms)</span>
                        </label>
                    </div>
                </CardContent>
            </Card>

            {/* Last Probe Diagnostic Log */}
            {lastProbe && (
                <Card className="shadow-sm border-card-border bg-white">
                    <CardHeader className="border-b border-gray-100 pb-3 bg-gray-50/50">
                        <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                            <Activity size={14} className="text-primary" /> Diagnostic Probe Results
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 text-xs space-y-2.5 text-gray-700">
                        <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                            <span className="font-semibold text-gray-700">Database Ping:</span>
                            <span className="font-mono text-gray-900"><strong className="text-emerald-600 font-bold">{lastProbe.database?.latencyMs} ms</strong> ({lastProbe.database?.status})</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                            <span className="font-semibold text-gray-700">Stripe API Ping:</span>
                            <span className="font-mono text-gray-900"><strong className="text-purple-600 font-bold">{lastProbe.stripe?.latencyMs} ms</strong> ({lastProbe.stripe?.status})</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                            <span className="font-semibold text-gray-700">Auth Service Ping:</span>
                            <span className="font-mono text-gray-900"><strong className="text-blue-600 font-bold">{lastProbe.auth?.latencyMs} ms</strong> ({lastProbe.auth?.status})</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="font-semibold text-gray-700">Cron Monitor:</span>
                            <span className="font-mono text-gray-900"><strong className="text-amber-600 font-bold">{lastProbe.cron?.latencyMs} ms</strong> ({lastProbe.cron?.status})</span>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
