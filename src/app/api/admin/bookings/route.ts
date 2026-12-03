import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { cascadeDeleteBookings } from "@/lib/admin/cascade-delete-bookings";

type DeleteScope = "single" | "worker" | "company" | "all";

/**
 * DELETE /api/admin/bookings
 * Strictly gated to SuperAdmin. Supports deleting:
 * - scope: "single" (bookingId)
 * - scope: "worker" (userId — all bookings where worker_id = userId)
 * - scope: "company" (companyId — all bookings where borrower_company_id or lender_company_id = companyId)
 * - scope: "all" (all platform bookings; requires confirmText === "DELETE ALL BOOKINGS")
 */
export async function DELETE(request: NextRequest) {
    try {
        const supabase = await createClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { data: memberData, error: roleError } = await supabase
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        if (roleError) {
            return NextResponse.json({ error: roleError.message }, { status: 500 });
        }

        const rolesLower = (memberData || [])
            .flatMap((m: any) => m.roles || [])
            .map((r: string) => String(r).toLowerCase());
        const isSuperAdmin = rolesLower.some((r: string) => r === "superadmin");

        if (!isSuperAdmin) {
            return NextResponse.json(
                { error: "Forbidden: Superadmin access required" },
                { status: 403 }
            );
        }

        const body = await request.json().catch(() => null);
        const scope = body?.scope as DeleteScope | undefined;

        if (!scope || !["single", "worker", "company", "all"].includes(scope)) {
            return NextResponse.json(
                { error: "Invalid delete scope. Expected single, worker, company, or all." },
                { status: 400 }
            );
        }

        const adminDb = await createAdminClient();
        let targetBookingIds: string[] = [];

        if (scope === "single") {
            const bookingId = String(body?.bookingId || "").trim();
            if (!bookingId) {
                return NextResponse.json({ error: "bookingId is required" }, { status: 400 });
            }
            const { data: existing, error: fetchErr } = await (adminDb as any)
                .from("bookings")
                .select("id")
                .eq("id", bookingId)
                .maybeSingle();

            if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
            if (!existing) {
                return NextResponse.json({ error: "Booking not found" }, { status: 404 });
            }
            targetBookingIds = [existing.id];
        } else if (scope === "worker") {
            const userId = String(body?.userId || "").trim();
            if (!userId) {
                return NextResponse.json({ error: "userId is required" }, { status: 400 });
            }
            const { data: rows, error: fetchErr } = await (adminDb as any)
                .from("bookings")
                .select("id")
                .eq("worker_id", userId);

            if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
            targetBookingIds = (rows || []).map((r: any) => r.id);
        } else if (scope === "company") {
            const companyId = String(body?.companyId || "").trim();
            if (!companyId) {
                return NextResponse.json({ error: "companyId is required" }, { status: 400 });
            }
            const { data: rows, error: fetchErr } = await (adminDb as any)
                .from("bookings")
                .select("id")
                .or(`borrower_company_id.eq.${companyId},lender_company_id.eq.${companyId}`);

            if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
            targetBookingIds = (rows || []).map((r: any) => r.id);
        } else if (scope === "all") {
            if (body?.confirmText !== "DELETE ALL BOOKINGS") {
                return NextResponse.json(
                    { error: 'Confirmation text must match "DELETE ALL BOOKINGS".' },
                    { status: 400 }
                );
            }
            const { data: rows, error: fetchErr } = await (adminDb as any)
                .from("bookings")
                .select("id");

            if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
            targetBookingIds = (rows || []).map((r: any) => r.id);
        }

        const result = await cascadeDeleteBookings(
            adminDb,
            targetBookingIds,
            "[DELETE /api/admin/bookings]"
        );

        return NextResponse.json({
            success: true,
            scope,
            ...result,
        });
    } catch (err: any) {
        console.error("[DELETE /api/admin/bookings] Failed:", err);
        return NextResponse.json(
            { error: err?.message || "Failed to delete booking data" },
            { status: 500 }
        );
    }
}
