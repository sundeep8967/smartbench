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

describe("POST /api/supervisor/checkin", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("returns 400 with requires_attestation when GPS is unavailable and no photo/reason", async () => {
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
                            single: async () => ({ data: { id: "p1", name: "Duplex", company_id: "c1", lat: 44.9, lng: -93.1, geofence_radius_feet: 500 }, error: null }),
                        }),
                    }),
                };
            }
            return {};
        });

        const req = new NextRequest("http://localhost/api/supervisor/checkin", {
            method: "POST",
            body: JSON.stringify({ project_id: "p1" }),
        });
        const res = await POST(req);
        expect(res.status).toBe(400);
        const json = await res.json();
        expect(json.requires_attestation).toBe(true);
    });

    it("returns 200 when attestation photo_url and attestation_reason are provided", async () => {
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
                            single: async () => ({ data: { id: "p1", name: "Duplex", company_id: "c1", lat: 44.9, lng: -93.1, geofence_radius_feet: 500 }, error: null }),
                        }),
                    }),
                };
            }
            if (table === "user_agreements") {
                return {
                    insert: () => ({
                        select: () => ({
                            single: async () => ({ data: { id: "ua1", project_id: "p1", gps_status: "unavailable", timestamp: "2026-12-08T12:00:00Z" }, error: null }),
                        }),
                    }),
                };
            }
            return {};
        });

        const req = new NextRequest("http://localhost/api/supervisor/checkin", {
            method: "POST",
            body: JSON.stringify({
                project_id: "p1",
                photo_url: "attestation_123.jpg",
                attestation_reason: "Inside basement with no GPS signal",
            }),
        });
        const res = await POST(req);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.success).toBe(true);
    });
});
