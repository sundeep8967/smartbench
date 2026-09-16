"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DeactivatedPage() {
    const router = useRouter();

    useEffect(() => {
        // Automatically redirect to /reactivate where the user can choose to reactivate or start fresh
        router.replace("/reactivate");
    }, [router]);

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-gray-900 text-white">
            <p className="text-gray-400">Redirecting to account options...</p>
        </div>
    );
}
