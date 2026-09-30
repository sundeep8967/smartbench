"use client";

import { Card } from "@/components/ui/card";
import { Trash2, Pencil } from "lucide-react";
import Link from "next/link";
import { formatSectorName, formatProjectTypeName } from "@/lib/utils/format-trade-scope";
import { PixelatedImage } from "@/components/ui/pixelated-image";

interface CartItemCardProps {
    item: any;
    onRemove: (id: string) => void;
    removing?: boolean;
    onEditSchedule?: (item: any) => void;
}

export function CartItemCard({ item, onRemove, removing, onEditSchedule }: CartItemCardProps) {
    const rawName = item.employee_user?.full_name || item.employee_profile?.trade || 'Worker';
    const parts = rawName.trim().split(/\s+/);
    const toTitle = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
    const firstName = toTitle(parts[0] || 'Worker');
    const lastInitial = parts.length > 1 ? `${parts[parts.length - 1][0].toUpperCase()}.` : '';
    const displayName = `${firstName} ${lastInitial}`.trim();
    const photoUrl = item.employee_profile?.photo_url || item.employee_user?.avatar_url || null;

    const initials = (
        (parts[0]?.[0] || 'W') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
    ).toUpperCase().slice(0, 2);

    // Color theme based on worker initials
    const colorThemes = [
        { bg: "bg-blue-100", text: "text-blue-700", border: "border-blue-200" },
        { bg: "bg-amber-100", text: "text-amber-800", border: "border-amber-200" },
        { bg: "bg-emerald-100", text: "text-emerald-800", border: "border-emerald-200" },
        { bg: "bg-purple-100", text: "text-purple-800", border: "border-purple-200" },
    ];
    const themeIdx = (rawName.charCodeAt(0) || 0) % colorThemes.length;
    const theme = colorThemes[themeIdx];

    // Scope details
    const roleTitle = item.role_title || item.employee_roles?.[0]?.role_name || item.employee_profile?.trade || 'General Tradesperson';
    const specialty = item.specialty || item.employee_roles?.[0]?.specialties?.[0] || 'Interior / General';
    const sector = formatSectorName(item.sector || item.employee_roles?.[0]?.sectors?.[0] || 'Commercial');
    const projectType = formatProjectTypeName(item.project_type || item.employee_roles?.[0]?.project_types?.[0] || 'New Construction');

    // Booking & Rate
    const isOngoing = item.booking_type === 'Long-Term' || item.booking_type === 'long';
    const allInclusiveRate = item.hourly_rate * 1.30;

    // Shift times and billable hours
    const formatTime12 = (t?: string | null) => {
        if (!t) return null;
        const [hStr, mStr] = t.split(':');
        const h = parseInt(hStr, 10);
        const m = mStr || '00';
        if (isNaN(h)) return null;
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 === 0 ? 12 : h % 12;
        return `${String(h12).padStart(2, '0')}:${m.slice(0, 2)} ${ampm}`;
    };

    const startTimeFormatted = formatTime12(item.shift_start_time) || '07:00 AM';
    const endTimeFormatted = formatTime12(item.shift_end_time) || '03:30 PM';

    let billableHoursPerShift = 8;
    if (item.shift_start_time && item.shift_end_time) {
        const [sh, sm] = item.shift_start_time.split(':').map(Number);
        const [eh, em] = item.shift_end_time.split(':').map(Number);
        if (!isNaN(sh) && !isNaN(eh)) {
            const elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
            // standard unpaid break subtraction (30 min for >5h, 60 min for >=9h)
            const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
            const netMins = Math.max(0, elapsed - unpaid);
            billableHoursPerShift = netMins > 0 ? (netMins / 60) : 8;
        }
    }

    // Schedule dates display (supports continuous ranges and individual discrete dates)
    const datesList: string[] = Array.isArray(item.selected_dates) && item.selected_dates.length > 0
        ? item.selected_dates
        : [];

    let scheduleText = '';
    let shiftCount = 5;
    let isContinuous = true;

    if (isOngoing) {
        const startDateStr = new Date(item.start_date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
        scheduleText = `${startDateStr} (3-day recall)`;
        shiftCount = 5; // 1st week estimate
    } else if (datesList.length > 0) {
        shiftCount = datesList.length;
        const sorted = [...datesList].sort();
        
        isContinuous = true;
        for (let i = 0; i < sorted.length - 1; i++) {
            const d1 = new Date(sorted[i] + 'T00:00:00');
            const d2 = new Date(sorted[i + 1] + 'T00:00:00');
            const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
            // If consecutive (1) or over weekend (3)
            if (diff === 1 || (d1.getDay() === 5 && diff === 3)) {
                continue;
            } else {
                isContinuous = false;
                break;
            }
        }

        if (isContinuous && sorted.length > 1) {
            const s = new Date(sorted[0] + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            const e = new Date(sorted[sorted.length - 1] + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            scheduleText = `${s} - ${e} (${sorted.length} Shifts)`;
        } else {
            const formatted = sorted.map(d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })).join(', ');
            scheduleText = `${formatted} (${sorted.length} Shift${sorted.length > 1 ? 's' : ''})`;
        }
    } else {
        const s = new Date(item.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const e = new Date(item.end_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const diff = Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1;
        shiftCount = Math.max(1, diff);
        scheduleText = `${s} - ${e} (${shiftCount} Shifts)`;
    }

    const totalHours = shiftCount * billableHoursPerShift;
    const subtotal = totalHours * allInclusiveRate;

    return (
        <Card className="border border-card-border bg-white rounded-2xl shadow-xs overflow-hidden p-5 sm:p-6 space-y-4">
            {/* Header: Avatar, Name, Remove */}
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100">
                <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs ring-1 ring-slate-200/80 shadow-xs overflow-hidden shrink-0 relative flex items-center justify-center">
                        {photoUrl ? (
                            <PixelatedImage src={photoUrl} alt={displayName} sampleSize={12} className="w-full h-full object-cover" />
                        ) : (
                            <div className={`h-full w-full ${theme.bg} ${theme.text} flex items-center justify-center font-black text-xs`}>
                                {initials}
                            </div>
                        )}
                    </div>
                    <h3 className="font-extrabold text-base tracking-wide text-gray-900">
                        {displayName}
                    </h3>
                </div>
                <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    disabled={removing}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:text-red-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                    <Trash2 size={15} />
                    <span>Remove Worker</span>
                </button>
            </div>

            {/* 3-Column Body */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs py-1">
                {/* Column 1: Scope of Work */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                        Scope of Work
                    </span>
                    <p className="text-xs text-gray-900 leading-snug">
                        Assigned Role: <strong className="font-bold">{roleTitle}</strong>
                    </p>
                    <p className="text-xs text-gray-600">Specialty: {specialty}</p>
                    <p className="text-xs text-gray-600">Sector: {sector}</p>
                    <p className="text-xs text-gray-600">Project Type: {projectType}</p>
                </div>

                {/* Column 2: Schedule */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                        Schedule
                    </span>
                    <div className="text-xs text-gray-900 leading-snug">
                        <span className="font-semibold text-gray-700">{isOngoing ? "Start Date: " : "Dates: "}</span>
                        {isOngoing ? (
                            <span className="font-normal text-gray-800">{scheduleText}</span>
                        ) : isContinuous ? (
                            <span className="font-normal text-gray-800">{scheduleText}</span>
                        ) : (
                            <div className="mt-1 space-y-1">
                                <div className="flex flex-wrap gap-1">
                                    {datesList.slice(0, 4).map((d) => (
                                        <span key={d} className="inline-block bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded text-[11px] font-medium border border-slate-200">
                                            {new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                        </span>
                                    ))}
                                    {datesList.length > 4 && (
                                        <span className="inline-block bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded text-[11px] font-bold border border-blue-200">
                                            +{datesList.length - 4} more
                                        </span>
                                    )}
                                </div>
                                <span className="text-[10.5px] text-gray-500 font-medium block">
                                    ({shiftCount} Non-continuous Shifts)
                                </span>
                            </div>
                        )}
                    </div>
                    <p className="text-xs text-gray-600">
                        Shift: {startTimeFormatted} - {endTimeFormatted}
                    </p>
                    <p className="text-xs text-gray-500 font-medium">
                        ({billableHoursPerShift} billable hrs)
                    </p>
                </div>

                {/* Column 3: Booking Info */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                        Booking Info
                    </span>
                    <p className="text-xs text-gray-900 leading-snug">
                        Type: <strong className="font-semibold">{isOngoing ? "Ongoing Booking" : `Fixed Dates (${totalHours} hrs total)`}</strong>
                    </p>
                    <p className="text-xs text-gray-800 font-semibold">
                        Rate: <span className="font-bold">${allInclusiveRate.toFixed(2)}/hr</span>
                    </p>
                </div>
            </div>

            {/* Bottom Row: Edit Scheduled Dates Link + Subtotal */}
            <div className="flex items-center justify-between pt-3.5 border-t border-gray-100">
                {onEditSchedule ? (
                    <button
                        type="button"
                        onClick={() => onEditSchedule(item)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline transition-all cursor-pointer"
                    >
                        <Pencil size={13} />
                        <span>Edit Scheduled Dates</span>
                    </button>
                ) : (
                    <Link
                        href={`/app/marketplace?editWorkerId=${item.worker_id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline transition-all"
                    >
                        <Pencil size={13} />
                        <span>Edit Scheduled Dates</span>
                    </Link>
                )}

                <div className="text-right">
                    <span className="text-base sm:text-lg font-black text-gray-900">
                        {isOngoing ? "Subtotal (1st Week): " : "Subtotal: "}
                        ${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                </div>
            </div>
        </Card>
    );
}
