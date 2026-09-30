"use client";

import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CalendarDays } from "lucide-react";
import WorkerAvailabilityCalendar from "@/app/app/settings/worker-availability-calendar";

interface ManageAvailabilityDialogProps {
    employeeId: string;
    employeeName: string;
    trigger?: React.ReactNode;
}

export function ManageAvailabilityDialog({ employeeId, employeeName, trigger }: ManageAvailabilityDialogProps) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                {trigger ? trigger : (
                    <Button variant="outline" size="sm" className="h-8 font-medium flex items-center">
                        <CalendarDays size={14} className="mr-1.5" />
                        Availability
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] overflow-hidden p-0 bg-white">
                <DialogHeader className="p-5 border-b bg-gray-50/50">
                    <DialogTitle>Employee Availability</DialogTitle>
                    <DialogDescription>
                        Set the start date, optional end date, and block out specific days for {employeeName}.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-0 bg-white max-h-[calc(85vh-100px)] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full">
                    <WorkerAvailabilityCalendar workerId={employeeId} borderless />
                </div>
            </DialogContent>
        </Dialog>
    );
}
