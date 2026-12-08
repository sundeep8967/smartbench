export type LateUploadOutcome = "no_conflict" | "conflict_pending" | "conflict_approved";

export interface LateUploadReconciliation {
    outcome: LateUploadOutcome;
    existingTime: string | null;
    lateTime: string;
}

const MATCH_TOLERANCE_MS = 60 * 1000; // 1 minute

export function reconcileLateEvent(params: {
    eventType: "clock_in" | "break_start" | "break_end" | "clock_out";
    tapTime: string;
    existingEntry: {
        status?: string | null;
        clock_in?: string | null;
        clock_out?: string | null;
        break_start?: string | null;
        break_end?: string | null;
    } | null;
}): LateUploadReconciliation {
    const { eventType, tapTime, existingEntry } = params;
    if (!existingEntry) {
        return { outcome: "no_conflict", existingTime: null, lateTime: tapTime };
    }

    const fieldMap: Record<string, string | null | undefined> = {
        clock_in: existingEntry.clock_in,
        clock_out: existingEntry.clock_out,
        break_start: existingEntry.break_start,
        break_end: existingEntry.break_end,
    };

    const existingTime = fieldMap[eventType] ?? null;
    if (!existingTime) {
        return { outcome: "no_conflict", existingTime: null, lateTime: tapTime };
    }

    const diffMs = Math.abs(new Date(tapTime).getTime() - new Date(existingTime).getTime());
    if (!isNaN(diffMs) && diffMs <= MATCH_TOLERANCE_MS) {
        return { outcome: "no_conflict", existingTime, lateTime: tapTime };
    }

    if (existingEntry.status === "Verified") {
        return { outcome: "conflict_approved", existingTime, lateTime: tapTime };
    }

    return { outcome: "conflict_pending", existingTime, lateTime: tapTime };
}
