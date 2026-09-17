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
import { AlertTriangle, Trash2 } from "lucide-react";

interface InvalidItem {
    id: string;
    worker_id: string;
    worker_name: string;
    reason: string;
}

interface CartValidationDialogProps {
    open: boolean;
    onClose: () => void;
    invalidItems: InvalidItem[];
    onRemoveInvalid: (ids: string[]) => Promise<void>;
    removing: boolean;
}

export function CartValidationDialog({
    open,
    onClose,
    invalidItems,
    onRemoveInvalid,
    removing,
}: CartValidationDialogProps) {
    return (
        <Dialog open={open} onOpenChange={open => !open && onClose()}>
            <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-amber-600 mb-1">
                        <AlertTriangle className="h-5 w-5" />
                        <DialogTitle className="text-base font-bold text-gray-900">
                            Worker or Company Unavailable
                        </DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-gray-600">
                        Before proceeding to checkout, we verified your cart items against our live database. Some items are no longer available for booking:
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-2.5 max-h-60 overflow-y-auto py-2">
                    {invalidItems.map(item => (
                        <div
                            key={item.id}
                            className="p-3 bg-red-50/70 border border-red-200 rounded-xl space-y-1"
                        >
                            <p className="text-xs font-bold text-red-900 flex items-center justify-between">
                                <span>{item.worker_name}</span>
                                <span className="text-[10px] uppercase font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded">
                                    Unavailable
                                </span>
                            </p>
                            <p className="text-[11px] text-red-700 leading-snug">
                                {item.reason}
                            </p>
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
