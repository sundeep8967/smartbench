"use client";

import { useEffect } from "react";

export function SwRegister({ onSyncMessage }: { onSyncMessage?: () => void }) {
    useEffect(() => {
        if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
            return;
        }
        navigator.serviceWorker.register("/sw.js").catch(() => {
            // Non-blocking in dev or unsupported contexts
        });

        const handleMessage = (event: MessageEvent) => {
            if (event.data?.type === "SYNC_TIME_CLOCK_EVENTS") {
                onSyncMessage?.();
            }
        };
        navigator.serviceWorker.addEventListener("message", handleMessage);
        return () => {
            navigator.serviceWorker.removeEventListener("message", handleMessage);
        };
    }, [onSyncMessage]);

    return null;
}
