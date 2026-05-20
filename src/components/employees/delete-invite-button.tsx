"use client";

import React, { useState, cloneElement, isValidElement } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useSWRConfig } from "swr";
import { useToast } from "@/components/ui/use-toast";
import { deleteInviteAction } from "@/app/dashboard/employees/actions";

interface DeleteInviteButtonProps {
    inviteId: string;
    email: string;
    trigger?: React.ReactNode;
}

export function DeleteInviteButton({ inviteId, email, trigger }: DeleteInviteButtonProps) {
    const [isDeleting, setIsDeleting] = useState(false);
    const { mutate } = useSWRConfig();
    const { toast } = useToast();

    const handleDelete = async () => {
        if (!confirm(`Are you sure you want to cancel the pending invitation for ${email}?`)) {
            return;
        }

        setIsDeleting(true);
        try {
            const res = await deleteInviteAction(inviteId);
            if (res && res.error) throw new Error(res.error);
            toast({
                title: "Invite Cancelled",
                description: `Cancelled the invitation for ${email}.`,
            });
            mutate("/api/employees");
        } catch (error: any) {
            console.error("Failed to cancel invite", error);
            toast({
                title: "Error",
                description: error.message || "Failed to cancel invite.",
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
            title="Cancel Invite"
        >
            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
    );
}
