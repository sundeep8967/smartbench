import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Lock, ArrowLeft } from "lucide-react";

export default function BetaAccessPage() {
    return (
        <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-gray-900">
            {/* Full Screen Background Image */}
            <div
                className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1541888946425-d81bb19240f5?q=80&w=2070&auto=format&fit=crop')] bg-cover bg-center"
            />
            {/* Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-black/90 via-black/80 to-blue-900/60" />

            <div className="relative z-10 w-full max-w-md mx-auto px-4">
                <div className="bg-black/60 backdrop-blur-2xl border border-white/10 shadow-2xl p-10 rounded-3xl text-center ring-1 ring-white/5">
                    <div className="mx-auto h-16 w-16 bg-amber-500/20 rounded-full flex items-center justify-center mb-6 border border-amber-500/30">
                        <Lock className="h-8 w-8 text-amber-400" />
                    </div>
                    
                    <h1 className="text-3xl font-bold text-white tracking-tight mb-4">
                        Private Beta
                    </h1>
                    
                    <p className="text-gray-300 text-base leading-relaxed mb-8">
                        SmartBench is currently in a closed private beta. Access is strictly limited to invited users only while we prepare for our public launch.
                    </p>

                    <p className="text-sm text-gray-400 mb-8">
                        If you believe you should have access or want to join the waitlist, please reach out to our team.
                    </p>

                    <div className="flex flex-col gap-4">
                        <Link href="/login" className="w-full">
                            <Button 
                                variant="outline" 
                                className="w-full h-12 border-white/10 text-white bg-white/5 hover:bg-white/10 hover:text-white text-base flex items-center gap-2 transition-all"
                            >
                                <ArrowLeft size={18} />
                                Back to Login
                            </Button>
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
