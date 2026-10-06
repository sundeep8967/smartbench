"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Lock, ArrowLeft, ArrowRight, Loader2, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";
import { CheckoutStripeProvider } from "@/components/checkout/stripe-checkout-form";

interface Step4LegalPaymentProps {
    cartItems: any[];
    projectAssignments: Record<string, any>;
    totalAmount: number;
    paymentMethodId: string | null;
    onSelectPaymentMethod: (pmId: string) => void;
    savedPaymentMethods: any[];
    onConfirmBooking: () => Promise<void>;
    processing: boolean;
    onBack: () => void;
}

export function CheckoutStep4LegalPayment({
    cartItems,
    projectAssignments,
    totalAmount,
    paymentMethodId,
    onSelectPaymentMethod,
    savedPaymentMethods,
    onConfirmBooking,
    processing,
    onBack,
}: Step4LegalPaymentProps) {
    // Individual SWO agreement state per worker: { [workerId]: boolean }
    const [swoAgreedMap, setSwoAgreedMap] = useState<Record<string, boolean>>(() => {
        const init: Record<string, boolean> = {};
        cartItems.forEach(i => { init[i.id] = false; });
        return init;
    });

    const [masterTermsAgreed, setMasterTermsAgreed] = useState(false);
    const [useNewCard, setUseNewCard] = useState(savedPaymentMethods.length === 0);

    const allSwoAgreed = cartItems.every(i => swoAgreedMap[i.id] === true);
    const canAuthorize = allSwoAgreed && masterTermsAgreed && Boolean(paymentMethodId) && !processing;

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex flex-col gap-6">
                <div>
                    <h2 className="text-xl font-extrabold text-gray-900">
                        4. Secondment Work Orders &amp; Payment Authorization
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">
                    Review individual worker secondment addendums and execute pre-authorization hold.
                </p>
            </div>

            {/* SECTION A: SECONDMENT AGREEMENTS */}
            <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-blue-900 text-white font-black text-[11px] flex items-center justify-center">
                            A
                        </span>
                        <h3 className="text-xs font-black uppercase tracking-wider text-gray-900">
                            SECTION A: SECONDMENT AGREEMENTS
                        </h3>
                    </div>
                    <span className="text-[11px] font-bold bg-gray-100 text-gray-700 px-2.5 py-0.5 rounded-full border border-gray-200">
                        {cartItems.length} Order{cartItems.length > 1 ? 's' : ''} Required
                    </span>
                </div>
                <p className="text-xs text-gray-500">
                    Individual agreements govern each worker placement.
                </p>

                {/* Per-Worker SWO Cards */}
                <div className="space-y-5">
                    {cartItems.map((item, idx) => {
                        const swoNum = idx + 1;
                        const fullName = item.employee_user?.full_name || 'Worker';
                        const lenderName = item.lender_company?.name || `${fullName.split(' ')[0]}'s Lending Partner` || "Lending Company";
                        const assignment = projectAssignments[item.id];
                        const projectName = assignment?.projectName || "Assigned Site";
                        const isOngoing = item.booking_type === 'Long-Term' || item.booking_type === 'long';

                        const startDateStr = new Date(item.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                        const endDateStr = new Date(item.end_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                        const formatTime12 = (t?: string | null) => {
                            if (!t) return null;
                            const [hStr, mStr] = t.split(':');
                            const h = parseInt(hStr, 10);
                            const m = mStr || '00';
                            if (isNaN(h)) return null;
                            const ampm = h >= 12 ? 'PM' : 'AM';
                            const h12 = h % 12 === 0 ? 12 : h % 12;
                            return `${String(h12).padStart(2, '0')}:${m.slice(0, 2)} ${ampm}`;
                        };
                        const shiftWindowStr = (item.shift_start_time && item.shift_end_time)
                            ? `${formatTime12(item.shift_start_time)} - ${formatTime12(item.shift_end_time)}`
                            : "07:00 AM - 03:30 PM";

                        let billableHrs = 8;
                        if (item.shift_start_time && item.shift_end_time) {
                            const [sh, sm] = item.shift_start_time.split(':').map(Number);
                            const [eh, em] = item.shift_end_time.split(':').map(Number);
                            if (!isNaN(sh) && !isNaN(eh)) {
                                const elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                                const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                                billableHrs = Math.max(0, elapsed - unpaid) / 60 || 8;
                            }
                        }

                        const scheduleSpan = isOngoing 
                            ? `Ongoing starting ${startDateStr} with standard 3-day recall; Shift: ${shiftWindowStr} (${billableHrs} billable hrs/shift)` 
                            : `${startDateStr} - ${endDateStr}; Shift: ${shiftWindowStr} (${billableHrs} billable hrs/shift)`;

                        return (
                            <div
                                key={item.id}
                                className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-extrabold uppercase bg-blue-100 text-blue-900 px-2 py-0.5 rounded border border-blue-200">
                                        SWO #{swoNum}
                                    </span>
                                    <h4 className="text-xs font-extrabold text-gray-900">
                                        SWO #{swoNum}: {fullName} <span className="font-normal text-gray-500">| Lender: {lenderName}</span>
                                    </h4>
                                </div>

                                {/* Statutory Secondment Text in Monospace / Italic Box */}
                                <div className="p-3.5 rounded-xl bg-white border border-gray-200 text-[11px] font-mono italic text-gray-700 leading-relaxed">
                                    &quot;This Secondment Addendum is executed pursuant to Minn. Stat. § 176.061 and the Minnesota Loaned Servant Doctrine. {lenderName} (&apos;Lending Employer&apos;) agrees to assign {fullName} (&apos;Seconded Employee&apos;) to the Borrowing Employer for {projectName} ({scheduleSpan}). Borrowing Employer exercises operational direction and on-site safety supervision over the day-to-day tasks while Lending Employer maintains payroll, statutory workers&apos; compensation, and W-2 employer status. Parties mutually waive non-contractual indemnity claims in accordance with the SmartBench Master Secondment Framework.&quot;
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1">
                                    <span>Governing Law: <strong>State of Minnesota</strong></span>
                                    <a
                                        href="/sample-swo.pdf"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-primary hover:underline font-semibold"
                                    >
                                        <span>Download Full PDF (8 pages)</span>
                                        <ExternalLink size={12} />
                                    </a>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Agreement Checkboxes */}
                <div className="p-4 bg-blue-50/40 rounded-2xl border border-blue-200/60 space-y-3">
                    {cartItems.map((item, idx) => {
                        const swoNum = idx + 1;
                        const fullName = item.employee_user?.full_name || 'Worker';
                        return (
                            <div key={item.id} className="flex items-center gap-2.5">
                                <Checkbox
                                    id={`swo-check-${item.id}`}
                                    checked={Boolean(swoAgreedMap[item.id])}
                                    onCheckedChange={(checked) => setSwoAgreedMap(prev => ({ ...prev, [item.id]: checked as boolean }))}
                                />
                                <label
                                    htmlFor={`swo-check-${item.id}`}
                                    className="text-xs font-semibold text-gray-900 cursor-pointer select-none"
                                >
                                    I agree to <strong>SWO #{swoNum} ({fullName})</strong>
                                </label>
                            </div>
                        );
                    })}

                    <div className="flex items-center gap-2.5 pt-1 border-t border-blue-200/40">
                        <Checkbox
                            id="master-terms-check"
                            checked={masterTermsAgreed}
                            onCheckedChange={(checked) => setMasterTermsAgreed(checked as boolean)}
                        />
                        <label
                            htmlFor="master-terms-check"
                            className="text-xs font-semibold text-gray-900 cursor-pointer select-none"
                        >
                            I accept the <a href="/terms" target="_blank" className="text-primary underline">SmartBench Master Secondment Terms</a> &amp; Privacy Policy
                        </label>
                    </div>
                </div>
            </div>

            {/* SECTION B: PAYMENT METHOD */}
            <div className="space-y-4 pt-4 border-t border-gray-100">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                    <span className="w-5 h-5 rounded bg-blue-900 text-white font-black text-[11px] flex items-center justify-center">
                        B
                    </span>
                    <h3 className="text-xs font-black uppercase tracking-wider text-gray-900">
                        SECTION B: PAYMENT METHOD
                    </h3>
                </div>
                <p className="text-xs text-gray-500">
                    Enter card details to place an authorization hold. Encrypted by Stripe.
                </p>

                {/* Saved Cards Picker */}
                {savedPaymentMethods.length > 0 && !useNewCard ? (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {savedPaymentMethods.map((pm) => (
                                <div
                                    key={pm.id}
                                    onClick={() => onSelectPaymentMethod(pm.id)}
                                    className={`p-4 rounded-xl border cursor-pointer flex items-center gap-3 transition-all ${
                                        paymentMethodId === pm.id
                                            ? "border-[#1e3a8a] bg-blue-50/50 ring-1 ring-[#1e3a8a]"
                                            : "border-gray-200 bg-white hover:border-gray-300"
                                    }`}
                                >
                                    <CreditCard size={20} className="text-gray-600 shrink-0" />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-gray-900 capitalize">
                                            {pm.brand} •••• {pm.last4}
                                        </p>
                                        <p className="text-[10px] text-gray-500">Expires {pm.exp_month}/{pm.exp_year}</p>
                                    </div>
                                    {paymentMethodId === pm.id && (
                                        <div className="w-4 h-4 rounded-full bg-[#1e3a8a] flex items-center justify-center text-white text-[10px]">
                                            ✓
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={() => setUseNewCard(true)}
                            className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                            + Use a different card
                        </button>
                    </div>
                ) : (
                    /* Stripe Elements Provider */
                    <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-3">
                        <CheckoutStripeProvider
                            onSuccess={(newPmId: string) => {
                                onSelectPaymentMethod(newPmId);
                                setUseNewCard(false);
                            }}
                        />
                        {savedPaymentMethods.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setUseNewCard(false)}
                                className="text-xs font-semibold text-gray-600 hover:underline cursor-pointer block pt-2"
                            >
                                ← Use a saved payment method
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Authorize & Dispatch Button */}
            <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
                <Button
                    variant="outline"
                    onClick={onBack}
                    disabled={processing}
                    className="h-12 px-5 text-xs font-semibold rounded-xl cursor-pointer w-full sm:w-auto"
                >
                    <ArrowLeft size={14} className="mr-1.5" /> Back
                </Button>

                <Button
                    size="lg"
                    disabled={!canAuthorize}
                    onClick={onConfirmBooking}
                    className="w-full sm:w-auto h-12 px-8 bg-[#1e3a8a] hover:bg-[#172554] text-white font-extrabold text-sm rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                    {processing ? (
                        <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Processing Authorization...</span>
                        </>
                    ) : (
                        <>
                            <Lock size={15} />
                            <span>AUTHORIZE ${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} &amp; DISPATCH REQUESTS</span>
                            <ArrowRight size={15} />
                        </>
                    )}
                </Button>
            </div>
            </div>
        </Card>
    );
}
