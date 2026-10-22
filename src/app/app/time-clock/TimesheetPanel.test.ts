import { describe, it, expect } from "vitest";
import { parseBreaksFromEntry } from "./TimesheetPanel";

describe("parseBreaksFromEntry", () => {
    it("correctly parses break start and break end from notes JSON", () => {
        const entry = {
            id: "entry-1",
            clock_in: "2026-10-13T14:33:00.000Z",
            clock_out: null,
            break_start: null,
            break_end: "2026-10-13T17:14:00.000Z",
            total_break_minutes: 49,
            status: "Active",
            notes: "[BREAKS_JSON:[{\"start\":\"2026-10-13T16:25:00.000Z\",\"end\":\"2026-10-13T17:14:00.000Z\",\"duration_minutes\":49}]]",
        };

        const result = parseBreaksFromEntry(entry);
        expect(result.break1.start).toBe("2026-10-13T16:25:00.000Z");
        expect(result.break1.end).toBe("2026-10-13T17:14:00.000Z");
    });

    it("does NOT set break start equal to break end when notes is missing and break_start was cleared to null", () => {
        const entry = {
            id: "entry-1",
            clock_in: "2026-10-13T14:33:00.000Z",
            clock_out: null,
            break_start: null,
            break_end: "2026-10-13T17:14:00.000Z",
            total_break_minutes: 49,
            status: "Active",
            notes: null,
        };

        const result = parseBreaksFromEntry(entry);
        // Should derive 17:14 - 49 mins = 16:25, not 17:14!
        expect(result.break1.start).not.toBe(result.break1.end);
        expect(result.break1.end).toBe("2026-10-13T17:14:00.000Z");
    });

    it("displays ongoing break when break_start is populated", () => {
        const entry = {
            id: "entry-1",
            clock_in: "2026-10-13T14:33:00.000Z",
            clock_out: null,
            break_start: "2026-10-13T16:25:00.000Z",
            break_end: null,
            total_break_minutes: 0,
            status: "Active",
            notes: null,
        };

        const result = parseBreaksFromEntry(entry);
        expect(result.break1.start).toBe("2026-10-13T16:25:00.000Z");
        expect(result.break1.end).toBeNull();
    });
});
