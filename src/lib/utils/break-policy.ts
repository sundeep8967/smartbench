export interface BreakPolicyConfig {
    break_required_after_hours: number;
    break_duration_minutes: number;
    break_is_paid: boolean;
    lunch_required_after_hours: number;
    lunch_duration_minutes: number;
    lunch_is_paid: boolean;
}

export const DEFAULT_BREAK_POLICY: BreakPolicyConfig = {
    break_required_after_hours: 4,
    break_duration_minutes: 15,
    break_is_paid: false,
    lunch_required_after_hours: 6,
    lunch_duration_minutes: 30,
    lunch_is_paid: false,
};

export interface BreakPolicySection {
    id: "break1" | "lunch" | "break2";
    startLabel: string;
    endLabel: string;
    type: "break" | "lunch";
    durationMins: number;
    isPaid: boolean;
}

/**
 * Resolves the effective break policy for a lending company from either an
 * explicit `company_break_lunch_policies` override row or the primary settings
 * stored on `companies` (saved via Company Settings > Breaks).
 */
export function resolveBreakPolicy(
    companyRow?: Record<string, any> | null,
    overrideRow?: Record<string, any> | null
): BreakPolicyConfig {
    if (overrideRow) {
        return {
            break_required_after_hours: Number(overrideRow.break_required_after_hours ?? DEFAULT_BREAK_POLICY.break_required_after_hours),
            break_duration_minutes: Number(overrideRow.break_duration_minutes ?? DEFAULT_BREAK_POLICY.break_duration_minutes),
            break_is_paid: Boolean(overrideRow.break_is_paid),
            lunch_required_after_hours: Number(overrideRow.lunch_required_after_hours ?? DEFAULT_BREAK_POLICY.lunch_required_after_hours),
            lunch_duration_minutes: Number(overrideRow.lunch_duration_minutes ?? DEFAULT_BREAK_POLICY.lunch_duration_minutes),
            lunch_is_paid: Boolean(overrideRow.lunch_is_paid),
        };
    }

    if (companyRow) {
        const breakType = String(companyRow.break_policy_type || "").trim().toLowerCase();
        const lunchType = String(companyRow.lunch_policy_type || "").trim().toLowerCase();

        const breakNone = breakType === "none";
        const lunchNone = lunchType === "none";

        return {
            break_required_after_hours: breakNone
                ? 99
                : Number(companyRow.break_required_after_hours ?? DEFAULT_BREAK_POLICY.break_required_after_hours),
            break_duration_minutes: breakNone
                ? 0
                : Number(companyRow.break_duration_minutes ?? DEFAULT_BREAK_POLICY.break_duration_minutes),
            break_is_paid: !breakNone && breakType === "paid",
            lunch_required_after_hours: lunchNone
                ? 99
                : Number(companyRow.lunch_required_after_hours ?? DEFAULT_BREAK_POLICY.lunch_required_after_hours),
            lunch_duration_minutes: lunchNone
                ? 0
                : Number(companyRow.lunch_duration_minutes ?? DEFAULT_BREAK_POLICY.lunch_duration_minutes),
            lunch_is_paid: !lunchNone && lunchType === "paid",
        };
    }

    return { ...DEFAULT_BREAK_POLICY };
}

export function getBreakSectionsForHours(
    hours: number,
    policy: BreakPolicyConfig | null | undefined
): BreakPolicySection[] {
    const p = policy || DEFAULT_BREAK_POLICY;
    const sections: BreakPolicySection[] = [];
    if (p.break_duration_minutes > 0 && hours >= p.break_required_after_hours) {
        sections.push({
            id: "break1",
            startLabel: "Break Start",
            endLabel: "Break End",
            type: "break",
            durationMins: p.break_duration_minutes,
            isPaid: Boolean(p.break_is_paid),
        });
    }
    if (p.lunch_duration_minutes > 0 && hours >= p.lunch_required_after_hours) {
        sections.push({
            id: "lunch",
            startLabel: "Lunch Start",
            endLabel: "Lunch End",
            type: "lunch",
            durationMins: p.lunch_duration_minutes,
            isPaid: Boolean(p.lunch_is_paid),
        });
    }
    if (p.break_duration_minutes > 0 && hours >= 8) {
        sections.push({
            id: "break2",
            startLabel: "Break Start",
            endLabel: "Break End",
            type: "break",
            durationMins: p.break_duration_minutes,
            isPaid: Boolean(p.break_is_paid),
        });
    }
    return sections;
}

export function calcScheduledBreakBreakdown(
    scheduledHours: number,
    policy: BreakPolicyConfig | null | undefined
): {
    scheduledBreakMins: number;
    scheduledNonBillableMins: number;
    scheduledBillableMins: number;
    sections: BreakPolicySection[];
} {
    const sections = getBreakSectionsForHours(scheduledHours, policy);
    const scheduledBreakMins = sections.reduce((sum, s) => sum + (s.durationMins || 0), 0);
    const scheduledNonBillableMins = sections
        .filter((s) => !s.isPaid)
        .reduce((sum, s) => sum + (s.durationMins || 0), 0);
    const scheduledTotalMins = Math.max(0, Math.round(scheduledHours * 60));
    const scheduledBillableMins = Math.max(0, scheduledTotalMins - scheduledNonBillableMins);

    return {
        scheduledBreakMins,
        scheduledNonBillableMins,
        scheduledBillableMins,
        sections,
    };
}

function parseBreakDurationsFromNotes(notes?: string | null): number[] {
    if (!notes) return [];
    const match = notes.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
    if (!match?.[1]) return [];
    try {
        const parsed = JSON.parse(match[1]);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .map((item: any) => {
                if (typeof item?.duration_minutes === "number") return Math.max(0, Math.round(item.duration_minutes));
                if (item?.start && item?.end) {
                    return Math.max(0, Math.round((new Date(item.end).getTime() - new Date(item.start).getTime()) / 60000));
                }
                return 0;
            })
            .filter((m) => m > 0);
    } catch {
        return [];
    }
}

/**
 * Calculates how many recorded break minutes are non-billable (unpaid) vs paid.
 * Paid rest breaks / paid lunches within policy (+2m rounding tolerance per break)
 * remain billable hours and are NOT deducted.
 */
export function calcNonBillableBreakMinutes(params: {
    totalBreakMinutes: number;
    scheduledHours?: number;
    policy?: BreakPolicyConfig | null;
    notes?: string | null;
    recordedSlotMinutes?: number[];
}): number {
    const totalBreak = Math.max(0, Math.round(params.totalBreakMinutes || 0));
    if (totalBreak === 0) return 0;

    const p = params.policy || DEFAULT_BREAK_POLICY;
    if (!p.break_is_paid && !p.lunch_is_paid) {
        return totalBreak;
    }

    const scheduledHours = params.scheduledHours ?? 8;
    const sections = getBreakSectionsForHours(scheduledHours, p);

    // If shift duration didn't meet break_required_after_hours on paper (e.g. timing=2h/4h)
    // but break_is_paid is enabled and worker took a rest break, still allow 1 rest break if <= break_duration_minutes + 2
    const effectiveSections = sections.length > 0
        ? sections
        : (p.break_is_paid && p.break_duration_minutes > 0
            ? [{ id: "break1" as const, startLabel: "Break Start", endLabel: "Break End", type: "break" as const, durationMins: p.break_duration_minutes, isPaid: true }]
            : []);

    const slotDurations = (params.recordedSlotMinutes && params.recordedSlotMinutes.length > 0)
        ? params.recordedSlotMinutes
        : parseBreakDurationsFromNotes(params.notes);

    // Grace window for second/minute rounding when clicking Start Break / End Break (e.g. 15m + partial secs = 16m)
    const ROUNDING_GRACE_MINS = 2;

    if (slotDurations.length > 0 && effectiveSections.length > 0) {
        let nonBillable = 0;
        let usedSlotsSum = 0;

        slotDurations.forEach((slotMins, idx) => {
            usedSlotsSum += slotMins;
            // Disambiguate a single longer break when lunch is unpaid and break is paid
            let matchedSection = effectiveSections[idx];
            if (
                slotDurations.length === 1 &&
                !p.lunch_is_paid &&
                p.lunch_duration_minutes > 0 &&
                slotMins >= Math.max(p.break_duration_minutes + 6, p.lunch_duration_minutes - 5)
            ) {
                const lunchSec = effectiveSections.find((s) => s.type === "lunch");
                if (lunchSec) matchedSection = lunchSec;
            }

            if (!matchedSection || !matchedSection.isPaid) {
                nonBillable += slotMins;
            } else {
                const paidAllowance = matchedSection.durationMins + ROUNDING_GRACE_MINS;
                if (slotMins > paidAllowance) {
                    nonBillable += slotMins - matchedSection.durationMins;
                }
            }
        });

        // Include any untracked break minutes beyond parsed slots
        if (totalBreak > usedSlotsSum) {
            nonBillable += totalBreak - usedSlotsSum;
        }
        return Math.min(totalBreak, Math.max(0, nonBillable));
    }

    // Fallback when no individual slots exist: deduct allowed paid break minutes from totalBreak
    const paidSections = effectiveSections.filter((s) => s.isPaid);
    if (paidSections.length === 0) return totalBreak;

    const paidBaseTotal = paidSections.reduce((sum, s) => sum + s.durationMins, 0);
    const paidGraceTotal = paidBaseTotal + paidSections.length * ROUNDING_GRACE_MINS;

    // If totalBreak matches paid allowance (within grace), all break minutes are paid
    if (totalBreak <= paidGraceTotal) {
        // Check if totalBreak actually equals a single unpaid lunch duration when lunch is unpaid
        if (!p.lunch_is_paid && p.lunch_duration_minutes > paidBaseTotal && totalBreak >= p.lunch_duration_minutes - 5) {
            return totalBreak;
        }
        return 0;
    }

    return Math.max(0, totalBreak - paidBaseTotal);
}

export function calcBillableAndNonBillableFromElapsed(params: {
    elapsedMinutes: number;
    totalBreakMinutes: number;
    scheduledHours?: number;
    policy?: BreakPolicyConfig | null;
    notes?: string | null;
    recordedSlotMinutes?: number[];
}): {
    nonBillableMinutes: number;
    billableMinutes: number;
} {
    const nonBillableMinutes = calcNonBillableBreakMinutes(params);
    const billableMinutes = Math.max(0, Math.round(params.elapsedMinutes) - nonBillableMinutes);
    return { nonBillableMinutes, billableMinutes };
}
