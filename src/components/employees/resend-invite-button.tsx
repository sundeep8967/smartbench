"use client";

import React, { useState, useRef, cloneElement, isValidElement } from "react";
import { Loader2, Mail } from "lucide-react";
import { useSWRConfig } from "swr";
import { useToast } from "@/components/ui/use-toast";
import { resendInviteAction } from "@/app/app/employees/actions";

interface ResendInviteButtonProps {
    inviteId: string;
    email: string;
    trigger?: React.ReactNode;
}

export function ResendInviteButton({ inviteId, email, trigger }: ResendInviteButtonProps) {
    const [isSending, setIsSending] = useState(false);
    const isSendingRef = useRef(false);
    const { mutate } = useSWRConfig();
    const { toast } = useToast();

    const handleResend = async () => {
        if (isSendingRef.current) return;
        isSendingRef.current = true;
        setIsSending(true);
        try {
            const res = await resendInviteAction(inviteId);
            if (res && res.error) throw new Error(res.error);
            toast({
                title: "Resent email invitation",
                description: `Email delivered to ${email}`,
                variant: "success",
            });
            mutate("/api/employees");
        } catch (error: any) {
            console.error("Failed to resend invite", error);
            toast({
                title: "Error",
                description: error.message || "Failed to resend invite.",
                variant: "destructive"
            });
        } finally {
            setIsSending(false);
            setTimeout(() => {
                isSendingRef.current = false;
            }, 1000);
        }
    };

    if (trigger && isValidElement(trigger)) {
        return cloneElement(trigger as React.ReactElement<any>, {
            disabled: isSending,
            onSelect: (e: any) => {
                e.preventDefault();
                handleResend();
                if ((trigger as React.ReactElement<any>).props.onSelect) {
                    (trigger as React.ReactElement<any>).props.onSelect(e);
                }
            },
            onClick: (e: any) => {
                handleResend();
                if ((trigger as React.ReactElement<any>).props.onClick) {
                    (trigger as React.ReactElement<any>).props.onClick(e);
                }
            },
            children: isSending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...</>
            ) : (trigger as React.ReactElement<any>).props.children,
        });
    }

    return (
        <button
            onClick={handleResend}
            disabled={isSending}
            className="p-1.5 rounded-md hover:bg-gray-100 transition-colors disabled:opacity-50"
            title="Resend Invite"
        >
            {isSending ? <Loader2 className="h-4 w-4 animate-spin text-text-tertiary" /> : <Mail className="h-4 w-4 text-text-secondary" />}
        </button>
    );
}
