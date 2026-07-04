"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, Trash2, ArrowRight, BadgeCheck, AlertTriangle, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { CartItem } from "@/types";
import { useCart } from "@/lib/contexts/CartContext";

export default function CartPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { cartItems, loading, refreshCart } = useCart();
    const [checkingOut, setCheckingOut] = useState(false);
    // Track shift times per cart item id — { [itemId]: { start: string, end: string } }
    const [shiftTimes, setShiftTimes] = useState<Record<string, { start: string; end: string }>>({});
    const [savingShiftTime, setSavingShiftTime] = useState<string | null>(null);
    
    // Stripe status gate
    const [stripeStatus, setStripeStatus] = useState<any>(null);
    const [statusLoading, setStatusLoading] = useState(true);

    useEffect(() => {
        refreshCart();
        fetchStripeStatus();
    }, [refreshCart]);

    // Initialise shiftTimes from cart items (in case user returns to cart)
    useEffect(() => {
        if (cartItems.length > 0) {
            setShiftTimes(prev => {
                const next = { ...prev };
                for (const item of cartItems) {
                    if (!next[item.id]) {
                        next[item.id] = {
                            start: (item as any).shift_start_time?.slice(0, 5) ?? '',
                            end: (item as any).shift_end_time?.slice(0, 5) ?? '',
                        };
                    }
                }
                return next;
            });
        }
    }, [cartItems]);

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
        try {
            const res = await fetch(`/api/cart/${id}`, { method: "DELETE" });
            if (res.ok) {
                await refreshCart();
                toast({ title: "Removed", description: "Item removed from cart." });
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to remove item.", variant: "destructive" });
        }
    };

    // Save shift times to the cart item via PATCH (called on blur)
    const handleShiftTimeBlur = async (itemId: string) => {
        const times = shiftTimes[itemId];
        if (!times) return;
        setSavingShiftTime(itemId);
        try {
            await fetch(`/api/cart/${itemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    shift_start_time: times.start || null,
                    shift_end_time: times.end || null,
                }),
            });
        } catch {
            // Non-blocking — shift times are optional
        } finally {
            setSavingShiftTime(null);
        }
    };

    const handleCheckout = () => {
        // Navigate to the checkout page where the user can confirm details and pay
        // We do not call the API here directly anymore, we let the CheckoutPage handle the final booking
        router.push("/dashboard/checkout");
    };

    if (loading || statusLoading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;

    const totalEstimated = cartItems.reduce((sum, item) => {
        // Estimate 40 hours per week or based on dates
        const start = new Date(item.start_date);
        const end = new Date(item.end_date);
        const diffTime = Math.abs(end.getTime() - start.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        const hours = diffDays * 8;
        return sum + (item.hourly_rate * 1.30 * hours);
    }, 0);

    return (
        <div className="w-full space-y-dynamic">

            {cartItems.length === 0 ? (
                <div className="text-center py-16 border-2 border-dashed border-card-border rounded-lg bg-gray-50/50">
                    <div className="h-12 w-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Trash2 className="h-6 w-6 text-text-tertiary" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900">Your cart is empty</h3>
                    <p className="text-text-secondary mb-6 max-w-sm mx-auto">Looks like you haven't added any employees to your team yet.</p>
                    <Button className="mx-auto flex items-center w-fit" asChild>
                        <Link href="/dashboard/marketplace"><ShoppingCart className="h-4 w-4 mr-2" />Browse Marketplace</Link>
                    </Button>
                </div>
            ) : (
                <div className="space-y-6">
                    {cartItems.map((item) => {
                        const fullName = (item as any).employee_user?.full_name || 'Employee';
                        const parts = fullName.split(' ');
                        const maskedName = parts[0] + (parts[1] ? ` ${parts[1][0]}.` : '');
                        const initials = fullName.charAt(0) || 'E';

                        return (
                            <Card key={item.id} className="overflow-hidden" noPadding>
                                <CardHeader className="bg-gray-50/50 border-b border-card-border p-[25px]">
                                    <div className="flex justify-between items-start">
                                        <div className="flex gap-4">
                                            <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg border border-white shadow-sm">
                                                {initials}
                                            </div>
                                            <div>
                                                <CardTitle className="text-xl">{maskedName}</CardTitle>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <BadgeCheck size={16} className="text-green-500 fill-green-50" />
                                                    <span className="text-sm font-medium text-text-secondary filter blur-[3px] select-none" title="Revealed at checkout" style={{ pointerEvents: 'none' }}>
                                                        Verified Company
                                                    </span>
                                                    <span className="text-xs text-slate-400">🔒 Revealed at checkout</span>
                                                </div>
                                            </div>
                                        </div>
                                    <Button variant="ghost" size="sm" onClick={() => handleRemove(item.id)} className="text-red-500 hover:text-red-700 hover:bg-red-50">
                                        <Trash2 className="h-4 w-4 mr-2" />
                                        Remove
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-[25px] space-y-5">
                                <div className="grid gap-6 text-sm" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
                                    <div className="space-y-1">
                                        <span className="text-text-secondary text-xs tracking-wider font-semibold">Role & Rate</span>
                                        <p className="font-medium text-gray-900">{(item as any).employee_profile?.trade || 'General Labor'}</p>
                                        <p className="text-text-tertiary">${(item.hourly_rate * 1.30).toFixed(2)}/hr <span className="text-[10px] text-text-tertiary font-medium">(All-inclusive)</span></p>
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-text-secondary text-xs tracking-wider font-semibold">Duration</span>
                                        <p className="font-medium text-gray-900">{new Date(item.start_date).toLocaleDateString()} - {new Date(item.end_date).toLocaleDateString()}</p>
                                        <p className="text-text-tertiary">Est. 40 hrs/week</p>
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-text-secondary text-xs tracking-wider font-semibold">Assignment</span>
                                        <p className="font-medium text-gray-900">Direct Hire</p>
                                    </div>
                                </div>

                                {/* ── Shift Times ── */}
                                <div className="border-t border-card-border pt-4">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-semibold text-text-secondary tracking-wider">DAILY SHIFT HOURS <span className="font-normal text-text-tertiary">(optional)</span></span>
                                        {(() => {
                                            const t = shiftTimes[item.id];
                                            if (t?.start && t?.end) {
                                                const [sh, sm] = t.start.split(':').map(Number);
                                                const [eh, em] = t.end.split(':').map(Number);
                                                const hrs = ((eh * 60 + em) - (sh * 60 + sm)) / 60;
                                                if (hrs > 0) return (
                                                    <span className="text-xs font-medium text-primary bg-primary/5 border border-primary/20 px-2 py-0.5 rounded-full">
                                                        {hrs.toFixed(1)}h shift
                                                    </span>
                                                );
                                            }
                                            return null;
                                        })()}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-[11px] text-text-tertiary font-medium">Start Time</label>
                                            <input
                                                type="time"
                                                value={shiftTimes[item.id]?.start ?? ''}
                                                onChange={e => setShiftTimes(prev => ({ ...prev, [item.id]: { ...prev[item.id], start: e.target.value } }))}
                                                onBlur={() => handleShiftTimeBlur(item.id)}
                                                className="w-full border border-card-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[11px] text-text-tertiary font-medium">End Time</label>
                                            <input
                                                type="time"
                                                value={shiftTimes[item.id]?.end ?? ''}
                                                onChange={e => setShiftTimes(prev => ({ ...prev, [item.id]: { ...prev[item.id], end: e.target.value } }))}
                                                onBlur={() => handleShiftTimeBlur(item.id)}
                                                className="w-full border border-card-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[11px] text-text-tertiary mt-1.5">
                                        {savingShiftTime === item.id ? '✓ Saving...' : 'Sets the worker\'s timesheet access window (1h before start → 4h after end).'}
                                    </p>
                                </div>
                            </CardContent>
                            </Card>
                        );
                    })}

                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-primary/5 p-[25px] rounded-lg border border-primary/20 gap-4">
                        <div>
                            <p className="text-primary font-medium">Estimated Total (Weekly)</p>
                            <p className="text-3xl font-bold text-primary">${totalEstimated.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                            <p className="text-primary text-xs">Excludes applicable taxes</p>
                        </div>
                        <div className="w-full md:w-auto flex flex-col items-end gap-3">
                            {stripeStatus && !stripeStatus.is_fully_onboarded && (
                                <div className="bg-orange-50 text-orange-800 p-3 rounded-md border border-orange-200 flex items-start text-sm max-w-sm md:text-right">
                                    <AlertTriangle className="h-5 w-5 mr-2 shrink-0 text-orange-600 md:hidden" />
                                    <div className="flex-1">
                                        <span className="font-bold block mb-0.5 text-orange-900">Stripe Setup Required</span>
                                        You must complete your Stripe identity verification and payment setup before you can book employees. Please visit Settings.
                                    </div>
                                    <AlertTriangle className="h-5 w-5 ml-2 shrink-0 text-orange-600 hidden md:block" />
                                </div>
                            )}
                            <Button size="lg" onClick={handleCheckout} disabled={stripeStatus && !stripeStatus.is_fully_onboarded} className="w-full md:w-auto h-12 md:px-8 text-lg shadow-lg shadow-primary/20 disabled:bg-gray-400 disabled:shadow-none" >
                                Proceed to Checkout <ArrowRight className="ml-2 h-5 w-5" />
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
