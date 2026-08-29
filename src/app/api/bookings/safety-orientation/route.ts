import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await request.json();
        const { bookingId } = body;

        if (!bookingId) {
            return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
        }

        // Verify booking exists and user is involved (either worker or lender admin/supervisor)
        const { data: booking, error: bookingErr } = await adminSupabase
            .from('bookings')
            .select('worker_id, lender_company_id')
            .eq('id', bookingId)
            .single();

        if (bookingErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const isWorker = booking.worker_id === user.id;
        
        // If not worker, check if they are from the lender company
        let isLender = false;
        if (!isWorker) {
            const { data: member } = await adminSupabase
                .from('company_members')
                .select('id')
                .eq('user_id', user.id)
                .eq('company_id', booking.lender_company_id)
                .eq('status', 'Active')
                .single();
            if (member) isLender = true;
        }

        if (!isWorker && !isLender) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // --- Legal.md §1 Matrix: Row 11 (Safety Orientation) ---
        const ipAddress = request.headers.get("x-forwarded-for") || (request as any).ip || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";

        const { error: logErr } = await adminSupabase.from('user_agreements').insert({
            user_id: user.id,
            agreement_type: `Safety_Orientation_Booking_${bookingId}_${isWorker ? 'Worker' : 'Supervisor'}`,
            ip_address: ipAddress,
            user_agent: userAgent,
        });

        if (logErr) throw new Error(`Failed to log orientation: ${logErr.message}`);

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error("Safety orientation logging error:", err);
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
