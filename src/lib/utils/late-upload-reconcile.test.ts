import { describe, it, expect } from "vitest";
import { reconcileLateEvent } from "./late-upload-reconcile";

describe("late-upload-reconcile.ts", () => {
    it("returns no_conflict when times match within 1 minute", () => {
        const res = reconcileLateEvent({
            eventType: "clock_out",
            tapTime: "2026-12-08T15:00:30Z",
            existingEntry: {
                status: "Pending_Verification",
                clock_out: "2026-12-08T15:00:00Z",
            },
        });
        expect(res.outcome).toBe("no_conflict");
    });

    it("returns conflict_pending when supervisor submitted 3:00 and phone recorded 3:12 while pending", () => {
        const res = reconcileLateEvent({
            eventType: "clock_out",
            tapTime: "2026-12-08T15:12:00Z",
            existingEntry: {
                status: "Pending_Verification",
                clock_out: "2026-12-08T15:00:00Z",
            },
        });
        expect(res.outcome).toBe("conflict_pending");
        expect(res.existingTime).toBe("2026-12-08T15:00:00Z");
        expect(res.lateTime).toBe("2026-12-08T15:12:00Z");
    });

    it("returns conflict_approved when times differ after approval (Verified)", () => {
        const res = reconcileLateEvent({
            eventType: "clock_out",
            tapTime: "2026-12-08T15:12:00Z",
            existingEntry: {
                status: "Verified",
                clock_out: "2026-12-08T15:00:00Z",
            },
        });
        expect(res.outcome).toBe("conflict_approved");
    });
});
