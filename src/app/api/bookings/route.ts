import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const supabaseAdmin = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Borrower Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Fetch Bookings where company is borrower OR lender using Admin Client to bypass project RLS
    const { data: bookings, error } = await supabaseAdmin
        .from('bookings')
        .select(`
            *,
            project:projects(name, address),
            worker:users!bookings_worker_id_fkey(full_name, email),
            borrower_company:companies!bookings_borrower_company_id_fkey(name),
            lender_company:companies!bookings_lender_company_id_fkey(name)
        `)
        .or(`borrower_company_id.eq.${member.company_id},lender_company_id.eq.${member.company_id}`)
        .order('created_at', { ascending: false });

    if (error) {
        console.error("Error fetching bookings:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const decoratedBookings = bookings?.map(b => ({
        ...b,
        is_lender: b.lender_company_id === member.company_id
    })) || [];

    return NextResponse.json(decoratedBookings);
}
