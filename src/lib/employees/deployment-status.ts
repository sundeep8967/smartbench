const DEFAULT_COMPANY_TIMEZONE = "America/Chicago";
const ACTIVE_BOOKING_STATUSES = new Set(["active", "confirmed"]);
const NON_DEPLOYED_DISRUPTION_STATUSES = new Set([
    "cancelled",
    "no_show",
    "reported_sick",
    "resolved_worker_no_show",
    "resolved_supervisor_no_show",
    "resolved_early_end",
]);
const NON_WORKED_TIME_ENTRY_STATUSES = new Set(["reported_sick", "cancelled", "no_show"]);

export interface BookingDeploymentCandidate {
    id?: string | null;
    worker_id?: string | null;
    status?: string | null;
    disruption_status?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    shift_start_time?: string | null;
    shift_end_time?: string | null;
    project?: { timezone?: string | null } | Array<{ timezone?: string | null }> | null;
}

export interface TimeEntryDeploymentInfo {
    booking_id?: string | null;
    status?: string | null;
    clock_out?: string | null;
}

function parseMinutesFromTimeStr(t?: string | null): number | null {
    if (!t) return null;
    const match = String(t).trim().match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!match) return null;
    let hour = parseInt(match[1], 10);
    const minute = parseInt(match[2], 10);
    const mer = match[3]?.toUpperCase();
    if (mer === "PM" && hour < 12) hour += 12;
    if (mer === "AM" && hour === 12) hour = 0;
    return hour * 60 + minute;
}

export function getCompanyLocalNowParts(
    timezone?: string | null,
    now: Date = new Date()
): { todayStr: string; nowMins: number } {
    const tz = timezone?.trim() || DEFAULT_COMPANY_TIMEZONE;
    try {
        const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).formatToParts(now);
        const h = parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10) % 24;
        const m = parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
        return { todayStr, nowMins: h * 60 + m };
    } catch {
        return {
            todayStr: now.toISOString().slice(0, 10),
            nowMins: now.getUTCHours() * 60 + now.getUTCMinutes(),
        };
    }
}

/**
 * Determines whether a booking currently makes a worker "Hired" on the Employees screen.
 * Excludes bookings whose dates/shift end times have passed, as well as single-day or
 * final-day shifts that were reported sick, cancelled, marked no-show, or already clocked out.
 */
export function isBookingActivelyDeployed(
    booking: BookingDeploymentCandidate,
    timeEntriesForBooking: TimeEntryDeploymentInfo[] = [],
    timezone?: string | null,
    now: Date = new Date()
): boolean {
    const bookingStatus = String(booking.status || "").trim().toLowerCase();
    if (!ACTIVE_BOOKING_STATUSES.has(bookingStatus)) {
        return false;
    }

    const disruption = String(booking.disruption_status || "").trim().toLowerCase();
    if (disruption && disruption !== "none" && NON_DEPLOYED_DISRUPTION_STATUSES.has(disruption)) {
        return false;
    }

    // An open Active shift always counts as deployed so the worker stays marked Hired until clock-out
    const hasOpenActiveEntry = timeEntriesForBooking.some(
        (e) => String(e.status || "").trim().toLowerCase() === "active" && !e.clock_out
    );
    if (hasOpenActiveEntry) {
        return true;
    }

    const { todayStr, nowMins } = getCompanyLocalNowParts(timezone, now);
    const startStr = booking.start_date ? String(booking.start_date).slice(0, 10) : null;
    const endStr = booking.end_date ? String(booking.end_date).slice(0, 10) : startStr;

    const isSingleOrFinalDay = !endStr || endStr <= todayStr || startStr === endStr;

    if (isSingleOrFinalDay) {
        const hasNonWorkedEntry = timeEntriesForBooking.some((e) =>
            NON_WORKED_TIME_ENTRY_STATUSES.has(String(e.status || "").trim().toLowerCase())
        );
        if (hasNonWorkedEntry) {
            return false;
        }
    }

    // Completed shift on the last/only day of the booking
    if (!endStr || endStr <= todayStr) {
        const hasCompletedEntry = timeEntriesForBooking.some((e) => Boolean(e.clock_out));
        if (hasCompletedEntry) {
            return false;
        }
    }

    if (endStr && endStr < todayStr) {
        return false;
    }

    // Same-day end date: check scheduled shift_end_time in company timezone
    if (endStr && endStr === todayStr && booking.shift_end_time) {
        const endMins = parseMinutesFromTimeStr(booking.shift_end_time);
        const startMins = parseMinutesFromTimeStr(booking.shift_start_time);
        if (endMins !== null) {
            const isOvernightWithSingleDate =
                startStr === endStr && startMins !== null && endMins <= startMins;
            if (!isOvernightWithSingleDate && nowMins >= endMins) {
                return false;
            }
        }
    }

    return true;
}

export async function getActivelyDeployedWorkerIds(params: {
    adminSupabase: any;
    companyId: string;
    workerId?: string;
    timezone?: string | null;
    now?: Date;
}): Promise<Set<string>> {
    const { adminSupabase, companyId, workerId, timezone, now = new Date() } = params;

    let query = adminSupabase
        .from("bookings")
        .select("id, worker_id, status, disruption_status, start_date, end_date, shift_start_time, shift_end_time, project:projects(timezone)")
        .or(`borrower_company_id.eq.${companyId},lender_company_id.eq.${companyId}`);

    if (workerId) {
        query = query.eq("worker_id", workerId);
    }

    const { data: bookings } = await query.in("status", ["Active", "Confirmed", "active", "confirmed"]);
    const bookingRows = (bookings || []) as BookingDeploymentCandidate[];
    if (bookingRows.length === 0) {
        return new Set<string>();
    }

    const bookingIds = bookingRows.map((b) => b.id).filter(Boolean) as string[];
    const entriesByBooking = new Map<string, TimeEntryDeploymentInfo[]>();

    if (bookingIds.length > 0) {
        const { data: timeEntries } = await adminSupabase
            .from("time_entries")
            .select("booking_id, status, clock_out")
            .in("booking_id", bookingIds);

        for (const te of (timeEntries || []) as TimeEntryDeploymentInfo[]) {
            if (!te.booking_id) continue;
            const list = entriesByBooking.get(te.booking_id) || [];
            list.push(te);
            entriesByBooking.set(te.booking_id, list);
        }
    }

    const deployed = new Set<string>();
    for (const b of bookingRows) {
        if (!b.worker_id) continue;
        const entries = b.id ? entriesByBooking.get(b.id) || [] : [];
        const proj = Array.isArray(b.project) ? b.project[0] : b.project;
        const effectiveTz = proj?.timezone || timezone;
        if (isBookingActivelyDeployed(b, entries, effectiveTz, now)) {
            deployed.add(b.worker_id);
        }
    }

    return deployed;
}
