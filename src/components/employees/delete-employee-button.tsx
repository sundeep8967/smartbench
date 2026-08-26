"use client";

import React, { useState, cloneElement, isValidElement } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import { useSWRConfig } from "swr";
import { useToast } from "@/components/ui/use-toast";
import { deleteEmployeeAction } from "@/app/app/employees/actions";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface DeleteEmployeeButtonProps {
    employeeId: string;
    employeeName: string;
    trigger?: React.ReactNode;
    onDeleted?: () => void;
}

export function DeleteEmployeeButton({ employeeId, employeeName, trigger, onDeleted }: DeleteEmployeeButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const { mutate } = useSWRConfig();
    const { toast } = useToast();

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            const res = await deleteEmployeeAction(employeeId);
            if (res && res.error) throw new Error(res.error);
            toast({
                title: "Employee Removed",
                description: `${employeeName} was successfully removed.`,
                variant: "success",
            });
            mutate("/api/employees");
            setIsOpen(false);
            if (onDeleted) {
                onDeleted();
            }
        } catch (error: any) {
            console.error("Failed to delete employee", error);
            toast({
                title: "Error",
                description: error.message || "Failed to remove employee. Make sure you have admin permissions.",
                variant: "destructive"
            });
        } finally {
            setIsDeleting(false);
        }
    };

    const triggerElement = trigger && isValidElement(trigger) ? (
        cloneElement(trigger as React.ReactElement<any>, {
            onSelect: (e: any) => {
                e.preventDefault();
                setIsOpen(true);
                if ((trigger as React.ReactElement<any>).props.onSelect) {
                    (trigger as React.ReactElement<any>).props.onSelect(e);
                }
            },
            onClick: (e: any) => {
                e.preventDefault();
                setIsOpen(true);
                if ((trigger as React.ReactElement<any>).props.onClick) {
                    (trigger as React.ReactElement<any>).props.onClick(e);
                }
            }
        })
    ) : (
        <button
            onClick={(e) => { e.preventDefault(); setIsOpen(true); }}
            disabled={isDeleting}
            className="p-1.5 rounded-md hover:bg-red-50 text-red-600 transition-colors disabled:opacity-50"
            title="Remove Employee"
        >
            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
    );

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                {triggerElement}
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]" onClick={(e) => e.stopPropagation()}>
                <DialogHeader>
                    <DialogTitle>Remove Employee</DialogTitle>
                    <DialogDescription>
                        Are you sure you want to remove {employeeName} from your company? This action cannot be undone.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-4 flex gap-2 sm:justify-end">
                    <Button variant="outline" onClick={(e) => { e.stopPropagation(); setIsOpen(false); }} disabled={isDeleting}>
                        <X className="mr-2 h-4 w-4" /> Cancel
                    </Button>
                    <Button variant="destructive"  onClick={(e) => { e.stopPropagation(); handleDelete(); }} disabled={isDeleting}>
                        {isDeleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Removing...</> : <><Trash2 className="mr-2 h-4 w-4" /> Yes, Remove</>}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
