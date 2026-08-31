import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);
        if (!member) {
            return NextResponse.json({ error: "No active company membership found" }, { status: 403 });
        }

        const { bookingId, reason } = await req.json();
        if (!bookingId) {
            return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
        }

        // Verify that the company is the borrower for this booking
        const { data: booking, error: fetchError } = await (adminSupabase
            .from("bookings") as any)
            .select("id, borrower_company_id, status")
            .eq("id", bookingId)
            .single();

        if (fetchError || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        if (booking.borrower_company_id !== member.company_id) {
            return NextResponse.json({ error: "Only the borrowing company can report a weather delay" }, { status: 403 });
        }

        const todayStr = new Date().toISOString().split('T')[0];
        const ipAddress = req.headers.get("x-forwarded-for") || (req as any).ip || "unknown";
        const userAgent = req.headers.get("user-agent") || "unknown";

        // Record legal audit agreement for weather delay
        await (adminSupabase.from("user_agreements") as any).insert({
            user_id: user.id,
            agreement_type: `Weather_Delay_Booking_${bookingId}_${todayStr}`,
            ip_address: ipAddress,
            user_agent: userAgent,
        });

        // Record in system_logs
        await (adminSupabase.from("system_logs") as any).insert({
            level: "info",
            service: "weather_delay",
            message: `Weather Delay reported for booking ${bookingId}: ${reason || "Adverse weather conditions"}`,
            metadata: {
                booking_id: bookingId,
                borrower_company_id: member.company_id,
                reported_by: user.id,
                date: todayStr,
                reason: reason || "Adverse weather conditions"
            }
        });

        const { error: updateError } = await (adminSupabase
            .from("bookings") as any)
            .update({
                updated_at: new Date().toISOString(),
            })
            .eq("id", bookingId);

        if (updateError) {
            return NextResponse.json({ error: updateError.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, message: "Weather delay recorded successfully" });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Failed to process weather delay" }, { status: 500 });
    }
}
