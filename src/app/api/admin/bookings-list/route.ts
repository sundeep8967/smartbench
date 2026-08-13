import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createLocalClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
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
    const isSuperAdmin = rolesLower.some((r: string) => ["superadmin", "super_admin"].includes(r));
    const isDevAdmin = user.email?.endsWith("@smartbench.com") || user.email?.startsWith("sundeep8967") || false;

    if (!isSuperAdmin && !isDevAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const adminDb = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: bookings, error } = await adminDb
        .from("bookings")
        .select(`
            id,
            status,
            start_date,
            end_date,
            payment_type,
            currency_code,
            total_amount,
            service_fee_amount,
            worker_payout_amount,
            created_at,
            updated_at,
            cancelled_at,
            termination_notice_days,
            ot_terms_snapshot,
            worker:users!bookings_worker_id_fkey (
                id, full_name, email, avatar_url
            ),
            lender_company:companies!bookings_lender_company_id_fkey (
                id, name, contact_phone, ein, type
            ),
            borrower_company:companies!bookings_borrower_company_id_fkey (
                id, name, contact_phone, ein, type
            )
        `)
        .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Aggregate hours from time_entries per booking
    const { data: timeEntries } = await adminDb
        .from("time_entries")
        .select("booking_id, total_hours, regular_hours, overtime_hours");

    const hoursMap: Record<string, { totalHours: number; regularHours: number; overtimeHours: number }> = {};
    (timeEntries || []).forEach((te: any) => {
        if (!hoursMap[te.booking_id]) hoursMap[te.booking_id] = { totalHours: 0, regularHours: 0, overtimeHours: 0 };
        hoursMap[te.booking_id].totalHours += Number(te.total_hours) || 0;
        hoursMap[te.booking_id].regularHours += Number(te.regular_hours) || 0;
        hoursMap[te.booking_id].overtimeHours += Number(te.overtime_hours) || 0;
    });

    const daysBetween = (s: string, e: string) =>
        Math.max(Math.ceil((new Date(e).getTime() - new Date(s).getTime()) / 86400000) + 1, 1);

    const enriched = (bookings || []).map((b: any) => ({
        ...b,
        shifts: daysBetween(b.start_date, b.end_date),
        hours: hoursMap[b.id] || { totalHours: 0, regularHours: 0, overtimeHours: 0 },
    }));

    return NextResponse.json({ bookings: enriched });
}
