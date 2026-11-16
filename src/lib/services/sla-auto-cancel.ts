import { SupabaseClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
    apiVersion: "2023-10-16" as any,
});

export interface SlaSweepResult {
    bookingId: string;
    cancelled: boolean;
    stripeCancelled: boolean;
    error?: string;
}

/**
 * Sweeps all 'Pending' bookings whose sla_deadline_at <= NOW().
 * Cancels the booking, marks sla_timed_out = true, records cancellation_reason,
 * and releases any pending Stripe authorization hold.
 *
 * This guarantees real-time SLA enforcement upon GET /api/bookings even if
 * background cron runners are paused or delayed.
 */
export async function sweepExpiredSlaBookings(
    adminSupabase: SupabaseClient
): Promise<SlaSweepResult[]> {
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: expiredBookings, error: fetchErr } = await adminSupabase
        .from("bookings")
        .select("id, status, stripe_payment_intent_id, sla_deadline_at, lender_company_id, borrower_company_id, worker_id, start_date")
        .eq("status", "Pending")
        .not("sla_deadline_at", "is", null)
        .lte("sla_deadline_at", nowIso);

    if (fetchErr || !expiredBookings || expiredBookings.length === 0) {
        return [];
    }

    const results: SlaSweepResult[] = [];

    for (const booking of expiredBookings) {
        try {
            // 1. Atomically cancel booking
            const { error: updateErr } = await adminSupabase
                .from("bookings")
                .update({
                    status: "Cancelled",
                    sla_timed_out: true,
                    cancellation_reason: "SLA Response Window Expired",
                    updated_at: nowIso,
                })
                .eq("id", booking.id);

            if (updateErr) {
                results.push({ bookingId: booking.id, cancelled: false, stripeCancelled: false, error: updateErr.message });
                continue;
            }

            // 2. Release Stripe authorization hold if exists
            let stripeCancelled = false;
            if (booking.stripe_payment_intent_id && process.env.STRIPE_SECRET_KEY) {
                try {
                    await stripe.paymentIntents.cancel(booking.stripe_payment_intent_id);
                    stripeCancelled = true;
                } catch {
                    // Ignore if already cancelled or released
                }
            }

            // 3. Increment strikes on lender company for timing out (Legal.md §4)
            try {
                const { data: companyData } = await adminSupabase
                    .from("companies")
                    .select("strikes")
                    .eq("id", booking.lender_company_id)
                    .maybeSingle();

                const currentStrikes = Number((companyData as any)?.strikes ?? 0);
                await (adminSupabase as any)
                    .from("companies")
                    .update({ strikes: currentStrikes + 1 })
                    .eq("id", booking.lender_company_id);
            } catch {
                // Non-blocking strike update
            }

            results.push({
                bookingId: booking.id,
                cancelled: true,
                stripeCancelled,
            });
        } catch (err: any) {
            results.push({
                bookingId: booking.id,
                cancelled: false,
                stripeCancelled: false,
                error: err.message,
            });
        }
    }

    return results;
}
