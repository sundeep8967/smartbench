"use client";

import React, { useState, cloneElement, isValidElement } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useSWRConfig } from "swr";
import { useToast } from "@/components/ui/use-toast";
import { deleteEmployeeAction } from "@/app/dashboard/employees/actions";

interface DeleteEmployeeButtonProps {
    employeeId: string;
    employeeName: string;
    trigger?: React.ReactNode;
}

export function DeleteEmployeeButton({ employeeId, employeeName, trigger }: DeleteEmployeeButtonProps) {
    const [isDeleting, setIsDeleting] = useState(false);
    const { mutate } = useSWRConfig();
    const { toast } = useToast();

    const handleDelete = async () => {
        if (!confirm(`Are you sure you want to remove ${employeeName} from your company? This action cannot be undone.`)) {
            return;
        }

        setIsDeleting(true);
        try {
            const res = await deleteEmployeeAction(employeeId);
            if (res && res.error) throw new Error(res.error);
            toast({
                title: "Employee Removed",
                description: `${employeeName} was successfully removed.`,
            });
            mutate("/api/employees");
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

    if (trigger && isValidElement(trigger)) {
        return cloneElement(trigger as React.ReactElement<any>, {
            onSelect: (e: any) => {
                e.preventDefault();
                handleDelete();
                if ((trigger as React.ReactElement<any>).props.onSelect) {
                    (trigger as React.ReactElement<any>).props.onSelect(e);
                }
            },
            onClick: (e: any) => {
                handleDelete();
                if ((trigger as React.ReactElement<any>).props.onClick) {
                    (trigger as React.ReactElement<any>).props.onClick(e);
                }
            }
        });
    }

    return (
        <button
            onClick={handleDelete}
            disabled={isDeleting}
            className="p-1.5 rounded-md hover:bg-red-50 text-red-600 transition-colors disabled:opacity-50"
            title="Remove Employee"
        >
            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
    );
}
