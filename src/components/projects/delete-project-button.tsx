"use client";

import React, { useState, cloneElement, isValidElement } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Trash2, X } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { deleteProjectAction } from "@/app/app/projects/actions";

export function DeleteProjectButton({ projectId, trigger }: { projectId: string, trigger?: React.ReactNode }) {
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    const handleDelete = async () => {
        setLoading(true);
        try {
            const res = await deleteProjectAction(projectId);
            if (res?.error) {
                toast({ title: "Cannot Delete Project", description: res.error, variant: "destructive" });
                return;
            }
            toast({ title: "Project Deleted", description: "The project has been successfully removed." });
            setOpen(false);
            if (pathname?.includes(`/app/projects/${projectId}`)) {
                router.push("/app/projects");
            } else {
                router.refresh();
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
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
                    <Button variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700">
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete Project
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Are you absolutely sure?</DialogTitle>
                    <DialogDescription>
                        This action cannot be undone. This will permanently delete the project
                        and all associated work orders.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}><X className="mr-2 h-4 w-4" /> Cancel</Button>
                    <Button onClick={handleDelete} className="bg-red-600 hover:bg-red-700" disabled={loading} >
                        {loading ? <><Trash2 className="mr-2 h-4 w-4" /> Deleting...</> : <><Trash2 className="mr-2 h-4 w-4" /> Delete Project</>}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
