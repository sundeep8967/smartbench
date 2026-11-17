"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Store, Loader2, AlertTriangle, X } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface ListEmployeeDialogProps {
    employeeId: string;
    employeeName: string;
    trade: string | null;
    rate: number | null;
    homeZipCode: string | null;
    userState?: string;
    defaultMinShiftLength?: number;
    hasInsurance?: boolean;
    onListSuccess?: () => void;
    trigger?: React.ReactNode;
}

export function ListEmployeeDialog({ employeeId, employeeName, trade, rate, homeZipCode, userState, defaultMinShiftLength = 8, hasInsurance = true, onListSuccess, trigger }: ListEmployeeDialogProps) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [insuranceError, setInsuranceError] = useState<string | null>(null);
    const { toast } = useToast();

    // Rates and shift lengths are determined by the employee's configured rate & company policies.
    // They are displayed as read-only values in this dialog and cannot be edited here.
    const effectiveRate = rate ? Number(rate) : 0;
    const effectiveShiftLength = defaultMinShiftLength || 8;

    const handleList = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setInsuranceError(null);

        try {
            const response = await fetch('/api/employees/list', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    workerId: employeeId,
                    minimum_shift_length_hours: effectiveShiftLength,
                    hourly_rate: effectiveRate
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                const errorMessage = errorData.error || 'Failed to list worker';

                if (errorMessage.toLowerCase().includes('insurance')) {
                    setInsuranceError(errorMessage);
                }

                throw new Error(errorMessage);
            }

            toast({
                title: "Employee Listed",
                description: `${employeeName} is now active on the marketplace.`,
                variant: "success",
            });

            setOpen(false);
            if (onListSuccess) {
                onListSuccess();
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to list employee. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger || (
                    <Button variant="outline" size="sm" className="text-primary border-primary/20 hover:/5">
                        <Store size={14} className="mr-1.5" /> List
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
                <form onSubmit={handleList}>
                    <DialogHeader>
                        <DialogTitle>List Employee on Marketplace</DialogTitle>
                        <DialogDescription>
                            Configure listing settings for {employeeName}.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-4 space-y-4">
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 mb-4 space-y-2">
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-text-secondary">Trade & Role:</span>
                                <span className="font-medium text-gray-900">{trade || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-text-secondary">Lending Rate:</span>
                                <span className="font-bold text-gray-900">{effectiveRate > 0 ? `$${effectiveRate.toFixed(2)}/hr` : 'Not Set'}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-text-secondary">Minimum Shift Length:</span>
                                <span className="font-medium text-gray-900">{effectiveShiftLength} Hours</span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-text-secondary">Home Zip Code:</span>
                                <span className="font-medium text-gray-900">{homeZipCode || 'N/A'}</span>
                            </div>
                        </div>

                        {(!trade || !homeZipCode || !effectiveRate || (userState && userState === 'Pending_Profile')) && (
                            <div className="bg-red-50 border border-red-100 text-red-700 text-sm p-3 rounded-md mb-4">
                                <strong>Incomplete Profile / Rate:</strong> Employees must have their profile (Trade & Role, Zip Code) and lending rate configured before they can be listed on the Marketplace.
                            </div>
                        )}

                        {!hasInsurance && (
                            <div className="bg-red-50 border border-red-100 text-red-700 text-sm p-3 rounded-md mb-4 flex gap-3 items-start">
                                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                                <div>
                                    <strong>Insurance Required:</strong>
                                    <p className="mt-1">Both General Liability and Employees' Compensation (or an exemption) must be uploaded to your company profile before you can list employees.</p>
                                    <Button type="button" variant="outline" size="sm" className="mt-2 bg-white text-red-700 border-red-200 hover:bg-red-50" onClick={() => window.location.href = '/app/settings?tab=Insurance'}
                                    >
                                        Go to Insurance Compliance
                                    </Button>
                                </div>
                            </div>
                        )}

                        <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-lg text-xs text-blue-900 space-y-1">
                            <p className="font-semibold">Listing Confirmation</p>
                            <p className="text-blue-800">
                                This worker will be listed on the marketplace using their configured lending rate of <strong>${effectiveRate > 0 ? effectiveRate.toFixed(2) : '0.00'}/hr</strong> and company minimum shift length of <strong>{effectiveShiftLength} hours</strong>. To adjust rates or policies, visit the employee's profile or company settings.
                            </p>
                        </div>

                        {insuranceError && (
                            <div className="bg-red-50 border border-red-100 p-4 rounded-lg space-y-3">
                                <div className="flex gap-3">
                                    <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
                                    <div>
                                        <p className="text-sm font-semibold text-red-900">Insurance Required</p>
                                        <p className="text-xs text-red-700 mt-0.5">
                                            {insuranceError}
                                        </p>
                                    </div>
                                </div>
                                <Button type="button" variant="outline" size="sm" className="w-full bg-white text-red-700 border-red-200 hover:bg-red-50" onClick={() => window.location.href = '/app/settings?tab=Insurance'}
                                >
                                    Go to Insurance Settings
                                </Button>
                            </div>
                        )}
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            <X className="mr-2 h-4 w-4" /> Cancel
                        </Button>
                        <Button type="submit" disabled={loading || !trade || !homeZipCode || effectiveRate <= 0 || userState === 'Pending_Profile' || !!insuranceError || !hasInsurance}  >
                            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Store className="mr-2 h-4 w-4" />}
                            List Employee
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
