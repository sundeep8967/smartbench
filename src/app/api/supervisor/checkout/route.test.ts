import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

vi.mock("@/lib/supabase/server", () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock("@/lib/auth/get-tenant-context", () => ({
    getTenantContext: vi.fn(),
}));

describe("POST /api/supervisor/checkout", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: { id: "sup-1", user_metadata: { full_name: "Peter Wegier" } } },
                }),
            },
        });
        (getTenantContext as any).mockResolvedValue({
            company_id: "comp-1",
            roles: ["admin", "superadmin"],
        });
    });

    function buildAdminMock(options: {
        activeEntries: any[];
        onBookingsQuery?: (filters: { eqProject?: string; lteStart?: string; gteEnd?: string }) => void;
        onTimeEntriesQuery?: (filters: { gteClockIn?: string }) => void;
    }) {
        let bookingsFilters: { eqProject?: string; lteStart?: string; gteEnd?: string } = {};
        let entriesFilters: { gteClockIn?: string } = {};

        return {
            from: (table: string) => {
                if (table === "user_agreements") {
                    const chain: any = {
                        select: () => chain,
                        eq: () => chain,
                        in: () => chain,
                        neq: () => Promise.resolve({ data: [] }),
                        order: () => chain,
                        limit: () => chain,
                        maybeSingle: async () => {
                            // First query (checkin) has checkin timestamp; checkout is null
                            return chain._isCheckout
                                ? { data: null }
                                : { data: { id: "ag-checkin-1", timestamp: new Date().toISOString() } };
                        },
                        insert: () => ({
                            select: () => ({
                                single: async () => ({ data: { id: "ag-checkout-1" }, error: null }),
                            }),
                        }),
                    };
                    let inCount = 0;
                    const origIn = chain.in;
                    chain.in = (col: string, vals: string[]) => {
                        if (col === "agreement_type" && vals.some((v) => v.includes("Checkout"))) {
                            chain._isCheckout = true;
                        } else if (col === "agreement_type") {
                            chain._isCheckout = false;
                        }
                        inCount += 1;
                        return origIn(col, vals);
                    };
                    return chain;
                }

                if (table === "bookings") {
                    const chain: any = {
                        select: () => chain,
                        or: () => chain,
                        in: () => chain,
                        lte: (_col: string, val: string) => {
                            bookingsFilters.lteStart = val;
                            return chain;
                        },
                        gte: (_col: string, val: string) => {
                            bookingsFilters.gteEnd = val;
                            return chain;
                        },
                        eq: (col: string, val: string) => {
                            if (col === "project_id") bookingsFilters.eqProject = val;
                            return Promise.resolve({
                                data: [{ id: "b-today", worker_id: "w-1", project_id: val }],
                            });
                        },
                        then: (resolve: any) => {
                            options.onBookingsQuery?.(bookingsFilters);
                            resolve({
                                data: [{ id: "b-today", worker_id: "w-1", project_id: "proj-1" }],
                            });
                        },
                    };
                    // Record filters before await when eq('project_id') returns a Promise
                    const origEq = chain.eq;
                    chain.eq = (col: string, val: string) => {
                        if (col === "project_id") bookingsFilters.eqProject = val;
                        options.onBookingsQuery?.(bookingsFilters);
                        return origEq(col, val);
                    };
                    return chain;
                }

                if (table === "time_entries") {
                    const chain: any = {
                        select: () => chain,
                        in: () => chain,
                        eq: () => chain,
                        is: () => chain,
                        gte: (_col: string, val: string) => {
                            entriesFilters.gteClockIn = val;
                            options.onTimeEntriesQuery?.(entriesFilters);
                            return Promise.resolve({ data: options.activeEntries });
                        },
                    };
                    return chain;
                }

                return {};
            },
        };
    }

    it("blocks checkout when a current active worker has not clocked out", async () => {
        let capturedProjectFilter: string | undefined;
        let capturedClockInCutoff: string | undefined;

        (createAdminClient as any).mockResolvedValue(
            buildAdminMock({
                activeEntries: [{ id: "te-1", user_id: "w-1", booking_id: "b-today", clock_in: new Date().toISOString(), status: "Active" }],
                onBookingsQuery: (f) => { capturedProjectFilter = f.eqProject; },
                onTimeEntriesQuery: (f) => { capturedClockInCutoff = f.gteClockIn; },
            })
        );

        const req = new NextRequest("http://localhost:3000/api/supervisor/checkout", {
            method: "POST",
            body: JSON.stringify({ project_id: "proj-1", booking_id: "b-today" }),
        });

        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.requires_relief_supervisor).toBe(true);
        expect(capturedProjectFilter).toBe("proj-1");
        expect(capturedClockInCutoff).toBeTruthy();
    });

    it("allows checkout when recent entries on the project are clocked out (ignoring stale past-day active entries)", async () => {
        (createAdminClient as any).mockResolvedValue(
            buildAdminMock({
                activeEntries: [],
            })
        );

        const req = new NextRequest("http://localhost:3000/api/supervisor/checkout", {
            method: "POST",
            body: JSON.stringify({ project_id: "proj-1", booking_id: "b-today" }),
        });

        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.success).toBe(true);
        expect(body.handover_occurred).toBe(false);
    });
});
