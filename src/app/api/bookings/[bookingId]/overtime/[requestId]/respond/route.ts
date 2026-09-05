import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";

/**
 * POST /api/bookings/[bookingId]/overtime/[requestId]/respond
 *
 * Worker approves or rejects the overtime request.
 * Upon worker approval:
 * - If last or only day of booking: Card is charged in full immediately (capture_method: automatic).
 * - If future date in escrow: Card hold is authorized (capture_method: manual).
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string; requestId: string }> }
) {
    const { bookingId, requestId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { action } = body;

    if (!action || !['approve', 'reject'].includes(action)) {
        return NextResponse.json({ error: "Action must be 'approve' or 'reject'." }, { status: 400 });
    }

    const adminSupabase = await createAdminClient();

    // 1. Fetch the overtime request
    const { data: otRequest, error: otErr } = await adminSupabase
        .from('overtime_requests')
        .select(`
            *,
            booking:bookings!overtime_requests_booking_id_fkey(
                id,
                start_date,
                end_date,
                borrower_company_id,
                lender_company_id,
                borrower_company:companies!bookings_borrower_company_id_fkey(
                    id,
                    name,
                    stripe_customer_id
                )
            )
        `)
        .eq('id', requestId)
        .eq('booking_id', bookingId)
        .single();

    if (otErr || !otRequest) {
        return NextResponse.json({ error: "Overtime request not found." }, { status: 404 });
    }

    // 2. Validate the acting user is the assigned worker
    if (otRequest.worker_id !== user.id) {
        return NextResponse.json({ error: "Only the assigned worker can respond to this overtime request." }, { status: 403 });
    }

    // 3. Must be pending approval
    if (otRequest.status !== 'Pending_Worker_Approval') {
        return NextResponse.json({
            error: `Overtime request has already been ${otRequest.status.toLowerCase()}.`
        }, { status: 400 });
    }

    // 4. Handle Rejection
    if (action === 'reject') {
        const { data: updated, error: updateErr } = await adminSupabase
            .from('overtime_requests')
            .update({
                status: 'Rejected',
                updated_at: new Date().toISOString(),
            })
            .eq('id', requestId)
            .select()
            .single();

        if (updateErr) {
            return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        // Notify supervisor
        try {
            await adminSupabase.from('notifications').insert({
                user_id: otRequest.requested_by,
                title: "Overtime Declined ❌",
                message: `Worker declined the ${otRequest.requested_hours}h overtime request for today's shift.`,
                type: 'warning',
                read: false,
                action_url: '/app/bookings',
            });
        } catch (notifyErr) {
            console.error("Failed to notify supervisor of overtime rejection:", notifyErr);
        }

        return NextResponse.json({
            success: true,
            status: 'Rejected',
            message: "Overtime request was declined.",
            overtime_request: updated,
        });
    }

    // 5. Handle Approval & Payment Processing
    const borrowerCompany = (otRequest.booking as any)?.borrower_company;
    const stripeCustomerId = borrowerCompany?.stripe_customer_id;

    let stripePaymentIntentId: string | null = null;
    let paymentStatus = 'Pending';

    if (stripeCustomerId) {
        try {
            // Find borrower payment method
            const customer = await stripe.customers.retrieve(stripeCustomerId);
            let paymentMethodId = (customer as any).invoice_settings?.default_payment_method
                || (customer as any).default_source;

            if (!paymentMethodId) {
                const pms = await stripe.paymentMethods.list({
                    customer: stripeCustomerId,
                    type: 'card',
                    limit: 1,
                });
                paymentMethodId = pms.data[0]?.id;
            }

            if (!paymentMethodId) {
                return NextResponse.json({
                    error: "Borrowing company does not have an active payment card on file. Please notify the supervisor."
                }, { status: 400 });
            }

            // Dual payment processing rule:
            // Case A: Card_Full_Charge -> Last day or only day -> charge immediately in full
            // Case B: Escrow_Authorization -> Future dates scheduled -> authorize hold now, finalize on timesheet
            const isFullCharge = otRequest.payment_method_type === 'Card_Full_Charge';

            const paymentIntent = await stripe.paymentIntents.create({
                amount: otRequest.total_amount_cents,
                currency: 'usd',
                customer: stripeCustomerId,
                payment_method: paymentMethodId,
                confirm: true,
                capture_method: isFullCharge ? 'automatic' : 'manual',
                off_session: true,
                description: isFullCharge
                    ? `SmartBench Overtime Full Charge (${otRequest.requested_hours}h) for Booking ${bookingId.slice(0, 8)}`
                    : `SmartBench Overtime Escrow Authorization (${otRequest.requested_hours}h) for Booking ${bookingId.slice(0, 8)}`,
            });

            stripePaymentIntentId = paymentIntent.id;
            paymentStatus = isFullCharge ? 'Captured' : 'Authorized';

        } catch (stripeError: any) {
            console.error("Stripe overtime payment processing failed:", stripeError);
            return NextResponse.json({
                error: `Payment processing failed: ${stripeError.message || "Card could not be charged or authorized."}`
            }, { status: 402 });
        }
    } else {
        return NextResponse.json({
            error: "Borrowing company lacks a Stripe customer account. Overtime cannot be processed."
        }, { status: 400 });
    }

    // 6. Update Overtime Request to Approved
    const nowISO = new Date().toISOString();
    const { data: approvedRequest, error: approveErr } = await adminSupabase
        .from('overtime_requests')
        .update({
            status: 'Approved',
            approved_at: nowISO,
            payment_status: paymentStatus,
            stripe_payment_intent_id: stripePaymentIntentId,
            updated_at: nowISO,
        })
        .eq('id', requestId)
        .select()
        .single();

    if (approveErr) {
        console.error("Failed to update overtime request to Approved:", approveErr);
        return NextResponse.json({ error: approveErr.message }, { status: 500 });
    }

    // 7. Notify Borrower Supervisor
    try {
        await adminSupabase.from('notifications').insert({
            user_id: otRequest.requested_by,
            title: "Overtime Approved! ✅",
            message: `Worker approved ${otRequest.requested_hours}h overtime. Payment has been ${paymentStatus.toLowerCase()}.`,
            type: 'success',
            read: false,
            action_url: '/app/bookings',
        });
    } catch (notifyErr) {
        console.error("Failed to notify supervisor of overtime approval:", notifyErr);
    }

    return NextResponse.json({
        success: true,
        status: 'Approved',
        payment_status: paymentStatus,
        message: `Overtime approved successfully (${paymentStatus === 'Captured' ? 'Charged in full' : 'Authorized in escrow'}).`,
        overtime_request: approvedRequest,
    });
}
