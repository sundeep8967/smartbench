/**
 * Checks whether a booking has an active shift right now or starting in the next 12 hours.
 *
 * @param booking - The booking record with status, start_date, end_date, shift_start_time, shift_end_time
 * @param referenceTime - Current reference time (defaults to now)
 * @returns boolean indicating if booking is active in next 12 hours
 */
export function isBookingActiveInNext12Hours(
    booking: {
        status?: string | null;
        start_date?: string | null;
        end_date?: string | null;
        shift_start_time?: string | null;
        shift_end_time?: string | null;
    },
    referenceTime: Date = new Date()
): boolean {
    const statusLower = (booking.status || '').toLowerCase();
    if (!['confirmed', 'active'].includes(statusLower)) {
        return false;
    }

    if (!booking.start_date || !booking.end_date) {
        return false;
    }

    const nowMs = referenceTime.getTime();
    const twelveHoursLaterMs = nowMs + 12 * 60 * 60 * 1000;
    const now = new Date(nowMs);
    const twelveHoursLater = new Date(twelveHoursLaterMs);

    const pad = (n: number) => String(n).padStart(2, '0');
    const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const todayStr = toLocalDateStr(now);
    const tomorrowStr = toLocalDateStr(twelveHoursLater);

    const datesToCheck = [todayStr];
    if (tomorrowStr !== todayStr) {
        datesToCheck.push(tomorrowStr);
    }

    for (const dateStr of datesToCheck) {
        // Date must fall within booking range
        if (dateStr < booking.start_date || dateStr > booking.end_date) {
            continue;
        }

        // Parse shift hours if configured
        if (booking.shift_start_time) {
            const [sH, sM] = booking.shift_start_time.split(':').map((x: string) => parseInt(x, 10) || 0);
            const [eH, eM] = (booking.shift_end_time || '17:00:00').split(':').map((x: string) => parseInt(x, 10) || 0);

            const [y, m, d] = dateStr.split('-').map(Number);
            const shiftStart = new Date(y, m - 1, d, sH, sM, 0);
            let shiftEnd = new Date(y, m - 1, d, eH, eM, 0);

            // Handle overnight shifts crossing midnight
            if (shiftEnd.getTime() <= shiftStart.getTime()) {
                shiftEnd = new Date(shiftEnd.getTime() + 24 * 60 * 60 * 1000);
            }

            const shiftStartMs = shiftStart.getTime();
            const shiftEndMs = shiftEnd.getTime();

            // Active if:
            // 1. Shift is ongoing right now: shiftStartMs <= nowMs && shiftEndMs >= nowMs
            // 2. Shift starts in the next 12 hours: shiftStartMs >= nowMs && shiftStartMs <= twelveHoursLaterMs
            // 3. Shift overlaps with the 12-hour window: shiftEndMs >= nowMs && shiftStartMs <= twelveHoursLaterMs
            if (shiftEndMs >= nowMs && shiftStartMs <= twelveHoursLaterMs) {
                return true;
            }
        } else {
            // Default shift when times not set: covers today or tomorrow within the 12h window
            return true;
        }
    }

    return false;
}

