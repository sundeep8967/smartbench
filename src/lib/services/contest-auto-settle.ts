import { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { insertHealthLedgerEntry } from "@/lib/services/health-ledger";

export interface AutoSettleResult {
    bookingId: string;
    success: boolean;
    stripeRefundId?: string | null;
    error?: string;
}

/**
 * Auto-settles an uncontested claim whose 4-hour contest window has passed.
 * Per §10.1 & §14: "Uncontested claims will auto-execute full refund and deductions at expiration."
 */
export async function autoSettleExpiredBooking(
    adminSupabase: SupabaseClient,
    booking: any
): Promise<AutoSettleResult> {
    const bookingId = booking.id;
    const now = new Date();

    try {
        const settlement = booking.contest_details?.settlement;
        let stripeRefundId: string | null = null;

        // 1. Process Stripe refund if due
        if (settlement?.borrowerRefundAmount > 0 && booking.stripe_payment_intent_id) {
            try {
                const refund = await stripe.refunds.create({
                    payment_intent: booking.stripe_payment_intent_id,
                    amount: Math.round(settlement.borrowerRefundAmount * 100),
                    reason: "requested_by_customer",
                    metadata: {
                        booking_id: bookingId,
                        resolution: "contest_window_expired_auto_settled",
                    },
                });
                stripeRefundId = refund.id;
            } catch (stripeErr: any) {
                console.warn(`[Auto-Settle] Stripe refund warning for ${bookingId}:`, stripeErr.message);
            }
        }

        // 2. Apply health score penalty (-25 points) to accused party
        const accused = booking.contest_details?.accused_party || 'lender';
        const atFaultCoId = accused === 'borrower' ? booking.borrower_company_id : booking.lender_company_id;
        const penaltyType = booking.contest_details?.claim_type === 'worker_no_show' ? 'No_Show' : 'Dismissed_For_Cause';

        if (atFaultCoId) {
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

            await insertHealthLedgerEntry(adminSupabase, {
                company_id: atFaultCoId,
                booking_id: bookingId,
                user_id: null,
                event_type: penaltyType,
                score_delta: -25,
                score_before: curScore,
                score_after: newScore,
                reason: "Contest window expired uncontested — auto-settled by system",
            });
        }

        // 3. Mark booking as Settled and clear contest deadline
        const { error: updateErr } = await adminSupabase.from('bookings').update({
            disruption_status: 'Settled',
            contest_deadline_at: null,
            contest_details: {
                ...booking.contest_details,
                settled_at: now.toISOString(),
                settlement_type: 'auto_settled_expiration',
                stripe_refund_id: stripeRefundId,
            },
            updated_at: now.toISOString(),
        }).eq('id', bookingId);

        if (updateErr) {
            throw updateErr;
        }

        // 4. Mark associated time entries as Verified so they transition out of pending
        try {
            await adminSupabase.from('time_entries').update({
                status: 'Verified',
                verified_at: now.toISOString(),
                updated_at: now.toISOString(),
            }).eq('booking_id', bookingId);
        } catch (teErr) {
            console.warn(`[Auto-Settle] Time entry update note for ${bookingId}:`, teErr);
        }

        return {
            bookingId,
            success: true,
            stripeRefundId,
        };
    } catch (err: any) {
        console.error(`[Auto-Settle] Failed to auto-settle booking ${bookingId}:`, err);
        return {
            bookingId,
            success: false,
            error: err.message,
        };
    }
}

/**
 * Sweeps all bookings stuck in Pending_Contest whose contest_deadline_at <= NOW()
 * and auto-executes settlement.
 */
export async function sweepExpiredContests(adminSupabase: SupabaseClient): Promise<AutoSettleResult[]> {
    const now = new Date().toISOString();

    const { data: expiredBookings, error } = await adminSupabase
        .from('bookings')
        .select('*')
        .eq('disruption_status', 'Pending_Contest')
        .lte('contest_deadline_at', now);

    if (error || !expiredBookings || expiredBookings.length === 0) {
        return [];
    }

    const results: AutoSettleResult[] = [];
    for (const booking of expiredBookings) {
        const result = await autoSettleExpiredBooking(adminSupabase, booking);
        results.push(result);
    }

    return results;
}
