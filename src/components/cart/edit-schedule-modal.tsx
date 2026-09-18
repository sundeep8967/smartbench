"use client";

import { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Calendar, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

interface EditScheduleModalProps {
    open: boolean;
    onClose: () => void;
    cartItem: any;
    onSaveSuccess: () => Promise<void>;
}

export function EditScheduleModal({
    open,
    onClose,
    cartItem,
    onSaveSuccess,
}: EditScheduleModalProps) {
    if (!cartItem) return null;

    const initialDates: string[] = Array.isArray(cartItem.selected_dates) && cartItem.selected_dates.length > 0
        ? [...cartItem.selected_dates].sort()
        : cartItem.start_date
        ? [cartItem.start_date.split('T')[0]]
        : [];

    const [selectedDates, setSelectedDates] = useState<string[]>(initialDates);
    const [saving, setSaving] = useState(false);
    const [currentMonthOffset, setCurrentMonthOffset] = useState(0);

    const isOngoing = cartItem.booking_type === 'Long-Term' || cartItem.booking_type === 'long';

    // Calendar generation for 4 weeks from today + currentMonthOffset
    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() + currentMonthOffset * 28);
    baseDate.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Days grid for 4 weeks (28 days)
    const calendarDays: Date[] = [];
    for (let i = 0; i < 28; i++) {
        const d = new Date(baseDate);
        d.setDate(baseDate.getDate() + i);
        calendarDays.push(d);
    }

    const formatDateIso = (d: Date) => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const toggleDate = (dateStr: string) => {
        if (isOngoing) {
            // For ongoing, only single start date
            setSelectedDates([dateStr]);
            return;
        }

        if (selectedDates.includes(dateStr)) {
            if (selectedDates.length === 1) return; // Must keep at least 1 day
            setSelectedDates(selectedDates.filter(d => d !== dateStr));
        } else {
            setSelectedDates([...selectedDates, dateStr].sort());
        }
    };

    const handleSave = async () => {
        if (selectedDates.length === 0) return;
        setSaving(true);
        try {
            const sorted = [...selectedDates].sort();
            const startIso = sorted[0];
            const endIso = sorted[sorted.length - 1];

            const res = await fetch(`/api/cart/${cartItem.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    selected_dates: sorted,
                    start_date: startIso,
                    end_date: endIso,
                }),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Failed to update scheduled dates");
            }

            await onSaveSuccess();
            onClose();
        } catch (error: any) {
            alert(error.message || "Failed to update schedule");
        } finally {
            setSaving(false);
        }
    };

    const displayName = cartItem.employee_user?.full_name || cartItem.employee_profile?.trade || 'Worker';

    return (
        <Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
            <DialogContent className="sm:max-w-[520px]">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-primary mb-0.5">
                        <Calendar className="h-5 w-5" />
                        <DialogTitle className="text-base font-extrabold text-gray-900">
                            Edit Scheduled Dates
                        </DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-gray-600">
                        {isOngoing
                            ? `Select the start date for ${displayName}'s ongoing secondment.`
                            : `Select or deselect discrete shift dates for ${displayName}. Booked days do not need to be continuous.`}
                    </DialogDescription>
                </DialogHeader>

                <div className="py-2 space-y-3">
                    {/* Month Navigation */}
                    <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-bold text-gray-800">
                            {calendarDays[0]?.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                            {' — '}
                            {calendarDays[calendarDays.length - 1]?.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                        </span>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setCurrentMonthOffset(prev => Math.max(0, prev - 1))}
                                disabled={currentMonthOffset === 0}
                                className="p-1 rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setCurrentMonthOffset(prev => prev + 1)}
                                className="p-1 rounded-md text-gray-500 hover:bg-gray-100 cursor-pointer"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Day of week labels */}
                    <div className="grid grid-cols-7 gap-1 text-center">
                        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                            <span key={day} className="text-[10px] font-bold text-gray-400 uppercase py-1">
                                {day}
                            </span>
                        ))}
                    </div>

                    {/* Date buttons grid */}
                    <div className="grid grid-cols-7 gap-1.5">
                        {calendarDays.map((dateObj, idx) => {
                            const dateStr = formatDateIso(dateObj);
                            const isPast = dateObj < today;
                            const isSelected = selectedDates.includes(dateStr);
                            const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;

                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    disabled={isPast}
                                    onClick={() => toggleDate(dateStr)}
                                    className={`h-9 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center cursor-pointer ${
                                        isPast
                                            ? "text-gray-300 bg-gray-50/50 cursor-not-allowed"
                                            : isSelected
                                            ? "bg-primary text-white shadow-xs ring-2 ring-primary/40"
                                            : isWeekend
                                            ? "text-gray-400 bg-slate-50 hover:bg-slate-100"
                                            : "text-gray-800 bg-white border border-gray-200 hover:border-primary hover:text-primary"
                                    }`}
                                >
                                    <span>{dateObj.getDate()}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Currently selected summary */}
                    <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200/60 text-xs space-y-1">
                        <span className="font-extrabold text-blue-950 block">
                            {isOngoing ? "Start Date:" : `Selected Dates (${selectedDates.length} Shifts):`}
                        </span>
                        <p className="text-[11px] text-blue-900 leading-snug">
                            {selectedDates.length > 0
                                ? selectedDates.map(d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })).join(', ')
                                : "No dates selected"}
                        </p>
                    </div>
                </div>

                <DialogFooter className="flex items-center justify-end gap-2 pt-2">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={saving}
                        className="text-xs"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={saving || selectedDates.length === 0}
                        className="bg-primary hover:bg-primary/90 text-white text-xs flex items-center gap-1.5"
                    >
                        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {saving ? "Saving Changes..." : "Save Scheduled Dates"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
