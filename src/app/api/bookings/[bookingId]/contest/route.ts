import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { stripe } from "@/lib/stripe";

export const dynamic = 'force-dynamic';

/**
 * POST /api/bookings/[bookingId]/contest
 *
 * Implements 4-Hour Financial Hold Contest Resolution (§10.1 & §14):
 * - Action = "accept": Fast-tracks settlement immediately without waiting for the 4-hour timer.
 * - Action = "contest": Submits counter-evidence (photos/notes), freezes the transaction,
 *   and routes to manual Dispute Workflow / Evidence Locker.
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    try {
        const { bookingId } = await params;
        const body = await request.json();
        const { action, evidence_notes, evidence_photo_urls = [] } = body;

        if (!['accept', 'contest'].includes(action)) {
            return NextResponse.json({ error: "action must be 'accept' or 'contest'" }, { status: 400 });
        }

        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const member = await getTenantContext(supabase, user.id);
        if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

        const adminSupabase = await createAdminClient();

        const { data: rawBooking, error: bErr } = await adminSupabase
            .from('bookings')
            .select('*')
            .eq('id', bookingId)
            .single();

        if (bErr || !rawBooking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }
        const booking = rawBooking as any;

        const now = new Date();

        if (action === 'contest') {
            // Freeze transaction and route to manual Dispute Workflow / Evidence Locker (§10.1)
            await adminSupabase.from('bookings').update({
                disruption_status: 'Disputed',
                contest_deadline_at: null,
                contest_details: {
                    ...booking.contest_details,
                    contested_at: now.toISOString(),
                    contested_by: user.id,
                    evidence_notes,
                    evidence_photo_urls,
                },
                updated_at: now.toISOString(),
            }).eq('id', bookingId);

            return NextResponse.json({
                success: true,
                booking_id: bookingId,
                status: 'Disputed',
                message: "Dispute filed. Transaction frozen and routed to Evidence Locker for review.",
            });
        }

        if (action === 'accept') {
            // Fast-track settlement immediately (§10.1)
            const { autoSettleExpiredBooking } = await import('@/lib/services/contest-auto-settle');
            const settleResult = await autoSettleExpiredBooking(adminSupabase, booking);

            if (!settleResult.success) {
                return NextResponse.json({ error: settleResult.error || "Failed to settle claim" }, { status: 500 });
            }

            return NextResponse.json({
                success: true,
                booking_id: bookingId,
                status: 'Settled',
                stripe_refund_id: settleResult.stripeRefundId,
                message: "Claim accepted. Settlement finalized.",
            });
        }

    } catch (err: any) {
        console.error("Contest resolution error:", err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
