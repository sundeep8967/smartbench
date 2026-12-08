import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
    createClient: vi.fn(async () => ({
        auth: { getUser: mockGetUser },
    })),
    createAdminClient: vi.fn(async () => ({
        from: mockFrom,
    })),
}));

describe("POST /api/supervisor/missing-timesheet", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("returns 401 when unauthenticated", async () => {
        mockGetUser.mockResolvedValue({ data: { user: null } });
        const req = new NextRequest("http://localhost/api/supervisor/missing-timesheet", {
            method: "POST",
            body: JSON.stringify({}),
        });
        const res = await POST(req);
        expect(res.status).toBe(401);
    });

    it("returns 403 when user lacks supervisor/admin role", async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
        mockFrom.mockReturnValue({
            select: () => ({
                eq: () => ({
                    eq: async () => ({ data: [{ company_id: "c1", roles: ["worker"] }] }),
                }),
            }),
        });
        const req = new NextRequest("http://localhost/api/supervisor/missing-timesheet", {
            method: "POST",
            body: JSON.stringify({ action: "cannot_verify", booking_id: "b1", project_id: "p1", worker_id: "w1" }),
        });
        const res = await POST(req);
        expect(res.status).toBe(403);
    });

    it("returns 200 on complete_timesheet with valid supervisor & project", async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: "sup1" } } });
        mockFrom.mockImplementation((table: string) => {
            if (table === "company_members") {
                return {
                    select: () => ({
                        eq: () => ({
                            eq: async () => ({ data: [{ company_id: "c1", roles: ["supervisor"] }] }),
                        }),
                    }),
                };
            }
            if (table === "projects") {
                return {
                    select: () => ({
                        eq: () => ({
                            single: async () => ({ data: { id: "p1", company_id: "c1" } }),
                        }),
                    }),
                };
            }
            if (table === "time_entries") {
                return {
                    insert: async () => ({ error: null }),
                };
            }
            return {};
        });

        const req = new NextRequest("http://localhost/api/supervisor/missing-timesheet", {
            method: "POST",
            body: JSON.stringify({
                action: "complete_timesheet",
                booking_id: "b1",
                project_id: "p1",
                worker_id: "w1",
                clock_out: "2026-12-08T17:00:00Z",
            }),
        });
        const res = await POST(req);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.success).toBe(true);
    });
});
