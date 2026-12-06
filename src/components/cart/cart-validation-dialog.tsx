"use client";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Trash2, CalendarClock } from "lucide-react";

interface InvalidItem {
    id: string;
    worker_id: string;
    worker_name: string;
    reason: string;
    code?: string;
}

interface CartValidationDialogProps {
    open: boolean;
    onClose: () => void;
    invalidItems: InvalidItem[];
    onRemoveInvalid: (ids: string[]) => Promise<void>;
    onEditItem?: (cartItemId: string) => void;
    removing: boolean;
}

export function CartValidationDialog({
    open,
    onClose,
    invalidItems,
    onRemoveInvalid,
    onEditItem,
    removing,
}: CartValidationDialogProps) {
    const isEditableOnly = invalidItems.length > 0 && invalidItems.every(i => i.code === "START_TIME_EXPIRED" || i.code === "PAST_DATE");
    return (
        <Dialog open={open} onOpenChange={open => !open && onClose()}>
            <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-amber-600 mb-1">
                        <AlertTriangle className="h-5 w-5" />
                        <DialogTitle className="text-base font-bold text-gray-900">
                            {isEditableOnly ? "Schedule Update Required" : "Worker(s) Unavailable"}
                        </DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-gray-600">
                        {isEditableOnly
                            ? "Before proceeding to checkout, we verified the scheduled dates and start times in your cart. Please update the schedule or remove the item(s):"
                            : "Before proceeding to checkout, we verified the worker(s) in your cart. The following worker(s) are no longer available:"}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-2.5 max-h-60 overflow-y-auto py-2">
                    {invalidItems.map(item => (
                        <div
                            key={item.id}
                            className="p-3 bg-red-50/70 border border-red-200 rounded-xl space-y-1.5"
                        >
                            <p className="text-xs font-bold text-red-900 flex items-center justify-between gap-2">
                                <span>{item.worker_name}</span>
                                <span className="text-[10px] uppercase font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded shrink-0">
                                    {item.code === "START_TIME_EXPIRED" ? "Time Expired" : item.code === "PAST_DATE" ? "Past Date" : "Unavailable"}
                                </span>
                            </p>
                            <p className="text-[11px] text-red-700 leading-snug">
                                {item.reason}
                            </p>
                            {(item.code === "START_TIME_EXPIRED" || item.code === "PAST_DATE") && onEditItem && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => onEditItem(item.id)}
                                    className="h-7 px-2.5 text-[11px] font-semibold border-amber-300 bg-white text-amber-900 hover:bg-amber-50 gap-1"
                                >
                                    <CalendarClock className="h-3 w-3" />
                                    Edit Schedule
                                </Button>
                            )}
                        </div>
                    ))}
                </div>

                <DialogFooter className="flex-col sm:flex-row gap-2 pt-2">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={removing}
                        className="w-full sm:w-auto text-xs"
                    >
                        Review Cart
                    </Button>
                    <Button
                        onClick={() => onRemoveInvalid(invalidItems.map(i => i.id))}
                        disabled={removing}
                        className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white text-xs flex items-center justify-center gap-1.5"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                        {removing ? "Removing..." : `Remove ${invalidItems.length} Invalid Item${invalidItems.length > 1 ? 's' : ''}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
