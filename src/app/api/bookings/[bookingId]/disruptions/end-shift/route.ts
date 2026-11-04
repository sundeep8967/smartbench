import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { calculateMidShiftDisruption, computeRates, DisruptionType, validateCancellationReason } from "@/lib/services/cancellation-policy";
import { stripe } from "@/lib/stripe";
import { sendDisruptionContestNotification } from "@/lib/services/disruption-notification";

export const dynamic = 'force-dynamic';

/**
 * POST /api/bookings/[bookingId]/disruptions/end-shift
 *
 * Implements Mid-Shift Early Departure & Disruptions (§12.3 & §15.2):
 * - Convenience / Job Finished (§12.3.1): Borrower pays 100% actual + <12h% unworked. Instant settlement if worker agrees.
 * - Dismissed For Cause (§12.3.2): Borrower pays actual - Lender penalty (<12h% unworked). Triggers 4-Hour Hold.
 * - Trial Period Rejection (§12.2): Full refund, $0 lender, fee waived.
 * - Weather Conditions (§12.3.4 & §9.3): Pay actual worked, 97% refund on unworked hours.
 * - Worker Walked Off (§12.3.3): Borrower pays actual - Lender penalty. Triggers 4-Hour Hold.
 * - On-Site Injury (§12.3.4): Worker paid actual, Borrower receives 97% refund on unworked hours.
 * - Jobsite Hazard (§15.2): No-fault event.
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    try {
        const { bookingId } = await params;
        const body = await request.json();
        const {
            reason_code,
            actual_hours_worked = 0,
            scheduled_hours = 8,
            notes,
            photo_url,
            cause_sub_reason,
            worker_agreed = false,
        } = body;

        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const member = await getTenantContext(supabase, user.id);
        if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

        const adminSupabase = await createAdminClient();

        // Fetch booking
        const { data: rawBooking, error: bErr } = await adminSupabase
            .from('bookings')
            .select('*')
            .eq('id', bookingId)
            .single();

        if (bErr || !rawBooking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }
        const booking = rawBooking as any;

        const isBorrower = member.company_id === booking.borrower_company_id;
        const isLender = member.company_id === booking.lender_company_id;
        const isDispatchedWorker = booking.worker_id === user.id;

        if (!isBorrower && !isLender && !isDispatchedWorker) {
            return NextResponse.json({ error: "Forbidden: Not a party to this booking" }, { status: 403 });
        }

        // Validate reason code
        const validationRole = isBorrower ? 'borrower' : isLender ? 'lender' : 'employee';
        // Map disruption reason code
        const disruptionType: DisruptionType = 
            reason_code === 'convenience_job_finished' ? 'convenience_job_finished'
            : reason_code === 'supervisor_dismissed_me_without_app' ? 'convenience_job_finished'
            : reason_code === 'supervisor_no_show' ? 'convenience_job_finished'
            : reason_code === 'dismissed_for_cause' ? 'dismissed_for_cause'
            : reason_code === 'trial_period_rejection' ? 'trial_period_rejection'
            : reason_code === 'weather_conditions' ? 'weather_conditions'
            : reason_code === 'worker_walked_off' ? 'worker_walked_off'
            : reason_code === 'convenience_leaving_early' ? 'worker_walked_off'
            : reason_code === 'injury_safety_incident' ? 'injury_safety_incident'
            : reason_code === 'unsafe_working_conditions' ? 'jobsite_hazard_equipment_failure'
            : reason_code === 'jobsite_hazard_or_equipment_failure' ? 'jobsite_hazard_equipment_failure'
            : 'worker_walked_off';

        // Load tier
        let tier = booking.cancellation_tier_snapshot;
        if (!tier) {
            const { data: lenderCo } = await adminSupabase
                .from('companies')
                .select('cancellation_tier_id, cancellation_tiers(*)')
                .eq('id', booking.lender_company_id)
                .maybeSingle();
            tier = (lenderCo as any)?.cancellation_tiers;
        }

        if (!tier) {
            tier = {
                name: 'Level 2',
                tier_level: 2,
                fee_pct_lt_12h: 50,
                fee_pct_12_24h: 50,
                fee_pct_24_48h: 0,
                fee_pct_48_72h: 0,
                fee_pct_gt_72h: 0,
            };
        }

        const ehr = Number(booking.worker_payout_amount ? (booking.worker_payout_amount / 100) / (scheduled_hours || 8) : 30);
        const rates = computeRates(ehr, 0, 0);

        const settlement = calculateMidShiftDisruption({
            rates,
            scheduledHours: Number(scheduled_hours) || 8,
            actualHoursWorked: Number(actual_hours_worked) || 0,
            tier,
            type: disruptionType,
            workerAgreed: Boolean(worker_agreed),
        });

        const now = new Date();
        const contestDeadline = settlement.requiresFourHourHold
            ? new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString()
            : null;

        // Auto clock out any active/open time entries for this worker on this booking
        if (booking.worker_id) {
            const autoApprovalAt = new Date(now.getTime() + 4 * 60 * 60 * 1000);
            await adminSupabase
                .from('time_entries')
                .update({
                    clock_out: now.toISOString(),
                    status: 'Pending_Verification',
                    auto_approval_at: autoApprovalAt.toISOString(),
                    updated_at: now.toISOString(),
                })
                .eq('booking_id', bookingId)
                .eq('user_id', booking.worker_id)
                .is('clock_out', null);
        }

        // If not holding, execute Stripe refund if borrower refund is due
        let stripeRefundId: string | null = null;
        if (!settlement.requiresFourHourHold && settlement.borrowerRefundAmount > 0 && booking.stripe_payment_intent_id) {
            try {
                const refund = await stripe.refunds.create({
                    payment_intent: booking.stripe_payment_intent_id,
                    amount: Math.round(settlement.borrowerRefundAmount * 100),
                    reason: "requested_by_customer",
                    metadata: {
                        booking_id: bookingId,
                        disruption_type: disruptionType,
                    },
                });
                stripeRefundId = refund.id;
            } catch (stripeErr: any) {
                console.warn(`Stripe refund error on disruption: ${stripeErr.message}`);
            }
        }

        // Update booking disruption status
        await adminSupabase.from('bookings').update({
            disruption_status: settlement.requiresFourHourHold ? 'Pending_Contest' : 'Settled',
            contest_deadline_at: contestDeadline,
            contest_details: {
                reason_code,
                notes,
                photo_url,
                cause_sub_reason,
                settlement,
                reported_by: user.id,
            },
            updated_at: now.toISOString(),
        }).eq('id', bookingId);

        // Notify accused party leadership if 4-hour contest window is active
        if (settlement.requiresFourHourHold && contestDeadline) {
            const accused = ['dismissed_for_cause', 'worker_walked_off'].includes(reason_code) ? 'lender' : 'borrower';
            await sendDisruptionContestNotification({
                adminSupabase,
                bookingId,
                claimType: reason_code,
                accusedParty: accused,
                borrowerCompanyId: booking.borrower_company_id,
                lenderCompanyId: booking.lender_company_id,
                contestDeadlineIso: contestDeadline,
                claimedByUserId: user.id,
            });
        }

        // Apply health score penalty if immediate
        if (!settlement.requiresFourHourHold && settlement.healthPenaltyLender !== 'Neutral') {
            // Apply immediately to lender
            const { data: coData } = await adminSupabase
                .from('companies')
                .select('account_health_score')
                .eq('id', booking.lender_company_id)
                .maybeSingle();

            const curScore = Number((coData as any)?.account_health_score ?? 100);
            const delta = settlement.healthPenaltyLender === 'Dismissed_For_Cause' ? -25 : -15;
            const newScore = Math.max(0, Math.min(100, curScore + delta));

            await (adminSupabase as any).from('companies').update({
                account_health_score: newScore,
            }).eq('id', booking.lender_company_id);

            await (await import('@/lib/services/health-ledger')).insertHealthLedgerEntry(adminSupabase, {
                company_id: booking.lender_company_id,
                booking_id: bookingId,
                user_id: booking.worker_id,
                event_type: settlement.healthPenaltyLender,
                score_delta: delta,
                score_before: curScore,
                score_after: newScore,
                reason: notes || reason_code,
            });
        }

        return NextResponse.json({
            success: true,
            booking_id: bookingId,
            disruption_type: disruptionType,
            settlement,
            requires_four_hour_hold: settlement.requiresFourHourHold,
            contest_deadline_at: contestDeadline,
            stripe_refund_id: stripeRefundId,
        });

    } catch (err: any) {
        console.error("Disruption end-shift error:", err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
