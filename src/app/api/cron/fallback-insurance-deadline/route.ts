import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { computeDropDeadDeadline } from "@/lib/services/sla";
import Stripe from "stripe";

/**
 * GET /api/cron/fallback-insurance-deadline
 *
 * Spec: Booking & SLA Timers.md — Part 2 & Summary Item 3
 *
 * Fallback Mode Background Job:
 * For bookings created in Fallback Mode (where insurance was deferred):
 * 1. Checks if the secondary COI is still unapproved / missing.
 * 2. Computes the Drop-Dead Deadline: [Shift Start Time] - [Worker Same-Day Notice Requirement].
 * 3. If now >= Drop-Dead Deadline and insurance is not approved:
 *    - Auto-cancels the booking.
 *    - Applies the late cancellation penalty: Retains the minimum_billable_hours charge
 *      from the Borrowing Company, and pays it out to the Lending Company.
 *    - Releases the remaining escrow balance back to the Borrowing Company.
 *
 * Protected by VERCEL_CRON_SECRET.
 */

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function GET(req: NextRequest) {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.VERCEL_CRON_SECRET;
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminDb = createServiceClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const now = new Date();
    const results = { checked: 0, autoCancelled: 0, penaltiesApplied: 0, errors: 0 };

    try {
        // Fetch active bookings requiring secondary insurance that are still pending insurance approval
        const { data: fallbackBookings, error: fetchErr } = await adminDb
            .from('bookings')
            .select(`
                id,
                worker_id,
                borrower_company_id,
                lender_company_id,
                start_date,
                end_date,
                shift_start_time,
                marketplace_hourly_rate,
                total_amount,
                service_fee_amount,
                worker_payout_amount,
                acord_fallback_penalty_hours_snapshot,
                stripe_payment_intent_id,
                status,
                insurance_status,
                worker:worker_profiles(same_day_notice_hours),
                lender_company:companies!bookings_lender_company_id_fkey(acord_fallback_penalty_hours, min_billable_hours, stripe_account_id)
            `)
            .in('status', ['Confirmed', 'Pending'])
            .eq('insurance_status', 'Pending_Verification');

        if (fetchErr) {
            console.error('[Fallback Insurance Cron] Fetch error:', fetchErr);
            return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        }

        for (const booking of (fallbackBookings || [])) {
            results.checked++;
            try {
                const shiftStartTimeStr = booking.shift_start_time || "07:00:00";
                const shiftDateStr = booking.start_date; // YYYY-MM-DD
                const shiftStartUTC = new Date(`${shiftDateStr}T${shiftStartTimeStr}Z`);

                const noticeHours = Number((booking.worker as any)?.same_day_notice_hours ?? 0.5);
                const dropDeadDeadline = computeDropDeadDeadline(shiftStartUTC, noticeHours);

                // Check if we have passed the Drop-Dead Deadline
                if (now >= dropDeadDeadline) {
                    console.log(`[Fallback Insurance Cron] Booking ${booking.id} hit Drop-Dead Deadline at ${dropDeadDeadline.toISOString()}. Auto-cancelling.`);

                    // 1. Calculate Configured ACORD Certificate Penalty Hours
                    // Priority: snapshot on booking -> lender company config -> fallback 4 hours
                    const configuredPenaltyHours = Number(
                        booking.acord_fallback_penalty_hours_snapshot ??
                        (booking.lender_company as any)?.acord_fallback_penalty_hours ??
                        4
                    );

                    const rate = Number((booking as any).marketplace_hourly_rate ?? 0);
                    const totalAmountCents = Number(booking.total_amount || 0); // gross escrow hold in cents
                    const serviceFeeAmountCents = Number(
                        booking.service_fee_amount ??
                        Math.round(totalAmountCents * 0.30)
                    ); // SmartBench platform fee in cents

                    // Calculate total booking hours to ensure penalty NEVER exceeds booking duration
                    let totalBookingHours = 8;
                    if (rate > 0) {
                        const totalLaborCents = Math.max(0, totalAmountCents - serviceFeeAmountCents);
                        totalBookingHours = Math.max(1, Math.round(totalLaborCents / (rate * 100)));
                    } else if (booking.start_date && booking.end_date) {
                        const start = new Date(booking.start_date);
                        const end = new Date(booking.end_date);
                        const diffDays = Math.max(1, Math.ceil(Math.abs(end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
                        totalBookingHours = diffDays * 8;
                    }

                    // Rule: Penalty should never exceed the amount of hours of the Booking
                    const effectivePenaltyHours = Math.min(configuredPenaltyHours, totalBookingHours);

                    // Penalty labor payout to lender in cents
                    const penaltyLaborCents = rate > 0 ? Math.round(effectivePenaltyHours * rate * 100) : 0;

                    // Rule: Borrower is also responsible for paying the full SmartBench Fee for the original booking
                    const totalDeductionCents = penaltyLaborCents + serviceFeeAmountCents;
                    const refundAmountCents = Math.max(0, totalAmountCents - totalDeductionCents);

                    // 2. Stripe: Partial refund (release remaining escrow balance minus labor penalty and SmartBench platform fee)
                    if (booking.stripe_payment_intent_id) {
                        try {
                            if (refundAmountCents > 0) {
                                await stripe.refunds.create({
                                    payment_intent: booking.stripe_payment_intent_id,
                                    amount: refundAmountCents,
                                    reason: 'requested_by_customer',
                                });
                            }
                            results.penaltiesApplied++;
                        } catch (stripeErr: any) {
                            console.error(`[Fallback Insurance Cron] Stripe refund/penalty error for booking ${booking.id}:`, stripeErr.message);
                        }
                    }

                    // 3. Auto-cancel the booking in DB with penalty record
                    // Total penalty amount recorded covers the labor penalty plus retained SmartBench fee
                    const totalPenaltyAmountDollars = totalDeductionCents / 100;
                    await adminDb.from('bookings').update({
                        status: 'Cancelled',
                        cancellation_reason: 'Fallback Mode: Missing ACORD Certificate Past Drop-Dead Deadline',
                        cancelled_at: now.toISOString(),
                        penalty_amount: totalPenaltyAmountDollars,
                    }).eq('id', booking.id);

                    // 4. Notify both Borrower and Lender
                    await adminDb.from('notifications').insert([
                        {
                            user_id: booking.borrower_company_id,
                            title: '🚨 Booking Auto-Cancelled: ACORD Certificate Deadline Missed',
                            message: `Booking ${booking.id} was auto-cancelled because your ACORD Certificate was not provided before the ${dropDeadDeadline.toLocaleTimeString()} deadline. An ACORD default penalty of ${effectivePenaltyHours} hours labor ($${(penaltyLaborCents / 100).toFixed(2)}) plus the full SmartBench platform fee ($${(serviceFeeAmountCents / 100).toFixed(2)}) was retained.`,
                            type: 'error',
                            read: false,
                        },
                        {
                            user_id: booking.lender_company_id,
                            title: 'ℹ️ Booking Cancelled & ACORD Penalty Awarded',
                            message: `Booking ${booking.id} was auto-cancelled due to borrower ACORD certificate default. Penalty compensation of ${effectivePenaltyHours} hours ($${(penaltyLaborCents / 100).toFixed(2)}) has been credited to your account.`,
                            type: 'info',
                            read: false,
                        }
                    ]);

                    results.autoCancelled++;
                }
            } catch (itemErr: any) {
                console.error(`[Fallback Insurance Cron] Error processing booking ${booking.id}:`, itemErr.message);
                results.errors++;
            }
        }

        await adminDb.from('system_logs').insert({
            level: 'info',
            service: 'fallback_insurance_deadline',
            message: `Fallback insurance cron completed: checked=${results.checked}, autoCancelled=${results.autoCancelled}, penaltiesApplied=${results.penaltiesApplied}, errors=${results.errors}`,
        });

        return NextResponse.json({ success: true, ...results, timestamp: now.toISOString() });
    } catch (err: any) {
        console.error('[Fallback Insurance Cron] Top-level error:', err.message);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
