"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ShieldOff } from "lucide-react";

export default function DeactivatedPage() {
    return (
        <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-gray-900 px-4">
            {/* Full Screen Background Image */}
            <div
                className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1541888946425-d81bb19240f5?q=80&w=2070&auto=format&fit=crop')] bg-cover bg-center"
            />
            {/* Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/60 to-blue-900/40" />

            {/* Content */}
            <div className="relative z-10 w-full max-w-md mx-auto">
                <div className="bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl p-8 rounded-2xl ring-1 ring-white/5 text-center">
                    <div className="mb-6 flex justify-center">
                        <div className="h-16 w-16 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20">
                            <ShieldOff className="w-8 h-8 text-red-400" />
                        </div>
                    </div>

                    <h2 className="text-2xl font-bold text-white tracking-tight mb-3">
                        Account Deactivated
                    </h2>

                    <p className="text-sm text-gray-300 mb-2 leading-relaxed">
                        Your account has been deactivated and you no longer have access to SmartBench.
                    </p>

                    <p className="text-sm text-gray-400 mb-8 leading-relaxed">
                        If you believe this is an error, please contact your company administrator.
                        If you&apos;d like to start a new company on SmartBench, sign back in and
                        you&apos;ll be guided through the process.
                    </p>

                    <Button
                        asChild
                        className="w-full h-12 bg-white hover:bg-gray-100 text-gray-900 font-semibold text-base shadow-lg transition-all"
                    >
                        <Link href="/login">
                            Back to Sign In
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    );
}
