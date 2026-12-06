"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, Trash2, ArrowRight, ShoppingCart, AlertCircle } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/lib/contexts/CartContext";
import { CartItemCard } from "@/components/cart/cart-item-card";
import { CartValidationDialog } from "@/components/cart/cart-validation-dialog";
import { EditScheduleModal } from "@/components/cart/edit-schedule-modal";

export default function CartPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { cartItems, loading, refreshCart } = useCart();

    const [validating, setValidating] = useState(false);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [invalidItems, setInvalidItems] = useState<Array<{ id: string; worker_id: string; worker_name: string; reason: string }>>([]);
    const [validationDialogOpen, setValidationDialogOpen] = useState(false);
    const [batchRemoving, setBatchRemoving] = useState(false);
    const [editingItem, setEditingItem] = useState<any | null>(null);

    // Stripe status check
    const [stripeStatus, setStripeStatus] = useState<any>(null);
    const [statusLoading, setStatusLoading] = useState(true);

    // Borrower Insurance Compliance
    const [buyerCompliance, setBuyerCompliance] = useState<{ isCompliant: boolean; missingTypes: string[] } | null>(null);
    const [showShiftsUpdatedAlert, setShowShiftsUpdatedAlert] = useState(false);

    useEffect(() => {
        refreshCart();
        fetchStripeStatus();
        fetchBuyerCompliance();
        if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            if (params.get("shiftsUpdated") === "1") {
                setShowShiftsUpdatedAlert(true);
            }
        }
    }, [refreshCart]);

    const fetchBuyerCompliance = async () => {
        try {
            const res = await fetch("/api/company/buyer-compliance");
            if (res.ok) {
                const data = await res.json();
                setBuyerCompliance(data);
            }
        } catch (error) {
            console.error("Failed to check buyer compliance:", error);
        }
    };

    const fetchStripeStatus = async () => {
        try {
            const res = await fetch("/api/stripe/status");
            if (res.ok) {
                const data = await res.json();
                setStripeStatus(data);
            }
        } catch (error) {
            console.error("Failed to check Stripe status");
        } finally {
            setStatusLoading(false);
        }
    };

    const handleRemove = async (id: string) => {
        setRemovingId(id);
        try {
            const res = await fetch(`/api/cart/${id}`, { method: "DELETE" });
            if (res.ok) {
                await refreshCart();
                toast({ title: "Removed", description: "Worker removed from cart." });
            } else {
                const data = await res.json();
                throw new Error(data.error || "Failed to remove item");
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to remove item.", variant: "destructive" });
        } finally {
            setRemovingId(null);
        }
    };

    // Remove multiple invalid items identified during validation
    const handleRemoveInvalidBatch = async (ids: string[]) => {
        setBatchRemoving(true);
        try {
            await Promise.all(ids.map(id => fetch(`/api/cart/${id}`, { method: "DELETE" })));
            await refreshCart();
            setValidationDialogOpen(false);
            setInvalidItems([]);
            toast({
                title: "Cart Updated",
                description: `Removed ${ids.length} unavailable worker${ids.length > 1 ? 's' : ''}.`,
            });
        } catch (error: any) {
            toast({ title: "Error", description: "Failed to remove some items.", variant: "destructive" });
        } finally {
            setBatchRemoving(false);
        }
    };

    // Pre-checkout validation gate
    const handleProceedToCheckout = async () => {
        if (stripeStatus && !stripeStatus.is_fully_onboarded) {
            toast({
                title: "Payment Setup Required",
                description: "Please complete your payment setup in Settings before booking.",
                variant: "destructive",
            });
            return;
        }

        setValidating(true);
        try {
            const res = await fetch("/api/cart/validate");
            const data = await res.json();

            if (!res.ok || !data.valid) {
                if (data.invalidItems && data.invalidItems.length > 0) {
                    setInvalidItems(data.invalidItems);
                    setValidationDialogOpen(true);
                } else {
                    toast({
                        title: "Validation Error",
                        description: data.error || data.errors?.[0] || "Could not proceed with checkout.",
                        variant: "destructive",
                    });
                }
                return;
            }

            // All items valid -> proceed to checkout
            router.push("/app/checkout");
        } catch (error: any) {
            toast({
                title: "Network Error",
                description: "Failed to validate cart items. Please check your connection and try again.",
                variant: "destructive",
            });
        } finally {
            setValidating(false);
        }
    };

    if (loading || statusLoading) {
        return (
            <div className="p-16 flex justify-center items-center">
                <Loader2 className="animate-spin h-8 w-8 text-primary" />
            </div>
        );
    }

    // Calculate total estimate using precise shift logic
    const totalEstimated = cartItems.reduce((sum, item: any) => {
        const isOngoing = item.booking_type === 'Long-Term' || item.booking_type === 'long';
        const rate = (item.hourly_rate || 0) * 1.30;

        let billableHours = item.shift_hours ? Number(item.shift_hours) : 8;
        if (item.shift_start_time && item.shift_end_time) {
            const [sh, sm] = item.shift_start_time.split(':').map(Number);
            const [eh, em] = item.shift_end_time.split(':').map(Number);
            if (!isNaN(sh) && !isNaN(eh)) {
                let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                if (elapsed <= 0) {
                    elapsed += 24 * 60; // Overnight shift spanning midnight
                }
                const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                const net = Math.max(0, elapsed - unpaid);
                billableHours = net > 0 ? (net / 60) : (item.shift_hours ? Number(item.shift_hours) : 8);
            }
        }

        if (isOngoing) {
            return sum + (5 * billableHours * rate);
        }

        const dates = Array.isArray(item.selected_dates) && item.selected_dates.length > 0 ? item.selected_dates : [];
        if (dates.length > 0) {
            const itemTotalHours = dates.reduce((hSum: number, dStr: string) => {
                const custom = item.shift_schedules?.[dStr];
                return hSum + (custom?.hours != null ? Number(custom.hours) : billableHours);
            }, 0);
            return sum + (itemTotalHours * rate);
        }

        const diffDays = Math.max(1, Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1);
        return sum + (diffDays * billableHours * rate);
    }, 0);

    return (
        <div className="w-full space-y-6 max-w-5xl mx-auto py-2">
            {showShiftsUpdatedAlert && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex items-center gap-2.5 text-xs font-semibold">
                    <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Affected Shifts have been updated. Please review the changes in the Cart.</span>
                </div>
            )}
            {cartItems.length === 0 ? (
                <div className="text-center py-20 border-2 border-dashed border-card-border rounded-2xl bg-gray-50/50">
                    <div className="h-14 w-14 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                        <Trash2 className="h-6 w-6" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-1">Your cart is empty</h3>
                    <p className="text-sm text-gray-500 mb-6 max-w-sm mx-auto">
                        Browse our verified marketplace to add tradespeople to your project team.
                    </p>
                    <Button asChild className="font-semibold shadow-sm">
                        <Link href="/app/marketplace">
                            <ShoppingCart className="h-4 w-4 mr-2" />
                            Browse Marketplace
                        </Link>
                    </Button>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Worker Cards List */}
                    <div className="space-y-4">
                        {cartItems.map((item) => (
                            <CartItemCard
                                key={item.id}
                                item={item}
                                onRemove={handleRemove}
                                removing={removingId === item.id}
                                onEditSchedule={(it) => setEditingItem(it)}
                            />
                        ))}
                    </div>

                    {/* Bottom Estimated Total & Checkout Action Banner */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-blue-50/40 p-6 rounded-2xl border border-blue-200/70 gap-4">
                        <div className="space-y-0.5">
                            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                                Estimated Total
                            </span>
                            <p className="text-3xl sm:text-4xl font-black text-[#1e3a8a]">
                                ${totalEstimated.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                            <p className="text-xs text-slate-500">
                                Your card will be authorized first and only charged after the Lending Company and Worker approve the Booking.
                            </p>
                        </div>

                        <div className="w-full sm:w-auto flex flex-col items-end gap-2">
                            {buyerCompliance && !buyerCompliance.isCompliant && (
                                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 flex items-center justify-between gap-3 max-w-md w-full">
                                    <div className="flex items-center gap-2">
                                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                                        <span>
                                            Action required: Missing active <strong>{buyerCompliance.missingTypes.join(" and ")}</strong> insurance.
                                        </span>
                                    </div>
                                    <Link 
                                        href="/app/settings?tab=insurance"
                                        className="shrink-0 font-semibold text-red-700 underline hover:text-red-900 text-xs"
                                    >
                                        Update Settings &rarr;
                                    </Link>
                                </div>
                            )}

                            {stripeStatus && !stripeStatus.is_fully_onboarded && (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2 max-w-sm">
                                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                                    <span>Complete payment setup in Settings before booking.</span>
                                </div>
                            )}

                            <Button
                                size="lg"
                                onClick={handleProceedToCheckout}
                                disabled={validating || (buyerCompliance !== null && !buyerCompliance.isCompliant) || (stripeStatus !== null && !stripeStatus.is_fully_onboarded)}
                                className={`w-full sm:w-auto h-12 px-8 text-base font-bold text-white shadow-md rounded-xl cursor-pointer ${
                                    (buyerCompliance && !buyerCompliance.isCompliant) || (stripeStatus && !stripeStatus.is_fully_onboarded)
                                        ? "bg-gray-400 hover:bg-gray-400 cursor-not-allowed"
                                        : "bg-[#1e3a8a] hover:bg-[#172554]"
                                }`}
                            >
                                {validating ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Validating Workers...
                                    </>
                                ) : (
                                    <>
                                        PROCEED TO CHECKOUT ({cartItems.length} WORKER{cartItems.length > 1 ? 'S' : ''})
                                        <ArrowRight className="ml-2 h-4 w-4" />
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Validation Dialog for Missing/Deactivated Workers or Companies */}
            <CartValidationDialog
                open={validationDialogOpen}
                onClose={() => setValidationDialogOpen(false)}
                invalidItems={invalidItems}
                onRemoveInvalid={handleRemoveInvalidBatch}
                onEditItem={(cartItemId) => {
                    const target = cartItems.find((i: any) => i.id === cartItemId);
                    setValidationDialogOpen(false);
                    if (target) setEditingItem(target);
                }}
                removing={batchRemoving}
            />

            {/* Edit Scheduled Dates Modal */}
            <EditScheduleModal
                open={!!editingItem}
                onClose={() => setEditingItem(null)}
                cartItem={editingItem}
                onSaveSuccess={async () => {
                    await refreshCart();
                    toast({
                        title: "Schedule Updated",
                        description: "Worker scheduled dates have been updated.",
                    });
                }}
            />
        </div>
    );
}
