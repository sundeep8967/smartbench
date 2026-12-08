export type SubmissionKind = "first_submission" | "supervisor_correction";

/**
 * Computes the auto-approval deadline for a timesheet version:
 * - first_submission (worker -> supervisor or supervisor -> worker):
 *   4 elapsed hours from server receipt (including nights & weekends).
 * - supervisor_correction (supervisor corrects worker-submitted sheet):
 *   4 hours starting at opening time (default 7:00 AM) on the next business day (Mon-Fri)
 *   on the Lending Company's calendar, using its timezone.
 */
export function computeApprovalDeadline(params: {
    submissionKind: SubmissionKind;
    submittedAt: Date;
    lenderTimezone?: string;
    lenderOpenHour?: number;
}): Date {
    const {
        submissionKind,
        submittedAt,
        lenderTimezone = "America/Chicago",
        lenderOpenHour = 7,
    } = params;

    if (submissionKind === "first_submission") {
        return new Date(submittedAt.getTime() + 4 * 60 * 60 * 1000);
    }

    // Find next business day (Mon-Fri) in lenderTimezone
    const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: lenderTimezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
    });

    let candidate = new Date(submittedAt.getTime() + 24 * 60 * 60 * 1000);
    for (let i = 0; i < 7; i++) {
        const parts = fmt.formatToParts(candidate);
        const weekday = parts.find((p) => p.type === "weekday")?.value;
        if (weekday !== "Sat" && weekday !== "Sun") {
            const year = Number(parts.find((p) => p.type === "year")?.value);
            const month = Number(parts.find((p) => p.type === "month")?.value);
            const day = Number(parts.find((p) => p.type === "day")?.value);

            // Construct opening time (lenderOpenHour:00) in lenderTimezone, then add 4 hours
            const utcGuess = new Date(Date.UTC(year, month - 1, day, lenderOpenHour, 0, 0));
            const tzOffsetMs = getTimezoneOffsetMs(utcGuess, lenderTimezone);
            const openInstant = new Date(utcGuess.getTime() - tzOffsetMs);
            return new Date(openInstant.getTime() + 4 * 60 * 60 * 1000);
        }
        candidate = new Date(candidate.getTime() + 24 * 60 * 60 * 1000);
    }

    return new Date(submittedAt.getTime() + 4 * 60 * 60 * 1000);
}

function getTimezoneOffsetMs(date: Date, timeZone: string): number {
    const utcStr = date.toLocaleString("en-US", { timeZone: "UTC" });
    const tzStr = date.toLocaleString("en-US", { timeZone });
    return new Date(tzStr).getTime() - new Date(utcStr).getTime();
}
