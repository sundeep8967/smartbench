"use client";

import { useState, cloneElement, isValidElement } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, PenSquare, X, Save } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface EditEmployeeDialogProps {
    employeeId: string;
    employeeName: string;
    trade: string | null;
    currentRate: number | null;
    currentMinShiftLength: number | null;
    isListed: boolean;
    onEditSuccess?: () => void;
    trigger?: React.ReactNode;
}

export function EditEmployeeDialog({ employeeId, employeeName, trade, currentRate, currentMinShiftLength, isListed, onEditSuccess, trigger }: EditEmployeeDialogProps) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [hourlyRate, setHourlyRate] = useState(currentRate ? String(currentRate) : "");
    const [minShiftLength, setMinShiftLength] = useState(currentMinShiftLength ? String(currentMinShiftLength) : "8");
    const { toast } = useToast();

    const handleEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const response = await fetch('/api/employees/edit', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    workerId: employeeId,
                    minimum_shift_length_hours: parseInt(minShiftLength),
                    hourly_rate: parseFloat(hourlyRate)
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to update worker settings');
            }

            toast({
                title: "Employee Updated",
                description: `${employeeName}'s settings have been saved.`,
            });

            setOpen(false);
            if (onEditSuccess) {
                onEditSuccess();
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to update employee. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {trigger && isValidElement(trigger) ? (
                cloneElement(trigger as React.ReactElement<any>, {
                    onSelect: (e: any) => {
                        e.preventDefault();
                        setOpen(true);
                        if ((trigger as React.ReactElement<any>).props.onSelect) {
                            (trigger as React.ReactElement<any>).props.onSelect(e);
                        }
                    },
                    onClick: (e: any) => {
                        setOpen(true);
                        if ((trigger as React.ReactElement<any>).props.onClick) {
                            (trigger as React.ReactElement<any>).props.onClick(e);
                        }
                    }
                })
            ) : (
                <DialogTrigger asChild>
                    <Button variant="ghost" size="sm" className="text-text-tertiary hover:text-primary h-8 w-8 p-0" title="Edit Employee">
                        <PenSquare size={16} />
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent className="sm:max-w-[425px]">
                <form onSubmit={handleEdit}>
                    <DialogHeader>
                        <DialogTitle>Edit Employee Settings</DialogTitle>
                        <DialogDescription>
                            Update the lending settings for {employeeName}.
                            {isListed ? " Changes will instantly appear on the marketplace." : " Changes will be saved for when you decide to list them."}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-4 space-y-4">
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 mb-4">
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-text-secondary">Trade:</span>
                                <span className="font-medium text-gray-900">{trade || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm mt-1">
                                <span className="text-text-secondary">Marketplace Status:</span>
                                <span className={`font-medium ${isListed ? 'text-primary' : 'text-text-tertiary'}`}>
                                    {isListed ? 'Listed' : 'Unlisted'}
                                </span>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="hourly_rate">Lending Rate ($/hr)</Label>
                            <div className="relative">
                                <span className="absolute left-3 top-2.5 text-text-secondary text-sm">$</span>
                                <input
                                    id="hourly_rate"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={hourlyRate}
                                    onChange={(e) => setHourlyRate(e.target.value)}
                                    placeholder="45.00"
                                    className="w-full flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pl-7"
                                    required
                                />
                            </div>
                            <p className="text-xs text-text-secondary">The hourly amount your company earns when this employee is booked.</p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="shift_length">Minimum Shift Length (Hours)</Label>
                            <Select value={minShiftLength} onValueChange={setMinShiftLength}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select hours" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="2">2 Hours</SelectItem>
                                    <SelectItem value="3">3 Hours</SelectItem>
                                    <SelectItem value="4">4 Hours</SelectItem>
                                    <SelectItem value="5">5 Hours</SelectItem>
                                    <SelectItem value="6">6 Hours</SelectItem>
                                    <SelectItem value="7">7 Hours</SelectItem>
                                    <SelectItem value="8">8 Hours</SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-text-secondary">They will only appear in searches for shifts meeting this minimum.</p>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            <X className="mr-2 h-4 w-4" /> Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={loading || !hourlyRate}
                            className="bg-primary hover:bg-primary/90 text-primary-foreground"
                        >
                            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save Changes
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
