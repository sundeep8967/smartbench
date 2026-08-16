import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createLocalClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
    try {
        const supabase = await createLocalClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { data: memberData } = await supabase
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
        const rolesLower = allRoles.map((r: string) => r.toLowerCase());
        const isSuperAdmin = rolesLower.some((r: string) => r === "superadmin");

        if (!isSuperAdmin) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // 2. Fetch all Disputed time entries
        // Join bookings -> borrower company & lender company, and worker (users)
        const { data: disputes, error } = await supabaseAdmin
            .from("time_entries")
            .select(`
                id,
                booking_id,
                status,
                clock_in,
                clock_out,
                bookings (
                    id,
                    borrower_company_id,
                    lender_company_id,
                    borrower_company:companies!bookings_borrower_company_id_fkey (
                        name
                    ),
                    lender_company:companies!bookings_lender_company_id_fkey (
                        name
                    ),
                    worker:users!bookings_worker_id_fkey (
                        full_name
                    )
                )
            `)
            .eq("status", "Disputed")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("[Super Admin Disputes] DB Error:", error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        // 3. Format payload
        const formattedDisputes = (disputes || []).map((d: any) => {
            const booking = d.bookings || {};
            return {
                timeEntryId: d.id,
                bookingId: d.booking_id,
                workerName: booking.worker?.full_name || "Unknown Worker",
                lenderCompanyName: booking.lender_company?.name || "Unknown Lender",
                borrowerCompanyName: booking.borrower_company?.name || "Unknown Borrower",
                shiftDate: d.clock_in,
                status: d.status
            };
        });

        return NextResponse.json({ disputes: formattedDisputes });

    } catch (e: any) {
        console.error("[Super Admin Disputes] Server error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
