"use client";

import { useState, useEffect } from "react";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function StripeSetupAlert() {
    const [status, setStatus] = useState<"loading" | "needs_setup" | "needs_details" | "pending_verification" | "onboarded">("loading");
    const [isConnecting, setIsConnecting] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);
    const [companyName, setCompanyName] = useState("");
    const [dismissed, setDismissed] = useState(false);

    const fetchStripeStatus = async (signal?: AbortSignal) => {
        try {
            const res = await fetch("/api/stripe/status", { signal });
            if (res.ok) {
                const data = await res.json();
                setIsAdmin(data.is_admin);
                setCompanyName(data.company_name);

                if (data.is_fully_onboarded) {
                    setStatus("onboarded");
                } else if (!data.has_account) {
                    setStatus("needs_setup");
                } else if (data.needs_action) {
                    setStatus("needs_details");
                } else {
                    setStatus("pending_verification");
                }
            } else {
                setStatus("needs_setup");
            }
        } catch (err: any) {
            if (err?.name === 'AbortError') return;
            console.error("Failed to check Stripe status:", err);
            setStatus("needs_setup");
        }
    };

    useEffect(() => {
        const controller = new AbortController();
        fetchStripeStatus(controller.signal);

        const handleRefresh = () => fetchStripeStatus();

        // Listen for custom refresh event
        window.addEventListener("smartbench:stripe_status_refresh", handleRefresh);
        return () => {
            controller.abort();
            window.removeEventListener("smartbench:stripe_status_refresh", handleRefresh);
        };
    }, []);

    const handleConnectStripe = async () => {
        setIsConnecting(true);
        try {
            const res = await fetch("/api/stripe/connect", { method: "POST" });
            const data = await res.json();
            if (data.url) {
                window.location.href = data.url;
            } else {
                throw new Error(data.error || "Failed to connect to Stripe");
            }
        } catch (err: any) {
            console.error("Stripe connection error:", err);
            alert(err.message || "Failed to connect to Stripe. Please try again.");
            setIsConnecting(false);
        }
    };

    if (status === "onboarded" || !isAdmin || status === "loading" || dismissed) return null;

    const config = {
        needs_setup: {
            title: "Action Required: Setup Stripe Payments",
            description: "You need to set up your payout method to be able to list or hire an employee. It only takes a few minutes.",
            buttonText: "Setup Stripe",
            color: "yellow"
        },
        needs_details: {
            title: "Action Required: Complete Stripe Setup",
            description: `Stripe needs more information for your account to enable payouts.`,
            buttonText: "Complete Setup",
            color: "orange"
        },
        pending_verification: {
            title: "Stripe Verification in Progress",
            description: "Your details have been submitted. Stripe is currently verifying your account. This usually takes a few minutes.",
            buttonText: "Refresh Status",
            color: "blue"
        }
    }[status as "needs_setup" | "needs_details" | "pending_verification"];

    if (!config) return null;

    const bgClass = config.color === "yellow" ? "bg-yellow-50 border-yellow-200" :
        config.color === "orange" ? "bg-orange-50 border-orange-200" : "bg-primary/5 border-primary/20";
    const iconBgClass = config.color === "yellow" ? "bg-yellow-100 text-yellow-600" :
        config.color === "orange" ? "bg-orange-100 text-orange-600" : "bg-primary/10 text-primary";
    const titleClass = config.color === "yellow" ? "text-yellow-800" :
        config.color === "orange" ? "text-orange-800" : "text-primary";
    const descClass = config.color === "yellow" ? "text-yellow-700" :
        config.color === "orange" ? "text-orange-700" : "text-primary";
    const btnClass = config.color === "yellow" ? "bg-yellow-600 hover:bg-yellow-700" :
        config.color === "orange" ? "bg-orange-600 hover:bg-orange-700 text-white" : "bg-primary hover:bg-primary/90 text-primary-foreground";
    const closeClass = config.color === "yellow" ? "text-yellow-500 hover:text-yellow-700 hover:bg-yellow-100" :
        config.color === "orange" ? "text-orange-500 hover:text-orange-700 hover:bg-orange-100" : "text-primary hover:text-primary hover:bg-primary/10";

    return (
        <Card noPadding className={`shadow-sm mb-4 border ${bgClass}`}>
            <div className="p-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row items-start sm:items-center gap-4 relative content-center">
                <div className={`h-8 w-8 shrink-0 rounded-full flex items-center justify-center ${iconBgClass}`}>
                    <AlertTriangle size={18} />
                </div>
                
                <div className="flex-1 pr-6 sm:pr-0">
                    <h3 className={`text-sm font-semibold ${titleClass}`}>{config.title}</h3>
                    <p className={`text-sm mt-0.5 leading-snug ${descClass}`}>
                        {config.description}
                    </p>
                </div>

                <div className="shrink-0 w-full sm:w-auto mt-3 sm:mt-0 flex items-center justify-between sm:justify-end gap-3">
                    {status === "pending_verification" ? (
                        <button
                            onClick={() => window.location.reload()}
                            className={`w-full sm:w-auto inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors h-9 px-4 py-1.5 text-white ${btnClass}`}
                        >
                            {config.buttonText}
                        </button>
                    ) : (
                        <button
                            onClick={handleConnectStripe}
                            disabled={isConnecting}
                            className={`w-full sm:w-auto inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 h-9 px-4 py-1.5 text-white ${btnClass}`}
                        >
                            {isConnecting ? "Opening..." : config.buttonText}
                            {!isConnecting && <ArrowRight className="ml-1.5 h-3.5 w-3.5" />}
                        </button>
                    )}

                    {/* Desktop close button */}
                    <button
                        onClick={() => setDismissed(true)}
                        className={`hidden sm:flex p-1 rounded-md transition-colors ${closeClass}`}
                        aria-label="Dismiss alert"
                    >
                        <X size={16} />
                    </button>
                </div>
                
                {/* Mobile close button (absolute top right) */}
                <button
                    onClick={() => setDismissed(true)}
                    className={`sm:hidden absolute top-2 right-2 p-1.5 rounded-md transition-colors ${closeClass}`}
                    aria-label="Dismiss alert"
                >
                    <X size={16} />
                </button>
            </div>
        </Card>
    );
}
