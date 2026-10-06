"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ArrowRight } from "lucide-react";
import Link from "next/link";

interface Step5SuccessProps {
    bookingResults: any[];
}

export function CheckoutStep5Success({ bookingResults }: Step5SuccessProps) {
    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <div className="flex flex-col gap-6">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 size={36} />
                </div>

                <div className="space-y-2">
                    <h2 className="text-2xl font-black text-gray-900">
                        Pre-Authorization Placed &amp; Dispatched!
                    </h2>
                    <p className="text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
                        Your card pre-authorization hold has been secured. Booking requests have been dispatched to the Lending Companies with a <strong>60-minute SLA window</strong>.
                    </p>
                </div>

                <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-700 max-w-md mx-auto space-y-2 text-left">
                    <p className="font-bold text-gray-900">What happens next?</p>
                    <ul className="space-y-1.5 list-disc pl-4 text-gray-600">
                        <li>Lenders will review and confirm their worker availability within their SLA business hours.</li>
                        <li>Funds are captured <strong>only</strong> for workers accepted by the Lending Company.</li>
                        <li>Any declined or timed-out requests will have their pre-authorization hold released immediately.</li>
                        <li>You will receive notifications and timesheets will automatically activate upon confirmation.</li>
                    </ul>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Button asChild className="h-11 px-6 bg-[#1e3a8a] hover:bg-[#172554] text-white font-bold rounded-xl text-xs">
                        <Link href="/app/dashboard">
                            Go to Dashboard <ArrowRight size={14} className="ml-1.5" />
                        </Link>
                    </Button>
                    <Button variant="outline" asChild className="h-11 px-6 text-xs font-semibold rounded-xl">
                        <Link href="/app/marketplace">
                            Browse Marketplace
                        </Link>
                    </Button>
                </div>
            </div>
        </Card>
    );
}
