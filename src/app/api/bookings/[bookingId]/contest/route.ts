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
            const settlement = booking.contest_details?.settlement;
            let stripeRefundId: string | null = null;

            if (settlement?.borrowerRefundAmount > 0 && booking.stripe_payment_intent_id) {
                try {
                    const refund = await stripe.refunds.create({
                        payment_intent: booking.stripe_payment_intent_id,
                        amount: Math.round(settlement.borrowerRefundAmount * 100),
                        reason: "requested_by_customer",
                        metadata: {
                            booking_id: bookingId,
                            resolution: "contest_accepted",
                        },
                    });
                    stripeRefundId = refund.id;
                } catch (stripeErr: any) {
                    console.warn("Stripe refund error on contest accept:", stripeErr.message);
                }
            }

            // Apply health score penalty
            const accused = booking.contest_details?.accused_party || 'lender';
            const atFaultCoId = accused === 'borrower' ? booking.borrower_company_id : booking.lender_company_id;
            const penaltyType = booking.contest_details?.claim_type === 'worker_no_show' ? 'No_Show' : 'Dismissed_For_Cause';

            const { data: coData } = await adminSupabase
                .from('companies')
                .select('account_health_score')
                .eq('id', atFaultCoId)
                .maybeSingle();

            const curScore = Number((coData as any)?.account_health_score ?? 100);
            const newScore = Math.max(0, curScore - 25);

            await (adminSupabase as any).from('companies').update({
                account_health_score: newScore,
            }).eq('id', atFaultCoId);

            await (await import('@/lib/services/health-ledger')).insertHealthLedgerEntry(adminSupabase, {
                company_id: atFaultCoId,
                booking_id: bookingId,
                user_id: user.id,
                event_type: penaltyType,
                score_delta: -25,
                score_before: curScore,
                score_after: newScore,
                reason: "Contest accepted by party",
            });

            await adminSupabase.from('bookings').update({
                disruption_status: 'Settled',
                contest_deadline_at: null,
                updated_at: now.toISOString(),
            }).eq('id', bookingId);

            return NextResponse.json({
                success: true,
                booking_id: bookingId,
                status: 'Settled',
                stripe_refund_id: stripeRefundId,
                message: "Claim accepted. Settlement finalized.",
            });
        }

    } catch (err: any) {
        console.error("Contest resolution error:", err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
