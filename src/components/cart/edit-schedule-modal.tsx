"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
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

    // Availability data
    const [availableDatesList, setAvailableDatesList] = useState<string[] | null>(
        cartItem.worker_availability?.available_dates || null
    );
    const [blockedDatesList, setBlockedDatesList] = useState<string[]>(
        cartItem.worker_availability?.blocked_dates || []
    );
    const [bookedDatesList, setBookedDatesList] = useState<string[]>([]);
    const [availStartDate, setAvailStartDate] = useState<string | null>(
        cartItem.worker_availability?.start_date || null
    );
    const [availEndDate, setAvailEndDate] = useState<string | null>(
        cartItem.worker_availability?.end_date || null
    );
    const [loadingAvail, setLoadingAvail] = useState(false);

    // Month state: initialized to the first selected date or today
    const [displayDate, setDisplayDate] = useState<Date>(() => {
        const initial = cartItem.selected_dates?.[0] || cartItem.start_date;
        if (initial) {
            const parts = initial.split('T')[0].split('-');
            if (parts.length === 3) {
                return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
            }
        }
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });

    // Reset selected dates & month when opening or cartItem changes
    useEffect(() => {
        if (open && cartItem) {
            const freshDates = Array.isArray(cartItem.selected_dates) && cartItem.selected_dates.length > 0
                ? [...cartItem.selected_dates].sort()
                : cartItem.start_date
                ? [cartItem.start_date.split('T')[0]]
                : [];
            setSelectedDates(freshDates);
            
            const initial = freshDates[0];
            if (initial) {
                const parts = initial.split('-');
                if (parts.length === 3) {
                    setDisplayDate(new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1));
                }
            } else {
                const d = new Date();
                setDisplayDate(new Date(d.getFullYear(), d.getMonth(), 1));
            }

            // Fetch live availability & booked dates for this worker
            const workerId = cartItem.worker_id || cartItem.employee_id;
            if (workerId) {
                setLoadingAvail(true);
                fetch(`/api/employees/availability?worker_id=${workerId}`)
                    .then(res => res.json())
                    .then(data => {
                        if (data.booked_dates) {
                            setBookedDatesList(data.booked_dates);
                        }
                        if (data.availability && data.availability.length > 0) {
                            const av = data.availability[0];
                            setAvailableDatesList(av.available_dates || null);
                            setBlockedDatesList(av.blocked_dates || []);
                            setAvailStartDate(av.start_date || null);
                            setAvailEndDate(av.end_date || null);
                        } else if (cartItem.worker_availability) {
                            setAvailableDatesList(cartItem.worker_availability.available_dates || null);
                            setBlockedDatesList(cartItem.worker_availability.blocked_dates || []);
                            setAvailStartDate(cartItem.worker_availability.start_date || null);
                            setAvailEndDate(cartItem.worker_availability.end_date || null);
                        }
                    })
                    .catch(() => {
                        if (cartItem.worker_availability) {
                            setAvailableDatesList(cartItem.worker_availability.available_dates || null);
                            setBlockedDatesList(cartItem.worker_availability.blocked_dates || []);
                            setAvailStartDate(cartItem.worker_availability.start_date || null);
                            setAvailEndDate(cartItem.worker_availability.end_date || null);
                        }
                    })
                    .finally(() => {
                        setLoadingAvail(false);
                    });
            }
        }
    }, [open, cartItem?.id, cartItem?.worker_id, cartItem?.employee_id]);

    const isOngoing = cartItem.booking_type === 'Long-Term' || cartItem.booking_type === 'long';

    // Availability checker: matches marketplace logic
    const isDateAvailable = (dateStr: string) => {
        // If worker has no available dates marked, or date is not in available_dates, mark unavailable
        if (!availableDatesList || availableDatesList.length === 0 || !availableDatesList.includes(dateStr)) {
            return false;
        }
        // Check worker start/end boundaries if present
        if (availStartDate && dateStr < availStartDate.slice(0, 10)) return false;
        if (availEndDate && dateStr > availEndDate.slice(0, 10)) return false;
        // Check blocked dates
        if (blockedDatesList && blockedDatesList.includes(dateStr)) return false;
        // Check existing bookings
        if (bookedDatesList && bookedDatesList.includes(dateStr)) return false;
        return true;
    };

    // Calendar generation for current display month
    const year = displayDate.getFullYear();
    const month = displayDate.getMonth(); // 0-indexed
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const calendarSlots: (Date | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
        calendarSlots.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
        calendarSlots.push(new Date(year, month, d));
    }

    const prevMonth = () => {
        setDisplayDate(new Date(year, month - 1, 1));
    };

    const nextMonth = () => {
        setDisplayDate(new Date(year, month + 1, 1));
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const formatDateIso = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    const toggleDate = (dateStr: string, isAvail: boolean) => {
        if (!isAvail && !selectedDates.includes(dateStr)) return;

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
                </DialogHeader>

                <div className="py-2 space-y-3">
                    {/* Month Navigation */}
                    <div className="flex items-center justify-between px-1">
                        <span className="text-sm font-bold text-gray-800">
                            {displayDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                        </span>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={prevMonth}
                                className="p-1 rounded-md text-gray-500 hover:bg-gray-100 cursor-pointer"
                                title="Previous Month"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                type="button"
                                onClick={nextMonth}
                                className="p-1 rounded-md text-gray-500 hover:bg-gray-100 cursor-pointer"
                                title="Next Month"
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
                        {calendarSlots.map((dateObj, idx) => {
                            if (!dateObj) {
                                return <div key={`empty-${idx}`} className="h-9" />;
                            }

                            const dateStr = formatDateIso(dateObj);
                            const isPast = dateObj < today;
                            const isSelected = selectedDates.includes(dateStr);
                            const isAvail = !isPast && isDateAvailable(dateStr);
                            const canInteract = !isPast && (isAvail || isSelected);

                            let dayStyle = "";
                            if (isPast) {
                                dayStyle = "text-gray-300 bg-gray-50/50 cursor-not-allowed border border-transparent";
                            } else if (isSelected) {
                                // Navy / primary selected (matching marketplace #1e3a8a / primary)
                                dayStyle = "bg-[#1e3a8a] text-white font-bold border-[#1e3a8a] shadow-xs cursor-pointer ring-2 ring-blue-900/30";
                            } else if (isAvail) {
                                // Light Pale Green Color: Worker Is Available this day
                                dayStyle = "bg-[#dcfce7] text-[#14532d] border-[#bbf7d0] hover:bg-[#bbf7d0] font-semibold cursor-pointer shadow-2xs";
                            } else {
                                // Not available
                                dayStyle = "bg-transparent text-gray-300 hover:bg-gray-50/60 cursor-not-allowed border border-transparent";
                            }

                            return (
                                <button
                                    key={dateStr}
                                    type="button"
                                    disabled={!canInteract}
                                    onClick={() => toggleDate(dateStr, isAvail)}
                                    title={
                                        isPast
                                            ? `Past date: ${dateStr}`
                                            : isSelected
                                            ? `Selected: ${dateStr}`
                                            : isAvail
                                            ? `Available: ${dateStr}`
                                            : `Unavailable: ${dateStr}`
                                    }
                                    className={`h-9 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center ${dayStyle}`}
                                >
                                    <span>{dateObj.getDate()}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Legend */}
                    <div className="flex items-center justify-between px-1 py-1 text-[11px] text-gray-600 border-t border-gray-100">
                        <div className="flex items-center gap-3">
                            <span className="flex items-center gap-1.5 font-medium">
                                <span className="w-3.5 h-3.5 rounded bg-[#1e3a8a] border border-[#1e3a8a]" />
                                Selected
                            </span>
                            <span className="flex items-center gap-1.5 font-medium">
                                <span className="w-3.5 h-3.5 rounded bg-[#dcfce7] border border-[#bbf7d0]" />
                                Available
                            </span>
                            <span className="flex items-center gap-1.5 font-medium text-gray-400">
                                <span className="w-3.5 h-3.5 rounded bg-transparent border border-gray-200" />
                                Unavailable
                            </span>
                        </div>
                        {loadingAvail && (
                            <span className="flex items-center gap-1 text-gray-400 text-[10px]">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Checking availability...
                            </span>
                        )}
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
