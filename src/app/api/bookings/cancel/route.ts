import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";

/**
 * POST /api/bookings/cancel
 *
 * Cancellation flow with refund logic (Epic 6.4):
 * - fault = "borrower": 24hr+ notice → full refund; <24hr notice → retain service fee
 * - fault = "lender": 100% full refund (including service fee)
 *
 * Body: { booking_id, fault: "borrower" | "lender", reason?: string }
 */
export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json();
        const { booking_id, fault, reason } = body;

        if (!booking_id || !fault) {
            return NextResponse.json({ error: "booking_id and fault required" }, { status: 400 });
        }
        if (!["borrower", "lender"].includes(fault)) {
            return NextResponse.json({ error: "fault must be 'borrower' or 'lender'" }, { status: 400 });
        }

        // Get the booking — cast to any due to stale Supabase generated types
        const { data: rawBooking, error: bookingError } = await supabase
            .from("bookings")
            .select("*")
            .eq("id", booking_id)
            .single();

        if (bookingError || !rawBooking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const booking = rawBooking as any;

        if (booking.status?.toLowerCase() === "cancelled") {
            return NextResponse.json({ error: "Booking already cancelled" }, { status: 400 });
        }

        // Verify authorization:
        // - Borrower company members can always cancel (initiating fault = "borrower")
        // - Lender company admins can cancel Long-Term bookings via the 3-day Recall Right (Spec §1.1)
        const { data: borrowerMembership } = await supabase
            .from('company_members')
            .select('company_id, roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.borrower_company_id)
            .eq('status', 'Active')
            .maybeSingle();

        const { data: lenderMembership } = await supabase
            .from('company_members')
            .select('company_id, roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.lender_company_id)
            .eq('status', 'Active')
            .maybeSingle();

        const lenderRoles = ((lenderMembership?.roles as string[]) || []).map((r: string) => r.toLowerCase());
        const isLenderAdmin = lenderMembership?.status === 'Active' &&
            lenderRoles.some(r => ['admin', 'superadmin', 'manager'].includes(r));

        // Lenders may only cancel Long-Term bookings via the statutory Recall Right
        const isLongTerm = booking.booking_type?.toLowerCase().includes('long');
        if (!borrowerMembership && !(isLenderAdmin && isLongTerm)) {
            return NextResponse.json(
                { error: "Forbidden: Only the Borrowing Company can cancel a booking. Lenders may Reject Pending bookings, or use the 3-day Recall Right for Long-Term placements." },
                { status: 403 }
            );
        }

        const cancelledByLender = !borrowerMembership && isLenderAdmin;

        // Determine refund amount based on fault and notice period
        const now = new Date();
        const startDate = new Date(booking.start_date);
        const hoursUntilStart = (startDate.getTime() - now.getTime()) / (1000 * 60 * 60);
        const totalAmountCents = Number(booking.total_amount) || 0;
        const serviceFeeAmountCents = Number(booking.service_fee_amount) || 0;

        let refundAmountCents = 0;
        let refundReason = "";
        let stripeRefundId: string | null = null;

        if (booking.status?.toLowerCase() === "pending") {
            // Uncaptured payment intent. Just cancel it fully.
            refundAmountCents = 0; 
            refundReason = "Booking was pending — authorization cancelled without charge";
            if (booking.stripe_payment_intent_id) {
                try {
                    await stripe.paymentIntents.cancel(booking.stripe_payment_intent_id);
                } catch (err: any) {
                    console.warn(`Failed to cancel uncaptured payment intent: ${err.message}`);
                }
            }
        } else if (cancelledByLender) {
            // Spec §1.1 — Statutory 3-Business-Day Recall Right (Lender-initiated on Long-Term booking)
            // Fetch the lender's recall_notice_days setting
            const { data: lenderCompanyData } = await supabase
                .from('companies')
                .select('long_term_recall_notice_days')
                .eq('id', booking.lender_company_id)
                .maybeSingle();
            const recallDays = Number((lenderCompanyData as any)?.long_term_recall_notice_days ?? 3);

            // Count business days until start (Mon-Fri only)
            const countBusinessDays = (from: Date, to: Date): number => {
                let count = 0;
                const d = new Date(from);
                while (d < to) {
                    d.setDate(d.getDate() + 1);
                    const day = d.getDay();
                    if (day !== 0 && day !== 6) count++;
                }
                return count;
            };
            const businessDaysUntilStart = countBusinessDays(now, startDate);

            if (businessDaysUntilStart >= recallDays) {
                // Within recall window — full refund, no strike
                refundAmountCents = totalAmountCents;
                refundReason = `Lender statutory recall (${recallDays}-business-day window) — full refund issued. No strike recorded.`;
            } else {
                // Outside recall window — full refund but record 1 strike
                refundAmountCents = totalAmountCents;
                refundReason = `Lender recall outside ${recallDays}-business-day window — full refund issued. Strike recorded against lender company.`;
                // Increment strike
                const adminSupabaseForStrike = await createAdminClient();
                const { data: co } = await supabase.from('companies').select('strikes').eq('id', booking.lender_company_id).maybeSingle();
                await adminSupabaseForStrike.from('companies').update({ strikes: Number((co as any)?.strikes ?? 0) + 1 }).eq('id', booking.lender_company_id);
            }

            if (booking.stripe_payment_intent_id && refundAmountCents > 0) {
                try {
                    const refund = await stripe.refunds.create({
                        payment_intent: booking.stripe_payment_intent_id,
                        amount: refundAmountCents,
                        reason: "requested_by_customer",
                        metadata: { booking_id, fault: 'lender_recall', reason: reason || "" },
                    });
                    stripeRefundId = refund.id;
                } catch (stripeErr: any) {
                    console.warn(`Stripe refund failed for recall: ${stripeErr.message}`);
                }
            }
        } else {
            if (fault === "lender") {
                // Lender cancels or is at fault → 100% refund
                refundAmountCents = totalAmountCents;
                refundReason = "Lender cancellation — full refund issued";
            } else {
                // Borrower cancels:
                // - 24+ hours notice → full refund
                // - <24 hours → retain service fee as penalty
                if (hoursUntilStart >= 24) {
                    refundAmountCents = totalAmountCents;
                    refundReason = "Borrower cancellation with 24h+ notice — full refund issued";
                } else {
                    refundAmountCents = totalAmountCents - serviceFeeAmountCents;
                    refundReason = `Borrower cancellation <24h before start — service fee retained ($${(serviceFeeAmountCents / 100).toFixed(2)})`;
                }
            }

            // Issue Stripe refund if there's a payment intent
            const paymentIntentId = booking.stripe_payment_intent_id;
            if (paymentIntentId && refundAmountCents > 0) {
                try {
                    const refund = await stripe.refunds.create({
                        payment_intent: paymentIntentId,
                        amount: refundAmountCents,
                        reason: "requested_by_customer",
                        metadata: { booking_id, fault, reason: reason || "" },
                    });
                    stripeRefundId = refund.id;
                } catch (stripeErr: any) {
                    console.error("Stripe refund error:", stripeErr);
                    console.warn(`Manual refund required for booking ${booking_id}: $${(refundAmountCents / 100).toFixed(2)}`);
                }
            }
        }

        // Update booking status to Cancelled
        // Use admin client to bypass RLS — bookings table has no UPDATE policy.
        // Authorization has already been verified above (membership check).
        const adminSupabase = await createAdminClient();
        const { error: updateError } = await adminSupabase
            .from("bookings")
            .update({
                status: "Cancelled",
                cancelled_at: now.toISOString(),
                cancelled_by: user.id,
            })
            .eq("id", booking_id);

        if (updateError) {
            return NextResponse.json({ error: updateError.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            booking_id,
            fault,
            refund_amount_cents: refundAmountCents,
            refund_amount_usd: (refundAmountCents / 100).toFixed(2),
            stripe_refund_id: stripeRefundId,
            reason: refundReason,
            hours_until_start: Math.round(hoursUntilStart),
        });

    } catch (err: any) {
        console.error("Cancellation error:", err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
