/**
 * sla.ts — SLA classification and deadline computation for SmartBench v3.0
 *
 * STANDARD_PLANNED  → booked DURING lender's business hours for a future date
 *   SLA = 60 min: notify T+0, T+30, T+50; timeout at T+60
 *
 * SAME_DAY_EMERGENCY → booked AFTER business_hours_end OR for today's date
 *   SLA = 30 min: notify T+0, T+10, T+20; timeout at T+30
 *
 * Quiet Hours: SLA clock pauses during lender's quiet hours window.
 * If a booking lands in quiet hours, the clock doesn't start until business_hours_start.
 */

export type SlaType = 'STANDARD_PLANNED' | 'SAME_DAY_EMERGENCY';

export interface SlaConfig {
    businessHoursStart: string; // "HH:MM" in lender's timezone
    businessHoursEnd:   string; // "HH:MM" in lender's timezone
    quietHoursStart:    string; // "HH:MM"
    quietHoursEnd:      string; // "HH:MM"
    timezone:           string; // e.g. "America/Chicago"
}

/**
 * Parse "HH:MM" time string into fractional hours (e.g. "16:00" → 16.0)
 */
function parseHHMM(t: string): number {
    const [h, m] = t.split(':').map(Number);
    return h + (m || 0) / 60;
}

/**
 * Get the current fractional hour in the lender's timezone.
 */
function localHour(tz: string, now: Date): number {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find(p => p.type === 'hour')?.value ?? 0);
    const m = Number(parts.find(p => p.type === 'minute')?.value ?? 0);
    return h + m / 60;
}

/**
 * Get the local date string "YYYY-MM-DD" in the lender's timezone.
 */
function localDateStr(tz: string, now: Date): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now); // en-CA gives YYYY-MM-DD
}

/**
 * Checks whether an hour is within a start-end window, supporting overnight wrap-arounds (e.g. 21:00 to 09:00).
 */
export function isHourInWindow(hour: number, startH: number, endH: number): boolean {
    if (startH === endH) return true; // 24-hour window
    if (startH > endH) {
        // Overnight window: e.g. 21:00 to 09:00 -> hour >= 21 or hour < 9
        return hour >= startH || hour < endH;
    }
    // Normal single-day window: e.g. 08:00 to 17:00 -> hour >= 8 and hour < 17
    return hour >= startH && hour < endH;
}

/**
 * Returns true if the current local time is inside quiet hours.
 * Handles overnight quiet hours (e.g. 20:00 → 05:00) as well as daytime quiet hours (e.g. 09:00 → 21:00).
 */
function isDuringQuietHours(cfg: SlaConfig, now: Date): boolean {
    const currentH = localHour(cfg.timezone, now);
    const qStart = parseHHMM(cfg.quietHoursStart);
    const qEnd   = parseHHMM(cfg.quietHoursEnd);

    return isHourInWindow(currentH, qStart, qEnd);
}

/**
 * Compute the effective SLA clock start.
 * If we're in quiet hours, the clock starts at the next notification_hours_start / business_hours_start.
 */
function computeClockStart(cfg: SlaConfig, now: Date): Date {
    if (!isDuringQuietHours(cfg, now)) return now;

    // Find next business_hours_start in the lender's timezone
    const bhStart = parseHHMM(cfg.businessHoursStart);
    const todayStr = localDateStr(cfg.timezone, now);

    const hhStr = String(Math.floor(bhStart)).padStart(2, '0');
    const mmStr = String(Math.round((bhStart % 1) * 60)).padStart(2, '0');

    // Check if today's business_hours_start is still in the future
    const bhStartUTC = getUTCForLocalTime(cfg.timezone, todayStr, hhStr, mmStr);
    if (bhStartUTC > now) return bhStartUTC;

    // Tomorrow
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = localDateStr(cfg.timezone, tomorrow);
    return getUTCForLocalTime(cfg.timezone, tomorrowStr, hhStr, mmStr);
}

/**
 * Convert a local date + time in a given timezone to a UTC Date.
 */
function getUTCForLocalTime(tz: string, dateStr: string, hh: string, mm: string): Date {
    // Use Temporal-style trick: create ISO string and interpret via formatter offset
    const isoApprox = `${dateStr}T${hh}:${mm}:00`;
    // Build a Date assuming it's in the target tz by checking the tz offset at that moment
    const guessUTC = new Date(isoApprox + 'Z');
    const localStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(guessUTC);
    // localStr is "YYYY-MM-DD, HH:MM:SS"
    const [datePart, timePart] = localStr.replace(', ', 'T').split('T');
    const guessedLocal = new Date(datePart + 'T' + timePart + 'Z');
    const offsetMs = guessUTC.getTime() - guessedLocal.getTime();
    return new Date(new Date(isoApprox + 'Z').getTime() + offsetMs);
}


/**
 * Main function: classify SLA type and compute deadline.
 *
 * @param cfg         Lender company settings
 * @param bookingStart The requested start date (YYYY-MM-DD) from the booking
 * @param now         Current UTC time
 * @returns { slaType, slaDeadlineAt, clockStart }
 */
export function classifyAndComputeSla(
    cfg: SlaConfig,
    bookingStart: string,   // "YYYY-MM-DD"
    now: Date = new Date()
): { slaType: SlaType; slaDeadlineAt: Date; clockStart: Date } {
    const currentH   = localHour(cfg.timezone, now);
    const bhStart    = parseHHMM(cfg.businessHoursStart);
    const bhEnd      = parseHHMM(cfg.businessHoursEnd);
    const todayLocal = localDateStr(cfg.timezone, now);

    // Normalize bookingStart to "YYYY-MM-DD" in case ISO string is passed
    const cleanBookingStart = (bookingStart || "").includes("T")
        ? bookingStart.split("T")[0]
        : (bookingStart || "").trim();

    // Tomorrow's date string in lender's local timezone
    const tomorrowLocal = (() => {
        const d = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        return localDateStr(cfg.timezone, d);
    })();

    // Determine whether now is "during business hours" vs "after business hours"
    // Supporting overnight windows (e.g. 21:00 to 09:00):
    const isDuringBiz = isHourInWindow(currentH, bhStart, bhEnd);
    const isAfterBiz = !isDuringBiz;

    // Determine SLA type per spec Table 2.1:
    // - SAME_DAY_EMERGENCY: Booked for today's date, OR booked after business hours for tomorrow
    // - STANDARD_PLANNED: Any booking for 2+ days in advance, or booked during business hours for tomorrow+
    const isSameDay  = cleanBookingStart === todayLocal;
    const isTomorrow = cleanBookingStart === tomorrowLocal;
    const isAfterBizForTomorrow = isTomorrow && isAfterBiz;

    const slaType: SlaType = (isSameDay || isAfterBizForTomorrow)
        ? 'SAME_DAY_EMERGENCY'
        : 'STANDARD_PLANNED';

    // Compute effective clock start (pauses through quiet hours)
    const clockStart = computeClockStart(cfg, now);

    // Add SLA window: 60 min for Standard, 30 min for Same-Day
    const slaMinutes = slaType === 'SAME_DAY_EMERGENCY' ? 30 : 60;
    const slaDeadlineAt = new Date(clockStart.getTime() + slaMinutes * 60 * 1000);

    return { slaType, slaDeadlineAt, clockStart };
}

/**
 * SLA notification thresholds (minutes after clockStart to send each escalation)
 */
export const SLA_NOTIF_THRESHOLDS = {
    STANDARD_PLANNED: {
        notif1: 30,  // T+30: 2nd push+SMS
        notif2: 50,  // T+50: IVR call
        timeout: 60, // T+60: auto-cancel
    },
    SAME_DAY_EMERGENCY: {
        notif1: 10,  // T+10: 2nd push+SMS
        notif2: 20,  // T+20: IVR call
        timeout: 30, // T+30: auto-cancel
    },
} as const;

/**
 * Spec §4.1 — Quiet-Hours-Aware ART helper.
 *
 * If the booking was created during quiet hours the effective response
 * clock didn't start until business_hours_start, so we subtract the
 * silent period from the raw wall-clock elapsed time.
 *
 * @param cfg         Lender company SLA config
 * @param createdAt   booking.created_at (UTC Date)
 * @param approvedAt  The moment the booking was approved / COI verified (UTC Date)
 * @returns Response time in minutes (fair, quiet-hours-aware)
 */
export function computeArtMinutes(
    cfg: SlaConfig,
    createdAt: Date,
    approvedAt: Date,
): number {
    // Effective clock start: if created during quiet hours, shift to next BH open
    const effectiveStart = computeClockStart(cfg, createdAt);
    const rawMinutes = (approvedAt.getTime() - effectiveStart.getTime()) / 60_000;
    return Math.max(0, rawMinutes);
}

/**
 * Spec: Booking & SLA Timers.md — Part 1: Search Visibility Formula
 *
 * Earliest Possible Arrival = MAX(Search Time, Business Hours Start) + SLA Timer + Same-Day Notice Requirement
 *
 * - MAX(Search Time, Business Hours Start): If outside of business hours, the clock does not start until the Lending Company opens.
 * - SLA Timer: Always 30 minutes for Same-Day bookings.
 * - Same-Day Notice Requirement: The worker's required commute/prep time (in hours).
 *
 * @param cfg               Lender company SLA configuration (business hours, timezone)
 * @param sameDayNoticeHours Worker's commute/prep time notice requirement (hours)
 * @param searchTime        Timestamp when borrower is performing search (UTC Date)
 * @returns UTC Date of the Earliest Possible Arrival
 */
export function computeEarliestPossibleArrival(
    cfg: SlaConfig,
    sameDayNoticeHours: number,
    searchTime: Date = new Date()
): Date {
    // 1. Same-Day SLA Timer (30 minutes) must finish inside Lending Company Notification Hours
    //    (outside [quietHoursStart, quietHoursEnd]). If it hits Quiet Hours, it pauses and resumes at quietHoursEnd.
    const slaMs = 30 * 60 * 1000;
    const noticeMs = (Number(sameDayNoticeHours) || 0) * 3600 * 1000;

    const qStart = parseHHMM(cfg.quietHoursStart);
    const qEnd = parseHHMM(cfg.quietHoursEnd);

    let slaFinish: Date;

    if (qStart === qEnd) {
        // 24-hour notifications (no quiet hours)
        slaFinish = new Date(searchTime.getTime() + slaMs);
    } else {
        const currentH = localHour(cfg.timezone, searchTime);

        const toHHMM = (hVal: number) => {
            const totalM = Math.round(hVal * 60);
            return {
                hh: String(Math.floor(totalM / 60) % 24).padStart(2, '0'),
                mm: String(totalM % 60).padStart(2, '0'),
            };
        };

        const nextLocalInstantAfter = (targetH: number, ref: Date): Date => {
            const { hh, mm } = toHHMM(targetH);
            const refStr = localDateStr(cfg.timezone, ref);
            const todayTarget = getUTCForLocalTime(cfg.timezone, refStr, hh, mm);
            if (todayTarget > ref) return todayTarget;
            const nextDay = new Date(ref.getTime() + 24 * 60 * 60 * 1000);
            const nextStr = localDateStr(cfg.timezone, nextDay);
            return getUTCForLocalTime(cfg.timezone, nextStr, hh, mm);
        };

        if (isHourInWindow(currentH, qStart, qEnd)) {
            // Inside Quiet Hours: 30m SLA starts at next Notification Start (quietHoursEnd)
            const nextNotifStart = nextLocalInstantAfter(qEnd, searchTime);
            slaFinish = new Date(nextNotifStart.getTime() + slaMs);
        } else {
            // Inside Notification Hours: check if 30m SLA finishes before Quiet Hours Start
            const nextQuietStart = nextLocalInstantAfter(qStart, searchTime);
            const activeBeforeQuietMs = Math.max(0, nextQuietStart.getTime() - searchTime.getTime());

            if (activeBeforeQuietMs >= slaMs) {
                slaFinish = new Date(searchTime.getTime() + slaMs);
            } else {
                // Partially runs before Quiet Hours, pauses until Notification Start, then finishes remaining SLA
                const remainingSlaMs = slaMs - activeBeforeQuietMs;
                const nextNotifStart = nextLocalInstantAfter(qEnd, nextQuietStart);
                slaFinish = new Date(nextNotifStart.getTime() + remainingSlaMs);
            }
        }
    }

    return new Date(slaFinish.getTime() + noticeMs);
}

/**
 * Spec: Booking & SLA Timers.md — Part 2: Fallback Mode Insurance Drop-Dead Deadline
 *
 * Drop-Dead Deadline = Shift Start Time - Worker Same-Day Notice Requirement
 *
 * @param shiftStartTime     Scheduled start time of the shift (UTC Date)
 * @param sameDayNoticeHours Worker's commute/prep time notice requirement (hours)
 * @returns UTC Date of the Drop-Dead Deadline
 */
export function computeDropDeadDeadline(
    shiftStartTime: Date,
    sameDayNoticeHours: number
): Date {
    const noticeMs = (Number(sameDayNoticeHours) || 0) * 3600 * 1000;
    return new Date(shiftStartTime.getTime() - noticeMs);
}
