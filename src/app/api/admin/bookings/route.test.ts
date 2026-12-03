import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { DELETE } from "./route";
import { cascadeDeleteBookings } from "@/lib/admin/cascade-delete-bookings";

vi.mock("@/lib/supabase/server", () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock("@/lib/admin/cascade-delete-bookings", () => ({
    cascadeDeleteBookings: vi.fn(),
}));

function buildAuthSupabase(userId: string | null, roles: string[] = []) {
    return {
        auth: {
            getUser: vi.fn().mockResolvedValue({
                data: { user: userId ? { id: userId } : null },
                error: null,
            }),
        },
        from: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockResolvedValue({
                        data: roles.length > 0 ? [{ roles }] : [],
                        error: null,
                    }),
                }),
            }),
        }),
    };
}

describe("Super Admin Bookings Delete API (DELETE /api/admin/bookings)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("returns 401 when unauthenticated", async () => {
        const { createClient } = await import("@/lib/supabase/server");
        (createClient as any).mockResolvedValue(buildAuthSupabase(null));

        const req = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "single", bookingId: "b-1" }),
        });

        const res = await DELETE(req);
        expect(res.status).toBe(401);
    });

    it("returns 403 when user is only admin (not superadmin)", async () => {
        const { createClient } = await import("@/lib/supabase/server");
        (createClient as any).mockResolvedValue(buildAuthSupabase("u-1", ["admin", "manager"]));

        const req = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "single", bookingId: "b-1" }),
        });

        const res = await DELETE(req);
        expect(res.status).toBe(403);
        expect(cascadeDeleteBookings).not.toHaveBeenCalled();
    });

    it("deletes a single booking and its associated data for superadmin", async () => {
        const { createClient, createAdminClient } = await import("@/lib/supabase/server");
        (createClient as any).mockResolvedValue(buildAuthSupabase("sa-1", ["SuperAdmin"]));
        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        maybeSingle: vi.fn().mockResolvedValue({ data: { id: "b-1" }, error: null }),
                    }),
                }),
            }),
        });
        (cascadeDeleteBookings as any).mockResolvedValue({ deletedCount: 1, deletedTimeEntriesCount: 2 });

        const req = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "single", bookingId: "b-1" }),
        });

        const res = await DELETE(req);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json).toEqual({
            success: true,
            scope: "single",
            deletedCount: 1,
            deletedTimeEntriesCount: 2,
        });
        expect(cascadeDeleteBookings).toHaveBeenCalledWith(expect.anything(), ["b-1"], "[DELETE /api/admin/bookings]");
    });

    it("deletes all bookings for a worker (worker level)", async () => {
        const { createClient, createAdminClient } = await import("@/lib/supabase/server");
        (createClient as any).mockResolvedValue(buildAuthSupabase("sa-1", ["superadmin"]));
        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockResolvedValue({
                        data: [{ id: "b-1" }, { id: "b-2" }],
                        error: null,
                    }),
                }),
            }),
        });
        (cascadeDeleteBookings as any).mockResolvedValue({ deletedCount: 2, deletedTimeEntriesCount: 3 });

        const req = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "worker", userId: "w-1" }),
        });

        const res = await DELETE(req);
        expect(res.status).toBe(200);
        expect(cascadeDeleteBookings).toHaveBeenCalledWith(
            expect.anything(),
            ["b-1", "b-2"],
            "[DELETE /api/admin/bookings]"
        );
    });

    it("deletes all bookings for a company (company level)", async () => {
        const { createClient, createAdminClient } = await import("@/lib/supabase/server");
        (createClient as any).mockResolvedValue(buildAuthSupabase("sa-1", ["superadmin"]));
        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    or: vi.fn().mockResolvedValue({
                        data: [{ id: "b-10" }],
                        error: null,
                    }),
                }),
            }),
        });
        (cascadeDeleteBookings as any).mockResolvedValue({ deletedCount: 1, deletedTimeEntriesCount: 1 });

        const req = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "company", companyId: "c-1" }),
        });

        const res = await DELETE(req);
        expect(res.status).toBe(200);
        expect(cascadeDeleteBookings).toHaveBeenCalledWith(
            expect.anything(),
            ["b-10"],
            "[DELETE /api/admin/bookings]"
        );
    });

    it("requires exact confirmation phrase before deleting all platform bookings", async () => {
        const { createClient, createAdminClient } = await import("@/lib/supabase/server");
        (createClient as any).mockResolvedValue(buildAuthSupabase("sa-1", ["superadmin"]));
        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockResolvedValue({
                    data: [{ id: "b-1" }, { id: "b-2" }, { id: "b-3" }],
                    error: null,
                }),
            }),
        });
        (cascadeDeleteBookings as any).mockResolvedValue({ deletedCount: 3, deletedTimeEntriesCount: 5 });

        const badReq = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "all", confirmText: "wrong" }),
        });
        const badRes = await DELETE(badReq);
        expect(badRes.status).toBe(400);
        expect(cascadeDeleteBookings).not.toHaveBeenCalled();

        const goodReq = new NextRequest("http://localhost/api/admin/bookings", {
            method: "DELETE",
            body: JSON.stringify({ scope: "all", confirmText: "DELETE ALL BOOKINGS" }),
        });
        const goodRes = await DELETE(goodReq);
        expect(goodRes.status).toBe(200);
        expect(cascadeDeleteBookings).toHaveBeenCalledWith(
            expect.anything(),
            ["b-1", "b-2", "b-3"],
            "[DELETE /api/admin/bookings]"
        );
    });
});
