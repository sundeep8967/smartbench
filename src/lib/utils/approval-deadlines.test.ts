import { describe, it, expect } from "vitest";
import { computeApprovalDeadline } from "./approval-deadlines";

describe("approval-deadlines.ts", () => {
    it("adds 4 elapsed hours for first_submission including nights (9:00 PM -> 1:00 AM)", () => {
        const submitted = new Date("2026-12-08T21:00:00-06:00");
        const deadline = computeApprovalDeadline({
            submissionKind: "first_submission",
            submittedAt: submitted,
        });
        expect(deadline.getTime() - submitted.getTime()).toBe(4 * 60 * 60 * 1000);
        expect(deadline.toISOString()).toBe(new Date("2026-12-09T01:00:00-06:00").toISOString());
    });

    it("starts 4 hours at 7:00 AM next business day (Monday 11:00 AM) for Friday supervisor_correction", () => {
        // Friday Dec 11, 2026 at 3:00 PM CST -> Monday Dec 14, 2026 at 11:00 AM CST
        const friday = new Date("2026-12-11T15:00:00-06:00");
        const deadline = computeApprovalDeadline({
            submissionKind: "supervisor_correction",
            submittedAt: friday,
            lenderTimezone: "America/Chicago",
            lenderOpenHour: 7,
        });
        expect(deadline.toISOString()).toBe(new Date("2026-12-14T11:00:00-06:00").toISOString());
    });
});
