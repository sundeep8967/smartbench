import { describe, it, expect } from "vitest";
import {
    resolveBreakPolicy,
    calcScheduledBreakBreakdown,
    calcNonBillableBreakMinutes,
    calcBillableAndNonBillableFromElapsed,
} from "./break-policy";

describe("break-policy shared paid vs unpaid break helpers", () => {
    it("resolves break_is_paid=true from companies.break_policy_type='Paid' when override table is empty", () => {
        const policy = resolveBreakPolicy({
            break_policy_type: "Paid",
            break_duration_minutes: 15,
            break_required_after_hours: 2,
            lunch_policy_type: "Unpaid",
            lunch_duration_minutes: 30,
            lunch_required_after_hours: 6,
        }, null);

        expect(policy.break_is_paid).toBe(true);
        expect(policy.break_duration_minutes).toBe(15);
        expect(policy.lunch_is_paid).toBe(false);
        expect(policy.lunch_duration_minutes).toBe(30);
    });

    it("treats 15m Paid rest break on a 4-hour shift as 4.0 Billable and 0.0 Non-Billable (scheduled & actual)", () => {
        const policy = resolveBreakPolicy({
            break_policy_type: "Paid",
            break_duration_minutes: 15,
            break_required_after_hours: 4,
            lunch_policy_type: "Unpaid",
            lunch_duration_minutes: 30,
            lunch_required_after_hours: 6,
        });

        const scheduled = calcScheduledBreakBreakdown(4, policy);
        expect(scheduled.scheduledBreakMins).toBe(15);
        expect(scheduled.scheduledNonBillableMins).toBe(0);
        expect(scheduled.scheduledBillableMins).toBe(240);

        // Actual 4h shift with 16m break click rounding (e.g. 01:00 PM -> 01:16 PM)
        const actual = calcBillableAndNonBillableFromElapsed({
            elapsedMinutes: 240,
            totalBreakMinutes: 16,
            scheduledHours: 4,
            policy,
            notes: '[BREAKS_JSON:[{"start":"2026-12-03T19:00:00.000Z","end":"2026-12-03T19:16:00.000Z","duration_minutes":16}]]',
        });
        expect(actual.nonBillableMinutes).toBe(0);
        expect(actual.billableMinutes).toBe(240);
    });

    it("deducts Unpaid rest breaks and Unpaid lunches cleanly while keeping Paid rest breaks billable on an 8h shift", () => {
        const mixedPolicy = resolveBreakPolicy({
            break_policy_type: "Paid",
            break_duration_minutes: 15,
            break_required_after_hours: 4,
            lunch_policy_type: "Unpaid",
            lunch_duration_minutes: 30,
            lunch_required_after_hours: 6,
        });

        const scheduled8h = calcScheduledBreakBreakdown(8, mixedPolicy);
        expect(scheduled8h.scheduledBreakMins).toBe(60); // 15 + 30 + 15
        expect(scheduled8h.scheduledNonBillableMins).toBe(30); // ONLY unpaid lunch
        expect(scheduled8h.scheduledBillableMins).toBe(450); // 7.5 hrs

        const actual8h = calcBillableAndNonBillableFromElapsed({
            elapsedMinutes: 480,
            totalBreakMinutes: 60,
            scheduledHours: 8,
            policy: mixedPolicy,
            notes: '[BREAKS_JSON:[{"start":"2026-12-03T15:00:00.000Z","end":"2026-12-03T15:15:00.000Z","duration_minutes":15},{"start":"2026-12-03T17:00:00.000Z","end":"2026-12-03T17:30:00.000Z","duration_minutes":30},{"start":"2026-12-03T19:30:00.000Z","end":"2026-12-03T19:45:00.000Z","duration_minutes":15}]]',
        });
        expect(actual8h.nonBillableMinutes).toBe(30);
        expect(actual8h.billableMinutes).toBe(450);

        const allUnpaidPolicy = resolveBreakPolicy({
            break_policy_type: "Unpaid",
            break_duration_minutes: 15,
            break_required_after_hours: 4,
            lunch_policy_type: "Unpaid",
            lunch_duration_minutes: 30,
            lunch_required_after_hours: 6,
        });
        expect(calcNonBillableBreakMinutes({
            totalBreakMinutes: 16,
            scheduledHours: 4,
            policy: allUnpaidPolicy,
        })).toBe(16);
    });
});
