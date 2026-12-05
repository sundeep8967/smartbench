"use client";

import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { PixelatedImage } from "@/components/ui/pixelated-image";
import { WorkerData, WorkerRole } from "@/components/marketplace/marketplace-worker-card";
import {
    Star, Shield, Briefcase, Calendar as CalendarIcon,
    ShoppingCart, Loader2, CheckCircle2, ChevronRight, ChevronLeft,
    Building2, X, AlertTriangle, MessageSquare, Heart, Zap, Info,
    ExternalLink, MapPin, Clock, FileText, Check, User, Phone,
    ChevronDown, Wrench, Eye, Download, Pencil, Plus, CloudRain
} from "lucide-react";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/contexts/CartContext";
import { useAuth } from "@/lib/contexts/AuthContext";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatSectorName, formatProjectTypeName } from "@/lib/utils/format-trade-scope";
import { formatCityState, splitProjectAddress, buildProjectMapsUrl } from "@/lib/utils/format-location";
import { calculateDistance, KNOWN_ZIP_COORDINATES } from "@/lib/services/zip-codes";
import { computeEarliestPossibleArrival, SlaConfig } from "@/lib/services/sla";

interface WorkerProfileModalProps {
    worker: WorkerData | null;
    booking?: any;
    isOpen: boolean;
    onClose: () => void;
    hideBookingRail?: boolean;
    onDm?: (worker: WorkerData) => void;
    onFavorite?: (worker: WorkerData) => void;
    isFavorite?: boolean;
    searchQuery?: string;
    selectedSectors?: string[];
    selectedProjectTypes?: string[];
    selectedSpecialties?: string[];
    selectedCertifications?: string[];
    selectedRoles?: string[];
    selectedRoleIds?: string[];
}

function InfoTooltip({ text, side = "top" }: { text: string; side?: "top" | "bottom" | "left" | "right" }) {
    return (
        <TooltipProvider delayDuration={100}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex items-center justify-center h-3.5 w-3.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 cursor-help shrink-0 transition-colors" aria-label="More info">
                        <Info size={10} strokeWidth={2.5} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side={side} className="max-w-xs text-xs leading-relaxed bg-gray-900 text-white px-3 py-2 rounded-lg shadow-xl border-0 font-normal">
                    {text}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}

export function WorkerProfileModal({
    worker,
    booking,
    isOpen,
    onClose,
    hideBookingRail = false,
    onDm,
    onFavorite,
    isFavorite = false,
    searchQuery = "",
    selectedSectors = [],
    selectedProjectTypes = [],
    selectedSpecialties = [],
    selectedCertifications = [],
    selectedRoles = [],
    selectedRoleIds = [],
}: WorkerProfileModalProps) {
    const { toast } = useToast();
    const router = useRouter();
    const { refreshCart, cartItems } = useCart();

    const [activeTab, setActiveTab] = useState<"roles" | "credentials" | "company" | "project" | "schedule" | "review" | "reviews">("roles");
    const [reviewRatings, setReviewRatings] = useState({ punctuality: 0, attitude: 0, effort: 0, teamwork: 0 });
    const [reviewTestimonial, setReviewTestimonial] = useState("");
    const [reviewSubmitting, setReviewSubmitting] = useState(false);
    const [reviewSubmitted, setReviewSubmitted] = useState(false);
    const [isMobileTrayOpen, setIsMobileTrayOpen] = useState(false);
    const [expandedSecondaryIdx, setExpandedSecondaryIdx] = useState<number | null>(null);
    const [previewingCred, setPreviewingCred] = useState<any | null>(null);

    // In-Modal Direct Message to Lending Company Admin
    const [isDmOpen, setIsDmOpen] = useState(false);
    const [dmMessage, setDmMessage] = useState("");
    const [sendingDm, setSendingDm] = useState(false);
    const [dmError, setDmError] = useState("");

    // Dynamic Booking Rail State (Developer Brief: 2-contract structure: Fixed Dates vs Ongoing)
    const [selectedRoleType, setSelectedRoleType] = useState<string>("");
    const [shiftLengthHours, setShiftLengthHours] = useState<number>(8);
    const [startTime, setStartTime] = useState<string>("07:00 AM");
    const [hasUserSelectedStartTime, setHasUserSelectedStartTime] = useState<boolean>(false);
    const [bookingStructure, setBookingStructure] = useState<"fixed" | "ongoing" | null>(null);
    const [selectedDates, setSelectedDates] = useState<string[]>([]);
    const [shiftOverrides, setShiftOverrides] = useState<Record<string, { startTime?: string; shiftLengthHours?: number }>>({});
    const [editingShiftDate, setEditingShiftDate] = useState<string | null>(null);
    const [calendarStartDay, setCalendarStartDay] = useState<Date>(() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - d.getDay()); // Start of current week (Sunday)
        return d;
    });

    let companyId: string | null = null;
    try {
        const auth = useAuth();
        companyId = auth.companyId;
    } catch {
        // Rendered outside AuthProvider (e.g. isolated test)
        companyId = null;
    }
    const [isAdding, setIsAdding] = useState(false);
    const [selectedSpecialty, setSelectedSpecialty] = useState<string>("");
    const [selectedSector, setSelectedSector] = useState<string>("");
    const [selectedProjectType, setSelectedProjectType] = useState<string>("");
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

    const fetchProjects = (createdProject?: any) => {
        const targetId = createdProject && typeof createdProject === "object" && createdProject.id ? createdProject.id : null;
        if (targetId) {
            setSelectedProjectId(targetId);
            setCompanyProjects(prev => {
                const exists = prev.some(p => p.id === targetId);
                return exists ? prev : [createdProject, ...prev];
            });
        }
        if (!companyId) return;
        fetch(`/api/projects/list?companyId=${companyId}`)
            .then(res => res.json())
            .then(data => {
                const projs = Array.isArray(data) ? data : (data.projects || []);
                if (targetId) {
                    const hasTarget = projs.some((p: any) => p.id === targetId);
                    setCompanyProjects(hasTarget ? projs : (createdProject ? [createdProject, ...projs] : projs));
                    setSelectedProjectId(targetId);
                } else {
                    setCompanyProjects(projs);
                    if (createdProject === true && projs.length > 0) {
                        setSelectedProjectId(projs[0].id);
                    }
                }
            })
            .catch(() => {});
    };

    // Fetch projects for user company
    useEffect(() => {
        if (companyId) {
            fetchProjects();
        }
    }, [companyId]);

    // Helper: Format 24-hour time string ("07:00:00" or "07:00") into 12-hour format ("07:00 AM")
    const formatTime12h = (timeStr?: string | null): string => {
        if (!timeStr) return "";
        const parts = timeStr.trim().split(":");
        if (parts.length < 2) return timeStr;
        let hours = parseInt(parts[0], 10);
        const minutes = parts[1].slice(0, 2);
        if (isNaN(hours)) return timeStr;
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12 === 0 ? 12 : hours % 12;
        return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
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

    // Helper: check if worker has 24h availability configured
    const isWorker24h = (() => {
        if (!worker) return false;
        const e = worker.earliest_start_time?.slice(0, 5);
        const l = worker.latest_end_time?.slice(0, 5);
        return (e === "00:00" && (l === "24:00" || l === "00:00" || worker.latest_end_time?.startsWith("24")));
    })();

    // Helper: check if worker has an overnight availability window (e.g. 21:00 to 09:00)
    const isWorkerOvernight = (() => {
        if (!worker || isWorker24h) return false;
        const e = parseTimeToMinutes(worker.earliest_start_time);
        const l = parseTimeToMinutes(worker.latest_end_time);
        return e !== null && l !== null && e > l;
    })();

    // Helper: check if an elapsed time in minutes is within worker's overnight/standard window
    const isMinuteInWorkerWindow = (min: number): boolean => {
        if (!worker || isWorker24h) return true;
        const e = parseTimeToMinutes(worker.earliest_start_time);
        const l = parseTimeToMinutes(worker.latest_end_time);
        if (e === null && l === null) return true;
        const startM = e ?? (6 * 60);
        const endM = l ?? (17 * 60);
        if (startM > endM) {
            // Overnight window: e.g. 21:00 (1260) to 09:00 (540)
            const norm = min % (24 * 60);
            return norm >= startM || norm <= endM;
        }
        return min >= startM && min <= endM;
    };

    // Helper: Resolve coordinates for a project using its lat/lng or zip
    const getProjectCoords = (p: any): { lat: number; lng: number } | null => {
        if (p.lat && p.lng && Number(p.lat) !== 0 && Number(p.lng) !== 0) {
            return { lat: Number(p.lat), lng: Number(p.lng) };
        }
        if (p.zip) {
            const clean = String(p.zip).replace(/[^\d]/g, "").slice(0, 5);
            if (KNOWN_ZIP_COORDINATES[clean]) {
                return KNOWN_ZIP_COORDINATES[clean];
            }
        }
        // Extract zip from address string if available
        if (p.address) {
            const match = String(p.address).match(/\b(\d{5})(?:-\d{4})?\b/);
            if (match && KNOWN_ZIP_COORDINATES[match[1]]) {
                return KNOWN_ZIP_COORDINATES[match[1]];
            }
        }
        return null;
    };

    // Helper: Resolve worker coordinates using worker.lat/lng or home_zip_code
    const workerCoords = (() => {
        if (!worker) return null;
        if (worker.lat && worker.lng && Number(worker.lat) !== 0 && Number(worker.lng) !== 0) {
            return { lat: Number(worker.lat), lng: Number(worker.lng) };
        }
        if (worker.home_zip_code) {
            const clean = String(worker.home_zip_code).replace(/[^\d]/g, "").slice(0, 5);
            if (KNOWN_ZIP_COORDINATES[clean]) {
                return KNOWN_ZIP_COORDINATES[clean];
            }
        }
        return null;
    })();

    // Filter projects within the worker's travel radius
    const eligibleProjects = companyProjects.filter((p: any) => {
        if (!worker) return true;
        const maxRadius = worker.travel_radius_miles ?? 50;

        // If worker home zip and project zip match exactly, always eligible
        const workerZip = (worker.home_zip_code || "").replace(/[^\d]/g, "").slice(0, 5);
        const pZip = (p.zip || "").replace(/[^\d]/g, "").slice(0, 5);
        if (workerZip && pZip && workerZip === pZip) return true;

        if (workerCoords) {
            const pCoords = getProjectCoords(p);
            if (pCoords) {
                const dist = calculateDistance(workerCoords.lat, workerCoords.lng, pCoords.lat, pCoords.lng);
                return dist <= maxRadius;
            }
        }
        // If coordinates cannot be resolved, allow project
        return true;
    });

    // Auto-clear or adjust selectedProjectId if it is not in eligibleProjects
    useEffect(() => {
        if (selectedProjectId && eligibleProjects.length > 0) {
            const isStillEligible = eligibleProjects.some((p: any) => p.id === selectedProjectId);
            if (!isStillEligible) {
                setSelectedProjectId(eligibleProjects[0].id);
            }
        }
    }, [eligibleProjects, selectedProjectId]);

    // Selected project reference for operating hours
    const selectedProjectObj = eligibleProjects.find((p: any) => p.id === selectedProjectId) || companyProjects.find((p: any) => p.id === selectedProjectId);

    // Overlap window between Worker preferences and Project hours
    const shiftWindowBounds = (() => {
        const workerStartMin = parseTimeToMinutes(worker?.earliest_start_time) ?? (6 * 60); // 06:00 AM
        const rawWorkerEndMin = parseTimeToMinutes(worker?.latest_end_time) ?? (17 * 60);    // 05:00 PM
        const workerEndMin = isWorker24h
            ? (24 * 60)
            : (isWorkerOvernight ? rawWorkerEndMin + (24 * 60) : rawWorkerEndMin);
        
        let projectStartMin: number | null = null;
        const isProject24h = selectedProjectObj?.daily_start_time === "00:00" || selectedProjectObj?.daily_start_time === "00:00:00";
        if (selectedProjectObj?.daily_start_time && !isProject24h) {
            projectStartMin = parseTimeToMinutes(selectedProjectObj.daily_start_time);
        }

        const effectiveWindowStart = isWorker24h && (isProject24h || projectStartMin === null)
            ? 0
            : (projectStartMin !== null ? Math.max(workerStartMin, projectStartMin) : workerStartMin);
        const effectiveWindowEnd = isWorker24h ? (24 * 60) : workerEndMin;
        const availableWindowMinutes = isWorker24h
            ? (24 * 60)
            : Math.max(0, effectiveWindowEnd - effectiveWindowStart);
        const maxWindowHours = Math.min(10, Math.max(1, Math.floor(availableWindowMinutes / 60)));

        return {
            workerStartMin,
            workerEndMin,
            projectStartMin,
            effectiveWindowStart,
            effectiveWindowEnd,
            maxWindowHours,
            isProject24h,
            isWorkerOvernight,
        };
    })();

    // Ensure shiftLengthHours is automatically clamped if max available window hours changes
    useEffect(() => {
        if (shiftLengthHours > shiftWindowBounds.maxWindowHours) {
            setShiftLengthHours(shiftWindowBounds.maxWindowHours);
        }
    }, [shiftWindowBounds.maxWindowHours, shiftLengthHours]);

    // Spec: Booking & SLA Timers.md — Part 1: Allowable Start Times for Same-Day Shifts
    // Earliest Possible Arrival = MAX(Search Time, Business Hours Start) + SLA Timer (30m) + Same-Day Notice Requirement
    const earliestSameDayArrival = (() => {
        if (!worker) return null;
        const now = new Date();
        const tz = worker.lender_timezone || "America/Chicago";
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
        const localTodayStr = (() => {
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, "0");
            const d = String(now.getDate()).padStart(2, "0");
            return `${y}-${m}-${d}`;
        })();
        const slaConfig: SlaConfig = {
            businessHoursStart: (worker.lender_business_hours_start || "07:00").slice(0, 5),
            businessHoursEnd: (worker.lender_business_hours_end || "17:00").slice(0, 5),
            quietHoursStart: (worker.lender_quiet_hours_start || "20:00").slice(0, 5),
            quietHoursEnd: (worker.lender_quiet_hours_end || "05:00").slice(0, 5),
            timezone: tz,
        };
        const noticeHours = Number(worker.same_day_notice_hours ?? 1.5);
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
        // Ceil to next 30-minute interval so the allowable arrival always matches a discrete dropdown option
        const arrivalMinutes = Math.min(24 * 60, Math.ceil(rawArrivalMinutes / 30) * 30);
        const arrDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(arrivalDate);

        // Formatted 12-hour arrival display for raw unrounded time (e.g. "07:31 PM")
        const rawH24 = arrH24 % 24;
        const rawAmpm = rawH24 >= 12 ? "PM" : "AM";
        const rawH12 = rawH24 % 12 === 0 ? 12 : rawH24 % 12;
        const formattedRawArrival = `${String(rawH12).padStart(2, "0")}:${String(arrM).padStart(2, "0")} ${rawAmpm}`;

        // Formatted 12-hour arrival display (matching the 30-min rounded arrival slot)
        const displayH24 = Math.floor(arrivalMinutes / 60) % 24;
        const displayM = arrivalMinutes % 60;
        const displayAmpm = displayH24 >= 12 ? "PM" : "AM";
        const displayH12 = displayH24 % 12 === 0 ? 12 : displayH24 % 12;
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

    // Helper: Check if a date string represents today (accounting for lender timezone and local date)
    const isDateToday = (dStr: string) => {
        if (!dStr) return false;
        if (earliestSameDayArrival) {
            return dStr === earliestSameDayArrival.todayStr || dStr === earliestSameDayArrival.localTodayStr;
        }
        const tz = worker?.lender_timezone || "America/Chicago";
        const tzToday = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
        return dStr === tzToday;
    };

    // Check if user has selected today among selected dates
    const hasTodaySelected = selectedDates.some(d => isDateToday(d));

    // Align startTime to effectiveWindowStart or earliest allowable same-day arrival
    useEffect(() => {
        if (!shiftWindowBounds) return;
        const currentStartM = parseTimeToMinutes(startTime);
        let effStartM = shiftWindowBounds.effectiveWindowStart;

        // If today is among selected dates, start time must respect earliest arrival
        const shouldEnforceSameDay = earliestSameDayArrival && hasTodaySelected;
        if (shouldEnforceSameDay && earliestSameDayArrival) {
            if (earliestSameDayArrival.arrivalDateStr === earliestSameDayArrival.todayStr) {
                effStartM = Math.max(effStartM, earliestSameDayArrival.arrivalMinutes);
            }
        }

        // Only auto-align if currentStartM is strictly earlier than allowable minimum effStartM,
        // or if the user has NOT manually picked a start time yet.
        if (currentStartM !== null && (currentStartM < effStartM || (!hasUserSelectedStartTime && selectedProjectId))) {
            const h = Math.floor(effStartM / 60) % 24;
            const m = effStartM % 60;
            const ampm = h >= 12 ? "PM" : "AM";
            const h12 = h % 12 === 0 ? 12 : h % 12;
            const alignedTime = `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
            if (alignedTime !== startTime) {
                setStartTime(alignedTime);
            }
        }
    }, [selectedProjectId, shiftWindowBounds?.effectiveWindowStart, hasUserSelectedStartTime, startTime, hasTodaySelected, selectedDates.length, earliestSameDayArrival]);

    // Reset booking selection whenever a different worker profile is opened or modal newly opens
    const prevModalOpenWorkerRef = useRef<string | null>(null);
    useEffect(() => {
        if (!isOpen) {
            prevModalOpenWorkerRef.current = null;
            return;
        }
        if (worker) {
            const currentKey = `${worker.id || worker.user_id}`;
            if (prevModalOpenWorkerRef.current !== currentKey) {
                prevModalOpenWorkerRef.current = currentKey;
                setBookingStructure(null);
                setSelectedDates([]);
                setShiftOverrides({});
                setEditingShiftDate(null);
                setSelectedRoleType("");
                setSelectedSpecialty("");
                setSelectedSector("");
                setSelectedProjectType("");
                setSelectedProjectId("");
                setIsWeatherDependent(false);
                setWeatherRainSnow(true);
                setWeatherGroundSaturation(false);
                setWeatherFeelsLikeTemp(false);
                setTempAbove("");
                setTempBelow("");
                setWeatherWind(false);
                setWindSpeed("");
                
                // Programmatic Shift Defaults based on worker availability window:
                const parseTimeStr24 = (tStr?: string | null): number | null => {
                    if (!tStr) return null;
                    const parts = tStr.trim().split(":");
                    if (parts.length < 2) return null;
                    const h = parseInt(parts[0], 10);
                    const m = parseInt(parts[1], 10) || 0;
                    return isNaN(h) ? null : h * 60 + m;
                };

                const wEarliestMin = parseTimeStr24(worker.earliest_start_time) ?? (6 * 60); // default 6:00 AM
                const wLatestMin = parseTimeStr24(worker.latest_end_time) ?? (17 * 60);      // default 5:00 PM
                const maxWorkerWindowHours = Math.max(1, Math.floor((wLatestMin - wEarliestMin) / 60));
                const minWorkerShift = worker.minimum_shift_length_hours || 4;

                // Select default shift length constrained by worker window
                const initialShiftHours = Math.max(minWorkerShift, Math.min(8, maxWorkerWindowHours));
                setShiftLengthHours(initialShiftHours);

                // Default start time to worker earliest start time if available
                if (worker.earliest_start_time) {
                    const formattedEarliest = formatTime12h(worker.earliest_start_time);
                    if (formattedEarliest) setStartTime(formattedEarliest);
                } else {
                    setStartTime("07:00 AM");
                }
                setHasUserSelectedStartTime(false);

                const d = new Date();
                d.setHours(0, 0, 0, 0);
                d.setDate(d.getDate() - d.getDay());
                setCalendarStartDay(d);
            }
        }
    }, [isOpen, worker?.id, worker?.user_id]);

    const allRoles: { label: string; role: WorkerRole; type: "primary" | "secondary" }[] = [];
    if (worker?.primary_role) {
        allRoles.push({
            label: `${worker.primary_role.role_name} (Primary)`,
            role: worker.primary_role,
            type: "primary",
        });
    }
    (worker?.secondary_roles || []).forEach((sr) => {
        allRoles.push({
            label: `${sr.role_name} (Secondary)`,
            role: sr,
            type: "secondary",
        });
    });

    const activeRole = allRoles.find((r) => r.type === selectedRoleType)?.role || allRoles[0]?.role || null;

    // Automatically sync selected scope fields when role changes to ensure valid options
    useEffect(() => {
        if (!activeRole) return;
        const availableSpecs = activeRole.specialties || [];
        if (selectedSpecialty) {
            const hasMatch = availableSpecs.some(s => s.id === selectedSpecialty || s.name === selectedSpecialty);
            if (!hasMatch) {
                setSelectedSpecialty("");
            }
        }

        const availableSectors = (activeRole.sectors && activeRole.sectors.length > 0
            ? activeRole.sectors
            : ["Commercial", "Residential", "Industrial"]).map(sec => formatSectorName(sec));
        if (selectedSector && !availableSectors.includes(selectedSector)) {
            setSelectedSector("");
        }

        const availablePts = (activeRole.project_types && activeRole.project_types.length > 0
            ? activeRole.project_types
            : ["New Construction", "Renovation", "Service & Repair"]).map(pt => formatProjectTypeName(pt));
        if (selectedProjectType && !availablePts.includes(selectedProjectType)) {
            setSelectedProjectType("");
        }
    }, [activeRole?.id, activeRole?.role_id, selectedRoleType]);

    if (!worker) return null;

    // Search and filter matching helper
    const cleanQuery = (searchQuery || "").trim().toLowerCase();
    const isTermMatch = (text: string, id?: string, extraKeywords: string[] = []): boolean => {
        if (!text && !id) return false;
        const lowerText = (text || "").toLowerCase();

        if (cleanQuery && (lowerText.includes(cleanQuery) || extraKeywords.some(k => k.toLowerCase().includes(cleanQuery)))) {
            return true;
        }
        if (selectedSectors.some(s => lowerText.includes(s.toLowerCase()) || s.toLowerCase().includes(lowerText))) {
            return true;
        }
        if (selectedProjectTypes.some(pt => lowerText.includes(pt.toLowerCase()) || pt.toLowerCase().includes(lowerText))) {
            return true;
        }
        if (selectedSpecialties.some(sp => (id && sp === id) || lowerText.includes(sp.toLowerCase()) || sp.toLowerCase().includes(lowerText))) {
            return true;
        }
        if (selectedCertifications.some(c => (id && c === id) || lowerText.includes(c.toLowerCase()) || c.toLowerCase().includes(lowerText))) {
            return true;
        }
        if (selectedRoles.some(r => lowerText.includes(r.toLowerCase()) || r.toLowerCase().includes(lowerText))) {
            return true;
        }
        if (id && selectedRoleIds.includes(id)) {
            return true;
        }
        return false;
    };

    // Minimum billable hours constraint
    const minHours = worker.minimum_shift_length_hours || 4;

    // Rate calculations
    const allInclusiveRate = worker.hourly_rate * 1.30;

    // Date Availability check
    const isDateBlockedOrUnavailable = (dateStr: string) => {
        // If worker has no available dates marked, or date is not in available_dates, mark blocked/unavailable
        if (!worker.available_dates || worker.available_dates.length === 0 || !worker.available_dates.includes(dateStr)) {
            return true;
        }
        // Check worker start/end boundaries if present
        if (worker.start_date && dateStr < worker.start_date.slice(0, 10)) return true;
        if (worker.end_date && dateStr > worker.end_date.slice(0, 10)) return true;
        // Check blocked and conflict dates
        if (worker.blocked_dates && worker.blocked_dates.includes(dateStr)) return true;
        if (worker.conflict_dates && worker.conflict_dates.includes(dateStr)) return true;
        return false;
    };

    // Timezone-safe local date string formatter (YYYY-MM-DD)
    const formatLocalDate = (d: Date): string => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    };

    const isDateAvailable = (dateStr: string) => {
        // Date is not past and not blocked (in lender timezone)
        const tz = worker.lender_timezone || "America/Chicago";
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
        if (dateStr < todayStr && !isDateToday(dateStr)) return false;
        // Same-Day Opt-In Gate: today's date requires same_day_opt_in to be true;
        // if outside Business Hours and same_day_opt_in is false, tomorrow is also ineligible for Standard Booking (Scenario A)
        if (!worker.same_day_opt_in) {
            if (isDateToday(dateStr)) return false;
            const now = new Date();
            const [y, m, d] = todayStr.split("-").map(Number);
            const tmrw = new Date(Date.UTC(y, m - 1, d + 1));
            const tomorrowStr = `${tmrw.getUTCFullYear()}-${String(tmrw.getUTCMonth() + 1).padStart(2, "0")}-${String(tmrw.getUTCDate()).padStart(2, "0")}`;
            if (dateStr === tomorrowStr) {
                const parts = new Intl.DateTimeFormat('en-US', {
                    timeZone: tz,
                    hour: 'numeric',
                    minute: 'numeric',
                    hour12: false,
                }).formatToParts(now);
                const curM = (Number(parts.find(p => p.type === 'hour')?.value ?? 0) % 24) * 60 + Number(parts.find(p => p.type === 'minute')?.value ?? 0);
                const bhEndM = parseTimeToMinutes((worker.lender_business_hours_end || "17:00").slice(0, 5)) ?? (17 * 60);
                if (curM >= bhEndM) return false;
            }
        }
        if (isDateToday(dateStr)) {
            if (earliestSameDayArrival) {
                // If earliest arrival falls on a subsequent day (e.g. after business hours / quiet hours rollover), today cannot be booked
                if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                    return false;
                }
                // If earliest allowable arrival + minimum shift length exceeds latest end time, today cannot be booked
                const wLatest = parseTimeToMinutes(worker.latest_end_time);
                if (wLatest !== null && !isWorker24h) {
                    const minShiftM = minHours * 60;
                    if (earliestSameDayArrival.arrivalMinutes + minShiftM > wLatest) {
                        return false;
                    }
                }
            }
        }
        return !isDateBlockedOrUnavailable(dateStr);
    };

    // Helper: Compute next 10 business days (skipping Sat & Sun) starting on startDateStr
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

    // Helper: Calculate Ongoing eligibility (at least 7 green business days out of next 10)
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

    // Helper: Short Notice Dispatch calculation (aligned with SLA spec Table 2.1 & sla.ts)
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
            const bhEndStr = (worker.lender_business_hours_end || "17:00").slice(0, 5);
            const [endH, endM] = bhEndStr.split(":").map(Number);
            const bhEndFraction = endH + (endM || 0) / 60;

            const currentFraction = now.getHours() + now.getMinutes() / 60;

            return currentFraction >= bhEndFraction;
        }

        return false;
    })();

    const isShortNoticeApplied = isShortNotice && worker.same_day_opt_in;

    // Proposed shift calculations (Start Time, End Time, Paid & Unpaid Break Time)
    const { paidBreakMinutes, unpaidBreakMinutes, formattedEndTime, startTotalMinutes, endTotalMinutes } = (() => {
        let paidBreak = 0;
        if (worker.lender_break_policy !== 'None') {
            const breakReqHours = worker.lender_break_required_after_hours ?? 4;
            if (shiftLengthHours >= breakReqHours) {
                const singleBreakDuration = worker.lender_break_duration_minutes ?? 15;
                // Standard Scheduled Break Rules: 1 rest break for shifts < 8h, 2 rest breaks for shifts >= 8h, 3 for shifts >= 12h
                const restBreaksCount = shiftLengthHours >= 12 ? 3 : shiftLengthHours >= 8 ? 2 : 1;
                paidBreak = restBreaksCount * singleBreakDuration;
            }
        }

        let unpaidBreak = 0;
        if (worker.lender_lunch_policy !== 'None') {
            const lunchReqHours = worker.lender_lunch_required_after_hours ?? 5;
            if (shiftLengthHours >= lunchReqHours) {
                if (worker.lender_lunch_duration_minutes != null) {
                    unpaidBreak = worker.lender_lunch_duration_minutes;
                } else if (worker.lender_lunch_policy === '60_Minutes' || worker.lender_lunch_policy === '1_Hour') {
                    unpaidBreak = 60;
                } else {
                    unpaidBreak = 30; // standard 30-min unpaid meal break
                }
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
            startTotalMinutes: start24H * 60 + start24M,
            endTotalMinutes: totalElapsedMin,
        };
    })();

    // Permitted Shift Length options: constrained by minHours and max available window hours
    const availableShiftLengthOptions = [4, 5, 6, 7, 8, 9, 10].filter((h) => {
        return h >= minHours && h <= shiftWindowBounds.maxWindowHours;
    });

    // Check if current shift exceeds worker or project window
    const shiftWindowViolation = (() => {
        // If worker has 24h availability, shifts can be booked anytime without exceeding latest end time
        if (worker.latest_end_time && !isWorker24h) {
            const wLatest = parseTimeToMinutes(worker.latest_end_time);
            const wEarliest = parseTimeToMinutes(worker.earliest_start_time);
            if (wLatest !== null) {
                if (isWorkerOvernight) {
                    // Overnight window: e.g. 21:00 to 09:00 -> effective limit is wLatest + 24*60
                    const effectiveLatest = wLatest + 24 * 60;
                    if (endTotalMinutes > effectiveLatest) {
                        return {
                            isViolated: true,
                            reason: `Shift end time (${formattedEndTime}) exceeds worker's latest available time (${formatTime12h(worker.latest_end_time)}).`,
                        };
                    }
                } else if (endTotalMinutes > wLatest) {
                    return {
                        isViolated: true,
                        reason: `Shift end time (${formattedEndTime}) exceeds worker's latest available time (${formatTime12h(worker.latest_end_time)}).`,
                    };
                }
            }
        }
        // If start time is earlier than worker earliest start
        if (worker.earliest_start_time && !isWorker24h) {
            const wEarliest = parseTimeToMinutes(worker.earliest_start_time);
            if (wEarliest !== null) {
                if (isWorkerOvernight) {
                    // For overnight workers, shift must start in the window [wEarliest, 24*60] or [0, wLatest]
                    if (!isMinuteInWorkerWindow(startTotalMinutes)) {
                        return {
                            isViolated: true,
                            reason: `Shift start time (${startTime}) is outside worker's available overnight window (${formatTime12h(worker.earliest_start_time)} – ${formatTime12h(worker.latest_end_time)}).`,
                        };
                    }
                } else if (startTotalMinutes < wEarliest) {
                    return {
                        isViolated: true,
                        reason: `Shift start time (${startTime}) is earlier than worker's earliest available time (${formatTime12h(worker.earliest_start_time)}).`,
                    };
                }
            }
        }
        // If start time is earlier than project daily start (only if not a 24h site access project)
        if (selectedProjectObj?.daily_start_time && !shiftWindowBounds.isProject24h) {
            const pStart = parseTimeToMinutes(selectedProjectObj.daily_start_time);
            if (pStart !== null && startTotalMinutes < pStart && hasUserSelectedStartTime) {
                return {
                    isViolated: true,
                    reason: `Shift start time (${startTime}) is earlier than project operating hours (${formatTime12h(selectedProjectObj.daily_start_time)}).`,
                };
            }
        }
        // Spec: Booking & SLA Timers.md — If shift includes today, check against earliest allowable start time
        if (earliestSameDayArrival && hasTodaySelected) {
            if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                return {
                    isViolated: true,
                    reason: `Same-day booking for today is no longer available. The earliest allowable arrival time is ${earliestSameDayArrival.formattedArrival} on ${earliestSameDayArrival.arrivalDateStr}.`,
                };
            }
            if (startTotalMinutes < earliestSameDayArrival.arrivalMinutes) {
                return {
                    isViolated: true,
                    reason: `Shift start time (${startTime}) is earlier than earliest allowable start time (${earliestSameDayArrival.formattedArrival}) considering 30-min SLA and ${earliestSameDayArrival.noticeHours}h same-day notice.`,
                };
            }
        }
        // Also verify any per-shift override for today
        if (earliestSameDayArrival) {
            for (const d of selectedDates) {
                if (isDateToday(d)) {
                    if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                        return {
                            isViolated: true,
                            reason: `Same-day booking for ${d} is no longer available. Earliest arrival is ${earliestSameDayArrival.formattedArrival} on ${earliestSameDayArrival.arrivalDateStr}.`,
                        };
                    }
                    if (shiftOverrides[d]?.startTime) {
                        const customStartM = parseTimeToMinutes(shiftOverrides[d].startTime);
                        if (customStartM !== null && customStartM < earliestSameDayArrival.arrivalMinutes) {
                            return {
                                isViolated: true,
                                reason: `Custom shift start time (${shiftOverrides[d].startTime}) on ${d} is earlier than earliest allowable start time (${earliestSameDayArrival.formattedArrival}).`,
                            };
                        }
                    }
                }
            }
        }
        return { isViolated: false, reason: "" };
    })();

    // Helper: Compute shift start, end, and billable hours for a specific date (incorporating shiftOverrides)
    const getShiftInfoForDate = (dateStr: string) => {
        const override = shiftOverrides[dateStr];
        const sTime = override?.startTime || startTime;
        const sHours = override?.shiftLengthHours ?? shiftLengthHours;

        // Calculate unpaid meal break for this shift length based on company policy
        let unpaidBreak = 0;
        if (worker.lender_lunch_policy !== 'None') {
            const lunchReqHours = worker.lender_lunch_required_after_hours ?? 5;
            if (sHours >= lunchReqHours) {
                if (worker.lender_lunch_duration_minutes != null) {
                    unpaidBreak = worker.lender_lunch_duration_minutes;
                } else if (worker.lender_lunch_policy === '60_Minutes' || worker.lender_lunch_policy === '1_Hour') {
                    unpaidBreak = 60;
                } else {
                    unpaidBreak = 30;
                }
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
            unpaidBreakMinutes: unpaidBreak,
            formattedEndTime: formattedEndTimeStr,
            timeRangeStr: `${sTime} – ${formattedEndTimeStr}`,
            start24: `${String(start24H).padStart(2, "0")}:${String(start24M).padStart(2, "0")}`,
            end24: `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`,
        };
    };

    // Financial Calculation for Fixed Dates vs Ongoing (incorporating per-shift overrides)
    const dayCount = selectedDates.length;
    const totalHoursFixed = selectedDates.reduce((sum, d) => {
        const info = getShiftInfoForDate(d);
        return sum + info.shiftHours;
    }, 0);
    const estimatedTotalFixed = totalHoursFixed * allInclusiveRate;

    // Ongoing First Week Estimate: calculate available shifts in first 5 business days from start date
    const ongoingFirstWeekShifts = (() => {
        if (bookingStructure !== "ongoing" || selectedDates.length === 0) return 5;
        const bDays = getNext10BusinessDays(selectedDates[0]).slice(0, 5);
        const availCount = bDays.filter((d) => isDateAvailable(d)).length;
        return availCount > 0 ? availCount : 5;
    })();
    const ongoingFirstWeekEst = ongoingFirstWeekShifts * shiftLengthHours * allInclusiveRate;

    const isInCart = cartItems.some((item) => item.employee_id === worker.user_id);

    const handleDateToggle = (dateStr: string) => {
        if (!isDateAvailable(dateStr)) return;

        if (bookingStructure === "ongoing") {
            // Single Start Date selection for Ongoing
            setSelectedDates([dateStr]);
        } else {
            // Fixed Dates: Flexible discrete multi-date picker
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
                // Deselect date
                setSelectedDates(selectedDates.filter((d) => d !== dateStr));
            } else {
                // Add date and sort chronologically
                setSelectedDates([...selectedDates, dateStr].sort());
            }
        }
    };

    const handleAddToCart = async () => {
        setIsAdding(true);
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

            if (selectedDates.length === 0) {
                toast({
                    title: "No Dates Selected",
                    description: "Please select at least one available date from the calendar to proceed.",
                    variant: "destructive",
                });
                setIsAdding(false);
                return;
            }

            const sortedDates = [...selectedDates].sort();
            const startIso = `${sortedDates[0]}T00:00:00.000Z`;
            const endIso = `${sortedDates[sortedDates.length - 1]}T23:59:59.999Z`;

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

            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    employee_id: worker.user_id,
                    hourly_rate: worker.hourly_rate,
                    start_date: startIso,
                    end_date: bookingStructure === "ongoing" ? new Date(new Date(startIso).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString() : endIso,
                    shift_hours: shiftLengthHours,
                    start_time: startTime,
                    shift_start_time: start24,
                    shift_end_time: end24,
                    paid_break_minutes: paidBreakMinutes,
                    unpaid_break_minutes: unpaidBreakMinutes,
                    booking_type: bookingStructure === "ongoing" ? "long" : "short",
                    role_id: activeRole?.role_id,
                    trade_id: activeRole?.trade_id,
                    role_title: activeRole?.role_name || worker.primary_role?.role_name || worker.trade || "Tradesperson",
                    specialty: (activeRole?.specialties?.find(s => s.id === selectedSpecialty || s.name === selectedSpecialty)?.name || selectedSpecialty || activeRole?.specialties?.[0]?.name || "General"),
                    sector: selectedSector || (activeRole?.sectors?.[0] || "Commercial"),
                    project_type: selectedProjectType || (activeRole?.project_types?.[0] || "New Construction"),
                    project_id: selectedProjectId || null,
                    selected_dates: sortedDates,
                    shift_schedules: shiftSchedulesMap,
                    weather_dependent: isWeatherDependent,
                    weather_condition: isWeatherDependent
                        ? computeWeatherConditionString(weatherRainSnow, weatherGroundSaturation, weatherFeelsLikeTemp, tempAbove, tempBelow, weatherWind, windSpeed)
                        : null,
                }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || "Failed to add worker to cart");
            }

            await refreshCart();
            toast({
                title: "Worker Added to Cart",
                description: `${worker.display_name} has been added for ${bookingStructure === "ongoing" ? "Ongoing Placement (3-Day Recall)" : `${selectedDates.length} day(s)`}.`,
                variant: "success",
                action: (
                    <ToastAction altText="Go to Cart" onClick={() => router.push("/app/cart")}>
                        View Cart
                    </ToastAction>
                ),
            });
            setIsMobileTrayOpen(false);
            onClose();
        } catch (err: any) {
            toast({ title: "Booking Error", description: err.message, variant: "destructive" });
        } finally {
            setIsAdding(false);
        }
    };

    const formatPrivacyName = (name: string) => {
        if (!name) return "";
        const parts = name.trim().split(" ");
        if (parts.length <= 1) return name;
        return `${parts[0]} ${parts[parts.length - 1][0]}.`;
    };

    const getInitials = (name: string) => {
        return name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2);
    };

    const formatPillText = (name: string, expValue?: string | number | null, fallbackYears?: number) => {
        const raw = expValue !== undefined && expValue !== null && expValue !== "" ? String(expValue).trim() : (fallbackYears ? `${fallbackYears}+` : "");
        if (!raw) return name;
        const cleaned = raw.replace(/\s+/g, "");
        const formattedYears = cleaned.endsWith("+") ? cleaned : `${cleaned}+`;
        return `${name} ${formattedYears} yrs`;
    };

    // Helper to render role details (Sectors, Project Types, Specialties)
    const renderRoleContent = (role: WorkerRole) => {
        let sectors = role.sectors && role.sectors.length > 0 ? [...role.sectors] : ["Commercial", "Residential"];
        let projectTypes = role.project_types && role.project_types.length > 0 ? [...role.project_types] : ["Renovation", "New Construction"];
        let specs = role.specialties ? [...role.specialties] : [];

        // Sort items so matches come first
        sectors.sort((a, b) => {
            const aLabel = formatSectorName(a);
            const bLabel = formatSectorName(b);
            const aMatch = isTermMatch(aLabel, undefined, [a]);
            const bMatch = isTermMatch(bLabel, undefined, [b]);
            return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
        });

        projectTypes.sort((a, b) => {
            const aLabel = formatProjectTypeName(a);
            const bLabel = formatProjectTypeName(b);
            const aMatch = isTermMatch(aLabel, undefined, [a]);
            const bMatch = isTermMatch(bLabel, undefined, [b]);
            return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
        });

        specs.sort((a, b) => {
            const aMatch = isTermMatch(a.name, a.id);
            const bMatch = isTermMatch(b.name, b.id);
            return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
        });

        const sectorYearsMap = role.sector_years || {};
        const ptYearsMap = role.project_type_years || {};
        const specYearsMap = role.specialty_years || {};

        return (
            <div className="space-y-3.5">
                {/* 2-Column Sectors & Project Types Box */}
                <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3.5 space-y-3">
                    {/* Sectors */}
                    <div className="space-y-1.5">
                        <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 block">
                            Sectors
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {sectors.map((sec, idx) => {
                                const formattedSec = formatSectorName(sec);
                                const isMatch = isTermMatch(formattedSec, undefined, [sec]);
                                const secKey = sec.toLowerCase().replace(/[^a-z0-9]+/g, "_");
                                const secExp = sectorYearsMap[secKey] ?? sectorYearsMap[sec] ?? sectorYearsMap[sec.toLowerCase()] ?? sectorYearsMap[formattedSec.toLowerCase()];
                                const pillLabel = formatPillText(formattedSec, secExp, role.years_of_experience);

                                return (
                                    <span
                                        key={`sec-${idx}`}
                                        className={`inline-flex items-center text-[11px] px-3 py-1 rounded-full border transition-all ${
                                            isMatch
                                                ? "bg-amber-100 text-amber-950 border-amber-400 font-bold shadow-xs ring-1 ring-amber-300"
                                                : "bg-white text-slate-700 border-slate-300/80 font-semibold hover:border-slate-400"
                                        }`}
                                    >
                                        {isMatch && <span className="mr-1 text-[11px] leading-none text-amber-600">★</span>}
                                        {pillLabel}
                                    </span>
                                );
                            })}
                        </div>
                    </div>

                    {/* Project Types */}
                    <div className="space-y-1.5 pt-2.5 border-t border-slate-200/70">
                        <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 block">
                            Project Types
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {projectTypes.map((pt, idx) => {
                                const formattedPt = formatProjectTypeName(pt);
                                const isMatch = isTermMatch(formattedPt, undefined, [pt]);
                                const ptKey = pt.toLowerCase().replace(/[^a-z0-9]+/g, "_");
                                const ptExp = ptYearsMap[ptKey] ?? ptYearsMap[pt] ?? ptYearsMap[pt.toLowerCase()] ?? ptYearsMap[formattedPt.toLowerCase()];
                                const pillLabel = formatPillText(formattedPt, ptExp, role.years_of_experience);

                                return (
                                    <span
                                        key={`pt-${idx}`}
                                        className={`inline-flex items-center text-[11px] px-3 py-1 rounded-full border transition-all ${
                                            isMatch
                                                ? "bg-amber-100 text-amber-950 border-amber-400 font-bold shadow-xs ring-1 ring-amber-300"
                                                : "bg-blue-50 text-blue-900 border-blue-200 font-semibold hover:border-blue-300"
                                        }`}
                                    >
                                        {isMatch && <span className="mr-1 text-[11px] leading-none text-amber-600">★</span>}
                                        {pillLabel}
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Specialties badge with years of experience: "Interior 10+ yrs" */}
                {specs.length > 0 && (
                    <div className="pt-2 border-t border-gray-100">
                        <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                            Specialties
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {specs.map((s, idx) => {
                                const isMatch = isTermMatch(s.name, s.id);
                                const specExp = (s as any).years_of_experience ?? specYearsMap[s.id] ?? specYearsMap[s.name] ?? specYearsMap[s.name.toLowerCase()];
                                const pillLabel = formatPillText(s.name, specExp, role.years_of_experience);

                                return (
                                    <span
                                        key={`spec-${idx}`}
                                        className={`inline-flex items-center text-[11px] px-3 py-1 rounded-full border transition-all ${
                                            isMatch
                                                ? "bg-amber-100 text-amber-950 border-amber-400 font-bold shadow-xs ring-1 ring-amber-300"
                                                : "bg-white text-slate-800 border-slate-300/80 font-medium hover:border-slate-400"
                                        }`}
                                    >
                                        {isMatch && <span className="mr-1 text-xs text-amber-600">★</span>}
                                        <span>{pillLabel}</span>
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const renderVettingPane = () => (
        <div className="flex-1 flex flex-col min-h-0">
            {/* Header */}
            <div className="p-5 pb-4 border-b border-gray-100 shrink-0 space-y-3">
                <div className="flex items-center gap-3.5">
                    {/* Avatar */}
                    <div className="h-16 w-16 rounded-2xl bg-slate-900 text-white font-bold text-lg border-2 border-white shadow-md overflow-hidden relative flex items-center justify-center shrink-0">
                        {(booking?.worker?.avatar_url || worker.photo_url) ? (
                            booking ? (
                                <img
                                    src={booking.worker?.avatar_url || worker.photo_url!}
                                    alt={booking.worker?.full_name || worker.full_name || worker.display_name}
                                    className="w-full h-full object-cover rounded-2xl"
                                />
                            ) : (
                                <PixelatedImage src={worker.photo_url!} alt={worker.display_name} sampleSize={12} className="w-full h-full" />
                            )
                        ) : (
                            <span className="text-xl tracking-wider text-slate-100">{getInitials(booking?.worker?.full_name || worker.full_name || worker.display_name)}</span>
                        )}
                    </div>

                    {/* Name, Role & Action Buttons */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight truncate">
                                    {booking ? (booking.worker?.full_name || worker.full_name || worker.display_name) : formatPrivacyName(worker.display_name)}
                                </h2>
                                {booking && (booking.worker?.full_name || worker.full_name) && (
                                    <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                                        ✓ Verified Employee (Secondment Active)
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center gap-1.5">
                                {booking ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => router.push(`/app/messages?other_company_id=${booking.lender_company_id || worker.lender_company_id}&worker_id=${booking.worker_id || worker.user_id}&booking_id=${booking.id}`)}
                                        className="h-8 px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                                        title="Open 4-Party Booking Thread (Borrower Admin, Supervisor, Lender Admin, Employee)"
                                    >
                                        <MessageSquare size={13} />
                                        <span>Message Thread</span>
                                    </Button>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDmMessage("");
                                                setDmError("");
                                                setIsDmOpen(true);
                                                if (onDm) onDm(worker);
                                            }}
                                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                                            title="Message Lending Company Admin"
                                        >
                                            <MessageSquare size={16} />
                                        </button>
                                        {onFavorite && (
                                            <button
                                                type="button"
                                                onClick={() => onFavorite(worker)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 transition-colors cursor-pointer"
                                                title="Save Worker"
                                            >
                                                <Heart size={16} className={isFavorite ? "fill-red-500 text-red-500" : ""} />
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-700 mt-0.5 truncate">
                            {worker.primary_role?.role_name || worker.trade || "Tradesperson"}
                            {worker.primary_role?.years_of_experience ? (
                                <span className="text-slate-500 font-normal"> • {worker.primary_role.years_of_experience} yrs exp</span>
                            ) : ""}
                        </p>
                    </div>
                </div>

                {/* City/State, Tools, and About Me all in 1 alignment row below the avatar */}
                <div className="flex items-center gap-2 pt-0.5 flex-nowrap overflow-x-auto">
                    {/* City, State badge */}
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200/80 shrink-0 whitespace-nowrap">
                        <span>
                            {worker.lender_city && worker.lender_state ? formatCityState(worker.lender_city, worker.lender_state) : worker.home_zip_code ? `Zip ${worker.home_zip_code}` : "Region"}
                        </span>
                    </span>

                    {/* Tools Pill */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <button
                                type="button"
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-blue-700 bg-blue-50/80 border border-blue-200 hover:bg-blue-100/70 transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                            >
                                <span>Tools</span>
                                <ChevronDown size={12} className="text-blue-500" />
                            </button>
                        </PopoverTrigger>
                        <PopoverContent
                            className="w-80 p-3.5 bg-white shadow-xl border border-gray-200 rounded-xl z-50 text-xs"
                            align="start"
                            side="bottom"
                        >
                            <div className="flex items-center gap-1.5 pb-2 border-b border-gray-100 mb-2 font-bold text-slate-800 text-xs">
                                <Wrench size={13} className="text-blue-600" />
                                <span>Tools &amp; Equipment</span>
                            </div>
                            <p className="text-slate-600 text-xs leading-relaxed whitespace-pre-wrap">
                                {worker.tools_equipment?.trim() ? worker.tools_equipment : "No specific tools or equipment listed for this worker."}
                            </p>
                        </PopoverContent>
                    </Popover>

                    {/* About Me Pill */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <button
                                type="button"
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-blue-700 bg-blue-50/80 border border-blue-200 hover:bg-blue-100/70 transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                            >
                                <span>About Me</span>
                                <ChevronDown size={12} className="text-blue-500" />
                            </button>
                        </PopoverTrigger>
                        <PopoverContent
                            className="w-84 max-w-[340px] p-3.5 bg-white shadow-xl border border-gray-200 rounded-xl z-50 text-xs"
                            align="start"
                            side="bottom"
                        >
                            <div className="flex items-center gap-1.5 pb-2 border-b border-gray-100 mb-2 font-bold text-slate-800 text-xs">
                                <User size={13} className="text-blue-600" />
                                <span>About Me</span>
                            </div>
                            <p className="text-slate-600 text-xs leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                                {worker.about_me?.trim() || (typeof (worker.skills as any)?.about_me === "string" && (worker.skills as any).about_me.trim())
                                    ? (worker.about_me?.trim() || (worker.skills as any).about_me.trim())
                                    : "No background or experience summary provided yet."}
                            </p>
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            {/* Underlined Tab Navigation */}
            <div className="border-b border-gray-200 px-5 shrink-0 overflow-x-auto">
                <nav className="flex space-x-6">
                    <button
                        type="button"
                        onClick={() => setActiveTab("roles")}
                        className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                            activeTab === "roles"
                                ? "border-primary text-primary font-extrabold"
                                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                        }`}
                    >
                        Roles & Specialties
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("credentials")}
                        className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                            activeTab === "credentials"
                                ? "border-primary text-primary font-extrabold"
                                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                        }`}
                    >
                        Credentials ({worker.certifications?.length || 0})
                    </button>

                    {booking && (
                        <>
                            <button
                                type="button"
                                onClick={() => setActiveTab("company")}
                                className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                                    activeTab === "company"
                                        ? "border-primary text-primary font-extrabold"
                                        : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                                }`}
                            >
                                Company
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab("project")}
                                className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                                    activeTab === "project"
                                        ? "border-primary text-primary font-extrabold"
                                        : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                                }`}
                            >
                                Project
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab("schedule")}
                                className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                                    activeTab === "schedule"
                                        ? "border-primary text-primary font-extrabold"
                                        : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                                }`}
                            >
                                Schedule
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab("review")}
                                className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                                    activeTab === "review"
                                        ? "border-primary text-primary font-extrabold"
                                        : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                                }`}
                            >
                                Review
                            </button>
                        </>
                    )}

                    {!booking && (
                        <button
                            type="button"
                            onClick={() => setActiveTab("reviews")}
                            className={`py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                                activeTab === "reviews"
                                    ? "border-primary text-primary font-extrabold"
                                    : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                            }`}
                        >
                            Reviews
                        </button>
                    )}
                </nav>
            </div>

            {/* Tab Body - Clean scrolling area with breathing room so cards don't touch scrollbar */}
            <div className="space-y-4 flex-1 overflow-y-auto p-4 sm:p-5 pr-3.5 sm:pr-4">
                {activeTab === "roles" && (
                    <div className="space-y-4">
                        {/* Primary Role Section */}
                        {worker.primary_role && (
                            <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 shadow-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded">
                                        Primary Role
                                    </span>
                                    <span className="text-xs font-bold text-gray-700">
                                        {worker.primary_role.years_of_experience} Years Exp
                                    </span>
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">{worker.primary_role.role_name}</h3>
                                </div>

                                {renderRoleContent(worker.primary_role)}
                            </div>
                        )}

                        {/* Secondary Roles Accordion List */}
                        {worker.secondary_roles && worker.secondary_roles.length > 0 && (
                            <div className="space-y-2.5">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                                    Secondary Roles ({worker.secondary_roles.length})
                                </h4>
                                {worker.secondary_roles.map((sr, idx) => {
                                    const isExpanded = expandedSecondaryIdx === idx;
                                    const roleMatches = isTermMatch(sr.role_name, sr.role_id || sr.id, [sr.trade_name]);

                                    return (
                                        <div
                                            key={idx}
                                            className={`border rounded-xl overflow-hidden transition-all ${
                                                isExpanded
                                                    ? "border-blue-200 bg-white shadow-xs"
                                                    : roleMatches
                                                    ? "border-amber-200 bg-amber-50/40"
                                                    : "border-gray-200 bg-gray-50"
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => setExpandedSecondaryIdx(isExpanded ? null : idx)}
                                                className="w-full p-3.5 flex items-center justify-between hover:bg-gray-100/60 transition-colors text-left cursor-pointer"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <ChevronRight size={16} className={`text-gray-500 transition-transform ${isExpanded ? "rotate-90 text-primary" : ""}`} />
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                                                            {roleMatches && <span className="text-xs text-amber-600">★</span>}
                                                            <span>{sr.role_name}</span>
                                                        </p>
                                                    </div>
                                                </div>
                                                <span className="text-xs font-semibold text-gray-600 bg-white px-2 py-0.5 rounded border border-gray-200">
                                                    {sr.years_of_experience} yrs exp
                                                </span>
                                            </button>

                                            {/* Accordion Expanded Details */}
                                            {isExpanded && (
                                                <div className="p-4 pt-2 border-t border-gray-100 bg-white">
                                                    {renderRoleContent(sr)}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "credentials" && (
                    <div className="space-y-3">
                        {worker.certifications && worker.certifications.length > 0 ? (
                            (() => {
                                const certs = [...worker.certifications];
                                certs.sort((a, b) => {
                                    const aMatch = isTermMatch(a.name, a.id);
                                    const bMatch = isTermMatch(b.name, b.id);
                                    return aMatch === bMatch ? 0 : aMatch ? -1 : 1;
                                });

                                return certs.map((c, idx) => {
                                    const isMatch = isTermMatch(c.name, c.id);
                                    const hasDoc = !!c.document_url;
                                    return (
                                        <div
                                            key={idx}
                                            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                                                isMatch
                                                    ? "border-amber-300 bg-amber-50/70"
                                                    : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-2xs"
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p className={`text-sm font-bold truncate ${isMatch ? "text-amber-900" : "text-gray-900"}`}>
                                                        {isMatch ? "★ " : ""}{c.name}
                                                    </p>
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                                                        <Shield size={10} /> Verified
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
                                                    <span className="capitalize font-medium text-gray-700">
                                                        {c.credential_type ? c.credential_type.replace(/_/g, " ") : "Certification"}
                                                    </span>
                                                    {c.issuing_org && (
                                                        <span>· Issuer: <strong className="text-gray-700">{c.issuing_org}</strong></span>
                                                    )}
                                                    {c.cert_number && (
                                                        <span>· ID: <strong className="font-mono text-gray-700">{c.cert_number}</strong></span>
                                                    )}
                                                    {c.expiration_date ? (
                                                        <span className="text-gray-600">· Expires {new Date(c.expiration_date).toLocaleDateString()}</span>
                                                    ) : (
                                                        <span className="text-emerald-600 font-medium">· No Expiration (Active)</span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewingCred(c)}
                                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:text-white bg-primary/10 hover:bg-primary border border-primary/20 px-3 py-1.5 rounded-lg shadow-2xs transition-colors cursor-pointer"
                                                >
                                                    <Eye size={13} />
                                                    <span>View</span>
                                                </button>
                                                {c.document_url && (
                                                    <a
                                                        href={c.document_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center text-slate-500 hover:text-slate-800 p-1.5 rounded-lg border border-transparent hover:border-gray-200 transition-colors"
                                                        title="Open in new window"
                                                    >
                                                        <ExternalLink size={13} />
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    );
                                });
                            })()
                        ) : (
                            <p className="text-xs text-gray-400 italic py-4">No special certifications on file.</p>
                        )}
                    </div>
                )}

                {/* Company Tab — Approved Lending Company Details */}
                {activeTab === "company" && (
                    <div className="space-y-4">
                        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4 shadow-xs">
                            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">
                                        {booking?.lender_company?.name || worker.company_name || "Lending Company"}
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">Approved Lending Partner</p>
                                </div>
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                                    <Check size={12} /> Approved
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">Break Policy</span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.lender_company?.break_policy_type || worker.lender_break_policy || "Standard Policy"}
                                    </p>
                                    <p className="text-gray-500">
                                        {booking?.lender_company?.break_duration_minutes || worker.lender_break_duration_minutes || 15} min rest break
                                    </p>
                                </div>

                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">Lunch Policy</span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.lender_company?.lunch_policy_type || worker.lender_lunch_policy || "Standard Policy"}
                                    </p>
                                    <p className="text-gray-500">
                                        {booking?.lender_company?.lunch_duration_minutes || worker.lender_lunch_duration_minutes || 30} min meal break
                                    </p>
                                </div>

                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">Employee Recall Policy</span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.lender_company?.long_term_recall_notice_days || 3}-Day Recall Notice
                                    </p>
                                    <p className="text-gray-500">Notice required before employee recall</p>
                                </div>

                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">Trial Period Policy</span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.trial_policy_snapshot?.replace(/_/g, " ") || booking?.lender_company?.trial_policy?.replace(/_/g, " ") || "CEO Policy Active"}
                                    </p>
                                    <p className="text-gray-500">Protected trial period after shift start</p>
                                </div>
                            </div>

                            {booking?.lender_company?.address && (
                                <div className="pt-2 text-xs text-gray-600 flex items-start gap-2">
                                    <MapPin size={14} className="mt-0.5 text-gray-400 shrink-0" />
                                    <span>{booking.lender_company.address}</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Project Tab — Address, Pin, Attire, Meeting Location */}
                {activeTab === "project" && (
                    <div className="space-y-4">
                        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4 shadow-xs">
                            <div className="pb-3 border-b border-gray-100">
                                <h3 className="text-base font-bold text-gray-900">
                                    {booking?.project?.name || "Assigned Project Site"}
                                </h3>
                                {booking?.project?.project_description && (
                                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                                        {booking.project.project_description}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-3 text-xs">
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1.5">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] flex items-center gap-1">
                                        <MapPin size={12} className="text-primary" /> Address & Location
                                    </span>
                                    {(() => {
                                        const { street, cityStateZip } = splitProjectAddress(booking?.project);
                                        return (
                                            <p className="font-semibold text-gray-900 leading-snug">
                                                <span className="block">{street}</span>
                                                {cityStateZip && <span className="block">{cityStateZip}</span>}
                                            </p>
                                        );
                                    })()}
                                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                                        {(booking?.project?.lat != null && booking?.project?.lng != null) && (
                                            <span className="inline-flex items-center text-[10px] font-mono text-gray-500 bg-white border px-2 py-0.5 rounded">
                                                📍 Pin: {Number(booking.project.lat).toFixed(4)}, {Number(booking.project.lng).toFixed(4)}
                                            </span>
                                        )}
                                        <a
                                            href={buildProjectMapsUrl(booking?.project)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline bg-blue-50/60 border border-blue-200/80 px-2.5 py-1 rounded-md"
                                        >
                                            <ExternalLink size={12} /> Open in Maps
                                        </a>
                                    </div>
                                </div>

                                {/* On-Site Field Supervisor Details (Visible to Lender and Worker) */}
                                {(booking?.primary_site_contact || booking?.ot_terms_snapshot?.assigned_supervisor_name) && (
                                    <div className="p-3.5 bg-blue-50/50 rounded-lg border border-blue-200/80 space-y-2">
                                        <span className="font-bold text-blue-900 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                                            <User size={13} className="text-blue-700" /> Assigned Field Supervisor
                                        </span>
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                                            <div>
                                                <p className="font-extrabold text-sm text-gray-900">
                                                    {booking?.primary_site_contact?.full_name || booking?.ot_terms_snapshot?.assigned_supervisor_name || "Field Supervisor"}
                                                </p>
                                                {booking?.borrower_company?.name && (
                                                    <p className="text-[11px] text-gray-600 font-medium">
                                                        {booking.borrower_company.name} (Borrower On-Site Lead)
                                                    </p>
                                                )}
                                            </div>
                                            {(booking?.primary_site_contact?.mobile_number || booking?.ot_terms_snapshot?.assigned_supervisor_phone) && (
                                                <a
                                                    href={`tel:${booking?.primary_site_contact?.mobile_number || booking?.ot_terms_snapshot?.assigned_supervisor_phone}`}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-700 font-bold text-xs hover:bg-blue-50 transition-colors shadow-xs w-fit"
                                                >
                                                    <Phone size={13} />
                                                    <span>{booking?.primary_site_contact?.mobile_number || booking?.ot_terms_snapshot?.assigned_supervisor_phone}</span>
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Schedule Tab — Dates, Daily Shift Times */}
                {activeTab === "schedule" && (
                    <div className="space-y-4">
                        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 shadow-xs">
                            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">Shift Schedule</h3>
                                    <p className="text-xs text-gray-500 mt-0.5">Assigned Shift Hours and Dates</p>
                                </div>
                                <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-md">
                                    {booking?.booking_type === "ongoing" ? "Ongoing" : "Fixed Dates"}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] flex items-center gap-1">
                                        <CalendarIcon size={12} className="text-primary" /> Start Date
                                    </span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.start_date ? new Date(booking.start_date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "—"}
                                    </p>
                                </div>

                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] flex items-center gap-1">
                                        <CalendarIcon size={12} className="text-primary" /> End Date
                                    </span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.end_date ? new Date(booking.end_date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "—"}
                                    </p>
                                </div>

                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] flex items-center gap-1">
                                        <Clock size={12} className="text-primary" /> Daily Shift Time
                                    </span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.shift_start_time || booking?.project?.daily_start_time || "07:00 AM"}
                                        {booking?.shift_end_time ? ` – ${booking.shift_end_time}` : " (Standard 8-hr shift)"}
                                    </p>
                                </div>

                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-1">
                                    <span className="font-bold text-gray-500 uppercase tracking-wider text-[10px] block">Minimum Shift Length</span>
                                    <p className="font-semibold text-gray-900">
                                        {booking?.project?.minimum_shift_length_hours || worker.minimum_shift_length_hours || 4} Hours / Day
                                    </p>
                                </div>
                            </div>

                            {/* Detailed Shift Days Breakdown */}
                            <div className="pt-3 border-t border-gray-100 space-y-2">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                                    Daily Scheduled Shifts
                                </h4>
                                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                                    {(() => {
                                        const shiftsList: { dateStr: string; label: string; weekday: string }[] = [];
                                        if (booking?.start_date && booking?.end_date) {
                                            const s = new Date(booking.start_date);
                                            const e = new Date(booking.end_date);
                                            const cur = new Date(s);
                                            let count = 0;
                                            while (cur <= e && count < 60) {
                                                // Business days for ongoing or all days if fixed
                                                const dayNum = cur.getDay();
                                                const isWeekend = dayNum === 0 || dayNum === 6;
                                                if (booking?.booking_type !== "ongoing" || !isWeekend) {
                                                    shiftsList.push({
                                                        dateStr: cur.toISOString().split("T")[0],
                                                        label: cur.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
                                                        weekday: cur.toLocaleDateString("en-US", { weekday: "long" }),
                                                    });
                                                }
                                                cur.setDate(cur.getDate() + 1);
                                                count++;
                                            }
                                        }

                                        if (shiftsList.length === 0) {
                                            return <p className="text-xs text-gray-400 italic">No schedule dates available.</p>;
                                        }

                                        const shiftWindow = (booking?.shift_start_time && booking?.shift_end_time)
                                            ? `${booking.shift_start_time} – ${booking.shift_end_time}`
                                            : `${booking?.project?.daily_start_time || "07:00 AM"} – 03:30 PM`;

                                        return shiftsList.map((shift, idx) => (
                                            <div
                                                key={idx}
                                                className="p-2.5 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-between text-xs"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-900 font-bold text-[10px] flex items-center justify-center shrink-0">
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <span className="font-bold text-gray-900">{shift.label}</span>
                                                        <span className="text-[11px] text-gray-500 ml-1.5">({shift.weekday})</span>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-gray-700 text-[11px] bg-white border border-gray-200 px-2 py-0.5 rounded">
                                                        {shiftWindow}
                                                    </span>
                                                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                        Scheduled
                                                    </span>
                                                </div>
                                            </div>
                                        ));
                                    })()}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Review Tab — In-Modal Employee Rating Form */}
                {activeTab === "review" && (
                    <div className="space-y-4">
                        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
                            <div className="pb-3 border-b border-gray-100">
                                <h3 className="text-base font-bold text-gray-900">
                                    Review {booking?.worker?.full_name || worker.full_name || worker.display_name}
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Provide verified performance feedback for this booking.
                                </p>
                            </div>

                            {reviewSubmitted ? (
                                <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-2">
                                    <CheckCircle2 size={32} className="text-emerald-600 mx-auto" />
                                    <h4 className="font-bold text-emerald-950 text-sm">Review Submitted Successfully</h4>
                                    <p className="text-xs text-emerald-800">Thank you for rating this employee.</p>
                                </div>
                            ) : (
                                <div className="space-y-4 text-xs">
                                    {(["punctuality", "attitude", "effort", "teamwork"] as const).map((dim) => (
                                        <div key={dim} className="flex items-center justify-between py-1 border-b border-gray-50 last:border-0">
                                            <span className="font-semibold capitalize text-gray-800 text-sm">{dim}</span>
                                            <div className="flex gap-1.5">
                                                {[1, 2, 3, 4, 5].map((star) => (
                                                    <Star
                                                        key={star}
                                                        size={22}
                                                        className={`cursor-pointer transition-transform hover:scale-110 ${
                                                            star <= reviewRatings[dim] ? "fill-amber-400 text-amber-400" : "text-gray-200"
                                                        }`}
                                                        onClick={() => setReviewRatings(prev => ({ ...prev, [dim]: star }))}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    ))}

                                    <div className="pt-2 space-y-1.5">
                                        <label className="font-semibold text-gray-700 text-xs">Testimonial / Notes (optional)</label>
                                        <textarea
                                            value={reviewTestimonial}
                                            onChange={e => setReviewTestimonial(e.target.value)}
                                            placeholder="Write honest feedback about this employee's work..."
                                            className="w-full border border-gray-200 rounded-xl p-3 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/20"
                                            rows={3}
                                        />
                                    </div>

                                    <Button
                                        onClick={async () => {
                                            const hasAllRatings = Object.values(reviewRatings).every(v => v > 0);
                                            if (!hasAllRatings) {
                                                toast({ title: "Incomplete Rating", description: "Please rate all 4 categories before submitting.", variant: "destructive" });
                                                return;
                                            }
                                            setReviewSubmitting(true);
                                            const aggregate = (reviewRatings.punctuality + reviewRatings.attitude + reviewRatings.effort + reviewRatings.teamwork) / 4;
                                            try {
                                                const res = await fetch(`/api/employees/${worker.user_id || booking?.worker_id}/reviews`, {
                                                    method: "POST",
                                                    headers: { "Content-Type": "application/json" },
                                                    body: JSON.stringify({
                                                        bookingId: booking?.id,
                                                        aggregateRating: aggregate,
                                                        punctualityRating: reviewRatings.punctuality,
                                                        attitudeRating: reviewRatings.attitude,
                                                        effortRating: reviewRatings.effort,
                                                        teamworkRating: reviewRatings.teamwork,
                                                        testimonialText: reviewTestimonial.trim() || undefined
                                                    })
                                                });
                                                const data = await res.json();
                                                if (!res.ok) throw new Error(data.error || "Failed to submit review");
                                                setReviewSubmitted(true);
                                                toast({ title: "Review Submitted", description: `Thank you for rating ${booking?.worker?.full_name || worker.display_name}` });
                                            } catch (err: any) {
                                                toast({ title: "Submission Failed", description: err.message, variant: "destructive" });
                                            } finally {
                                                setReviewSubmitting(false);
                                            }
                                        }}
                                        disabled={reviewSubmitting || Object.values(reviewRatings).some(v => v === 0)}
                                        className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-2.5 rounded-xl shadow-xs"
                                    >
                                        {reviewSubmitting ? <Loader2 size={16} className="animate-spin mr-2" /> : <Star size={16} className="mr-2" />}
                                        Submit Review
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Marketplace Reviews List Tab */}
                {!booking && activeTab === "reviews" && (
                    <div className="space-y-3">
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 flex items-center justify-between">
                            <div>
                                <p className="text-2xl font-black text-gray-900">{worker.overall_rating || "—"}</p>
                                <p className="text-xs text-gray-500">Overall Rating across {worker.review_count} shifts</p>
                            </div>
                            <div className="text-right">
                                <p className="text-sm font-bold text-emerald-700">{worker.on_time_pct != null ? `${Math.round(worker.on_time_pct)}%` : "100%"}</p>
                                <p className="text-xs text-gray-500">On-Time Arrival Rate</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );

    // 3-Week Calendar Rendering
    const renderThreeWeekCalendar = () => {
        // Build 3 consecutive weeks starting from calendarStartDay (Sunday)
        const weeks: Date[][] = [];
        for (let w = 0; w < 3; w++) {
            const weekDays: Date[] = [];
            for (let d = 0; d < 7; d++) {
                const dayDate = new Date(calendarStartDay);
                dayDate.setDate(dayDate.getDate() + w * 7 + d);
                weekDays.push(dayDate);
            }
            weeks.push(weekDays);
        }

        const prevWeeks = () => {
            const newStart = new Date(calendarStartDay);
            newStart.setDate(newStart.getDate() - 7);
            setCalendarStartDay(newStart);
        };

        const nextWeeks = () => {
            const newStart = new Date(calendarStartDay);
            newStart.setDate(newStart.getDate() + 7);
            setCalendarStartDay(newStart);
        };

        // Header label: use the midpoint of the first visible week so leading spillover days (e.g. Nov 29-30) don't mislabel December as November
        const firstDay = weeks[0][0];
        const firstMonth = (weeks[0]?.[3] || firstDay).toLocaleDateString("en-US", { month: "long", year: "numeric" });

        return (
            <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-xs space-y-2">
                {/* Month & Navigation Header */}
                <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
                    <button
                        type="button"
                        onClick={prevWeeks}
                        className="p-1 rounded hover:bg-gray-100 text-gray-600 transition-colors cursor-pointer"
                        title="Previous week"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <span className="text-xs font-bold text-gray-800">
                        {firstMonth}
                    </span>
                    <button
                        type="button"
                        onClick={nextWeeks}
                        className="p-1 rounded hover:bg-gray-100 text-gray-600 transition-colors cursor-pointer"
                        title="Next week"
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>

                {/* Day-of-week headers */}
                <div className="grid grid-cols-7 gap-1 text-center">
                    {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                        <span key={d} className="text-[10px] font-bold text-gray-400">
                            {d}
                        </span>
                    ))}
                </div>

                {/* Weeks Grid with Month Interleaving */}
                <div className="space-y-1.5">
                    {weeks.map((week, wIdx) => {
                        // Check if this week transitions to a new month compared to previous week
                        const prevWeekLastDay = wIdx > 0 ? weeks[wIdx - 1][6] : null;
                        const thisWeekFirstDay = week[0];
                        const showMonthSeparator = prevWeekLastDay && (prevWeekLastDay.getMonth() !== thisWeekFirstDay.getMonth());
                        const newMonthName = thisWeekFirstDay.toLocaleDateString("en-US", { month: "long", year: "numeric" });

                        return (
                            <div key={`week-block-${wIdx}`} className="space-y-1">
                                {showMonthSeparator && (
                                    <div className="text-center py-1 bg-gray-50 border-y border-gray-100 text-[10px] font-bold text-gray-600 uppercase tracking-wider">
                                {newMonthName}
                                    </div>
                                )}
                                <div className="grid grid-cols-7 gap-1 text-center">
                                    {week.map((date) => {
                                        const dateStr = formatLocalDate(date);
                                        const isAvail = isDateAvailable(dateStr);
                                        const isSelected = selectedDates.includes(dateStr);
                                        const dayNum = date.getDate();

                                        let dayStyle = "bg-transparent text-gray-400 border-transparent cursor-not-allowed";
                                        if (isSelected) {
                                            // Blue Color: User has this date selected (matching navy #1e3a8a from mockup)
                                            dayStyle = "bg-[#1e3a8a] text-white font-bold border-[#1e3a8a] shadow-xs cursor-pointer";
                                        } else if (isAvail) {
                                            // Light Pale Green Color: Worker Is Available this day
                                            dayStyle = "bg-[#dcfce7] text-[#14532d] border-[#bbf7d0] hover:bg-[#bbf7d0] font-semibold cursor-pointer";
                                        } else {
                                            // No Color: Worker is not available this day
                                            dayStyle = "bg-transparent text-gray-400 hover:bg-gray-50 cursor-not-allowed border-transparent";
                                        }

                                        return (
                                            <button
                                                key={dateStr}
                                                type="button"
                                                onClick={() => handleDateToggle(dateStr)}
                                                disabled={!isAvail && !isSelected}
                                                className={`h-8 w-full rounded text-xs flex items-center justify-center transition-colors border ${dayStyle}`}
                                                title={
                                                    isSelected
                                                        ? `Selected date: ${dateStr}`
                                                        : isAvail
                                                        ? `Available: ${dateStr}`
                                                        : dateStr === formatLocalDate(new Date()) && !worker.same_day_opt_in
                                                        ? `Not available for same-day booking (worker has not opted in)`
                                                        : `Not available: ${dateStr}`
                                                }
                                            >
                                                {dayNum}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    };

    const renderBookingRail = (isMobileTray = false) => {
        // Step progressive disclosure flags
        // State 1: bookingStructure is null (Steps 3, 4, 5 collapsed with informative prompt box)
        // State 2: bookingStructure === "fixed" (Steps 3, 4, 5 visible for picking dates and upfront cost)
        // State 3: bookingStructure === "ongoing" (Steps 3, 4, 5 visible for start date and recall terms)
        const hasStructureSelected = Boolean(bookingStructure);
        const hasDateSelected = selectedDates.length > 0;

        // Scope of Work validation: role, specialty, sector, and project type must all be selected
        const hasScopeOfWorkSelected = Boolean(
            selectedRoleType && selectedRoleType.trim() !== "" &&
            activeRole &&
            selectedSpecialty && selectedSpecialty.trim() !== "" && selectedSpecialty !== "all" &&
            selectedSector && selectedSector.trim() !== "" && selectedSector !== "all" &&
            selectedProjectType && selectedProjectType.trim() !== "" && selectedProjectType !== "all"
        );

        // Validation for Ongoing booking:
        // Must have start date and satisfy 7 green days out of next 10 business days
        const isOngoingValid = bookingStructure === "ongoing" ? (hasDateSelected && ongoingEligibility.isValid) : true;

        const isCheckoutDisabled =
            isAdding ||
            isInCart ||
            allRoles.length === 0 ||
            !selectedProjectId ||
            !hasStructureSelected ||
            !hasDateSelected ||
            !hasScopeOfWorkSelected ||
            shiftWindowViolation.isViolated ||
            (bookingStructure === "ongoing" && !isOngoingValid);

        // Format start and end times for summary display
        const getFormattedShiftTimes = () => {
            return `${startTime} – ${formattedEndTime}`;
        };

        const earliestDisplay = isWorker24h ? "12:00 AM" : (formatTime12h(worker.earliest_start_time) || "06:00 AM");
        const latestDisplay = isWorker24h ? "12:00 AM (24/7)" : (formatTime12h(worker.latest_end_time) || "05:00 PM");
        const minShiftDisplay = `${worker.minimum_shift_length_hours || 4} hrs`;
        const overtimeDisplay = worker.overtime_available ? "Yes" : "No";

        const workerFirstName = worker.display_name?.trim().split(" ")[0] || "Worker";

        return (
            <div className={`w-full ${isMobileTray ? "p-0" : "lg:w-[365px] bg-gray-50/70 border-t lg:border-t-0 lg:border-l border-gray-200 shrink-0"} flex flex-col h-full min-h-0`}>
                {/* Scrollable Form Content */}
                <div className="flex-1 overflow-y-auto p-5 lg:p-5.5 space-y-4">
                    {/* Mobile Drawer Top Navigation */}
                    {isMobileTray ? (
                        <div className="space-y-2 pb-3 border-b border-gray-100">
                            <div className="flex items-center justify-between">
                                <button
                                    type="button"
                                    onClick={() => setIsMobileTrayOpen(false)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
                                >
                                    <ChevronLeft size={16} />
                                    <span>Back to Profile</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsMobileTrayOpen(false);
                                        onClose();
                                    }}
                                    className="p-1 rounded-md text-gray-400 hover:text-gray-700 cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            <div className="flex items-baseline justify-between pt-1">
                                <h3 className="text-sm font-extrabold tracking-tight text-gray-900 uppercase">
                                    BOOK THIS WORKER
                                </h3>
                                <p className="text-base font-extrabold text-gray-900">
                                    ${allInclusiveRate.toFixed(2)} <span className="text-xs font-normal text-gray-500">/ hr</span>
                                </p>
                            </div>
                        </div>
                    ) : (
                        /* Desktop Header - Matches brief: "BOOK THIS WORKER", "$68.90 / hr" */
                        <div className="flex items-baseline justify-between border-b border-gray-200 pb-3.5">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-gray-900">
                                BOOK THIS WORKER
                            </span>
                            <div className="text-right">
                                <span className="text-xl font-black text-gray-900">
                                    ${allInclusiveRate.toFixed(2)}
                                </span>
                                <span className="text-xs font-normal text-gray-500 ml-1">/ hr</span>
                            </div>
                        </div>
                    )}

                    {/* Worker's Shift Requirements Card */}
                    <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-xs space-y-2">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-1.5">
                            <span className="text-[10px] font-extrabold tracking-wider text-gray-500">
                                {workerFirstName}&apos;s Shift Requirements
                            </span>
                            <span className="text-[10px] font-semibold text-gray-400">
                                Preference
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                <span className="text-[10px] text-gray-500 font-medium block">Earliest Start Time</span>
                                <span className="font-bold text-gray-900">{earliestDisplay}</span>
                            </div>
                            <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                <span className="text-[10px] text-gray-500 font-medium block">Latest End Time</span>
                                <span className="font-bold text-gray-900">{latestDisplay}</span>
                            </div>
                            <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                <span className="text-[10px] text-gray-500 font-medium block">Minimum Shift</span>
                                <span className="font-bold text-gray-900">{minShiftDisplay}</span>
                            </div>
                            <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                <span className="text-[10px] text-gray-500 font-medium block">Overtime Available</span>
                                <span className="font-bold text-gray-900">{overtimeDisplay}</span>
                            </div>
                        </div>
                    </div>

                    {/* 1. Select Project (Required) */}
                    <div className="space-y-1.5 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-gray-800">
                                1. Select Project
                            </label>
                            <CreateProjectDialog
                                onProjectCreated={(createdProj) => fetchProjects(createdProj || true)}
                                trigger={
                                    <button
                                        type="button"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                    >
                                        <Plus size={12} strokeWidth={2.5} />
                                        <span>Create New Project</span>
                                    </button>
                                }
                            />
                        </div>
                        <Select
                            value={selectedProjectId || ""}
                            onValueChange={setSelectedProjectId}
                        >
                            <SelectTrigger data-placeholder={!selectedProjectId ? "" : undefined} className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                <SelectValue placeholder="Select Project (Required)" />
                            </SelectTrigger>
                            <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                {eligibleProjects.length === 0 ? (
                                    <div className="p-2 text-xs text-gray-500 text-center">
                                        {companyProjects.length === 0
                                            ? "No projects found. Please create one."
                                            : "No projects within worker's travel radius."}
                                    </div>
                                ) : (
                                    eligibleProjects.map((p: any) => (
                                        <SelectItem key={p.id} value={p.id} className="text-xs font-medium cursor-pointer">
                                            {p.name} {p.address ? `(${p.address})` : ''}
                                        </SelectItem>
                                    ))
                                )}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* State 0: Prompt when Project is not yet selected */}
                    {!selectedProjectId && (
                        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-xs text-gray-500 space-y-1.5 animate-in fade-in duration-200">
                            <p className="font-semibold text-gray-700">
                                Select a project above
                            </p>
                            <p className="text-[11px] text-gray-500 leading-relaxed">
                                Choose or create a project to select a booking structure, configure shift times, and pick dates.
                            </p>
                        </div>
                    )}

                    {/* 2. Select Booking Structure */}
                    {Boolean(selectedProjectId) && (
                    <div className="space-y-1.5 animate-in fade-in duration-200">
                        <label className="text-xs font-bold text-gray-800 block">
                            2. Select Booking Structure
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setBookingStructure("fixed");
                                    setSelectedDates([]);
                                }}
                                className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[58px] ${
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
                                    setSelectedDates([]);
                                }}
                                disabled={!worker.long_term_eligible}
                                className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[58px] ${
                                    bookingStructure === "ongoing"
                                        ? "bg-primary/10 border-primary text-primary font-bold shadow-xs ring-1 ring-primary/30"
                                        : worker.long_term_eligible
                                        ? "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                                        : "bg-gray-50 text-gray-400 border-gray-100 cursor-not-allowed opacity-60"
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
                    )}

                    {/* State 1: Prompt when Booking Structure is not yet selected */}
                    {Boolean(selectedProjectId) && !hasStructureSelected && (
                        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-xs text-gray-500 space-y-1.5 animate-in fade-in duration-200">
                            <p className="font-semibold text-gray-700">
                                Select a booking structure above
                            </p>
                            <p className="text-[11px] text-gray-500 leading-relaxed">
                                Choose Fixed Dates or Ongoing to configure shift times, select dates, and view estimated costs.
                            </p>
                        </div>
                    )}

                    {/* 3. Shift Details (Visible when Project and Booking Structure are chosen) */}
                    {Boolean(selectedProjectId) && hasStructureSelected && (
                        <div className="space-y-1.5 animate-in fade-in duration-200">
                            <label className="text-xs font-bold text-gray-800 block">
                                3. Shift Details
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <span className="text-[10px] text-gray-500 font-medium block mb-1">Start Time</span>
                                    <Select
                                        value={startTime}
                                        onValueChange={(val) => {
                                            setStartTime(val);
                                            setHasUserSelectedStartTime(true);
                                        }}
                                    >
                                        <SelectTrigger className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                            <SelectValue placeholder="Start Time" />
                                        </SelectTrigger>
                                        <SelectContent className="z-[1000] max-h-60 overflow-y-auto bg-white border border-gray-200 shadow-lg rounded-lg">
                                            {(() => {
                                                const rawOpts = Array.from({ length: 48 }, (_, i) => {
                                                    const totalMinutes = i * 30;
                                                    const h24 = Math.floor(totalMinutes / 60);
                                                    const m = totalMinutes % 60;
                                                    const ampm = h24 >= 12 ? "PM" : "AM";
                                                    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                                                    return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
                                                });
                                                if (earliestSameDayArrival && hasTodaySelected) {
                                                    if (earliestSameDayArrival.arrivalDateStr === earliestSameDayArrival.todayStr) {
                                                        const exactTime = earliestSameDayArrival.formattedRawArrival;
                                                        if (!rawOpts.includes(exactTime)) {
                                                            rawOpts.push(exactTime);
                                                        }
                                                    }
                                                }
                                                rawOpts.sort((a, b) => (parseTimeToMinutes(a) ?? 0) - (parseTimeToMinutes(b) ?? 0));
                                                return rawOpts;
                                            })().filter((t) => {
                                                // Constrain options within worker window and project operating window
                                                const matchT = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
                                                if (!matchT) return true;
                                                let h = parseInt(matchT[1], 10);
                                                const mins = parseInt(matchT[2], 10);
                                                const p = matchT[3].toUpperCase();
                                                if (p === "PM" && h < 12) h += 12;
                                                if (p === "AM" && h === 12) h = 0;
                                                const totalM = h * 60 + mins;

                                                // If worker has availability window and not 24h
                                                if (!isWorker24h) {
                                                    if (isWorkerOvernight) {
                                                        // Overnight window: check if totalM falls into worker's overnight window
                                                        if (!isMinuteInWorkerWindow(totalM)) return false;
                                                        // End time check: totalM + shiftDurationMinutes cannot exceed wLatest + 24*60
                                                        const wLatest = parseTimeToMinutes(worker.latest_end_time);
                                                        if (wLatest !== null) {
                                                            const shiftDurationMinutes = shiftLengthHours * 60 + unpaidBreakMinutes;
                                                            if (totalM + shiftDurationMinutes > wLatest + 24 * 60) return false;
                                                        }
                                                    } else {
                                                        if (worker.earliest_start_time) {
                                                            const wEarliest = parseTimeToMinutes(worker.earliest_start_time);
                                                            if (wEarliest !== null && totalM < wEarliest) return false;
                                                        }
                                                        if (worker.latest_end_time) {
                                                            const wLatest = parseTimeToMinutes(worker.latest_end_time);
                                                            if (wLatest !== null) {
                                                                const shiftDurationMinutes = shiftLengthHours * 60 + unpaidBreakMinutes;
                                                                if (totalM + shiftDurationMinutes > wLatest) return false;
                                                            }
                                                        }
                                                    }
                                                }
                                                // If project has operating start time (and not 24h site access)
                                                if (selectedProjectObj?.daily_start_time && !shiftWindowBounds.isProject24h) {
                                                    const pStart = parseTimeToMinutes(selectedProjectObj.daily_start_time);
                                                    if (pStart !== null && totalM < pStart) return false;
                                                }
                                                // Spec: Booking & SLA Timers.md — Same-Day SLA (30m) & Notice buffer
                                                if (earliestSameDayArrival && hasTodaySelected) {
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
                                        <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                            {(availableShiftLengthOptions.length > 0 ? availableShiftLengthOptions : [minHours]).map((h) => (
                                                <SelectItem key={h} value={String(h)} className="text-xs font-medium cursor-pointer">
                                                    {h} Hours
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Shift Window Violation Warning Banner */}
                            {shiftWindowViolation.isViolated && (
                                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1 animate-in fade-in duration-200">
                                    <div className="flex items-start gap-1.5">
                                        <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-[11px] text-amber-950">Shift Window Mismatch</p>
                                            <p className="text-[10.5px] text-amber-800 leading-normal">
                                                {shiftWindowViolation.reason} Please adjust the start time or shift length.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Proposed Shift Details (Non-editable text) */}
                            <div className="mt-2.5 p-3 bg-white border border-gray-200 rounded-xl shadow-xs space-y-2">
                                <div className="flex items-center justify-between border-b border-gray-100 pb-1.5">
                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">
                                        Proposed Shift Details
                                    </span>
                                    <span className="text-[10px] font-semibold text-gray-400">
                                        Company Policy
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                        <span className="text-[10px] text-gray-500 font-medium block">Start Time</span>
                                        <span className="font-bold text-gray-900">{startTime}</span>
                                    </div>
                                    <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                        <span className="text-[10px] text-gray-500 font-medium block">End Time</span>
                                        <span className="font-bold text-gray-900">{formattedEndTime}</span>
                                    </div>
                                    <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                        <span className="text-[10px] text-gray-500 font-medium block">Paid Break Time</span>
                                        <span className="font-bold text-emerald-700">{paidBreakMinutes} Minutes</span>
                                    </div>
                                    <div className="bg-gray-50/80 p-2 rounded-lg border border-gray-100">
                                        <span className="text-[10px] text-gray-500 font-medium block">Unpaid Break Time</span>
                                        <span className="font-bold text-gray-800">{unpaidBreakMinutes} Minutes</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 4. Date Selection (State 2: Multi-date vs State 3: Single Start Date) */}
                    {Boolean(selectedProjectId) && hasStructureSelected && (
                        <div className="space-y-1.5 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-bold text-gray-800">
                                    {bookingStructure === "fixed" ? "4. Select Dates (Click to add/remove)" : "4. Select Start Date"}
                                    {bookingStructure === "fixed" && selectedDates.length > 0 && (
                                        <span className="ml-1.5 text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                            {selectedDates.length} {selectedDates.length === 1 ? "shift" : "shifts"}
                                        </span>
                                    )}
                                </label>
                                {selectedDates.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedDates([])}
                                        className="text-[10.5px] font-semibold text-primary hover:underline cursor-pointer"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>

                            {bookingStructure === "ongoing" && (
                                <p className="text-[10px] text-gray-500">First Day on Site (Requires at least 7 available days in the next 10 business days)</p>
                            )}

                            {/* 3-Week Calendar Grid */}
                            {renderThreeWeekCalendar()}

                            {/* Automated Short-Notice Indicator */}
                            {isShortNoticeApplied && (
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5 animate-in fade-in duration-150">
                                    <Zap size={14} className="text-amber-600 shrink-0 fill-amber-500" />
                                    <span>⚡ Short-Notice Dispatch applied</span>
                                </div>
                            )}

                            {/* State 3 Ongoing Guardrail Warning: If < 7 available days in next 10 business days */}
                            {bookingStructure === "ongoing" && hasDateSelected && !ongoingEligibility.isValid && (
                                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1.5 animate-in fade-in duration-200">
                                    <div className="flex items-start gap-2">
                                        <AlertTriangle size={15} className="text-red-600 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-[11.5px] text-red-950">
                                                Schedule Threshold Not Met
                                            </p>
                                            <p className="text-[11px] text-red-800 leading-normal mt-0.5">
                                                This worker only has {ongoingEligibility.availableCount} available days out of the 10 business days following {selectedDates[0]} (minimum 7 required for Ongoing). Please choose a different start date or switch to <strong>Fixed Dates</strong>.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* State 3 Ongoing Notice when valid but has some conflict days */}
                            {bookingStructure === "ongoing" && hasDateSelected && ongoingEligibility.isValid && ongoingEligibility.conflictDates.length > 0 && (
                                <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-[11px] text-blue-900 space-y-1 animate-in fade-in duration-200">
                                    <p className="font-semibold text-blue-950">
                                        Notice: {ongoingEligibility.conflictDates.length} scheduled off-day(s) in the first 10 business days
                                    </p>
                                    <p className="text-[10.5px] text-blue-800 leading-relaxed">
                                        Worker is marked off on {ongoingEligibility.conflictDates.slice(0, 3).join(", ")}{ongoingEligibility.conflictDates.length > 3 ? `, +${ongoingEligibility.conflictDates.length - 3} more` : ""}. You will only be billed for shifts worked.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 5. Select Scope of Work (Visible once dates are selected, right before Section 6 Summary) */}
                    {Boolean(selectedProjectId) && hasStructureSelected && hasDateSelected && (
                    <>
                    <div className="space-y-1.5 animate-in fade-in duration-200">
                        <div className="flex items-center gap-1.5">
                            <label className="text-xs font-bold text-gray-800">
                                5. Select Scope of Work
                            </label>
                                    <InfoTooltip text="These four fields are used to define the scope of work for this booking." />
                                </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <span className="text-[10px] text-gray-500 font-medium block mb-1">Role</span>
                                <Select
                                    value={selectedRoleType || ""}
                                    onValueChange={(val) => setSelectedRoleType(val)}
                                    disabled={allRoles.length === 0}
                                >
                                    <SelectTrigger data-placeholder={!selectedRoleType ? "" : undefined} className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select One" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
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
                                    <SelectTrigger data-placeholder={!selectedSpecialty ? "" : undefined} className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select One" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {(activeRole?.specialties && activeRole.specialties.length > 0 ? activeRole.specialties : [{ id: "General", name: "General" }]).map((s, idx) => (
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
                                    <SelectTrigger data-placeholder={!selectedSector ? "" : undefined} className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select One" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {Array.from(new Set((activeRole?.sectors && activeRole.sectors.length > 0 ? activeRole.sectors : ["Commercial", "Residential", "Industrial"]).map(sec => formatSectorName(sec)))).map((sec, idx) => (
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
                                    <SelectTrigger data-placeholder={!selectedProjectType ? "" : undefined} className="w-full text-xs font-semibold h-9 border-gray-300 rounded-lg px-2.5 bg-white text-gray-900">
                                        <SelectValue placeholder="Select One" />
                                    </SelectTrigger>
                                    <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
                                        {Array.from(new Set((activeRole?.project_types && activeRole.project_types.length > 0 ? activeRole.project_types : ["New Construction", "Renovation", "Service & Repair"]).map(pt => formatProjectTypeName(pt)))).map((pt, idx) => (
                                            <SelectItem key={idx} value={pt} className="text-xs font-medium cursor-pointer">
                                                {pt}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>

                    {/* Weather Dependency Configuration */}
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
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
                                                    <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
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
                                                    <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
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
                                                <SelectContent className="z-[1000] bg-white border border-gray-200 shadow-lg rounded-lg">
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
                    </>
                    )}

                    {/* 6. Summary (State 2: Upfront Fixed Dates vs State 3: Ongoing Weekly & Recall Terms) */}
                    {Boolean(selectedProjectId) && hasStructureSelected && hasDateSelected && (
                        <div className="space-y-2 animate-in fade-in duration-200">
                            <label className="text-xs font-bold text-gray-800 block">
                                {bookingStructure === "fixed" ? "6. Summary" : "6. Summary & Terms"}
                            </label>

                            {bookingStructure === "fixed" ? (
                                <div className="bg-white rounded-xl p-3.5 border border-gray-200 space-y-2.5 text-xs">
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
                                                                        {(() => {
                                                                            const rawOpts = Array.from({ length: 48 }, (_, i) => {
                                                                                const totalMinutes = i * 30;
                                                                                const h24 = Math.floor(totalMinutes / 60);
                                                                                const m = totalMinutes % 60;
                                                                                const ampm = h24 >= 12 ? "PM" : "AM";
                                                                                const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                                                                                return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
                                                                            });
                                                                            if (earliestSameDayArrival && isDateToday(dateStr)) {
                                                                                if (earliestSameDayArrival.arrivalDateStr === earliestSameDayArrival.todayStr) {
                                                                                    const exactTime = earliestSameDayArrival.formattedRawArrival;
                                                                                    if (!rawOpts.includes(exactTime)) {
                                                                                        rawOpts.push(exactTime);
                                                                                    }
                                                                                }
                                                                            }
                                                                            rawOpts.sort((a, b) => (parseTimeToMinutes(a) ?? 0) - (parseTimeToMinutes(b) ?? 0));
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

                                                                            if (!isWorker24h) {
                                                                                if (isWorkerOvernight) {
                                                                                    if (!isMinuteInWorkerWindow(totalM)) return false;
                                                                                    const wLatest = parseTimeToMinutes(worker.latest_end_time);
                                                                                    if (wLatest !== null) {
                                                                                        const shiftDurationMinutes = shiftInfo.shiftHours * 60 + shiftInfo.unpaidBreakMinutes;
                                                                                        if (totalM + shiftDurationMinutes > wLatest + 24 * 60) return false;
                                                                                    }
                                                                                } else {
                                                                                    if (worker.earliest_start_time) {
                                                                                        const wEarliest = parseTimeToMinutes(worker.earliest_start_time);
                                                                                        if (wEarliest !== null && totalM < wEarliest) return false;
                                                                                    }
                                                                                    if (worker.latest_end_time) {
                                                                                        const wLatest = parseTimeToMinutes(worker.latest_end_time);
                                                                                        if (wLatest !== null) {
                                                                                            const shiftDurationMinutes = shiftInfo.shiftHours * 60 + shiftInfo.unpaidBreakMinutes;
                                                                                            if (totalM + shiftDurationMinutes > wLatest) return false;
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                            if (selectedProjectObj?.daily_start_time && !shiftWindowBounds.isProject24h) {
                                                                                const pStart = parseTimeToMinutes(selectedProjectObj.daily_start_time);
                                                                                if (pStart !== null && totalM < pStart) return false;
                                                                            }
                                                                            // Spec: Booking & SLA Timers.md — Same-Day SLA (30m) & Notice buffer
                                                                            if (earliestSameDayArrival && isDateToday(dateStr)) {
                                                                                if (earliestSameDayArrival.arrivalDateStr > earliestSameDayArrival.todayStr) {
                                                                                    return false;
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
                                                                        {(availableShiftLengthOptions.length > 0 ? availableShiftLengthOptions : [minHours]).map((h) => (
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
                                    <div className="pt-2.5 border-t border-gray-100 flex items-baseline justify-between font-black text-gray-900 text-sm">
                                        <span className="text-xs font-bold text-gray-700">Estimated Total:</span>
                                        <span className="text-xl font-black text-gray-900">${estimatedTotalFixed.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-white rounded-xl p-3.5 border border-gray-200 space-y-2 text-xs">
                                    <div className="flex items-center gap-2 text-gray-700">
                                        <CalendarIcon size={14} className="text-gray-400 shrink-0" />
                                        <span>• Schedule: <strong className="text-gray-900">Monday – Friday, {shiftLengthHours} hrs/day</strong></span>
                                    </div>
                                    <div className="flex items-center gap-2 text-gray-700">
                                        <Briefcase size={14} className="text-gray-400 shrink-0" />
                                        <span>• Policy: <strong className="text-gray-900">3-day recall notice to release</strong></span>
                                    </div>
                                    <div className="pt-2 border-t border-gray-100 flex items-baseline justify-between font-black text-gray-900 text-sm">
                                        <span className="text-xs font-bold text-gray-700">• First Week Est:</span>
                                        <div className="text-right">
                                            <span className="text-lg font-black text-gray-900">${ongoingFirstWeekEst.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                            <p className="text-[10px] text-gray-500 font-normal">({ongoingFirstWeekShifts} shifts, billed weekly)</p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Sticky Pinned CTA at the bottom */}
                <div className="p-4 lg:p-5 border-t border-gray-200 bg-white/95 backdrop-blur-xs shrink-0">
                    <Button
                        onClick={handleAddToCart}
                        disabled={isCheckoutDisabled}
                        className="w-full h-12 text-sm font-bold tracking-wide uppercase rounded-xl shadow-md cursor-pointer flex items-center justify-center gap-2 disabled:cursor-not-allowed bg-primary hover:bg-primary/90 text-white"
                    >
                        {isAdding ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                <span>Adding to Cart...</span>
                            </>
                        ) : isInCart ? (
                            <>
                                <CheckCircle2 size={16} />
                                <span>Already in Cart</span>
                            </>
                        ) : !selectedProjectId ? (
                            <>
                                <ShoppingCart size={16} />
                                <span>Select Project to Proceed</span>
                            </>
                        ) : !hasStructureSelected ? (
                            <>
                                <ShoppingCart size={16} />
                                <span>Select Booking Structure</span>
                            </>
                        ) : shiftWindowViolation.isViolated ? (
                            <>
                                <AlertTriangle size={16} className="text-amber-300" />
                                <span>Shift Window Mismatch</span>
                            </>
                        ) : !hasDateSelected ? (
                            <>
                                <ShoppingCart size={16} />
                                <span>Select Dates to Proceed</span>
                            </>
                        ) : !hasScopeOfWorkSelected ? (
                            <>
                                <ShoppingCart size={16} />
                                <span>Complete Scope of Work</span>
                            </>
                        ) : bookingStructure === "fixed" ? (
                            <>
                                <ShoppingCart size={16} />
                                <span>
                                    Proceed to Checkout {hasDateSelected ? `($${estimatedTotalFixed.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : ""}
                                </span>
                            </>
                        ) : bookingStructure === "ongoing" ? (
                            <>
                                <ShoppingCart size={16} />
                                <span>Proceed to Checkout (Ongoing)</span>
                            </>
                        ) : (
                            <>
                                <ShoppingCart size={16} />
                                <span>Proceed to Checkout</span>
                            </>
                        )}
                    </Button>
                </div>
            </div>
        );
    };

    return (
        <>
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={`w-[calc(100%-2rem)] sm:w-full ${hideBookingRail ? "max-w-2xl" : "sm:max-w-2xl lg:max-w-[850px]"} !p-0 overflow-hidden rounded-2xl sm:rounded-3xl border border-gray-200 bg-white shadow-2xl flex flex-col ${hideBookingRail ? "" : "lg:flex-row"} h-[88vh] sm:h-[85vh] max-h-[760px]`}>
                <DialogTitle className="sr-only">Worker Profile — {worker.display_name}</DialogTitle>
                <DialogDescription className="sr-only">Detailed profile and booking rail for {worker.display_name}</DialogDescription>

                {/* Desktop Left Pane / Mobile Vetting */}
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    {renderVettingPane()}

                    {/* Mobile Bottom Booking Bar - Full bleed footer (only when booking rail is enabled) */}
                    {!hideBookingRail && (
                        <div className="lg:hidden border-t border-gray-200 bg-white px-5 py-3 flex items-center justify-between shrink-0 shadow-lg">
                            <div>
                                <p className="text-base font-extrabold text-gray-900 leading-none">${allInclusiveRate.toFixed(2)} / hr</p>
                                <p className="text-[10px] text-gray-500 font-medium mt-0.5">All-Inclusive Rate</p>
                            </div>
                            <Button
                                onClick={() => setIsMobileTrayOpen(true)}
                                className="font-bold text-xs h-10 px-6 rounded-xl cursor-pointer shadow-sm bg-primary hover:bg-primary/90 text-white"
                            >
                                Book Worker
                            </Button>
                        </div>
                    )}
                </div>

                {/* Desktop Right Sticky Rail */}
                {!hideBookingRail && (
                    <div className="hidden lg:flex flex-col h-full min-h-0 overflow-hidden shrink-0">
                        {renderBookingRail(false)}
                    </div>
                )}

                {/* Mobile Slide-Up Tray Modal */}
                {!hideBookingRail && isMobileTrayOpen && (
                    <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end">
                        <div className="w-full bg-white rounded-t-[28px] p-5 max-h-[92vh] overflow-y-auto space-y-4 relative shadow-2xl animate-in slide-in-from-bottom duration-200">
                            <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto -mt-1 mb-2 shrink-0" />
                            {renderBookingRail(true)}
                        </div>
                    </div>
                )}

                {/* Dedicated Credential Document / Certificate Viewer Dialog */}
                {previewingCred && (
                        <div
                            className="absolute inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 pointer-events-auto"
                            onClick={(e) => {
                                if (e.target === e.currentTarget) setPreviewingCred(null);
                            }}
                        >
                            <div
                                className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[92%] border border-gray-200 animate-in fade-in zoom-in-95 duration-150 relative z-50 pointer-events-auto"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-slate-50/90 shrink-0">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                            <Shield size={16} />
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="text-sm font-bold text-gray-900 truncate">
                                                {previewingCred.name}
                                            </h4>
                                            <p className="text-[11px] text-gray-500 capitalize">
                                                {previewingCred.credential_type ? previewingCred.credential_type.replace(/_/g, " ") : "Certification"}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewingCred(null)}
                                        className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition-colors cursor-pointer"
                                        aria-label="Close Preview"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>

                                <div className="p-4 overflow-y-auto space-y-3.5 flex-1 text-xs">
                                    {/* Certificate Details Card */}
                                    <div className="grid grid-cols-2 gap-2.5 p-3 bg-gray-50 border border-gray-100 rounded-xl">
                                        <div>
                                            <span className="font-semibold text-gray-500 block text-[10px]">Worker</span>
                                            <strong className="text-gray-900 font-bold text-xs truncate block">
                                                {booking?.worker?.full_name || worker.full_name || worker.display_name}
                                            </strong>
                                        </div>
                                        <div>
                                            <span className="font-semibold text-gray-500 block text-[10px]">Status</span>
                                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 text-xs">
                                                <Check size={11} /> Verified &amp; Active
                                            </span>
                                        </div>
                                        {previewingCred.issuing_org && (
                                            <div>
                                                <span className="font-semibold text-gray-500 block text-[10px]">Issuing Authority</span>
                                                <span className="text-gray-900 font-medium text-xs">{previewingCred.issuing_org}</span>
                                            </div>
                                        )}
                                        {previewingCred.cert_number && (
                                            <div>
                                                <span className="font-semibold text-gray-500 block text-[10px]">Certificate / License #</span>
                                                <span className="font-mono text-gray-900 font-semibold text-xs">{previewingCred.cert_number}</span>
                                            </div>
                                        )}
                                        {previewingCred.expiration_date && (
                                            <div>
                                                <span className="font-semibold text-gray-500 block text-[10px]">Valid Through</span>
                                                <span className="text-gray-900 font-medium text-xs">
                                                    {new Date(previewingCred.expiration_date).toLocaleDateString()}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Document Preview / Embed */}
                                    {previewingCred.document_url ? (
                                        <div className="border border-gray-200 rounded-xl overflow-hidden bg-slate-900/5">
                                            {previewingCred.document_url.toLowerCase().includes(".pdf") ? (
                                                <iframe
                                                    src={previewingCred.document_url}
                                                    title={previewingCred.name}
                                                    className="w-full h-64 rounded-xl border-0"
                                                />
                                            ) : (
                                                <div className="p-3 flex items-center justify-center">
                                                    <img
                                                        src={previewingCred.document_url}
                                                        alt={previewingCred.name}
                                                        className="max-h-64 max-w-full rounded-lg object-contain shadow-xs"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="p-6 border-2 border-dashed border-gray-200 rounded-xl text-center space-y-1.5 bg-gray-50/60">
                                            <FileText className="mx-auto h-8 w-8 text-gray-300" />
                                            <p className="text-xs font-semibold text-gray-700">Digital Certificate on File</p>
                                            <p className="text-[11px] text-gray-500 max-w-xs mx-auto">
                                                Systematically verified and registered under credential ID <span className="font-mono text-gray-700">{previewingCred.id?.slice(0, 8)}</span>.
                                            </p>
                                        </div>
                                    )}
                                </div>

                                <div className="p-3.5 border-t border-gray-100 flex items-center justify-between bg-slate-50/90 shrink-0">
                                    {previewingCred.document_url ? (
                                        <a
                                            href={previewingCred.document_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
                                        >
                                            <ExternalLink size={12} />
                                            <span>Open Full Document</span>
                                        </a>
                                    ) : (
                                        <span className="text-[11px] text-gray-400">System Verified Record</span>
                                    )}
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setPreviewingCred(null)}
                                        className="text-xs font-semibold h-8 px-3 cursor-pointer"
                                    >
                                        Close
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* In-Modal Direct Message to Lending Company Admin Dialog */}
                    {isDmOpen && (
                        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150 pointer-events-auto">
                            <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col">
                                <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-slate-50/80">
                                    <div className="flex items-center gap-2">
                                        <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center font-bold">
                                            <MessageSquare size={16} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-bold text-gray-900">Message Lending Company Admin</h3>
                                            <p className="text-[11px] text-gray-500">
                                                Regarding {worker.full_name || worker.display_name} ({worker.primary_role?.role_name || worker.trade || "Worker"})
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => { setIsDmOpen(false); setDmError(""); }}
                                        className="h-7 w-7 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>

                                <div className="p-4 space-y-3 bg-white">
                                    <div className="rounded-lg bg-blue-50/70 border border-blue-100 p-2.5 text-[11px] text-blue-900 leading-relaxed">
                                        Before booking, inquiries are sent directly to the <strong>Lending Company Admin</strong> (or assigned representative). Communications with the seconded employee are unlocked once a booking is confirmed.
                                    </div>

                                    {dmError && (
                                        <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700 flex items-center gap-2">
                                            <AlertTriangle size={14} className="shrink-0 text-red-600" />
                                            <span>{dmError}</span>
                                        </div>
                                    )}

                                    <textarea
                                        value={dmMessage}
                                        onChange={(e) => {
                                            setDmMessage(e.target.value);
                                            if (dmError) setDmError("");
                                        }}
                                        placeholder={`Hi, I have a question regarding ${worker.display_name}'s availability for an upcoming project...`}
                                        rows={4}
                                        className="w-full text-xs p-3 rounded-xl border border-gray-200 focus:border-blue-900 focus:ring-1 focus:ring-blue-900 outline-none resize-none placeholder:text-gray-400"
                                    />
                                </div>

                                <div className="p-3.5 border-t border-gray-100 flex items-center justify-end gap-2 bg-slate-50/90 shrink-0">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => { setIsDmOpen(false); setDmError(""); }}
                                        className="text-xs font-semibold h-8 px-3 cursor-pointer"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={sendingDm}
                                        onClick={async () => {
                                            if (!dmMessage.trim()) {
                                                setDmError("Please enter a message.");
                                                return;
                                            }
                                            setSendingDm(true);
                                            setDmError("");
                                            try {
                                                const res = await fetch("/api/marketplace/dm", {
                                                    method: "POST",
                                                    headers: { "Content-Type": "application/json" },
                                                    body: JSON.stringify({
                                                        worker_id: worker.user_id,
                                                        recipient_company_id: worker.lender_company_id || undefined,
                                                        message: dmMessage.trim(),
                                                    }),
                                                });
                                                if (!res.ok) {
                                                    const errData = await res.json().catch(() => ({}));
                                                    throw new Error(errData.error || "Failed to send message.");
                                                }
                                                toast({
                                                    title: "Message Sent",
                                                    description: "Your inquiry has been sent to the Lending Company Admin.",
                                                });
                                                setIsDmOpen(false);
                                                setDmMessage("");
                                            } catch (err: any) {
                                                setDmError(err.message || "Failed to send message. Please try again.");
                                            } finally {
                                                setSendingDm(false);
                                            }
                                        }}
                                        className="text-xs font-bold h-8 px-4 bg-blue-900 hover:bg-blue-800 text-white cursor-pointer"
                                    >
                                        {sendingDm ? (
                                            <>
                                                <Loader2 size={13} className="animate-spin mr-1.5" />
                                                <span>Sending...</span>
                                            </>
                                        ) : (
                                            <span>Send Message</span>
                                        )}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
