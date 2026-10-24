"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useAuth } from "@/lib/contexts/AuthContext";

type CartItem = {
    id: string;
    employee_id: string;
    [key: string]: any;
};

type CartContextType = {
    cartItems: CartItem[];
    cartCount: number;
    refreshCart: () => Promise<void>;
    loading: boolean;
    companyId: string | null;
};

const CartContext = createContext<CartContextType>({
    cartItems: [],
    cartCount: 0,
    refreshCart: async () => { },
    loading: false,
    companyId: null,
});

export const useCart = () => useContext(CartContext);

export function CartProvider({ children }: { children: React.ReactNode }) {
    const { user, hasCompletedOnboarding, companyId } = useAuth();
    const [cartItems, setCartItems] = useState<CartItem[]>([]);
    const [loading, setLoading] = useState(false);

    const cartCount = cartItems.length;

    const refreshCart = useCallback(async (signal?: AbortSignal) => {
        if (!user || !hasCompletedOnboarding) {
            setCartItems([]);
            return;
        }

        try {
            setLoading(true);
            const res = await fetch("/api/cart", { signal });
            if (res.ok) {
                const data = await res.json();
                setCartItems(Array.isArray(data) ? data : []);
            }
        } catch (error: any) {
            if (error?.name === 'AbortError') return;
            console.error("Failed to fetch cart items:", error);
        } finally {
            setLoading(false);
        }
    }, [user, hasCompletedOnboarding]);

    useEffect(() => {
        const controller = new AbortController();
        refreshCart(controller.signal);
        return () => controller.abort();
    }, [refreshCart]);

    return (
        <CartContext.Provider value={{ cartItems, cartCount, refreshCart, loading, companyId }}>
            {children}
        </CartContext.Provider>
    );
}
