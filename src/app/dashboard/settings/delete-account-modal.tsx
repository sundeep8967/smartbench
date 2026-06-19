"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { AlertTriangle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function DeleteAccountModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [confirmationText, setConfirmationText] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();
    const router = useRouter();

    const isConfirmed = confirmationText === "CLOSE";

    const handleDelete = async () => {
        if (!isConfirmed) return;
        setIsLoading(true);

        try {
            const res = await fetch('/api/account/delete', {
                method: 'POST',
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Failed to delete account.');
            }

            // Also sign out on the client to clear session locally
            const supabase = createClient();
            await supabase.auth.signOut();

            toast({
                title: "Account Closed",
                description: "Your account has been successfully deactivated.",
            });

            // Redirect to home/landing page
            router.push("/");
            router.refresh();

        } catch (error: any) {
            console.error(error);
            toast({
                title: "Error Closing Account",
                description: error.message || "An unexpected error occurred.",
                variant: "destructive",
            });
            setIsLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button variant="destructive" className="bg-red-600 hover:bg-red-700 text-white font-medium">
                    Close Account
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center text-red-600">
                        <AlertTriangle className="mr-2" size={20} />
                        Close Account
                    </DialogTitle>
                    <DialogDescription className="pt-2 text-text-secondary">
                        This action will immediately disable your account access. Per our Terms of Service, upon account closure, your data will be retained for 7 years to comply with financial and tax regulations, after which it will be permanently removed.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    <label className="block text-sm font-medium text-text-secondary mb-2">
                        Please type <span className="font-bold text-red-600">CLOSE</span> to confirm.
                    </label>
                    <input
                        type="text"
                        value={confirmationText}
                        onChange={(e) => setConfirmationText(e.target.value)}
                        className="w-full px-3 py-2 border border-red-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 text-sm"
                        placeholder="CLOSE"
                    />
                </div>

                <DialogFooter className="flex space-x-2">
                    <Button
                        variant="outline"
                        onClick={() => setIsOpen(false)}
                        disabled={isLoading}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={handleDelete}
                        disabled={!isConfirmed || isLoading}
                        className="bg-red-600 hover:bg-red-700 text-white"
                    >
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        {isLoading ? "Closing..." : "Close Account"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
