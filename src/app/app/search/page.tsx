"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { Search, MapPin, Briefcase, BadgeCheck } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/lib/contexts/CartContext";

interface Worker {
    id: string; // Worker Profile ID
    user_id: string;
    trade: string;
    skills: string[]; // parsed from JSON
    user: {
        full_name: string;
        email: string;
    };
    hourly_rate: number;
    distance_miles: number;
}

export default function WorkerSearchPage() {
    const searchParams = useSearchParams();
    const projectId = searchParams.get('projectId');
    const router = useRouter();
    const { toast } = useToast();
    const { cartItems, refreshCart } = useCart();

    const [workers, setWorkers] = useState<Worker[]>([]);
    const [loading, setLoading] = useState(true);
    const [addingToCart, setAddingToCart] = useState<string | null>(null);

    useEffect(() => {
        fetchWorkers();
    }, []);

    const fetchWorkers = async () => {
        try {
            const res = await fetch("/api/employees/available");
            if (res.ok) {
                const data = await res.json();
                setWorkers(data?.workers || data);
            }
        } catch (error) {
            console.error("Failed to fetch workers", error);
        } finally {
            setLoading(false);
        }
    };

    const handleAddToCart = async (worker: Worker) => {
        setAddingToCart(worker.id);
        try {
            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    worker_id: worker.user_id,
                    hourly_rate: worker.hourly_rate,
                    start_date: new Date().toISOString(),
                    end_date: new Date(Date.now() + 86400000 * 5).toISOString() // +5 days
                })
            });

            if (!res.ok) {
                const error = await res.json();
                throw new Error(error.error);
            }

            toast({ 
                title: "Success", 
                description: "Worker added to cart.",
                action: <ToastAction altText="Go to cart" onClick={() => router.push('/app/cart')}>Go to cart</ToastAction>
            });
            await refreshCart();
            if (projectId) {
                // Optional: Redirect back or stay to add more
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setAddingToCart(null);
        }
    };

    return (
        <div className="w-full space-y-dynamic">
            <div className="flex justify-between items-center">


                {projectId && (
                    <div className="flex gap-2">
                        <Button variant="outline" asChild>
                            <Link href="/app/cart">View Cart</Link>
                        </Button>
                        <Button variant="outline" onClick={() => router.push(`/app/projects/${projectId}`)}>
                            Back to Project
                        </Button>
                    </div>
                )}
            </div>

            <div className="flex gap-4">
                <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input type="search" placeholder="Search by trade, skill, or name..." className="pl-8" />
                </div>
                <Button>Search</Button>
            </div>

            {loading ? (
                <div>Loading workers...</div>
            ) : (
                <div className="grid gap-dynamic" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                    {workers.map((worker) => {
                        const isInCart = cartItems.some(item => item.employee_id === worker.user_id);
                        return (
                        <Card key={worker.id} className="overflow-hidden">
                            <CardHeader className="bg-muted/50 pb-4">
                                <div className="flex justify-between items-start">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                                            {worker.user.full_name ? worker.user.full_name[0] : 'U'}
                                        </div>
                                        <div>
                                            <CardTitle className="text-base">{worker.user.full_name}</CardTitle>
                                            <div className="text-sm text-muted-foreground flex items-center">
                                                <MapPin className="h-3 w-3 mr-1" />
                                                {worker.distance_miles} miles away
                                            </div>
                                        </div>
                                    </div>
                                    <Badge variant="secondary">${worker.hourly_rate}/hr</Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4">
                                <div className="space-y-4">
                                    <div>
                                        <div className="text-sm font-medium mb-1 flex items-center">
                                            <Briefcase className="h-3 w-3 mr-1" />
                                            {worker.trade}
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {Array.isArray(worker.skills) && worker.skills.length > 0 ? worker.skills.map((s, i) => {
                                                const label = typeof s === 'string' ? s : (s as any)?.name ?? '';
                                                return label ? (
                                                    <Badge key={`${label}-${i}`} variant="outline" className="text-xs">{label}</Badge>
                                                ) : null;
                                            }) : (
                                                <span className="text-xs text-muted-foreground">No specific skills listed</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter className="bg-muted/10">
                                <Button className="w-full" onClick={() => handleAddToCart(worker)}
                                    disabled={!!addingToCart || isInCart}
                                    variant={isInCart ? "outline" : "default"}
                                >
                                    {addingToCart === worker.id ? (
                                        "Adding..."
                                    ) : isInCart ? (
                                        <span className="flex items-center gap-1.5 text-green-600 font-semibold">
                                            <BadgeCheck size={16} /> Already in Cart
                                        </span>
                                    ) : (
                                        "Add to Cart"
                                    )}
                                </Button>
                            </CardFooter>
                        </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
