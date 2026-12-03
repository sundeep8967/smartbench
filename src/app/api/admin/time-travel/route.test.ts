import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

vi.mock("@/lib/supabase/server", () => ({
    createClient: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
    createClient: vi.fn(),
}));

vi.mock("@/lib/services/timesheet-auto-approve", () => ({
    sweepExpiredTimesheets: vi.fn().mockResolvedValue([]),
}));

describe("POST /api/admin/time-travel (advance_time)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
        process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: "admin-1" } } }),
            },
            from: () => ({
                select: () => ({
                    eq: () => ({
                        eq: async () => ({ data: [{ roles: ["superadmin"] }] }),
                    }),
                }),
            }),
        });
    });

    it("shifts [BREAKS_JSON] break timestamps inside notes backward proportionally with clock_in", async () => {
        let updatedEntryPayload: any = null;
        const origClockIn = "2026-12-01T18:10:00.000Z";
        const origBreakStart = "2026-12-01T21:20:00.000Z";
        const origBreakEnd = "2026-12-01T21:36:00.000Z";

        (createAdminClient as any).mockReturnValue({
            from: (table: string) => {
                if (table === "bookings") {
                    return {
                        select: () => ({
                            eq: () => ({
                                single: async () => ({
                                    data: {
                                        id: "b-1",
                                        created_at: "2026-12-01T16:00:00.000Z",
                                        start_date: "2026-12-01",
                                        end_date: "2026-12-01",
                                        shift_start_time: "12:10:00",
                                        shift_end_time: "16:10:00",
                                        status: "Confirmed",
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                        update: () => ({
                            eq: async () => ({ error: null }),
                        }),
                    };
                }
                if (table === "time_entries") {
                    return {
                        select: () => ({
                            eq: (col: string) => {
                                if (col === "booking_id") {
                                    // First query returns full entries array; second (readyForAutoApprove) chains .in()
                                    const arr = [
                                        {
                                            id: "te-1",
                                            booking_id: "b-1",
                                            clock_in: origClockIn,
                                            break_end: origBreakEnd,
                                            notes: `Worker note [BREAKS_JSON:${JSON.stringify([{ start: origBreakStart, end: origBreakEnd, duration_minutes: 16 }])}]`,
                                        },
                                    ];
                                    const p: any = Promise.resolve({ data: arr });
                                    p.in = () => ({
                                        not: () => ({
                                            lte: async () => ({ data: [] }),
                                        }),
                                    });
                                    return p;
                                }
                                return Promise.resolve({ data: [] });
                            },
                        }),
                        update: (payload: any) => ({
                            eq: async () => {
                                updatedEntryPayload = payload;
                                return { error: null };
                            },
                        }),
                    };
                }
                return {};
            },
        });

        const req = new NextRequest("http://localhost:3000/api/admin/time-travel", {
            method: "POST",
            body: JSON.stringify({
                action: "advance_time",
                booking_id: "b-1",
                minutes: 35,
            }),
        });

        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.success).toBe(true);
        expect(updatedEntryPayload.clock_in).toBe("2026-12-01T17:35:00.000Z");
        expect(updatedEntryPayload.break_end).toBe("2026-12-01T21:01:00.000Z");

        const match = String(updatedEntryPayload.notes).match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
        expect(match).toBeTruthy();
        const shiftedBreaks = JSON.parse(match![1]);
        expect(shiftedBreaks[0].start).toBe("2026-12-01T20:45:00.000Z");
        expect(shiftedBreaks[0].end).toBe("2026-12-01T21:01:00.000Z");
        expect(updatedEntryPayload.notes).toContain("Worker note");
    });
});
