"use client";

import React, { useEffect, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
    Printer,
    Download,
    CheckCircle,
    Building2,
    HardHat,
    ShieldCheck,
    Calendar,
    MapPin,
    ArrowDownRight,
    ArrowUpRight,
    Loader2
} from "lucide-react";

interface ReceiptModalProps {
    bookingId: string | null;
    isOpen: boolean;
    onClose: () => void;
}

export function ReceiptModal({ bookingId, isOpen, onClose }: ReceiptModalProps) {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen || !bookingId) {
            setData(null);
            setError(null);
            return;
        }

        let isMounted = true;
        setLoading(true);
        setError(null);

        fetch(`/api/receipts/${bookingId}`)
            .then((res) => {
                if (!res.ok) throw new Error("Failed to load receipt details");
                return res.json();
            })
            .then((json) => {
                if (isMounted) setData(json);
            })
            .catch((err) => {
                if (isMounted) setError(err.message);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [isOpen, bookingId]);

    const handlePrint = () => {
        window.print();
    };

    const isBorrower = data?.receiptType === 'BORROWER_INVOICE' || data?.viewerRole === 'BORROWER';

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0 border-card-border bg-white print:max-w-full print:p-0 print:border-none print:shadow-none">
                {loading ? (
                    <div className="py-24 flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        <p className="text-sm font-medium text-text-secondary">Generating Official Receipt...</p>
                    </div>
                ) : error ? (
                    <div className="p-8 text-center space-y-4">
                        <div className="h-12 w-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                            ✕
                        </div>
                        <p className="text-sm font-semibold text-gray-900">{error}</p>
                        <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
                    </div>
                ) : data ? (
                    <div className="p-6 md:p-8 space-y-6">
                        {/* Header Actions (hidden in print) */}
                        <div className="flex items-center justify-between border-b border-gray-100 pb-4 print:hidden">
                            <div className="flex items-center space-x-2">
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                                    isBorrower ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}>
                                    {isBorrower ? 'Tax Invoice & Receipt' : 'Settlement Remittance Advice'}
                                </span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-green-100 text-green-800">
                                    ✓ PAID
                                </span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5 text-xs font-semibold">
                                    <Printer size={14} /> Print / PDF
                                </Button>
                            </div>
                        </div>

                        {/* Document Title Header */}
                        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-xl tracking-tight text-gray-950 font-oswald uppercase">
                                        Smart<span className="text-primary">Bench</span>
                                    </span>
                                    <span className="text-xs text-text-tertiary">| B2B Labor Secondment</span>
                                </div>
                                <h1 className="text-xl font-bold text-gray-900 mt-2">
                                    {isBorrower ? 'Labor Secondment Tax Invoice' : 'Payout Remittance Statement'}
                                </h1>
                                <p className="text-xs text-text-secondary mt-0.5">
                                    Receipt No: <span className="font-mono font-bold text-gray-900">{data.receiptNumber}</span>
                                </p>
                            </div>

                            <div className="text-left sm:text-right text-xs space-y-1 text-text-secondary">
                                <p><span className="font-medium text-gray-700">Issue Date:</span> {new Date(data.issueDate).toLocaleDateString('en-US', { dateStyle: 'medium' })}</p>
                                <p><span className="font-medium text-gray-700">Stripe Ref:</span> <span className="font-mono">{data.paymentDetails.stripePaymentIntentId}</span></p>
                                <p><span className="font-medium text-gray-700">Booking ID:</span> <span className="font-mono">{data.bookingId}</span></p>
                            </div>
                        </div>

                        {/* Parties Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-gray-50/80 border border-gray-100 text-xs">
                            <div>
                                <p className="font-bold text-gray-900 uppercase tracking-wider text-[11px] mb-1">
                                    {isBorrower ? 'Billed To (Borrowing Contractor):' : 'Borrower Host:'}
                                </p>
                                <p className="font-semibold text-gray-950 text-sm">{data.borrower.name}</p>
                                {data.borrower.address && <p className="text-gray-600 mt-0.5">{data.borrower.address}</p>}
                                <p className="text-gray-600">{data.borrower.city ? `${data.borrower.city}, ` : ''}{data.borrower.state} {data.borrower.zip}</p>
                                {data.borrower.email && <p className="text-gray-500 mt-1">Billing: {data.borrower.email}</p>}
                            </div>

                            <div>
                                <p className="font-bold text-gray-900 uppercase tracking-wider text-[11px] mb-1">
                                    {isBorrower ? 'Lending Contractor (Provider):' : 'Remitted To (Lending Contractor):'}
                                </p>
                                <p className="font-semibold text-gray-950 text-sm">{data.lender.name}</p>
                                {data.lender.address && <p className="text-gray-600 mt-0.5">{data.lender.address}</p>}
                                <p className="text-gray-600">{data.lender.city ? `${data.lender.city}, ` : ''}{data.lender.state} {data.lender.zip}</p>
                                <p className="text-emerald-700 font-medium mt-1">Payout Method: Stripe Connect ACH</p>
                            </div>
                        </div>

                        {/* Worksite & Personnel Details */}
                        <div className="border border-gray-200 rounded-lg p-3.5 bg-white text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <p className="text-text-tertiary font-medium">Dispatched Personnel</p>
                                <p className="font-bold text-gray-900 mt-0.5">{data.dispatchedWorker.name}</p>
                                <p className="text-text-secondary">{data.dispatchedWorker.role}</p>
                            </div>
                            <div>
                                <p className="text-text-tertiary font-medium">Job Site</p>
                                <p className="font-bold text-gray-900 mt-0.5">{data.project.name}</p>
                                <p className="text-text-secondary">{data.project.address}</p>
                            </div>
                            <div>
                                <p className="text-text-tertiary font-medium">Service Window</p>
                                <p className="font-bold text-gray-900 mt-0.5">{data.schedule.startDate} to {data.schedule.endDate}</p>
                                <p className="text-text-secondary">{data.schedule.totalDays} Total Days (~{data.schedule.estimatedHours} hrs)</p>
                            </div>
                        </div>

                        {/* Itemized Line Items Table */}
                        <div className="border border-gray-200 rounded-lg overflow-hidden">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50 text-gray-700 font-bold border-b border-gray-200">
                                    <tr>
                                        <th className="p-3">Description</th>
                                        <th className="p-3 text-center">Hours / Units</th>
                                        <th className="p-3 text-right">Unit Rate</th>
                                        <th className="p-3 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {isBorrower ? (
                                        <>
                                            <tr>
                                                <td className="p-3">
                                                    <p className="font-bold text-gray-900">Skilled Labor Secondment Services</p>
                                                    <p className="text-[11px] text-text-secondary">{data.dispatchedWorker.name} ({data.dispatchedWorker.role})</p>
                                                </td>
                                                <td className="p-3 text-center font-medium">{data.schedule.estimatedHours} hrs</td>
                                                <td className="p-3 text-right font-medium">${data.financials.hourlyRate}/hr</td>
                                                <td className="p-3 text-right font-bold text-gray-900">${data.financials.regularLaborAmount || data.financials.totalPaidAmount}</td>
                                            </tr>
                                            {/* Overtime Extra Line Items */}
                                            {data.overtimeLineItems && data.overtimeLineItems.length > 0 && data.overtimeLineItems.map((ot: any) => (
                                                <tr key={ot.id} className="bg-amber-50/50">
                                                    <td className="p-3">
                                                        <p className="font-bold text-amber-950 flex items-center gap-1.5">
                                                            <span>⚡ Authorized Overtime Labor</span>
                                                        </p>
                                                        <p className="text-[11px] text-amber-800">Shift Date: {ot.shiftDate} · {data.dispatchedWorker.name}</p>
                                                    </td>
                                                    <td className="p-3 text-center font-medium text-amber-900">{ot.hours} hrs</td>
                                                    <td className="p-3 text-right font-medium text-amber-900">${ot.rate}/hr</td>
                                                    <td className="p-3 text-right font-bold text-amber-950">${ot.totalAmount}</td>
                                                </tr>
                                            ))}
                                            <tr className="bg-gray-50/50">
                                                <td className="p-3">
                                                    <p className="font-semibold text-gray-800">SmartBench B2B Marketplace Platform Fee</p>
                                                    <p className="text-[11px] text-text-secondary">Matching, dual COI verification, and statutory escrow</p>
                                                </td>
                                                <td className="p-3 text-center">1</td>
                                                <td className="p-3 text-right">Included</td>
                                                <td className="p-3 text-right font-medium text-text-secondary">Included (30%)</td>
                                            </tr>
                                        </>
                                    ) : (
                                        <>
                                            <tr>
                                                <td className="p-3">
                                                    <p className="font-bold text-gray-900">Gross Secondment Labor Earnings</p>
                                                    <p className="text-[11px] text-text-secondary">{data.dispatchedWorker.name} on site at {data.project.name}</p>
                                                </td>
                                                <td className="p-3 text-center font-medium">{data.schedule.estimatedHours} hrs</td>
                                                <td className="p-3 text-right font-medium">${data.financials.lenderGrossRate}/hr</td>
                                                <td className="p-3 text-right font-bold text-gray-900">${data.financials.regularLaborAmount || data.financials.lenderGrossAmount}</td>
                                            </tr>
                                            {/* Overtime Extra Line Items */}
                                            {data.overtimeLineItems && data.overtimeLineItems.length > 0 && data.overtimeLineItems.map((ot: any) => (
                                                <tr key={ot.id} className="bg-amber-50/50">
                                                    <td className="p-3">
                                                        <p className="font-bold text-amber-950 flex items-center gap-1.5">
                                                            <span>⚡ Authorized Overtime Labor (Lender Payout)</span>
                                                        </p>
                                                        <p className="text-[11px] text-amber-800">Shift Date: {ot.shiftDate} · {data.dispatchedWorker.name}</p>
                                                    </td>
                                                    <td className="p-3 text-center font-medium text-amber-900">{ot.hours} hrs</td>
                                                    <td className="p-3 text-right font-medium text-amber-900">${ot.rate}/hr</td>
                                                    <td className="p-3 text-right font-bold text-emerald-700">${ot.lenderPayout}</td>
                                                </tr>
                                            ))}
                                            <tr className="bg-gray-50/50">
                                                <td className="p-3">
                                                    <p className="font-semibold text-gray-800">Direct Payout Settlement</p>
                                                    <p className="text-[11px] text-text-secondary">Transferred to Stripe Connect Bank Account</p>
                                                </td>
                                                <td className="p-3 text-center">1</td>
                                                <td className="p-3 text-right">Direct ACH</td>
                                                <td className="p-3 text-right font-bold text-emerald-700">${data.financials.lenderNetPayout}</td>
                                            </tr>
                                        </>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Financial Totals */}
                        <div className="flex justify-end">
                            <div className="w-full sm:w-72 space-y-1.5 text-xs">
                                {data.overtimeLineItems && data.overtimeLineItems.length > 0 && (
                                    <>
                                        <div className="flex justify-between text-text-secondary">
                                            <span>Regular Shift Labor:</span>
                                            <span>${data.financials.regularLaborAmount} USD</span>
                                        </div>
                                        <div className="flex justify-between text-amber-800 font-medium">
                                            <span>Authorized Overtime:</span>
                                            <span>+${data.financials.overtimeLaborAmount} USD</span>
                                        </div>
                                    </>
                                )}
                                <div className="flex justify-between text-text-secondary">
                                    <span>Subtotal:</span>
                                    <span>${isBorrower ? data.financials.subtotalAmount : data.financials.lenderGrossAmount} USD</span>
                                </div>
                                <div className="flex justify-between text-text-secondary">
                                    <span>Sales Tax (0% B2B Secondment Exempt):</span>
                                    <span>$0.00 USD</span>
                                </div>
                                <div className="flex justify-between text-sm font-bold text-gray-950 border-t border-gray-200 pt-2">
                                    <span>{isBorrower ? 'Total Paid:' : 'Total Remitted:'}</span>
                                    <span className={isBorrower ? 'text-gray-950' : 'text-emerald-700'}>
                                        ${isBorrower ? data.financials.totalPaidAmount : data.financials.lenderNetPayout} USD
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Statutory Legal Disclaimer */}
                        <div className="border-t border-gray-100 pt-4 text-[11px] text-text-tertiary space-y-1 leading-relaxed">
                            <p className="font-semibold text-gray-600">Governing Statutory Framework: {data.statutoryFramework.doctrine}</p>
                            <p>
                                Secondment services rendered under SmartBench Master Secondment Agreement v3.0. Dispatched personnel maintain loaned servant dual-employment status. Mutual non-contractual contribution claims waived per statutory standard.
                            </p>
                        </div>
                    </div>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
