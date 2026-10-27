"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Users, Building2, BarChart3, CreditCard, Clock, TrendingUp,
    ShieldCheck, Loader2, Activity, DollarSign,
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserManagement } from "@/components/admin/user-management";
import { CompanyManagement } from "@/components/admin/company-management";
import { BookingsManagement } from "@/components/admin/bookings-management";
import { HealthDashboard } from "@/components/admin/health-dashboard";
import { BookingTimeline } from "@/components/admin/booking-timeline";
import { WednesdayControlCenter } from "@/components/admin/wednesday-control-center";
import { DisputeManagement } from "@/components/admin/dispute-management";
import { DataRetention } from "@/components/admin/data-retention";
import { TradesManagement } from "@/components/admin/trades-management";
import { EmailProviderManager } from "@/components/admin/email-provider-manager";
import { SmsProviderManager } from "@/components/admin/sms-provider-manager";
import { BetaAccessManager } from "@/components/admin/beta-access-manager";
import { AgreementsManagement } from "@/components/admin/agreements-management";
import { CancellationTiersManager } from "@/components/admin/cancellation-tiers-manager";
import { TimeTravelControl } from "@/components/admin/time-travel-control";
import { Layers, ShieldAlert, FastForward } from "lucide-react";

function StatCard({
    title, value, sub, icon: Icon, color,
}: {
    title: string;
    value: string;
    sub?: string;
    icon: React.ElementType;
    color: string;
}) {
    return (
        <Card className="shadow-sm border-gray-100 hover:shadow-md transition-shadow">
            <CardContent className="p-6">
                <div className="flex items-start justify-between">
                    <div>
                        <p className="text-sm font-medium text-text-secondary">{title}</p>
                        <p className="text-3xl font-extrabold text-gray-900 mt-1 tracking-tight">{value}</p>
                        {sub && <p className="text-xs text-text-tertiary mt-1">{sub}</p>}
                    </div>
                    <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${color}`}>
                        <Icon size={20} />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

const formatCurrency = (cents?: number | null) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((Number(cents) || 0) / 100);

export default function SuperAdminPage() {
    const [activeTab, setActiveTab] = useState("overview");
    const [selectedUser, setSelectedUser] = useState<any>(null);

    const { data, isLoading: loading, error } = useSWR("/api/admin/stats", fetcher, {
        revalidateOnFocus: false,
        dedupingInterval: 60000,
    });

    const { data: healthData } = useSWR("/api/admin/health", fetcher, {
        refreshInterval: 15000,
        revalidateOnFocus: true,
    });

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
                <span className="ml-3 text-text-secondary">Loading platform stats...</span>
            </div>
        );
    }

    if (error || data?.error) {
        // Silently redirect — don't reveal that this page exists to non-superadmins
        if (typeof window !== "undefined") {
            window.location.replace("/app");
        }
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="h-8 w-8 animate-spin text-text-tertiary" />
            </div>
        );
    }

    const { summary: rawSummary, recentBookings, recentUsers } = data || {};
    const summary = {
        totalUsers: rawSummary?.totalUsers ?? 0,
        totalCompanies: rawSummary?.totalCompanies ?? 0,
        totalBookings: rawSummary?.totalBookings ?? 0,
        activeBookings: rawSummary?.activeBookings ?? 0,
        totalTimeEntries: rawSummary?.totalTimeEntries ?? 0,
        totalRevenueCents: rawSummary?.totalRevenueCents ?? 0,
        totalPlatformFeeCents: rawSummary?.totalPlatformFeeCents ?? 0,
        openDisputes: rawSummary?.openDisputes ?? 0,
    };

    return (
        <div className="space-y-8">
            {/* Dashboard Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
                <TabsList className="flex flex-wrap h-auto gap-1 p-1.5 max-w-full">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="users">Users</TabsTrigger>
                    <TabsTrigger value="companies">Companies</TabsTrigger>
                    <TabsTrigger value="bookings">Bookings</TabsTrigger>
                    <TabsTrigger value="health"><Activity size={13} className="mr-1" />Health</TabsTrigger>
                    <TabsTrigger value="timeline">Timeline</TabsTrigger>
                    <TabsTrigger value="disputes">Evidence View</TabsTrigger>
                    <TabsTrigger value="wednesday">Wednesday Rule</TabsTrigger>
                    <TabsTrigger value="cancellation-tiers"><ShieldAlert size={13} className="mr-1" />Cancellation Tiers</TabsTrigger>
                    <TabsTrigger value="retention">Data Retention</TabsTrigger>
                    <TabsTrigger value="catalog"><Layers size={13} className="mr-1" />Catalog</TabsTrigger>
                    <TabsTrigger value="beta">🔒 Beta Access</TabsTrigger>
                    <TabsTrigger value="email">📧 Email</TabsTrigger>
                    <TabsTrigger value="sms">📱 SMS</TabsTrigger>
                    <TabsTrigger value="agreements">📄 Agreements</TabsTrigger>
                    <TabsTrigger value="time-travel">
                        <FastForward size={13} className="mr-1" />Time Simulator
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="overview" forceMount className="space-y-8 data-[state=inactive]:hidden">
                    {/* Stats Grid */}
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        <div onClick={() => setActiveTab("users")} className="cursor-pointer">
                            <StatCard
                                title="Total Users"
                                value={summary.totalUsers.toLocaleString()}
                                sub="Registered accounts →"
                                icon={Users}
                                color="bg-primary/5 text-primary"
                            />
                        </div>
                        <div onClick={() => setActiveTab("companies")} className="cursor-pointer">
                            <StatCard
                                title="Total Companies"
                                value={summary.totalCompanies.toLocaleString()}
                                sub="Lender + Borrower orgs →"
                                icon={Building2}
                                color="bg-purple-50 text-purple-700"
                            />
                        </div>
                        <div onClick={() => setActiveTab("bookings")} className="cursor-pointer">
                            <StatCard
                                title="Total Bookings"
                                value={summary.totalBookings.toLocaleString()}
                                sub={`${summary.activeBookings} active →`}
                                icon={BarChart3}
                                color="bg-green-50 text-green-700"
                            />
                        </div>
                        <div onClick={() => setActiveTab("timeline")} className="cursor-pointer">
                            <StatCard
                                title="Time Entries"
                                value={summary.totalTimeEntries.toLocaleString()}
                                sub="Clock-in records →"
                                icon={Clock}
                                color="bg-orange-50 text-orange-700"
                            />
                        </div>
                    </div>

                    {/* Revenue Row */}
                    <div className="grid gap-5 sm:grid-cols-3">
                        <StatCard
                            title="Gross Revenue"
                            value={formatCurrency(summary.totalRevenueCents)}
                            sub="All confirmed bookings"
                            icon={TrendingUp}
                            color="bg-emerald-50 text-emerald-700"
                        />
                        <StatCard
                            title="Net Platform Margin"
                            value={formatCurrency(summary.totalPlatformFeeCents)}
                            sub="SmartBench Take"
                            icon={DollarSign}
                            color="bg-blue-50 text-blue-700"
                        />
                        <StatCard
                            title="Active Disputes"
                            value={String(summary.openDisputes || 0)}
                            sub="Requires Resolution"
                            icon={ShieldCheck}
                            color="bg-red-50 text-red-700"
                        />
                    </div>

                    {/* 2-Column: Recent Bookings + Recent Users */}
                    <div className="grid gap-6 lg:grid-cols-2">
                        {/* Recent Bookings */}
                        <Card className="shadow-sm border-gray-100">
                            <CardContent className="p-0">
                                <div className="px-6 py-4 border-b border-card-border flex items-center justify-between">
                                    <h2 className="font-bold text-gray-900">Recent Bookings</h2>
                                    <button onClick={() => setActiveTab("bookings")} className="text-xs text-primary font-medium hover:underline">View all →</button>
                                </div>
                                <div className="divide-y divide-gray-50">
                                    {(recentBookings || []).length === 0 ? (
                                        <p className="px-6 py-8 text-text-tertiary text-sm text-center">No bookings yet.</p>
                                    ) : (recentBookings || []).map((b: any) => (
                                        <div key={b.id} className="px-6 py-3.5 flex items-center justify-between hover:bg-gray-50/50 transition-colors">
                                            <div>
                                                <p className="font-semibold text-gray-900 text-sm">{b.trade || "Trade Worker"}</p>
                                                <p className="text-xs text-text-tertiary">
                                                    {b.borrower?.name} ← {b.lender?.name}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                                                    b.status === "confirmed" || b.status === "active"
                                                        ? "bg-green-50 text-green-700 border border-green-200"
                                                        : b.status === "completed"
                                                        ? "bg-blue-50 text-blue-700 border border-blue-200"
                                                        : "bg-gray-100 text-gray-600 border border-gray-200"
                                                }`}>
                                                    {b.status}
                                                </span>
                                                <p className="text-xs text-text-tertiary mt-0.5">
                                                    {new Date(b.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Recent Users */}
                        <Card className="shadow-sm border-gray-100">
                            <CardContent className="p-0">
                                <div className="px-6 py-4 border-b border-card-border flex items-center justify-between">
                                    <h2 className="font-bold text-gray-900">Recent Sign-Ups</h2>
                                    <button onClick={() => setActiveTab("users")} className="text-xs text-primary font-medium hover:underline">View all →</button>
                                </div>
                                <div className="divide-y divide-gray-50">
                                    {(recentUsers || []).length === 0 ? (
                                        <p className="px-6 py-8 text-text-tertiary text-sm text-center">No users yet.</p>
                                    ) : (recentUsers || []).map((u: any) => {
                                        const initials = (u.full_name || u.email || "?")
                                            .split(" ")
                                            .map((n: string) => n[0])
                                            .join("")
                                            .toUpperCase()
                                            .slice(0, 2);
                                        return (
                                            <div
                                                key={u.id}
                                                onClick={() => setSelectedUser(u)}
                                                className="px-6 py-3.5 flex items-center gap-4 hover:bg-gray-50/50 cursor-pointer transition-colors"
                                            >
                                                <div className="h-8 w-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                                                    {initials}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-semibold text-gray-900 text-sm truncate group-hover:text-primary">{u.full_name || "—"}</p>
                                                    <p className="text-xs text-text-tertiary truncate">{u.email}</p>
                                                </div>
                                                <p className="text-xs text-text-tertiary flex-shrink-0">
                                                    {new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* User Detail Dialog for Recent Sign-Ups */}
                    <Dialog open={selectedUser !== null} onOpenChange={open => !open && setSelectedUser(null)}>
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                                        {(selectedUser?.full_name?.[0] || selectedUser?.email?.[0] || "?").toUpperCase()}
                                    </div>
                                    <div>
                                        <p className="text-base font-semibold leading-tight">{selectedUser?.full_name || "—"}</p>
                                        <p className="text-xs text-text-secondary font-normal">{selectedUser?.email}</p>
                                    </div>
                                </DialogTitle>
                            </DialogHeader>
                            {selectedUser && (
                                <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs">
                                    <div>
                                        <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">User ID</span>
                                        <span className="font-mono text-gray-800 text-[11px] truncate block mt-0.5" title={selectedUser.id}>{selectedUser.id}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Registered</span>
                                        <span className="font-medium text-gray-900 mt-0.5 block">{new Date(selectedUser.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                                    </div>
                                    {selectedUser.last_sign_in_at && (
                                        <div className="col-span-2">
                                            <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider block">Last Login</span>
                                            <span className="font-medium text-gray-900 mt-0.5 block">{new Date(selectedUser.last_sign_in_at).toLocaleString("en-US")}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setSelectedUser(null)}>Close</Button>
                                <Button onClick={() => { setSelectedUser(null); setActiveTab("users"); }}>
                                    View in Users Tab →
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>

                    {/* System Health Indicator */}
                    {(() => {
                        const dbStatus = healthData?.database || "OK";
                        const stripeStatus = healthData?.stripe || "OK";
                        const authStatus = healthData?.auth || "OK";
                        const cronStatus = healthData?.cron || "Running";

                        const isAllOperational = dbStatus === "OK" && stripeStatus === "OK" && authStatus === "OK" && cronStatus === "Running";
                        const isError = dbStatus === "ERROR" || stripeStatus === "ERROR" || authStatus === "ERROR";
                        
                        const cardColor = "from-blue-900 to-blue-800";
                        let dotColor = "bg-green-400";
                        let statusText = "All Systems Operational";
                        
                        if (isError) {
                            dotColor = "bg-red-400";
                            statusText = "System Disruption Detected";
                        } else if (!isAllOperational) {
                            dotColor = "bg-amber-400";
                            statusText = "System Performance Degraded";
                        }

                        return (
                            <Card className={`shadow-sm border-gray-100 bg-gradient-to-r ${cardColor} text-white overflow-hidden mt-6`}>
                                <CardContent className="p-6">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-blue-200 text-xs font-bold tracking-wider mb-1">System Health</p>
                                            <div className="flex items-center gap-2">
                                                <div className={`h-2 w-2 ${dotColor} rounded-full animate-pulse`} />
                                                <span className="font-bold text-lg">{statusText}</span>
                                            </div>
                                            <p className="text-blue-300 text-xs mt-1">
                                                Database: {dbStatus} · Stripe: {stripeStatus} · Auth: {authStatus} · Cron: {cronStatus}
                                            </p>
                                        </div>
                                        <div className="text-right text-blue-200 text-xs">
                                            <p>Auto-approve cron: daily 4am UTC</p>
                                            <p>Saved search alerts: daily 5am</p>
                                        </div>
                                    </div>
                                    {healthData?.details && healthData.details.length > 0 && (
                                        <div className="mt-3 pt-3 border-t border-white/10 text-[10px] text-red-200 space-y-1">
                                            {healthData.details.map((d: string, i: number) => (
                                                <p key={i}>⚠️ {d}</p>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        );
                    })()}

                </TabsContent>

                <TabsContent value="users" forceMount className="data-[state=inactive]:hidden">
                    <UserManagement />
                </TabsContent>

                <TabsContent value="companies" forceMount className="data-[state=inactive]:hidden">
                    <CompanyManagement />
                </TabsContent>

                <TabsContent value="bookings" forceMount className="data-[state=inactive]:hidden">
                    <BookingsManagement />
                </TabsContent>

                <TabsContent value="health" forceMount className="data-[state=inactive]:hidden">
                    <HealthDashboard />
                </TabsContent>

                <TabsContent value="timeline" forceMount className="data-[state=inactive]:hidden">
                    <BookingTimeline />
                </TabsContent>

                <TabsContent value="disputes" forceMount className="data-[state=inactive]:hidden">
                    <DisputeManagement />
                </TabsContent>

                <TabsContent value="wednesday" forceMount className="data-[state=inactive]:hidden">
                    <WednesdayControlCenter />
                </TabsContent>

                <TabsContent value="cancellation-tiers" forceMount className="data-[state=inactive]:hidden">
                    <CancellationTiersManager />
                </TabsContent>

                <TabsContent value="retention" forceMount className="data-[state=inactive]:hidden">
                    <DataRetention />
                </TabsContent>

                <TabsContent value="catalog" forceMount className="data-[state=inactive]:hidden">
                    <TradesManagement />
                </TabsContent>

                <TabsContent value="beta" forceMount className="data-[state=inactive]:hidden">
                    <BetaAccessManager />
                </TabsContent>

                <TabsContent value="email" forceMount className="data-[state=inactive]:hidden">
                    <EmailProviderManager />
                </TabsContent>

                <TabsContent value="sms" forceMount className="data-[state=inactive]:hidden">
                    <SmsProviderManager />
                </TabsContent>

                {/* Legal.md §1D — Super Admin Agreements Editor */}
                <TabsContent value="agreements" forceMount className="data-[state=inactive]:hidden">
                    <AgreementsManagement />
                </TabsContent>

                {/* PO & Dev Testing Simulator: Time-Travel & State Triggers */}
                <TabsContent value="time-travel" forceMount className="data-[state=inactive]:hidden">
                    <TimeTravelControl />
                </TabsContent>
            </Tabs>
        </div>
    );
}
