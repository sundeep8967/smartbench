"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, Check, AlertTriangle, Clock } from "lucide-react";
import { DeleteAccountModal } from "./delete-account-modal";

interface CompanyProfileTabProps {
    company: any;
    stripeAccountId: string | null;
    isStripeFullyOnboarded: boolean;
    stripeNeedsAction: boolean;
    isLoadingStripe: boolean;
    bankDetails: { last4: string; bankName: string } | null;
    onSaveCompany: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
    onConnectStripe: () => Promise<void>;
    isSavingCompany: boolean;
    isConnectingStripe: boolean;
}

export function CompanyProfileTab({
    company,
    stripeAccountId,
    isStripeFullyOnboarded,
    stripeNeedsAction,
    isLoadingStripe,
    bankDetails,
    onSaveCompany,
    onConnectStripe,
    isSavingCompany,
    isConnectingStripe,
}: CompanyProfileTabProps) {
    return (
        <div className="grid gap-dynamic lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-dynamic">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Company Identity</CardTitle>
                        <p className="text-sm text-text-secondary">Update your company details and public information.</p>
                    </CardHeader>
                    <CardContent className="p-6">
                        <form onSubmit={onSaveCompany} className="space-y-6">
                            <div className="flex items-center space-x-4">
                                <div className="h-16 w-16 rounded-lg bg-orange-100 flex items-center justify-center text-2xl border border-orange-200 text-orange-600">
                                    <Building2 />
                                </div>
                                <Button type="button" variant="outline" size="sm" className="text-primary border-primary/20 hover:bg-primary/5">
                                    Upload Logo
                                </Button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-text-secondary mb-1">Company Name</label>
                                    <input 
                                        name="name" 
                                        type="text" 
                                        defaultValue={company?.name || ""} 
                                        className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" 
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-text-secondary mb-1">KYB Verification (Stripe)</label>
                                    {(company?.kyb_status === 'verified' || isStripeFullyOnboarded) ? (
                                        <div className="flex items-center justify-between h-10 px-3 py-2 bg-emerald-50/80 border border-emerald-200 rounded-md">
                                            <div className="flex items-center gap-2">
                                                <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                                                <span className="text-xs font-semibold text-emerald-800">Verified Legal Entity</span>
                                            </div>
                                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded border border-emerald-300">
                                                ✓ Stripe Verified
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-between h-10 px-3 py-2 bg-amber-50/80 border border-amber-200 rounded-md">
                                            <div className="flex items-center gap-2">
                                                <span className="h-2 w-2 rounded-full bg-amber-500"></span>
                                                <span className="text-xs font-semibold text-amber-800">Pending Verification</span>
                                            </div>
                                            <span className="text-[11px] font-medium text-amber-700">
                                                Verify via Stripe Payouts
                                            </span>
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-text-secondary mb-1">Website</label>
                                    <input 
                                        name="website" 
                                        type="text" 
                                        defaultValue={company?.website || ""} 
                                        placeholder="https://" 
                                        className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" 
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-text-secondary mb-1">Phone Number</label>
                                    <input 
                                        name="contact_phone" 
                                        type="text" 
                                        defaultValue={company?.contact_phone || ""} 
                                        className="w-full px-3 py-2 border border-table-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-sm" 
                                    />
                                </div>
                            </div>
                            <div className="pt-2 flex justify-end">
                                <Button type="submit" disabled={isSavingCompany}>
                                    {isSavingCompany ? "Saving..." : "Save Changes"}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                <Card className="shadow-sm border-red-200 bg-red-50/30">
                    <CardHeader className="border-b border-red-100 pb-4">
                        <CardTitle className="text-base font-bold text-red-700">Danger Zone</CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 flex items-center justify-between">
                        <div>
                            <p className="font-bold text-gray-900">Close Account</p>
                            <p className="text-sm text-text-secondary text-balance max-w-md">
                                Deactivate your account and revoke your access immediately. Your data will be kept on record per our retention policies.
                            </p>
                        </div>
                        <DeleteAccountModal />
                    </CardContent>
                </Card>
            </div>

            {/* Payout Sidebar */}
            <div className="space-y-dynamic">
                <Card className="shadow-sm border-card-border">
                    <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                        <CardTitle className="text-base font-bold text-gray-900">Payout Method</CardTitle>
                    </CardHeader>
                    <CardContent className="p-6">
                        <div className="flex flex-col space-y-4 p-4 bg-purple-50 rounded-lg border border-purple-100">
                            <div className="flex items-center">
                                <div className="h-10 w-10 rounded bg-purple-100 flex items-center justify-center mr-4 shrink-0">
                                    <span className="text-purple-600 font-bold">S</span>
                                </div>
                                <div className="flex-1">
                                    {isLoadingStripe ? (
                                        <p className="text-sm text-text-secondary">Checking status...</p>
                                    ) : isStripeFullyOnboarded ? (
                                        <>
                                            <p className="font-bold text-gray-900 flex items-center">
                                                Stripe Connected <Check size={14} className="ml-1 text-green-600" />
                                            </p>
                                            {bankDetails && <p className="text-sm text-text-secondary">{bankDetails.bankName} ending in •••• {bankDetails.last4}</p>}
                                        </>
                                    ) : stripeNeedsAction ? (
                                        <>
                                            <p className="font-bold text-gray-900">
                                                Action Required <AlertTriangle size={14} className="inline ml-1 text-yellow-500" />
                                            </p>
                                            <p className="text-sm text-text-secondary">Finish onboarding to enable payouts.</p>
                                        </>
                                    ) : stripeAccountId ? (
                                        <>
                                            <p className="font-bold text-gray-900 flex items-center text-primary">
                                                Verification in Progress <Clock size={14} className="ml-1" />
                                            </p>
                                            <p className="text-sm text-text-secondary">Stripe is verifying your details.</p>
                                        </>
                                    ) : (
                                        <>
                                            <p className="font-bold text-gray-900">Not Connected</p>
                                            <p className="text-sm text-text-secondary">Connect to receive payouts.</p>
                                        </>
                                    )}
                                </div>
                            </div>
                            <Button 
                                size="sm" 
                                className={stripeAccountId && isStripeFullyOnboarded ? "text-purple-700 hover:bg-purple-100 w-full" : "bg-purple-600 hover:bg-purple-700 w-full"} 
                                variant={stripeAccountId && isStripeFullyOnboarded ? "ghost" : "default"} 
                                onClick={onConnectStripe} 
                                disabled={isConnectingStripe || isLoadingStripe}
                            >
                                {isConnectingStripe ? "Opening..." : stripeAccountId ? "Manage Stripe Account" : "Connect Stripe"}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
