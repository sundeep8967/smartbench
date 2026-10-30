import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";

/**
 * POST /api/bookings/cancel
 *
 * Cancellation flow with refund logic (Epic 6.4):
 * - fault = "lender": 100% full refund (including service fee)
 * - fault = "borrower":
 *     - Trial period waiver (CEO policy): if cancellation is within the lender's configured
 *       trial window (trial_policy_snapshot) AND this is the first booking between this
 *       borrower company and this worker → full refund, platform fee waived by SmartBench.
 *       Stripe retains its processing fee (Stripe does not refund that on refunds).
 *     - 24hr+ notice (no trial) → full refund
 *     - <24hr notice (no trial) → retain service fee as penalty
 *
 * Body: { booking_id, fault: "borrower" | "lender", reason?: string }
 */
export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json();
        const { booking_id, fault, reason, reason_code, evidence } = body;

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

        const borrowerRoles = ((borrowerMembership?.roles as string[]) || []).map((r: string) => r.toLowerCase());
        const isBorrowerAdminOrManager = borrowerMembership?.status === 'Active' &&
            borrowerRoles.some(r => ['admin', 'superadmin', 'manager'].includes(r));

        const lenderRoles = ((lenderMembership?.roles as string[]) || []).map((r: string) => r.toLowerCase());
        const isLenderAdmin = lenderMembership?.status === 'Active' &&
            lenderRoles.some(r => ['admin', 'superadmin', 'manager'].includes(r));

        // Lenders may only cancel Long-Term bookings via the statutory Recall Right
        const isLongTerm = booking.booking_type?.toLowerCase().includes('long');
        if (!isBorrowerAdminOrManager && !(isLenderAdmin && isLongTerm)) {
            return NextResponse.json(
                { error: "Forbidden: Only borrower admins and managers can cancel bookings. Lenders may Reject Pending bookings, or use the statutory Recall Right for Long-Term placements." },
                { status: 403 }
            );
        }

        const cancelledByLender = !isBorrowerAdminOrManager && isLenderAdmin;

        // Determine refund amount based on fault and notice period
        const now = new Date();
        const startDate = new Date(booking.start_date);
        const hoursUntilStart = (startDate.getTime() - now.getTime()) / (1000 * 60 * 60);
        const totalAmountCents = Number(booking.total_amount) || 0;
        const serviceFeeAmountCents = Number(booking.service_fee_amount) || 0;

        let refundAmountCents = 0;
        let refundReason = "";
        let stripeRefundId: string | null = null;
        const adminSupabase = await createAdminClient();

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
                // ── Trial Period Fee Waiver (CEO policy) ──────────────────────────────
                // If the borrower is sending the worker back within the lender's configured
                // trial window AND this is the first booking between this borrower company
                // and this worker, SmartBench waives the platform fee entirely.
                // The borrower receives a full refund; Stripe retains its processing fee
                // automatically (Stripe does not refund the payment processing fee on refunds).
                const trialPolicySnapshot: string = booking.trial_policy_snapshot || 'None';

                // Map policy value → trial duration in minutes
                const trialMinutesMap: Record<string, number> = {
                    'None':       0,
                    '30_Minutes': 30,
                    '1_Hour':     60,
                    '1.5_Hours':  90,
                    '2_Hours':    120,
                    '3_Hours':    180,
                    '4_Hours':    240,
                };
                const trialDurationMinutes = trialMinutesMap[trialPolicySnapshot] ?? 0;

                let isWithinTrialWindow = false;
                if (trialDurationMinutes > 0) {
                    // Look up the worker's clock-in time for this booking (first time_entry)
                    const adminSupabaseForTrial = await createAdminClient();
                    const { data: firstClockIn } = await (adminSupabaseForTrial
                        .from('time_entries') as any)
                        .select('clock_in')
                        .eq('booking_id', booking_id)
                        .not('clock_in', 'is', null)
                        .order('clock_in', { ascending: true })
                        .limit(1)
                        .maybeSingle();

                    if (firstClockIn?.clock_in) {
                        const clockInTime = new Date(firstClockIn.clock_in);
                        const minutesSinceClockIn = (now.getTime() - clockInTime.getTime()) / (1000 * 60);
                        isWithinTrialWindow = minutesSinceClockIn <= trialDurationMinutes;
                    }
                }

                // Check if this is the first booking between this borrower company and this worker
                let isFirstBooking = false;
                if (isWithinTrialWindow) {
                    const adminSupabaseForHistory = await createAdminClient();
                    const { data: priorBookings } = await (adminSupabaseForHistory
                        .from('bookings') as any)
                        .select('id')
                        .eq('worker_id', booking.worker_id)
                        .eq('borrower_company_id', booking.borrower_company_id)
                        .in('status', ['Confirmed', 'Active', 'Completed'])
                        .neq('id', booking_id)
                        .limit(1);
                    isFirstBooking = !priorBookings || priorBookings.length === 0;
                }

                if (isWithinTrialWindow && isFirstBooking) {
                    // ✅ Trial waiver applies — full refund, platform fee waived by SmartBench
                    refundAmountCents = totalAmountCents;
                    refundReason = `Trial period cancellation (within ${trialDurationMinutes}-minute window, first booking with this worker) — platform fee waived. Full refund issued. Stripe processing fee retained by Stripe.`;
                } else if (reason_code === 'weather_related') {
                    // Spec §9 & §12.3.4: Metric-Neutral Weather Waiver (97% Shift Refund for borrower, Stripe retains ~3% processing fee)
                    const processingFeeCents = Math.round(totalAmountCents * 0.03);
                    refundAmountCents = Math.max(0, totalAmountCents - processingFeeCents);
                    refundReason = `Weather cancellation waiver applied (Spec §9) — 97% refund issued ($${(refundAmountCents / 100).toFixed(2)}), platform penalty waived.`;
                } else {
                    // Fetch tier if available on booking snapshot or lender company
                    let tierConfig: any = booking.cancellation_tier_snapshot;
                    if (!tierConfig && booking.lender_company_id) {
                        try {
                            const query = adminSupabase
                                .from('companies')
                                .select('cancellation_tier_id, cancellation_tiers(*)');
                            if (query && typeof query.eq === 'function') {
                                const eqQuery = query.eq('id', booking.lender_company_id);
                                const { data: lenderCo } = typeof eqQuery?.maybeSingle === 'function' ? await eqQuery.maybeSingle() : { data: null };
                                tierConfig = (lenderCo as any)?.cancellation_tiers;
                            }
                        } catch {
                            tierConfig = null;
                        }
                    }

                    if (tierConfig) {
                        // Compute tiered fee percentage
                        let feePercentage = 0;
                        if (hoursUntilStart < 12) feePercentage = tierConfig.fee_pct_lt_12h ?? 50;
                        else if (hoursUntilStart < 24) feePercentage = tierConfig.fee_pct_12_24h ?? 0;
                        else if (hoursUntilStart < 48) feePercentage = tierConfig.fee_pct_24_48h ?? 0;
                        else if (hoursUntilStart < 72) feePercentage = tierConfig.fee_pct_48_72h ?? 0;
                        else feePercentage = tierConfig.fee_pct_gt_72h ?? 0;

                        if (feePercentage > 0) {
                            const penaltyCents = Math.round((feePercentage / 100) * totalAmountCents);
                            refundAmountCents = Math.max(0, totalAmountCents - penaltyCents);
                            refundReason = `Borrower late cancellation (${feePercentage}% tier penalty) — refunded $${(refundAmountCents / 100).toFixed(2)}`;
                        } else if (hoursUntilStart >= 24) {
                            // 0% tier window with 24h+ notice -> full refund
                            refundAmountCents = totalAmountCents;
                            refundReason = "Borrower cancellation with 24h+ notice — full refund issued";
                        } else {
                            // <24h with 0% tier: retain service fee baseline
                            refundAmountCents = Math.max(0, totalAmountCents - serviceFeeAmountCents);
                            refundReason = `Borrower cancellation <24h before start — service fee retained ($${(serviceFeeAmountCents / 100).toFixed(2)})`;
                        }
                    } else if (hoursUntilStart >= 24) {
                        // Standard: 24+ hours notice → full refund
                        refundAmountCents = totalAmountCents;
                        refundReason = "Borrower cancellation with 24h+ notice — full refund issued";
                    } else {
                        // Standard: <24 hours → retain service fee as penalty
                        refundAmountCents = Math.max(0, totalAmountCents - serviceFeeAmountCents);
                        refundReason = `Borrower cancellation <24h before start — service fee retained ($${(serviceFeeAmountCents / 100).toFixed(2)})`;
                    }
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

        // Apply Account Health Score deductions (§8) (Except for Weather Waivers and Trial Waivers which are Metric-Neutral §9)
        if (booking.status?.toLowerCase() !== 'pending' && fault && reason_code !== 'weather_related') {
            const atFaultCompanyId = fault === 'borrower' ? booking.borrower_company_id : booking.lender_company_id;
            const isLate = hoursUntilStart < 24;
            const penaltyType = isLate ? 'Late_Cancellation' : 'Early_Cancellation';
            const delta = isLate ? -15 : -5;

            try {
                const query = adminSupabase.from('companies').select('account_health_score').eq('id', atFaultCompanyId);
                const { data: coData } = typeof query.maybeSingle === 'function' ? await query.maybeSingle() : { data: null };

                const curScore = Number((coData as any)?.account_health_score ?? 100);
                const newScore = Math.max(0, Math.min(100, curScore + delta));

                await (adminSupabase as any).from('companies').update({
                    account_health_score: newScore,
                }).eq('id', atFaultCompanyId);

                await (await import('@/lib/services/health-ledger')).insertHealthLedgerEntry(adminSupabase, {
                    company_id: atFaultCompanyId,
                    booking_id,
                    user_id: user.id,
                    event_type: penaltyType,
                    score_delta: delta,
                    score_before: curScore,
                    score_after: newScore,
                    reason: reason || refundReason,
                });
            } catch (healthErr: any) {
                console.warn("Health score update skipped:", healthErr.message);
            }
        }

        // Update booking status to Cancelled
        // Use admin client to bypass RLS — bookings table has no UPDATE policy.
        // Authorization has already been verified above (membership check).
        const { error: updateError } = await adminSupabase
            .from("bookings")
            .update({
                status: "Cancelled",
                cancelled_at: now.toISOString(),
                cancelled_by: user.id,
                cancellation_reason: reason || refundReason,
            })
            .eq("id", booking_id);

        if (updateError) {
            return NextResponse.json({ error: updateError.message }, { status: 500 });
        }

        // Auto clock out any active/open time entries for this booking so the worker
        // does not have an orphaned shift running indefinitely on their timeclock screen
        try {
            const autoApprovalAt = new Date(now.getTime() + 4 * 60 * 60 * 1000);
            await adminSupabase
                .from("time_entries")
                .update({
                    clock_out: now.toISOString(),
                    status: "Pending_Verification",
                    auto_approval_at: autoApprovalAt.toISOString(),
                    updated_at: now.toISOString(),
                    notes: reason ? `Booking cancelled: ${reason}` : `Booking cancelled by user.`,
                })
                .eq("booking_id", booking_id)
                .is("clock_out", null);
        } catch (timeEntryErr: any) {
            console.warn("Auto clock-out on cancellation skipped:", timeEntryErr.message);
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
