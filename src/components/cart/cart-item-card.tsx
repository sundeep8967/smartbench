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

    let billableHoursPerShift = item.shift_hours ? Number(item.shift_hours) : 8;
    if (item.shift_start_time && item.shift_end_time) {
        const [sh, sm] = item.shift_start_time.split(':').map(Number);
        const [eh, em] = item.shift_end_time.split(':').map(Number);
        if (!isNaN(sh) && !isNaN(eh)) {
            let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
            if (elapsed <= 0) {
                elapsed += 24 * 60; // Overnight shift spanning midnight
            }
            // standard unpaid break subtraction (30 min for >5h, 60 min for >=9h)
            const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
            const netMins = Math.max(0, elapsed - unpaid);
            billableHoursPerShift = netMins > 0 ? (netMins / 60) : (item.shift_hours ? Number(item.shift_hours) : 8);
        }
    }

    // Schedule dates display (supports continuous ranges and individual discrete dates)
    const datesList: string[] = Array.isArray(item.selected_dates) && item.selected_dates.length > 0
        ? item.selected_dates
        : [];

    let scheduleText = '';
    let shiftCount = 5;
    let isContinuous = true;

    // Trial period display
    const rawTrial = item.trial_policy || item.lender_company?.trial_policy || item.employee_profile?.trial_policy || 'None';
    const formatTrialPeriod = (policy: string) => {
        if (!policy || policy === 'None' || policy === 'none') return 'None';
        const formatted = policy.replace(/_/g, ' ');
        return formatted;
    };
    const trialPeriodText = formatTrialPeriod(rawTrial);

    // Weather dependent status
    // If a Booking is "Weather Dependent", show at the bottom of the "BOOKING INFO" column
    const isWeatherDependent = Boolean(
        item.weather_dependent ??
        item.is_weather_dependent ??
        (item.weather_condition ? true : false)
    );
    const weatherCondition = item.weather_condition || item.weather_conditions || 'Heavy Rain / Thunderstorm';

    // Shifts and schedules formatting
    // Helper to format shift time string
    const formatHoursVal = (h: number) => Number.isInteger(h) ? `${h} hrs` : `${h.toFixed(1)} hrs`;
    const shiftTimeRangeStr = `${startTimeFormatted} – ${endTimeFormatted}`;
    const shiftHoursStr = `(${formatHoursVal(billableHoursPerShift)})`;

    // Compute schedule this period / schedule dates
    interface ScheduleRow {
        dateLabel: string;
        timeRange: string;
        hoursLabel: string;
    }

    const scheduleRows: ScheduleRow[] = [];

    if (isOngoing) {
        // For ongoing: list upcoming scheduled shifts in this period starting from start_date
        const curDate = new Date(item.start_date + 'T00:00:00');
        // If selected_dates are given, use them; otherwise next 4-5 business days starting from start_date
        if (datesList.length > 0) {
            datesList.slice(0, 5).forEach((dStr) => {
                const d = new Date(dStr + 'T00:00:00');
                const mShort = d.toLocaleDateString('en-US', { month: 'short' });
                const dayNum = d.getDate();
                scheduleRows.push({
                    dateLabel: `${mShort} ${dayNum}:`,
                    timeRange: shiftTimeRangeStr,
                    hoursLabel: shiftHoursStr,
                });
            });
        } else {
            // Generate next available business days starting from start_date
            let count = 0;
            const d = new Date(curDate);
            while (count < 4) {
                const dayOfWeek = d.getDay();
                if (dayOfWeek !== 0 && dayOfWeek !== 6) {
                    const mShort = d.toLocaleDateString('en-US', { month: 'short' });
                    const dayNum = d.getDate();
                    scheduleRows.push({
                        dateLabel: `${mShort} ${dayNum}:`,
                        timeRange: shiftTimeRangeStr,
                        hoursLabel: shiftHoursStr,
                    });
                    count++;
                }
                d.setDate(d.getDate() + 1);
            }
        }
    } else {
        // Fixed dates: list each date in datesList or range
        if (datesList.length > 0) {
            const sorted = [...datesList].sort();
            sorted.forEach((dStr) => {
                const d = new Date(dStr + 'T00:00:00');
                const mShort = d.toLocaleDateString('en-US', { month: 'short' });
                const dayNum = d.getDate();

                // Check for per-shift schedule override
                const customShift = item.shift_schedules?.[dStr];
                let rowTimeRange = shiftTimeRangeStr;
                let rowHoursLabel = shiftHoursStr;

                if (customShift) {
                    const cStartFormatted = formatTime12(customShift.start_time) || startTimeFormatted;
                    const cEndFormatted = formatTime12(customShift.end_time) || endTimeFormatted;
                    rowTimeRange = `${cStartFormatted} – ${cEndFormatted}`;
                    const customHours = customShift.hours != null ? Number(customShift.hours) : billableHoursPerShift;
                    rowHoursLabel = `(${formatHoursVal(customHours)})`;
                }

                scheduleRows.push({
                    dateLabel: `${mShort} ${dayNum}:`,
                    timeRange: rowTimeRange,
                    hoursLabel: rowHoursLabel,
                });
            });
        } else {
            const d = new Date(item.start_date + 'T00:00:00');
            const mShort = d.toLocaleDateString('en-US', { month: 'short' });
            const dayNum = d.getDate();
            scheduleRows.push({
                dateLabel: `${mShort} ${dayNum}:`,
                timeRange: shiftTimeRangeStr,
                hoursLabel: shiftHoursStr,
            });
        }
    }

    // Shift counts & hours
    const shiftsThisPeriod = isOngoing ? (scheduleRows.length || 4) : (datesList.length || 1);
    const hoursThisPeriod = isOngoing
        ? shiftsThisPeriod * billableHoursPerShift
        : datesList.length > 0
        ? datesList.reduce((sum, dStr) => {
            const custom = item.shift_schedules?.[dStr];
            return sum + (custom?.hours != null ? Number(custom.hours) : billableHoursPerShift);
        }, 0)
        : billableHoursPerShift;

    // Recurring weekly shifts for ongoing
    const recurringWeeklyShifts = 5;
    const recurringWeeklyHours = recurringWeeklyShifts * billableHoursPerShift;

    // Days of week for recurring schedule
    const recurringDays = [
        { day: 'Mon', active: true },
        { day: 'Tue', active: true },
        { day: 'Wed', active: true },
        { day: 'Thur', active: true },
        { day: 'Fri', active: true },
        { day: 'Sat', active: false },
        { day: 'Sun', active: false },
    ];

    const subtotal = hoursThisPeriod * allInclusiveRate;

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

            {/* Grid Body: 4 columns for ongoing, 3 columns for fixed */}
            <div className={`grid grid-cols-1 ${isOngoing ? 'lg:grid-cols-4 md:grid-cols-2' : 'md:grid-cols-3'} gap-6 text-xs py-1`}>
                {/* Column 1: SCOPE OF WORK */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-2">
                        SCOPE OF WORK
                    </span>
                    <p className="text-xs text-gray-900 leading-snug">
                        Role: <strong className="font-bold">{roleTitle}</strong>
                    </p>
                    <p className="text-xs text-gray-600">
                        Specialty: <span className="text-gray-900 font-medium">{specialty}</span>
                    </p>
                    <p className="text-xs text-gray-600">
                        Sector: <span className="text-gray-900 font-medium">{sector}</span>
                    </p>
                    <p className="text-xs text-gray-600">
                        Project Type: <span className="text-gray-900 font-medium">{projectType}</span>
                    </p>
                    {item.project?.name && (
                        <p className="text-xs text-gray-600">
                            Project: <span className="text-gray-900 font-medium">{item.project.name}</span>
                        </p>
                    )}
                </div>

                {/* Column 2: BOOKING INFO */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-2">
                        BOOKING INFO
                    </span>
                    <p className="text-xs text-gray-900 leading-snug">
                        Type: <strong className="font-bold">{isOngoing ? "Ongoing" : "Fixed Dates"}</strong>
                    </p>
                    <p className="text-xs text-gray-900 leading-snug">
                        Rate: <strong className="font-bold">${allInclusiveRate.toFixed(2)}/hr</strong>
                    </p>

                    {isOngoing ? (
                        <>
                            <p className="text-xs text-gray-600">
                                Shifts This Period: <strong className="text-gray-900 font-bold">{shiftsThisPeriod}</strong>
                            </p>
                            <p className="text-xs text-gray-600">
                                Hours This Period: <strong className="text-gray-900 font-bold">{hoursThisPeriod}</strong>
                            </p>
                            <p className="text-xs text-gray-600">
                                Reoccuring Weekly Shifts: <strong className="text-gray-900 font-bold">{recurringWeeklyShifts}</strong>
                            </p>
                            <p className="text-xs text-gray-600">
                                Reoccuring Weekly Hours: <strong className="text-gray-900 font-bold">{recurringWeeklyHours}</strong>
                            </p>
                            <p className="text-xs text-gray-600">
                                Trial Period: <span className="text-gray-900 font-medium">{trialPeriodText}</span>
                            </p>
                        </>
                    ) : (
                        <>
                            <p className="text-xs text-gray-600">
                                Total Shifts: <strong className="text-gray-900 font-bold">{shiftsThisPeriod}</strong>
                            </p>
                            <p className="text-xs text-gray-600">
                                Total Hours: <strong className="text-gray-900 font-bold">{hoursThisPeriod}</strong>
                            </p>
                            <p className="text-xs text-gray-600">
                                Trial Period: <span className="text-gray-900 font-medium">{trialPeriodText}</span>
                            </p>
                        </>
                    )}

                    {/* Weather Dependent line at bottom of BOOKING INFO if applicable */}
                    {isWeatherDependent && (
                        <p className="text-xs text-amber-700 font-medium pt-1">
                            Weather Dependent: <span className="font-bold text-gray-900">{weatherCondition}</span>
                        </p>
                    )}
                </div>

                {/* Column 3: SCHEDULE / SCHEDULE THIS PERIOD */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-2">
                        {isOngoing ? "SCHEDULE THIS PERIOD" : "SCHEDULE"}
                    </span>
                    <div className="space-y-1 text-xs">
                        {scheduleRows.map((row, idx) => (
                            <div key={idx} className="flex items-center gap-2 text-gray-800">
                                <span className="font-semibold min-w-[42px] text-gray-700">{row.dateLabel}</span>
                                <span className="text-gray-900">{row.timeRange}</span>
                                <span className="text-gray-500 font-medium">{row.hoursLabel}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Column 4: REOCCURING SCHEDULE (Only on Ongoing) */}
                {isOngoing && (
                    <div className="space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-2">
                            REOCCURING SCHEDULE
                        </span>
                        <div className="space-y-1 text-xs">
                            {recurringDays.map((rd) => (
                                <div key={rd.day} className="flex items-center gap-2 text-gray-800">
                                    <span className="font-semibold min-w-[34px] text-gray-700">{rd.day}</span>
                                    {rd.active ? (
                                        <>
                                            <span className="text-gray-900">{shiftTimeRangeStr}</span>
                                            <span className="text-gray-500 font-medium">{shiftHoursStr}</span>
                                        </>
                                    ) : (
                                        <span className="text-gray-500 font-medium">(0 hrs)</span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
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
                        Subtotal: ${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                </div>
            </div>
        </Card>
    );
}
