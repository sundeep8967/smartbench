"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";

interface BankingPayoutsTabProps {
    stripeAccountId: string | null;
    isStripeFullyOnboarded: boolean;
    stripeNeedsAction: boolean;
    isLoadingStripe: boolean;
    bankDetails: { last4: string; bankName: string } | null;
    onStatusRefresh: () => void;
}

export function BankingPayoutsTab({
    stripeAccountId,
    isStripeFullyOnboarded,
    stripeNeedsAction,
    isLoadingStripe,
    bankDetails,
    onStatusRefresh,
}: BankingPayoutsTabProps) {
    const [isConnectingStripe, setIsConnectingStripe] = useState(false);
    const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
    const [isResetting, setIsResetting] = useState(false);
    const { toast } = useToast();

    const handleConnectStripe = async () => {
        setIsConnectingStripe(true);
        try {
            const res = await fetch("/api/stripe/connect", { method: "POST" });
            const data = await res.json();
            if (data.url) window.location.href = data.url;
            else throw new Error(data.error || "Failed to connect to Stripe");
        } catch (err: any) {
            toast({ title: "Stripe Connect Error", description: err.message, variant: "destructive" });
        } finally {
            setIsConnectingStripe(false);
        }
    };

    const handleDevResetStripe = async () => {
        setIsResetting(true);
        setIsResetDialogOpen(false);
        try {
            const res = await fetch("/api/dev/stripe/reset", { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Reset failed");

            toast({ title: "Stripe Reset Success", description: data.message, variant: "success" });
            onStatusRefresh();
        } catch (err: any) {
            toast({ title: "Reset Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsResetting(false);
        }
    };

    return (
        <Card className="shadow-sm border-card-border">
            <CardHeader className="border-b border-card-border bg-gray-50/50 pb-4">
                <CardTitle className="text-base font-bold text-gray-900">Banking &amp; Payouts</CardTitle>
                <p className="text-sm text-text-secondary">Manage your Stripe Connect account to receive employee lending payouts.</p>
            </CardHeader>
            <CardContent className="p-6">
                <div className="flex flex-col space-y-4 p-6 bg-purple-50 rounded-lg border border-purple-100 max-w-md">
                    <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                            <span className="text-purple-600 font-bold text-xl">S</span>
                        </div>
                        <div>
                            {isLoadingStripe ? (
                                <p className="text-sm text-text-secondary">Checking Stripe status...</p>
                            ) : isStripeFullyOnboarded ? (
                                <>
                                    <p className="font-bold text-gray-900">Stripe Connected ✓</p>
                                    {bankDetails && <p className="text-sm text-text-secondary">{bankDetails.bankName} •••• {bankDetails.last4}</p>}
                                </>
                            ) : (
                                <>
                                    <p className="font-bold text-gray-900">
                                        {stripeNeedsAction ? "Action Required" : stripeAccountId ? "Verification in Progress" : "Not Connected"}
                                    </p>
                                    <p className="text-sm text-text-secondary">
                                        {stripeNeedsAction ? "Finish Stripe setup to enable payouts." : stripeAccountId ? "Stripe is currently verifying your details." : "Connect your bank account to receive payouts."}
                                    </p>
                                </>
                            )}
                        </div>
                    </div>
                    <Button 
                        className={isStripeFullyOnboarded ? "text-purple-700 hover:bg-purple-100" : "bg-purple-600 hover:bg-purple-700"} 
                        variant={isStripeFullyOnboarded ? "ghost" : "default"} 
                        onClick={handleConnectStripe} 
                        disabled={isConnectingStripe}
                    >
                        {isConnectingStripe ? "Opening Stripe..." : isStripeFullyOnboarded ? "Manage Stripe Account" : "Connect Stripe"}
                    </Button>
                </div>

                {/* Developer Only Reset Tool */}
                {process.env.NODE_ENV === 'development' && (
                    <div className="mt-8 pt-8 border-t border-gray-100 max-w-md">
                        <p className="text-xs font-bold text-red-600 tracking-wider mb-2">Developer Tools</p>
                        <div className="p-4 bg-red-50 rounded-lg border border-red-100">
                            <p className="text-sm font-bold text-red-800 mb-1">Reset Stripe Connection</p>
                            <p className="text-xs text-red-600 mb-4 leading-relaxed">
                                Permanently clears the Stripe connection for this company in the database and attempts to delete the test Connect account. 
                                Useful for testing the onboarding flow from scratch.
                            </p>
                            <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" variant="outline" className="text-red-700 border-red-200 hover:bg-red-100 w-full" disabled={isLoadingStripe || isResetting}>
                                        Execute Reset
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle className="text-red-600">Reset Stripe Connection</DialogTitle>
                                        <DialogDescription>
                                            DEV ONLY: Are you sure you want to reset the Stripe connection?
                                            <br/><br/>
                                            This will permanently clear the account ID from the database and attempt to delete the test Connect account from Stripe. This action cannot be undone.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter className="mt-4">
                                        <Button variant="outline" onClick={() => setIsResetDialogOpen(false)}>Cancel</Button>
                                        <Button variant="destructive" onClick={handleDevResetStripe} disabled={isLoadingStripe || isResetting}>
                                            {isResetting ? "Resetting..." : "Yes, Reset Connection"}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
