"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatSectorName, formatProjectTypeName } from "@/lib/utils/format-trade-scope";
import { Checkbox } from "@/components/ui/checkbox";
import { computeEarliestPossibleArrival, SlaConfig } from "@/lib/services/sla";
import {
    Calendar as CalendarIcon,
    Briefcase,
    ChevronLeft,
    ChevronRight,
    Loader2,
    CheckCircle2,
    AlertTriangle,
    Zap,
    Info,
    X,
    Pencil,
    CloudRain,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface EditScheduleModalProps {
    open: boolean;
    onClose: () => void;
    cartItem: any;
    onSaveSuccess: () => Promise<void>;
}

function InfoTooltip({ text }: { text: string }) {
    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex items-center justify-center h-3.5 w-3.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 cursor-help shrink-0 transition-colors" aria-label="More info">
                        <Info size={10} strokeWidth={2.5} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0 font-normal">
                    {text}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

export function EditScheduleModal({
    open,
    onClose,
    cartItem,
    onSaveSuccess,
}: EditScheduleModalProps) {
    const { toast } = useToast();

    // Primary & Secondary roles from cart item or employee roles
    const employeeRoles = cartItem?.employee_roles || [];
    const allRoles: { label: string; role: any; type: "primary" | "secondary" }[] = [];

    const primaryRole = employeeRoles.find((r: any) => r.role_type === "primary") || employeeRoles[0];
    if (primaryRole) {
        allRoles.push({
            label: `${primaryRole.role_name} (Primary)`,
            role: primaryRole,
            type: "primary",
        });
    }

    employeeRoles
        .filter((r: any) => r !== primaryRole)
        .forEach((sr: any) => {
            allRoles.push({
                label: `${sr.role_name} (Secondary)`,
                role: sr,
                type: "secondary",
            });
        });

    // If no roles list is populated on cartItem, create fallback role from cartItem values
    if (allRoles.length === 0 && cartItem) {
        allRoles.push({
            label: `${cartItem.role_title || "General Tradesperson"} (Assigned)`,
            role: {
                role_name: cartItem.role_title || "General Tradesperson",
                specialties: cartItem.specialty ? [{ id: cartItem.specialty, name: cartItem.specialty }] : [{ id: "General", name: "General" }],
                sectors: [cartItem.sector || "Commercial"],
                project_types: [cartItem.project_type || "New Construction"],
            },
            type: "primary",
        });
    }

    const [selectedRoleType, setSelectedRoleType] = useState<string>("primary");
    const [selectedSpecialty, setSelectedSpecialty] = useState<string>("");
    const [selectedSector, setSelectedSector] = useState<string>("");
    const [selectedProjectType, setSelectedProjectType] = useState<string>("");

    const [bookingStructure, setBookingStructure] = useState<"fixed" | "ongoing">("fixed");
    const [shiftLengthHours, setShiftLengthHours] = useState<number>(8);
    const [startTime, setStartTime] = useState<string>("07:00 AM");
    const [selectedDates, setSelectedDates] = useState<string[]>([]);
    const [shiftOverrides, setShiftOverrides] = useState<Record<string, { startTime?: string; shiftLengthHours?: number }>>({});
    const [editingShiftDate, setEditingShiftDate] = useState<string | null>(null);
    const [companyProjects, setCompanyProjects] = useState<any[]>([]);
    const [selectedProjectId, setSelectedProjectId] = useState<string>("");
    const [isWeatherDependent, setIsWeatherDependent] = useState<boolean>(false);
    const [weatherCondition, setWeatherCondition] = useState<string>("Active Rain or Snow");

    // Granular weather conditions
    const [weatherRainSnow, setWeatherRainSnow] = useState<boolean>(true);
    const [weatherGroundSaturation, setWeatherGroundSaturation] = useState<boolean>(false);
    const [weatherFeelsLikeTemp, setWeatherFeelsLikeTemp] = useState<boolean>(false);
    const [tempAbove, setTempAbove] = useState<string>("");
    const [tempBelow, setTempBelow] = useState<string>("");
    const [weatherWind, setWeatherWind] = useState<boolean>(false);
    const [windSpeed, setWindSpeed] = useState<string>("");

    const computeWeatherConditionString = (
        rainSnow: boolean,
        groundSat: boolean,
        feelsLike: boolean,
        tAbove: string,
        tBelow: string,
        wind: boolean,
        wSpeed: string
    ) => {
        const parts: string[] = [];
        if (rainSnow) parts.push("Active Rain or Snow");
        if (groundSat) parts.push("Ground Saturation (Rain in past 24 hrs)");
        if (feelsLike) {
            const tempParts: string[] = [];
            if (tAbove) tempParts.push(`Above ${tAbove}`);
            if (tBelow) tempParts.push(`Below ${tBelow}`);
            if (tempParts.length > 0) {
                parts.push(`Feels-Like Temp (${tempParts.join(", ")})`);
            } else {
                parts.push("Feels-Like Temperature");
            }
        }
        if (wind) {
            parts.push(wSpeed ? `Wind (${wSpeed})` : "High Wind");
        }
        return parts.length > 0 ? parts.join("; ") : "Active Rain or Snow";
    };

    // Calendar month display (Sunday-first, full monthly grid)
    const [displayDate, setDisplayDate] = useState<Date>(() => new Date());

    // Worker availability data
    const [availableDatesList, setAvailableDatesList] = useState<string[] | null>(null);
    const [blockedDatesList, setBlockedDatesList] = useState<string[]>([]);
    const [bookedDatesList, setBookedDatesList] = useState<string[]>([]);
    const [availStartDate, setAvailStartDate] = useState<string | null>(null);
    const [availEndDate, setAvailEndDate] = useState<string | null>(null);
    const [loadingAvail, setLoadingAvail] = useState(false);
    const [saving, setSaving] = useState(false);

    // Active role derived
    const activeRole = allRoles.find((r) => r.type === selectedRoleType)?.role || allRoles[0]?.role || null;

    // Reset and initialize state when opened
    useEffect(() => {
        if (open && cartItem) {
            // Initial dates
            const freshDates = Array.isArray(cartItem.selected_dates) && cartItem.selected_dates.length > 0
                ? [...cartItem.selected_dates].sort()
                : cartItem.start_date
                ? [cartItem.start_date.split("T")[0]]
                : [];
            setSelectedDates(freshDates);

            // Populate initial shiftOverrides if present on cartItem
            const initialOverrides: Record<string, { startTime?: string; shiftLengthHours?: number }> = {};
            if (cartItem.shift_schedules && typeof cartItem.shift_schedules === "object") {
                Object.entries(cartItem.shift_schedules).forEach(([dStr, sched]: [string, any]) => {
                    if (sched) {
                        let stFormatted: string | undefined = undefined;
                        if (sched.start_time) {
                            const [hStr, mStr] = sched.start_time.split(":");
                            const h = parseInt(hStr, 10);
                            if (!isNaN(h)) {
                                const ampm = h >= 12 ? "PM" : "AM";
                                const h12 = h % 12 === 0 ? 12 : h % 12;
                                stFormatted = `${String(h12).padStart(2, "0")}:${(mStr || "00").slice(0, 2)} ${ampm}`;
                            }
                        }
                        initialOverrides[dStr] = {
                            ...(stFormatted ? { startTime: stFormatted } : {}),
                            ...(sched.hours ? { shiftLengthHours: Number(sched.hours) } : {}),
                        };
                    }
                });
            }
            setShiftOverrides(initialOverrides);
            setEditingShiftDate(null);

            // Structure
            const isLong = cartItem.booking_type === "Long-Term" || cartItem.booking_type === "long";
            setBookingStructure(isLong ? "ongoing" : "fixed");

            // Role selection
            const matchedRole = allRoles.find(r => r.role?.role_name === cartItem.role_title);
            setSelectedRoleType(matchedRole ? matchedRole.type : (allRoles[0]?.type || "primary"));

            setSelectedSpecialty(cartItem.specialty || "");
            setSelectedSector(cartItem.sector ? formatSectorName(cartItem.sector) : "");
            setSelectedProjectType(cartItem.project_type ? formatProjectTypeName(cartItem.project_type) : "");
            setSelectedProjectId(cartItem.project_id || cartItem.project?.id || "");

            // Weather dependency
            const isWDep = Boolean(cartItem.weather_dependent || cartItem.is_weather_dependent);
            setIsWeatherDependent(isWDep);
            const rawWCond = cartItem.weather_condition || "Active Rain or Snow";
            setWeatherCondition(rawWCond);

            setWeatherRainSnow(rawWCond.includes("Active Rain or Snow") || rawWCond.includes("Rain") || !isWDep);
            setWeatherGroundSaturation(rawWCond.includes("Ground Saturation"));
            const hasFeelsLike = rawWCond.includes("Feels-Like") || rawWCond.includes("Heat") || rawWCond.includes("Freezing") || rawWCond.includes("°F");
            setWeatherFeelsLikeTemp(hasFeelsLike);
            const aboveMatch = rawWCond.match(/Above\s*(\d+°F)/i);
            setTempAbove(aboveMatch ? aboveMatch[1] : "");
            const belowMatch = rawWCond.match(/Below\s*(\d+°F)/i);
            setTempBelow(belowMatch ? belowMatch[1] : "");
            const hasWind = rawWCond.includes("Wind");
            setWeatherWind(hasWind);
            const windMatch = rawWCond.match(/(\d+\s*mph)/i);
            setWindSpeed(windMatch ? windMatch[1] : "");

            // Fetch user company projects
            const borrowerCompId = cartItem.borrower_company_id;
            if (borrowerCompId) {
                fetch(`/api/projects/list?companyId=${borrowerCompId}`)
                    .then(res => res.json())
                    .then(data => {
                        const projs = Array.isArray(data) ? data : (data.projects || []);
                        setCompanyProjects(projs);
                    })
                    .catch(() => {});
            }

            // Shift times
            if (cartItem.shift_start_time) {
                const [hStr, mStr] = cartItem.shift_start_time.split(":");
                const h = parseInt(hStr, 10);
                if (!isNaN(h)) {
                    const ampm = h >= 12 ? "PM" : "AM";
                    const h12 = h % 12 === 0 ? 12 : h % 12;
                    setStartTime(`${String(h12).padStart(2, "0")}:${(mStr || "00").slice(0, 2)} ${ampm}`);
                }
            } else if (cartItem.start_time) {
                setStartTime(cartItem.start_time);
            } else {
                setStartTime("07:00 AM");
            }

            // Shift hours
            let calculatedHours = cartItem.shift_hours ? Number(cartItem.shift_hours) : 8;
            if (cartItem.shift_start_time && cartItem.shift_end_time) {
                const [sh, sm] = cartItem.shift_start_time.split(":").map(Number);
                const [eh, em] = cartItem.shift_end_time.split(":").map(Number);
                if (!isNaN(sh) && !isNaN(eh)) {
                    let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                    if (elapsed <= 0) {
                        elapsed += 24 * 60; // Overnight shift spanning midnight
                    }
                    const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                    calculatedHours = Math.round(Math.max(4, (elapsed - unpaid) / 60));
                }
            } else if (cartItem.shift_hours) {
                calculatedHours = Number(cartItem.shift_hours);
            }
            setShiftLengthHours(calculatedHours || 8);

            // Initialize calendar month from first selected date or today
            const firstDateStr = freshDates[0] || cartItem.start_date;
            if (firstDateStr) {
                const parts = firstDateStr.split("T")[0].split("-");
                if (parts.length === 3) {
                    setDisplayDate(new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1));
                }
            } else {
                const d = new Date();
                setDisplayDate(new Date(d.getFullYear(), d.getMonth(), 1));
            }

            // Fetch live availability
            const workerId = cartItem.worker_id || cartItem.employee_id;
            if (workerId) {
                setLoadingAvail(true);
                fetch(`/api/employees/availability?worker_id=${workerId}`)
                    .then((res) => res.json())
                    .then((data) => {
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

    // Keep scope fields valid on role change
    useEffect(() => {
        if (!activeRole) return;
        const availableSpecs = activeRole.specialties || [];
        if (selectedSpecialty) {
            const hasMatch = availableSpecs.some((s: any) => s.id === selectedSpecialty || s.name === selectedSpecialty);
            if (!hasMatch && availableSpecs.length > 0) {
                setSelectedSpecialty(availableSpecs[0].name || availableSpecs[0].id);
            }
        } else if (availableSpecs.length > 0) {
            setSelectedSpecialty(availableSpecs[0].name || availableSpecs[0].id);
        }

        const availableSectors = (activeRole.sectors && activeRole.sectors.length > 0
            ? activeRole.sectors
            : ["Commercial", "Residential", "Industrial"]).map((sec: string) => formatSectorName(sec));
        if (selectedSector && !availableSectors.includes(selectedSector)) {
            setSelectedSector(availableSectors[0]);
        } else if (!selectedSector && availableSectors.length > 0) {
            setSelectedSector(availableSectors[0]);
        }

        const availablePts = (activeRole.project_types && activeRole.project_types.length > 0
            ? activeRole.project_types
            : ["New Construction", "Renovation", "Service & Repair"]).map((pt: string) => formatProjectTypeName(pt));
        if (selectedProjectType && !availablePts.includes(selectedProjectType)) {
            setSelectedProjectType(availablePts[0]);
        } else if (!selectedProjectType && availablePts.length > 0) {
            setSelectedProjectType(availablePts[0]);
        }
    }, [activeRole?.id, activeRole?.role_id, selectedRoleType]);

    if (!cartItem) return null;

    // Rate calculations
    const hourlyRate = cartItem.hourly_rate || 0;
    const allInclusiveRate = hourlyRate * 1.30;
    const minHours = cartItem.employee_profile?.minimum_shift_length_hours || 4;

    // Timezone-safe local date string formatter (YYYY-MM-DD)
    const formatLocalDate = (d: Date): string => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    };

    // Helper: Parse 24h time ("07:00:00" or "07:00") into minutes from midnight
    const parseTimeToMinutes = (tStr?: string | null): number | null => {
        if (!tStr) return null;
        const parts = tStr.trim().split(":");
        if (parts.length < 2) return null;
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) || 0;
        return isNaN(h) ? null : h * 60 + m;
    };

    // Spec: Booking & SLA Timers.md — Part 1: Allowable Start Times for Same-Day Shifts
    // Earliest Possible Arrival = MAX(Search Time, Business Hours Start) + SLA Timer (30m) + Same-Day Notice Requirement
    const earliestSameDayArrival = (() => {
        if (!cartItem) return null;
        const now = new Date();
        const tz = cartItem.lender_company?.timezone || "America/Chicago";
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
        const localTodayStr = (() => {
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, "0");
            const d = String(now.getDate()).padStart(2, "0");
            return `${y}-${m}-${d}`;
        })();
        const slaConfig: SlaConfig = {
            businessHoursStart: (cartItem.lender_company?.business_hours_start || "07:00").slice(0, 5),
            businessHoursEnd: (cartItem.lender_company?.business_hours_end || "17:00").slice(0, 5),
            quietHoursStart: (cartItem.lender_company?.quiet_hours_start || "20:00").slice(0, 5),
            quietHoursEnd: (cartItem.lender_company?.quiet_hours_end || "05:00").slice(0, 5),
            timezone: tz,
        };
        const noticeHours = Number(cartItem.employee_profile?.same_day_notice_hours ?? 1.5);
        const arrivalDate = computeEarliestPossibleArrival(slaConfig, noticeHours, now);

        const arrivalParts = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
        }).formatToParts(arrivalDate);
        const h12 = arrivalParts.find(p => p.type === 'hour')?.value ?? '12';
        const mStr = arrivalParts.find(p => p.type === 'minute')?.value ?? '00';
        const dayPeriod = arrivalParts.find(p => p.type === 'dayPeriod')?.value?.toUpperCase() ?? 'AM';

        const h24Parts = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }).formatToParts(arrivalDate);
        const arrH24 = Number(h24Parts.find(p => p.type === 'hour')?.value ?? 0);
        const arrM = Number(h24Parts.find(p => p.type === 'minute')?.value ?? 0);
        const rawArrivalMinutes = arrH24 * 60 + arrM;
        // Ceil to next 30-minute interval so allowable arrival always matches a discrete dropdown option
        const arrivalMinutes = Math.min(24 * 60, Math.ceil(rawArrivalMinutes / 30) * 30);
        const arrDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(arrivalDate);

        // Formatted 12-hour arrival display (matching the 30-min rounded arrival slot)
        const displayH24 = Math.floor(arrivalMinutes / 60) % 24;
        const displayM = arrivalMinutes % 60;
        const displayAmpm = displayH24 >= 12 ? "PM" : "AM";
        const displayH12 = displayH24 % 12 === 0 ? 12 : displayH24 % 12;
        const rawH24 = arrH24 % 24;
        const rawAmpm = rawH24 >= 12 ? "PM" : "AM";
        const rawH12 = rawH24 % 12 === 0 ? 12 : rawH24 % 12;
        const formattedRawArrival = `${String(rawH12).padStart(2, "0")}:${String(arrM).padStart(2, "0")} ${rawAmpm}`;
        const formattedArrival = `${String(displayH12).padStart(2, "0")}:${String(displayM).padStart(2, "0")} ${displayAmpm}`;

        return {
            todayStr,
            localTodayStr,
            arrivalDate,
            arrivalDateStr: arrDateStr,
            rawArrivalMinutes,
            formattedRawArrival,
            arrivalMinutes,
            formattedArrival,
            noticeHours,
        };
    })();

    // Helper: Check if a date string represents today
    const isDateToday = (dStr: string) => {
        if (!dStr) return false;
        if (earliestSameDayArrival) {
            return dStr === earliestSameDayArrival.todayStr || dStr === earliestSameDayArrival.localTodayStr;
        }
        const tz = cartItem?.lender_company?.timezone || "America/Chicago";
        const tzToday = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
        return dStr === tzToday;
    };

    // Date Availability check
    const isDateAvailable = (dateStr: string) => {
        const tz = cartItem.lender_company?.timezone || "America/Chicago";
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
        if (dateStr < todayStr && !isDateToday(dateStr)) return false;
        // Same-Day Opt-In Gate: today's date requires same_day_opt_in to be true
        if (isDateToday(dateStr)) {
            if (!sameDayOptIn) return false;
            if (earliestSameDayArrival) {
                // If earliest arrival falls on a subsequent day (e.g. after business hours / quiet hours rollover), today cannot be booked
                if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                    return false;
                }
                const wLatest = parseTimeToMinutes(cartItem.employee_profile?.latest_end_time);
                const is24h = (cartItem.employee_profile?.earliest_start_time?.slice(0, 5) === "00:00" &&
                    (cartItem.employee_profile?.latest_end_time?.slice(0, 5) === "24:00" ||
                     cartItem.employee_profile?.latest_end_time?.slice(0, 5) === "00:00" ||
                     cartItem.employee_profile?.latest_end_time?.startsWith("24")));
                if (wLatest !== null && !is24h) {
                    const minShiftM = shiftLengthHours * 60;
                    if (earliestSameDayArrival.arrivalMinutes + minShiftM > wLatest) {
                        return false;
                    }
                }
            }
        }
        if (!availableDatesList || availableDatesList.length === 0 || !availableDatesList.includes(dateStr)) {
            return false;
        }
        if (availStartDate && dateStr < availStartDate.slice(0, 10)) return false;
        if (availEndDate && dateStr > availEndDate.slice(0, 10)) return false;
        if (blockedDatesList && blockedDatesList.includes(dateStr)) return false;
        if (bookedDatesList && bookedDatesList.includes(dateStr)) return false;
        return true;
    };

    // Next 10 business days for Ongoing check
    const getNext10BusinessDays = (startDateStr: string): string[] => {
        const dates: string[] = [];
        const cur = new Date(startDateStr + "T00:00:00");
        while (dates.length < 10) {
            const dayOfWeek = cur.getDay(); // 0 = Sun, 6 = Sat
            if (dayOfWeek !== 0 && dayOfWeek !== 6) {
                dates.push(formatLocalDate(cur));
            }
            cur.setDate(cur.getDate() + 1);
        }
        return dates;
    };

    // Ongoing eligibility (7 green days out of 10)
    const ongoingEligibility = (() => {
        if (bookingStructure !== "ongoing" || selectedDates.length === 0) {
            return { isValid: true, availableCount: 0, total: 10, conflictDates: [] };
        }
        const bDays = getNext10BusinessDays(selectedDates[0]);
        const availableBDays = bDays.filter((d) => isDateAvailable(d));
        const conflictBDays = bDays.filter((d) => !isDateAvailable(d));
        return {
            isValid: availableBDays.length >= 7,
            availableCount: availableBDays.length,
            total: 10,
            conflictDates: conflictBDays,
        };
    })();

    // Short Notice Calculation (aligned with SLA spec Table 2.1 & sla.ts)
    // Short-Notice / Same-Day SLA applies if:
    // 1) Earliest date is TODAY, OR
    // 2) Earliest date is TOMORROW and the request is made AFTER the lender company's Business Hours end
    const isShortNotice = (() => {
        if (selectedDates.length === 0) return false;
        const now = new Date();

        const todayStr = formatLocalDate(now);
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = formatLocalDate(tomorrow);

        const earliestDate = [...selectedDates].sort()[0];

        // 1) Today's shift is always Same-Day / Short-Notice
        if (earliestDate === todayStr) return true;

        // 2) Tomorrow's shift is Short-Notice ONLY IF current local time is after Business Hours end
        if (earliestDate === tomorrowStr) {
            const bhEndStr = (cartItem?.lender_company?.business_hours_end || "17:00").slice(0, 5);
            const [endH, endM] = bhEndStr.split(":").map(Number);
            const bhEndFraction = endH + (endM || 0) / 60;

            const currentFraction = now.getHours() + now.getMinutes() / 60;

            return currentFraction >= bhEndFraction;
        }

        return false;
    })();

    const sameDayOptIn = Boolean(cartItem.employee_profile?.same_day_opt_in);
    const isShortNoticeApplied = isShortNotice && sameDayOptIn;

    const hasTodaySelected = selectedDates.some(d => isDateToday(d));

    // Check if start time violates same-day allowable arrival
    const isStartTimeViolated = (() => {
        if (!earliestSameDayArrival || (!hasTodaySelected && selectedDates.length > 0)) return false;
        const match = startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (!match) return false;
        let h = parseInt(match[1], 10);
        const mins = parseInt(match[2], 10);
        const p = match[3].toUpperCase();
        if (p === "PM" && h < 12) h += 12;
        if (p === "AM" && h === 12) h = 0;
        const totalM = h * 60 + mins;
        let isViolated = false;
        if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
            isViolated = true;
        } else {
            isViolated = totalM < earliestSameDayArrival.arrivalMinutes;
        }
        if (!isViolated && shiftOverrides) {
            for (const d of selectedDates) {
                if (isDateToday(d) && shiftOverrides[d]?.startTime) {
                    if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                        isViolated = true;
                        break;
                    }
                    const customMatch = shiftOverrides[d].startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
                    if (customMatch) {
                        let ch = parseInt(customMatch[1], 10);
                        const cmins = parseInt(customMatch[2], 10);
                        const cp = customMatch[3].toUpperCase();
                        if (cp === "PM" && ch < 12) ch += 12;
                        if (cp === "AM" && ch === 12) ch = 0;
                        if (ch * 60 + cmins < earliestSameDayArrival.arrivalMinutes) {
                            isViolated = true;
                            break;
                        }
                    }
                }
            }
        }
        return isViolated;
    })();

    // Shift Calculations (Paid/Unpaid breaks and formatted end time)
    const { paidBreakMinutes, unpaidBreakMinutes, formattedEndTime } = (() => {
        let paidBreak = 0;
        const lenderBreakPolicy = cartItem.employee_profile?.lender_break_policy;
        if (lenderBreakPolicy !== "None") {
            const breakReqHours = cartItem.employee_profile?.lender_break_required_after_hours ?? 4;
            if (shiftLengthHours >= breakReqHours) {
                const singleBreakDuration = cartItem.employee_profile?.lender_break_duration_minutes ?? 15;
                const restBreaksCount = shiftLengthHours >= 12 ? 3 : shiftLengthHours >= 8 ? 2 : 1;
                paidBreak = restBreaksCount * singleBreakDuration;
            }
        }

        let unpaidBreak = 0;
        const lenderLunchPolicy = cartItem.employee_profile?.lender_lunch_policy;
        if (lenderLunchPolicy !== "None") {
            const lunchReqHours = cartItem.employee_profile?.lender_lunch_required_after_hours ?? 5;
            if (shiftLengthHours >= lunchReqHours) {
                unpaidBreak = cartItem.employee_profile?.lender_lunch_duration_minutes ?? (lenderLunchPolicy === "60_Minutes" ? 60 : 30);
            }
        }

        const match = startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        let start24H = 7;
        let start24M = 0;
        if (match) {
            let hours = parseInt(match[1], 10);
            const minutes = parseInt(match[2], 10);
            const ampm = match[3].toUpperCase();
            if (ampm === "PM" && hours < 12) hours += 12;
            if (ampm === "AM" && hours === 12) hours = 0;
            start24H = hours;
            start24M = minutes;
        }

        const totalElapsedMin = start24H * 60 + start24M + shiftLengthHours * 60 + unpaidBreak;
        const endH = Math.floor(totalElapsedMin / 60) % 24;
        const endM = totalElapsedMin % 60;
        const endAmpm = endH >= 12 ? "PM" : "AM";
        const end12H = endH % 12 === 0 ? 12 : endH % 12;
        const formattedEnd = `${String(end12H).padStart(2, "0")}:${String(endM).padStart(2, "0")} ${endAmpm}`;

        return {
            paidBreakMinutes: paidBreak,
            unpaidBreakMinutes: unpaidBreak,
            formattedEndTime: formattedEnd,
        };
    })();

    // Helper: Compute shift start, end, and billable hours for a specific date (incorporating shiftOverrides)
    const getShiftInfoForDate = (dateStr: string) => {
        const override = shiftOverrides[dateStr];
        const sTime = override?.startTime || startTime;
        const sHours = override?.shiftLengthHours ?? shiftLengthHours;

        let unpaidBreak = 0;
        const lenderLunchPolicy = cartItem.employee_profile?.lender_lunch_policy;
        if (lenderLunchPolicy !== "None") {
            const lunchReqHours = cartItem.employee_profile?.lender_lunch_required_after_hours ?? 5;
            if (sHours >= lunchReqHours) {
                unpaidBreak = cartItem.employee_profile?.lender_lunch_duration_minutes ?? (lenderLunchPolicy === "60_Minutes" ? 60 : 30);
            }
        }

        const match = sTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        let start24H = 7;
        let start24M = 0;
        if (match) {
            let hours = parseInt(match[1], 10);
            const minutes = parseInt(match[2], 10);
            const ampm = match[3].toUpperCase();
            if (ampm === "PM" && hours < 12) hours += 12;
            if (ampm === "AM" && hours === 12) hours = 0;
            start24H = hours;
            start24M = minutes;
        }

        const totalElapsedMin = start24H * 60 + start24M + sHours * 60 + unpaidBreak;
        const endH = Math.floor(totalElapsedMin / 60) % 24;
        const endM = totalElapsedMin % 60;
        const endAmpm = endH >= 12 ? "PM" : "AM";
        const end12H = endH % 12 === 0 ? 12 : endH % 12;
        const formattedEndTimeStr = `${String(end12H).padStart(2, "0")}:${String(endM).padStart(2, "0")} ${endAmpm}`;

        return {
            startTime: sTime,
            shiftHours: sHours,
            formattedEndTime: formattedEndTimeStr,
            timeRangeStr: `${sTime} – ${formattedEndTimeStr}`,
            start24: `${String(start24H).padStart(2, "0")}:${String(start24M).padStart(2, "0")}`,
            end24: `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`,
        };
    };

    // Financial totals (incorporating per-shift overrides)
    const dayCount = selectedDates.length;
    const totalHoursFixed = selectedDates.reduce((sum, d) => {
        const info = getShiftInfoForDate(d);
        return sum + info.shiftHours;
    }, 0);
    const estimatedTotalFixed = totalHoursFixed * allInclusiveRate;

    const ongoingFirstWeekShifts = (() => {
        if (bookingStructure !== "ongoing" || selectedDates.length === 0) return 5;
        const bDays = getNext10BusinessDays(selectedDates[0]).slice(0, 5);
        const availCount = bDays.filter((d) => isDateAvailable(d)).length;
        return availCount > 0 ? availCount : 5;
    })();
    const ongoingFirstWeekEst = ongoingFirstWeekShifts * shiftLengthHours * allInclusiveRate;

    // Date Toggle
    const handleDateToggle = (dateStr: string) => {
        if (bookingStructure === "ongoing") {
            setSelectedDates([dateStr]);
        } else {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const targetDate = new Date(dateStr + "T00:00:00");
            const diffDaysFromToday = Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

            if (diffDaysFromToday > 30) {
                toast({
                    title: "Advance Horizon Notice",
                    description: "Fixed dates can be scheduled up to 30 days in advance.",
                    variant: "destructive",
                });
                return;
            }

            if (selectedDates.includes(dateStr)) {
                if (selectedDates.length === 1) return; // Keep at least one date
                setSelectedDates(selectedDates.filter((d) => d !== dateStr));
            } else {
                setSelectedDates([...selectedDates, dateStr].sort());
            }
        }
    };

    // Calendar navigation & rendering
    const year = displayDate.getFullYear();
    const month = displayDate.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 = Sunday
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

    // Save Updates
    const handleSave = async () => {
        if (selectedDates.length === 0) return;
        setSaving(true);
        try {
            const match = startTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
            let start24 = "07:00";
            if (match) {
                let hours = parseInt(match[1], 10);
                const minutes = match[2];
                const ampm = match[3].toUpperCase();
                if (ampm === "PM" && hours < 12) hours += 12;
                if (ampm === "AM" && hours === 12) hours = 0;
                start24 = `${String(hours).padStart(2, "0")}:${minutes}`;
            }

            const [sh, sm] = start24.split(":").map(Number);
            const totalMin = sh * 60 + sm + shiftLengthHours * 60 + unpaidBreakMinutes;
            const endH = Math.floor(totalMin / 60) % 24;
            const endM = totalMin % 60;
            const end24 = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;

            const sortedDates = [...selectedDates].sort();
            const startIso = sortedDates[0] ? `${sortedDates[0]}T00:00:00.000Z` : new Date().toISOString();
            const endIso = sortedDates[sortedDates.length - 1]
                ? `${sortedDates[sortedDates.length - 1]}T23:59:59.999Z`
                : startIso;

            // Build shift schedules map for per-shift custom hours
            const shiftSchedulesMap: Record<string, { start_time: string; end_time: string; hours: number }> = {};
            sortedDates.forEach((d) => {
                const sInfo = getShiftInfoForDate(d);
                shiftSchedulesMap[d] = {
                    start_time: sInfo.start24,
                    end_time: sInfo.end24,
                    hours: sInfo.shiftHours,
                };
            });

            const res = await fetch(`/api/cart/${cartItem.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    selected_dates: sortedDates,
                    shift_schedules: shiftSchedulesMap,
                    start_date: startIso,
                    end_date: bookingStructure === "ongoing" ? new Date(new Date(startIso).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString() : endIso,
                    shift_hours: shiftLengthHours,
                    shift_start_time: start24,
                    shift_end_time: end24,
                    booking_type: bookingStructure === "ongoing" ? "long" : "short",
                    role_title: activeRole?.role_name || cartItem.role_title,
                    specialty: selectedSpecialty,
                    sector: selectedSector,
                    project_type: selectedProjectType,
                    project_id: selectedProjectId || null,
                    weather_dependent: isWeatherDependent,
                    weather_condition: isWeatherDependent
                        ? computeWeatherConditionString(weatherRainSnow, weatherGroundSaturation, weatherFeelsLikeTemp, tempAbove, tempBelow, weatherWind, windSpeed)
                        : null,
                }),
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || "Failed to update schedule");
            }

            await onSaveSuccess();
            onClose();
        } catch (err: any) {
            toast({
                title: "Update Failed",
                description: err.message || "Failed to save schedule changes",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const hasDates = selectedDates.length > 0;
    const isSaveDisabled = saving || !hasDates || (bookingStructure === "ongoing" && !ongoingEligibility.isValid) || isStartTimeViolated;

    const displayName = cartItem.employee_user?.full_name || cartItem.employee_profile?.trade || "Worker";

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent className="sm:max-w-[460px] !p-0 overflow-hidden rounded-2xl sm:rounded-3xl border border-gray-200 bg-white shadow-2xl flex flex-col max-h-[92vh]">
                <DialogTitle className="sr-only">Edit Schedule — {displayName}</DialogTitle>
                <DialogDescription className="sr-only">Configure Scope of Work, Booking Structure, Shift Details, and Dates</DialogDescription>

                {/* Modal Header */}
                <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-gray-100 shrink-0">
                    <div>
                        <span className="text-xs font-black uppercase tracking-wider text-gray-900 block">
                            EDIT SCHEDULE &amp; SCOPE
                        </span>
                        <p className="text-xs text-gray-500 font-medium mt-0.5">{displayName}</p>
                    </div>
                    <div className="text-right">
                        <span className="text-lg font-black text-gray-900">
                            ${allInclusiveRate.toFixed(2)}
                        </span>
                        <span className="text-xs font-normal text-gray-500 ml-1">/ hr</span>
                    </div>
                </div>

                {/* Scrollable Form Body (All details of VIEW PROFILE > RIGHT PANEL) */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {/* 1. Select Scope of Work */}
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                            <label className="text-xs font-bold text-gray-800">
                                1. Scope of Work
                            </label>
                            <InfoTooltip text="These four fields define the scope of work for this booking." />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Role</span>
                                <Select
                                    value={selectedRoleType || "primary"}
                                    onValueChange={(val) => setSelectedRoleType(val)}
                                    disabled={allRoles.length <= 1}
                                >
                                    <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select Role" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {allRoles.map((r, idx) => (
                                            <SelectItem key={idx} value={r.type} className="text-xs font-medium cursor-pointer">
                                                {r.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Specialty</span>
                                <Select
                                    value={selectedSpecialty || ""}
                                    onValueChange={setSelectedSpecialty}
                                >
                                    <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select Specialty" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {(activeRole?.specialties && activeRole.specialties.length > 0
                                            ? activeRole.specialties
                                            : [{ id: "General", name: "General" }]
                                        ).map((s: any, idx: number) => (
                                            <SelectItem key={idx} value={s.id || s.name} className="text-xs font-medium cursor-pointer">
                                                {s.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Sector</span>
                                <Select
                                    value={selectedSector || ""}
                                    onValueChange={setSelectedSector}
                                >
                                    <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select Sector" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {Array.from(new Set<string>((activeRole?.sectors && activeRole.sectors.length > 0
                                            ? activeRole.sectors
                                            : ["Commercial", "Residential", "Industrial"]
                                        ).map((sec: string) => formatSectorName(sec)))).map((sec: string, idx: number) => (
                                            <SelectItem key={idx} value={sec} className="text-xs font-medium cursor-pointer">
                                                {sec}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Project Type</span>
                                <Select
                                    value={selectedProjectType || ""}
                                    onValueChange={setSelectedProjectType}
                                >
                                    <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select Project Type" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {Array.from(new Set<string>((activeRole?.project_types && activeRole.project_types.length > 0
                                            ? activeRole.project_types
                                            : ["New Construction", "Renovation", "Service & Repair"]
                                        ).map((pt: string) => formatProjectTypeName(pt)))).map((pt: string, idx: number) => (
                                            <SelectItem key={idx} value={pt} className="text-xs font-medium cursor-pointer">
                                                {pt}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Project / Job Site Assignment */}
                        <div className="pt-1.5">
                            <span className="text-[10px] text-gray-500 font-medium block mb-1">Assigned Project / Job Site</span>
                            <Select
                                value={selectedProjectId || ""}
                                onValueChange={setSelectedProjectId}
                            >
                                <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                    <SelectValue placeholder="Select Project" />
                                </SelectTrigger>
                                <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                    {companyProjects.length === 0 ? (
                                        <div className="p-2 text-xs text-gray-500 text-center">No projects found</div>
                                    ) : (
                                        companyProjects.map((proj: any) => (
                                            <SelectItem key={proj.id} value={proj.id} className="text-xs font-medium cursor-pointer">
                                                {proj.name} {proj.address ? `(${proj.address})` : ''}
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Weather Dependency Configuration */}
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 mt-2">
                            <div className="flex items-center justify-between">
                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <Checkbox
                                        checked={isWeatherDependent}
                                        onCheckedChange={(checked) => setIsWeatherDependent(Boolean(checked))}
                                        className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                    />
                                    <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                                        <CloudRain size={14} className="text-blue-600" />
                                        Weather Dependent Booking
                                    </span>
                                </label>
                                <InfoTooltip text="If this booking is weather dependent, cancellations or delays caused by severe weather qualify for metric-neutral weather waivers and appear in the booking info." />
                            </div>

                            {isWeatherDependent && (
                                <div className="pt-2 pl-6 space-y-3 animate-in fade-in duration-150">
                                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                                        Conditions For Cancellation
                                    </span>

                                    {/* Option 1: Active Rain or Snow */}
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <Checkbox
                                            checked={weatherRainSnow}
                                            onCheckedChange={(checked) => setWeatherRainSnow(Boolean(checked))}
                                            className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                        />
                                        <span className="text-xs font-medium text-gray-800">
                                            Active Rain or Snow
                                        </span>
                                    </label>

                                    {/* Option 2: Ground Saturation */}
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <Checkbox
                                            checked={weatherGroundSaturation}
                                            onCheckedChange={(checked) => setWeatherGroundSaturation(Boolean(checked))}
                                            className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                        />
                                        <span className="text-xs font-medium text-gray-800">
                                            Ground Saturation (Rain in past 24 hrs)
                                        </span>
                                    </label>

                                    {/* Option 3: Feels-Like Temperature */}
                                    <div className="space-y-1.5">
                                        <label className="flex items-center gap-2 cursor-pointer select-none">
                                            <Checkbox
                                                checked={weatherFeelsLikeTemp}
                                                onCheckedChange={(checked) => setWeatherFeelsLikeTemp(Boolean(checked))}
                                                className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                            />
                                            <span className="text-xs font-medium text-gray-800">
                                                Feels-Like Temperature
                                            </span>
                                        </label>

                                        {weatherFeelsLikeTemp && (
                                            <div className="pl-6 grid grid-cols-2 gap-2 pt-1 animate-in fade-in duration-150">
                                                <div>
                                                    <span className={`text-[10px] font-medium block mb-1 ${tempBelow ? "text-gray-400" : "text-gray-500"}`}>Above:</span>
                                                    <Select
                                                        value={tempAbove}
                                                        onValueChange={(val) => {
                                                            setTempAbove(val);
                                                            if (val) setTempBelow("");
                                                        }}
                                                        disabled={Boolean(tempBelow)}
                                                    >
                                                        <SelectTrigger className={`w-full text-xs font-semibold h-8 rounded-lg px-2 ${
                                                            tempBelow
                                                                ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-60"
                                                                : "border-gray-300 bg-white text-gray-900"
                                                        }`}>
                                                            <SelectValue placeholder="Select Temp" />
                                                        </SelectTrigger>
                                                        <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                                            {["90°F", "95°F", "100°F", "105°F", "110°F"].map((t) => (
                                                                <SelectItem key={t} value={t} className="text-xs font-medium cursor-pointer">
                                                                    {t}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>

                                                <div>
                                                    <span className={`text-[10px] font-medium block mb-1 ${tempAbove ? "text-gray-400" : "text-gray-500"}`}>Below:</span>
                                                    <Select
                                                        value={tempBelow}
                                                        onValueChange={(val) => {
                                                            setTempBelow(val);
                                                            if (val) setTempAbove("");
                                                        }}
                                                        disabled={Boolean(tempAbove)}
                                                    >
                                                        <SelectTrigger className={`w-full text-xs font-semibold h-8 rounded-lg px-2 ${
                                                            tempAbove
                                                                ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-60"
                                                                : "border-gray-300 bg-white text-gray-900"
                                                        }`}>
                                                            <SelectValue placeholder="Select Temp" />
                                                        </SelectTrigger>
                                                        <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                                            {["45°F", "40°F", "35°F", "32°F", "25°F", "20°F", "15°F", "10°F", "5°F", "0°F"].map((t) => (
                                                                <SelectItem key={t} value={t} className="text-xs font-medium cursor-pointer">
                                                                    {t}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Option 4: Wind */}
                                    <div className="space-y-1.5">
                                        <label className="flex items-center gap-2 cursor-pointer select-none">
                                            <Checkbox
                                                checked={weatherWind}
                                                onCheckedChange={(checked) => setWeatherWind(Boolean(checked))}
                                                className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                            />
                                            <span className="text-xs font-medium text-gray-800">
                                                Wind
                                            </span>
                                        </label>

                                        {weatherWind && (
                                            <div className="pl-6 w-36 pt-1 animate-in fade-in duration-150">
                                                <Select value={windSpeed} onValueChange={setWindSpeed}>
                                                    <SelectTrigger className="w-full text-xs font-semibold h-8 border-gray-300 rounded-lg px-2 bg-white text-gray-900">
                                                        <SelectValue placeholder="Select MPH" />
                                                    </SelectTrigger>
                                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                                        {["20 mph", "25 mph", "30 mph", "35 mph", "40 mph"].map((w) => (
                                                            <SelectItem key={w} value={w} className="text-xs font-medium cursor-pointer">
                                                                {w}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* 2. Select Booking Structure */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-800 block">
                            2. Booking Structure
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setBookingStructure("fixed");
                                }}
                                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[52px] ${
                                    bookingStructure === "fixed"
                                        ? "bg-primary/10 border-primary text-primary font-bold shadow-xs ring-1 ring-primary/30"
                                        : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                                }`}
                            >
                                <span className="text-xs font-bold leading-tight flex items-center gap-1">
                                    {bookingStructure === "fixed" && <span className="text-primary text-xs">●</span>}
                                    Fixed Dates
                                </span>
                                <span className="text-[10px] text-gray-500 mt-0.5 leading-tight">Choose specific days</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setBookingStructure("ongoing");
                                    if (selectedDates.length > 1) {
                                        setSelectedDates([selectedDates[0]]);
                                    }
                                }}
                                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[52px] ${
                                    bookingStructure === "ongoing"
                                        ? "bg-primary/10 border-primary text-primary font-bold shadow-xs ring-1 ring-primary/30"
                                        : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                                }`}
                            >
                                <span className="text-xs font-bold leading-tight flex items-center gap-1">
                                    {bookingStructure === "ongoing" && <span className="text-primary text-xs">●</span>}
                                    Ongoing
                                </span>
                                <span className="text-[10px] text-gray-500 mt-0.5 leading-tight">3-Day Recall Policy</span>
                            </button>
                        </div>
                    </div>

                    {/* 3. Shift Details */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-800 block">
                            3. Shift Details
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Start Time</span>
                                <Select value={startTime} onValueChange={(val) => setStartTime(val)}>
                                    <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Start Time" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1100] max-h-60 overflow-y-auto bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {(() => {
                                            const rawOpts = Array.from({ length: 48 }, (_, i) => {
                                                const totalMinutes = i * 30;
                                                const h24 = Math.floor(totalMinutes / 60);
                                                const m = totalMinutes % 60;
                                                const ampm = h24 >= 12 ? "PM" : "AM";
                                                const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                                                return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
                                            });
                                            if (earliestSameDayArrival && (hasTodaySelected || selectedDates.length === 0)) {
                                                if (earliestSameDayArrival.arrivalDateStr === earliestSameDayArrival.todayStr) {
                                                    const exactTime = earliestSameDayArrival.formattedRawArrival;
                                                    if (!rawOpts.includes(exactTime)) {
                                                        rawOpts.push(exactTime);
                                                    }
                                                }
                                            }
                                            const parseM = (tStr: string) => {
                                                if (!tStr) return 0;
                                                const parts = tStr.trim().split(":");
                                                if (parts.length < 2) return 0;
                                                let h = parseInt(parts[0], 10);
                                                const m = parseInt(parts[1], 10) || 0;
                                                const ampm = tStr.includes("PM") ? "PM" : "AM";
                                                if (ampm === "PM" && h < 12) h += 12;
                                                if (ampm === "AM" && h === 12) h = 0;
                                                return h * 60 + m;
                                            };
                                            rawOpts.sort((a, b) => parseM(a) - parseM(b));
                                            return rawOpts;
                                        })().filter((t) => {
                                            const matchT = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
                                            if (!matchT) return true;
                                            let h = parseInt(matchT[1], 10);
                                            const mins = parseInt(matchT[2], 10);
                                            const p = matchT[3].toUpperCase();
                                            if (p === "PM" && h < 12) h += 12;
                                            if (p === "AM" && h === 12) h = 0;
                                            const totalM = h * 60 + mins;

                                            // Spec: Booking & SLA Timers.md — Same-Day SLA (30m) & Notice buffer
                                            if (earliestSameDayArrival && (hasTodaySelected || selectedDates.length === 0)) {
                                                if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                                                    if (hasTodaySelected) return false;
                                                } else if (totalM < earliestSameDayArrival.rawArrivalMinutes) {
                                                    return false;
                                                }
                                            }
                                            return true;
                                        }).map((t) => (
                                            <SelectItem key={t} value={t} className="text-xs font-medium cursor-pointer">
                                                {t}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Shift Length</span>
                                <Select
                                    value={String(shiftLengthHours)}
                                    onValueChange={(val) => setShiftLengthHours(Number(val))}
                                >
                                    <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Shift Length" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {[4, 5, 6, 7, 8, 9, 10].filter((h) => h >= minHours).map((h) => (
                                            <SelectItem key={h} value={String(h)} className="text-xs font-medium cursor-pointer">
                                                {h} Hours
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Earliest Start Time Violation Banner */}
                        {isStartTimeViolated && earliestSameDayArrival && (
                            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                                <div className="flex items-start gap-1.5">
                                    <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-bold text-[11px] text-amber-950">Allowable Start Time Notice</p>
                                        <p className="text-[10.5px] text-amber-800 leading-normal">
                                            Shift start time ({startTime}) is earlier than earliest allowable start time ({earliestSameDayArrival.formattedArrival}) considering 30-min SLA and {earliestSameDayArrival.noticeHours}h same-day notice.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Proposed Shift Details Cards */}
                        <div className="mt-2 p-2.5 bg-gray-50 border border-gray-200 rounded-xl space-y-1.5">
                            <div className="flex items-center justify-between border-b border-gray-200 pb-1">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">
                                    Proposed Shift Details
                                </span>
                                <span className="text-[10px] font-semibold text-gray-400">
                                    Company Policy
                                </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-xs">
                                <div className="bg-white p-2 rounded-lg border border-gray-100">
                                    <span className="text-[10px] text-gray-500 font-medium block">Start Time</span>
                                    <span className="font-bold text-gray-900">{startTime}</span>
                                </div>
                                <div className="bg-white p-2 rounded-lg border border-gray-100">
                                    <span className="text-[10px] text-gray-500 font-medium block">End Time</span>
                                    <span className="font-bold text-gray-900">{formattedEndTime}</span>
                                </div>
                                <div className="bg-white p-2 rounded-lg border border-gray-100">
                                    <span className="text-[10px] text-gray-500 font-medium block">Paid Break</span>
                                    <span className="font-bold text-emerald-700">{paidBreakMinutes} Minutes</span>
                                </div>
                                <div className="bg-white p-2 rounded-lg border border-gray-100">
                                    <span className="text-[10px] text-gray-500 font-medium block">Unpaid Break</span>
                                    <span className="font-bold text-gray-800">{unpaidBreakMinutes} Minutes</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 4. Select Dates */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-gray-800">
                                {bookingStructure === "fixed" ? "4. Select Dates" : "4. Select Start Date"}
                                {bookingStructure === "fixed" && selectedDates.length > 0 && (
                                    <span className="ml-1.5 text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                        {selectedDates.length} {selectedDates.length === 1 ? "shift" : "shifts"}
                                    </span>
                                )}
                            </label>
                            {selectedDates.length > 1 && bookingStructure === "fixed" && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedDates([selectedDates[0]])}
                                    className="text-[10.5px] font-semibold text-primary hover:underline cursor-pointer"
                                >
                                    Reset
                                </button>
                            )}
                        </div>

                        {/* Calendar */}
                        <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2 shadow-xs">
                            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
                                <button
                                    type="button"
                                    onClick={prevMonth}
                                    className="p-1 rounded hover:bg-gray-100 text-gray-600 transition-colors cursor-pointer"
                                    title="Previous month"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <span className="text-xs font-bold text-gray-800">
                                    {displayDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                                </span>
                                <button
                                    type="button"
                                    onClick={nextMonth}
                                    className="p-1 rounded hover:bg-gray-100 text-gray-600 transition-colors cursor-pointer"
                                    title="Next month"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>

                            {/* Day names */}
                            <div className="grid grid-cols-7 gap-1 text-center">
                                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                                    <span key={d} className="text-[10px] font-bold text-gray-400">
                                        {d}
                                    </span>
                                ))}
                            </div>

                            {/* Dates grid */}
                            <div className="grid grid-cols-7 gap-1 text-center">
                                {calendarSlots.map((dateObj, idx) => {
                                    if (!dateObj) {
                                        return <div key={`empty-${idx}`} className="h-8" />;
                                    }

                                    const dateStr = formatLocalDate(dateObj);
                                    const isPast = dateObj < today;
                                    const isSelected = selectedDates.includes(dateStr);
                                    const isAvail = !isPast && isDateAvailable(dateStr);
                                    const canInteract = !isPast && (isAvail || isSelected);

                                    let dayStyle = "bg-transparent text-gray-400 border-transparent cursor-not-allowed";
                                    if (isPast) {
                                        dayStyle = "bg-gray-50/50 text-gray-300 border-transparent cursor-not-allowed";
                                    } else if (isSelected) {
                                        dayStyle = "bg-[#1e3a8a] text-white font-bold border-[#1e3a8a] shadow-xs cursor-pointer";
                                    } else if (isAvail) {
                                        dayStyle = "bg-[#dcfce7] text-[#14532d] border-[#bbf7d0] hover:bg-[#bbf7d0] font-semibold cursor-pointer";
                                    } else {
                                        dayStyle = "bg-transparent text-gray-300 hover:bg-gray-50 cursor-not-allowed border-transparent";
                                    }

                                    return (
                                        <button
                                            key={dateStr}
                                            type="button"
                                            onClick={() => handleDateToggle(dateStr)}
                                            disabled={!canInteract}
                                            className={`h-8 w-full rounded text-xs flex items-center justify-center transition-colors border ${dayStyle}`}
                                            title={
                                                isSelected
                                                    ? `Selected: ${dateStr}`
                                                    : isAvail
                                                    ? `Available: ${dateStr}`
                                                    : `Not available: ${dateStr}`
                                            }
                                        >
                                            {dateObj.getDate()}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Legend */}
                            <div className="flex items-center justify-between px-1 py-1 text-[10.5px] text-gray-600 border-t border-gray-100">
                                <div className="flex items-center gap-2.5">
                                    <span className="flex items-center gap-1 font-medium">
                                        <span className="w-3 h-3 rounded bg-[#1e3a8a] border border-[#1e3a8a]" />
                                        Selected
                                    </span>
                                    <span className="flex items-center gap-1 font-medium">
                                        <span className="w-3 h-3 rounded bg-[#dcfce7] border border-[#bbf7d0]" />
                                        Available
                                    </span>
                                    <span className="flex items-center gap-1 font-medium text-gray-400">
                                        <span className="w-3 h-3 rounded bg-transparent border border-gray-200" />
                                        Off
                                    </span>
                                </div>
                                {loadingAvail && (
                                    <span className="flex items-center gap-1 text-gray-400 text-[10px]">
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        Checking...
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Short Notice Alert */}
                        {isShortNoticeApplied && (
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">
                                <Zap size={13} className="text-amber-600 shrink-0 fill-amber-500" />
                                <span>⚡ Short-Notice Dispatch applied</span>
                            </div>
                        )}

                        {/* Ongoing threshold guardrail */}
                        {bookingStructure === "ongoing" && hasDates && !ongoingEligibility.isValid && (
                            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                                <div className="flex items-start gap-1.5">
                                    <AlertTriangle size={14} className="text-red-600 shrink-0 mt-0.5" />
                                    <p className="text-[11px] text-red-800 leading-snug">
                                        Only {ongoingEligibility.availableCount} of the next 10 business days are available (minimum 7 required for Ongoing). Please select another start date or switch to <strong>Fixed Dates</strong>.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 5. Summary */}
                    {hasDates && (
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-gray-800 block">
                                {bookingStructure === "fixed" ? "5. Summary" : "5. Summary & Terms"}
                            </label>

                            {bookingStructure === "fixed" ? (
                                <div className="bg-white rounded-xl p-3 border border-gray-200 space-y-2 text-xs">
                                    {/* Header: Selected Shifts on left, Total Hours on right */}
                                    <div className="flex items-center justify-between text-xs text-gray-700 pb-1 border-b border-gray-100">
                                        <span>Selected Shifts: <strong className="text-gray-900 font-bold">{dayCount}</strong></span>
                                        <span>Total Hours: <strong className="text-gray-900 font-bold">{totalHoursFixed.toFixed(1)}</strong></span>
                                    </div>

                                    {/* Per-shift breakdown rows */}
                                    <div className="space-y-2 py-0.5">
                                        {[...selectedDates].sort().map((dateStr) => {
                                            const dObj = new Date(dateStr + "T00:00:00");
                                            const monthShort = dObj.toLocaleDateString("en-US", { month: "short" });
                                            const dayNum = dObj.getDate();
                                            const dateLabel = `${monthShort} ${dayNum}:`;
                                            const shiftInfo = getShiftInfoForDate(dateStr);
                                            const isEditingThisShift = editingShiftDate === dateStr;

                                            return (
                                                <div key={dateStr} className="space-y-1.5">
                                                    <div className="flex items-center justify-between text-gray-800 text-[12px]">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-semibold text-gray-700 min-w-[46px]">{dateLabel}</span>
                                                            <span className="text-gray-900">{shiftInfo.timeRangeStr}</span>
                                                            <span className="text-gray-500 font-medium">({shiftInfo.shiftHours} hrs)</span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingShiftDate(isEditingThisShift ? null : dateStr)}
                                                            className={`p-1 rounded-md transition-colors cursor-pointer ${
                                                                isEditingThisShift
                                                                    ? "text-primary bg-primary/10"
                                                                    : "text-blue-500 hover:text-blue-700 hover:bg-gray-100"
                                                            }`}
                                                            title={isEditingThisShift ? "Close shift editor" : "Edit shift hours"}
                                                        >
                                                            <Pencil size={13} />
                                                        </button>
                                                    </div>

                                                    {/* DURING EDIT: Inline dropdowns matching mockup */}
                                                    {isEditingThisShift && (
                                                        <div className="flex items-center justify-center gap-2.5 py-1.5 animate-in fade-in duration-150">
                                                            <div>
                                                                <Select
                                                                    value={shiftInfo.startTime}
                                                                    onValueChange={(val) => {
                                                                        setShiftOverrides(prev => ({
                                                                            ...prev,
                                                                            [dateStr]: {
                                                                                startTime: val,
                                                                                shiftLengthHours: prev[dateStr]?.shiftLengthHours ?? shiftInfo.shiftHours,
                                                                            }
                                                                        }));
                                                                    }}
                                                                >
                                                                    <SelectTrigger className="w-auto min-w-[110px] h-7 px-3.5 rounded-full border border-gray-200 bg-white text-gray-700 text-xs font-normal shadow-xs hover:border-gray-300 focus:ring-1 focus:ring-blue-500">
                                                                        <SelectValue placeholder="Start Time" />
                                                                    </SelectTrigger>
                                                                    <SelectContent className="z-[1100] max-h-60 overflow-y-auto bg-white border border-gray-200 shadow-lg rounded-lg">
                                                                        {Array.from({ length: 48 }, (_, i) => {
                                                                            const totalMinutes = i * 30;
                                                                            const h24 = Math.floor(totalMinutes / 60);
                                                                            const m = totalMinutes % 60;
                                                                            const ampm = h24 >= 12 ? "PM" : "AM";
                                                                            const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                                                                            return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
                                                                        }).filter((t) => {
                                                                            const matchT = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
                                                                            if (!matchT) return true;
                                                                            let h = parseInt(matchT[1], 10);
                                                                            const mins = parseInt(matchT[2], 10);
                                                                            const p = matchT[3].toUpperCase();
                                                                            if (p === "PM" && h < 12) h += 12;
                                                                            if (p === "AM" && h === 12) h = 0;
                                                                            const totalM = h * 60 + mins;

                                                                            // Spec: Booking & SLA Timers.md — Same-Day SLA (30m) & Notice buffer
                                                                            if (earliestSameDayArrival && isDateToday(dateStr)) {
                                                                                if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                                                                                    return false;
                                                                                } else if (totalM < earliestSameDayArrival.arrivalMinutes) {
                                                                                    return false;
                                                                                }
                                                                            }
                                                                            return true;
                                                                        }).map((t) => (
                                                                            <SelectItem key={t} value={t} className="text-xs font-medium cursor-pointer">
                                                                                {t}
                                                                            </SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                            <div>
                                                                <Select
                                                                    value={String(shiftInfo.shiftHours)}
                                                                    onValueChange={(val) => {
                                                                        setShiftOverrides(prev => ({
                                                                            ...prev,
                                                                            [dateStr]: {
                                                                                startTime: prev[dateStr]?.startTime ?? shiftInfo.startTime,
                                                                                shiftLengthHours: Number(val),
                                                                            }
                                                                        }));
                                                                    }}
                                                                >
                                                                    <SelectTrigger className="w-auto min-w-[110px] h-7 px-3.5 rounded-full border border-gray-200 bg-white text-gray-700 text-xs font-normal shadow-xs hover:border-gray-300 focus:ring-1 focus:ring-blue-500">
                                                                        <SelectValue placeholder="Shift Length" />
                                                                    </SelectTrigger>
                                                                    <SelectContent className="z-[1100] bg-white border border-gray-200 shadow-lg rounded-lg">
                                                                        {[4, 5, 6, 7, 8, 9, 10].filter((h) => h >= minHours).map((h) => (
                                                                            <SelectItem key={h} value={String(h)} className="text-xs font-medium cursor-pointer">
                                                                                {h} Hours
                                                                            </SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Estimated Total Footer matching mockup */}
                                    <div className="pt-2 border-t border-gray-100 flex items-baseline justify-between font-black text-gray-900 text-sm">
                                        <span className="text-xs font-bold text-gray-700">Estimated Total:</span>
                                        <span className="text-lg font-black text-gray-900">${estimatedTotalFixed.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-white rounded-xl p-3 border border-gray-200 space-y-1.5 text-xs">
                                    <div className="flex items-center gap-2 text-gray-700">
                                        <CalendarIcon size={13} className="text-gray-400 shrink-0" />
                                        <span>Schedule: <strong className="text-gray-900">Monday – Friday, {shiftLengthHours} hrs/day</strong></span>
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-700">
                                        <Briefcase size={13} className="text-gray-400 shrink-0" />
                                        <span>Policy: <strong className="text-gray-900">3-day recall notice to release</strong></span>
                                    </div>
                                    <div className="pt-2 border-t border-gray-100 flex items-baseline justify-between font-black text-gray-900 text-sm">
                                        <span className="text-xs font-bold text-gray-700">First Week Est:</span>
                                        <div className="text-right">
                                            <span className="text-base font-black text-gray-900">${ongoingFirstWeekEst.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                            <p className="text-[10px] text-gray-500 font-normal">({ongoingFirstWeekShifts} shifts, billed weekly)</p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Modal Footer / Save Action */}
                <div className="p-4 border-t border-gray-200 bg-white shrink-0 flex items-center justify-end gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        disabled={saving}
                        className="text-xs h-10 px-4 rounded-xl"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaveDisabled}
                        className="bg-[#1e3a8a] hover:bg-[#172554] text-white text-xs font-bold h-10 px-5 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>{saving ? "Saving Changes..." : "Save Changes"}</span>
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
