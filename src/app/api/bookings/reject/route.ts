import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const { bookingId } = await request.json();
        if (!bookingId) {
            return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
        }

        // Fetch Booking
        const { data: booking, error: bookingErr } = await supabase
            .from('bookings')
            .select('*')
            .eq('id', bookingId)
            .single();

        if (bookingErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const currentStatus = booking.status?.toLowerCase();
        const isWorker = booking.worker_id === user.id;

        // Verify User is either Dispatched Worker OR Admin/Manager of Lender Company
        const { data: membership } = await supabase
            .from('company_members')
            .select('roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.lender_company_id)
            .maybeSingle();

        const rolesArray = membership && membership.roles 
            ? (membership.roles as string[]).map(r => r.toLowerCase()) 
            : [];
        const isLenderAuthorized = membership?.status === 'Active' &&
            (rolesArray.includes('admin') || rolesArray.includes('superadmin') || rolesArray.includes('manager'));

        if (!isWorker && !isLenderAuthorized) {
            return NextResponse.json({ error: "Forbidden: Only the dispatched worker or active Lender Admins/Managers can decline bookings" }, { status: 403 });
        }

        const adminSupabase = await createAdminClient();

        // Check if worker has already signed dispatch
        const { data: workerAgreements } = await (adminSupabase
            .from('user_agreements') as any)
            .select('id, signer_role, agreement_type')
            .eq('booking_id', bookingId)
            .or('signer_role.eq.WORKER,signer_role.eq.LENDER_ADMIN_DUAL_CAPACITY,agreement_type.ilike.%Worker_Acceptance%')
            .limit(1);

        const workerHasAlreadyAccepted = (workerAgreements && workerAgreements.length > 0);

        // Check if worker has already clocked in / started shift
        const { data: activePunches } = await adminSupabase
            .from('time_entries')
            .select('id')
            .eq('booking_id', bookingId)
            .limit(1);

        const hasStartedShift = (activePunches && activePunches.length > 0);
        if (hasStartedShift) {
            return NextResponse.json({ 
                error: "Cannot decline a booking with active or recorded time punches. Please report a shift disruption instead." 
            }, { status: 400 });
        }

        // Validity check for statuses:
        // - Lender Admin can reject if status is 'pending'
        // - Worker can decline if status is 'pending' OR ('confirmed' / 'active' provided worker hasn't completed dispatch yet)
        if (isWorker) {
            if (['cancelled', 'completed'].includes(currentStatus)) {
                return NextResponse.json({ error: `Cannot decline a booking that is already ${currentStatus}` }, { status: 400 });
            }
            if (workerHasAlreadyAccepted) {
                return NextResponse.json({ 
                    error: "You have already accepted this dispatch. To cancel, please contact your lending company administrator." 
                }, { status: 400 });
            }
        } else {
            if (currentStatus !== 'pending') {
                return NextResponse.json({ error: "Only Pending bookings can be rejected by the lending company" }, { status: 400 });
            }
        }

        // Safe Multi-Booking Stripe Payment Handling:
        // If other pending or confirmed bookings share this PaymentIntent, do NOT cancel the entire PaymentIntent!
        // Cancelling the PaymentIntent would kill holds for all other companies.
        if (booking.stripe_payment_intent_id) {
            try {
                // Check PaymentIntent status in Stripe to see if it was captured or authorized
                const pi = await stripe.paymentIntents.retrieve(booking.stripe_payment_intent_id);

                if (pi.status === 'succeeded') {
                    // Payment was already captured (e.g. prior full confirmation).
                    // Issue a refund for this booking's specific amount.
                    const bookingAmountCents = Math.round(Number(booking.total_amount || 0));
                    if (bookingAmountCents > 0) {
                        await stripe.refunds.create({
                            payment_intent: booking.stripe_payment_intent_id,
                            amount: bookingAmountCents,
                            reason: 'requested_by_customer',
                            metadata: {
                                booking_id: bookingId,
                                reason: isWorker ? 'worker_declined_dispatch' : 'lender_admin_rejected_booking',
                            },
                        });
                    }
                } else if (pi.status === 'requires_capture') {
                    const { data: siblingBookings } = await adminSupabase
                        .from('bookings')
                        .select('id, status')
                        .eq('stripe_payment_intent_id', booking.stripe_payment_intent_id)
                        .neq('id', bookingId);

                    const activeSiblings = (siblingBookings || []).filter(
                        (b: any) => b.status?.toLowerCase() === 'pending' || b.status?.toLowerCase() === 'confirmed' || b.status?.toLowerCase() === 'active'
                    );

                    // If NO other active or pending bookings share this hold, safely cancel the PaymentIntent
                    if (activeSiblings.length === 0) {
                        await stripe.paymentIntents.cancel(booking.stripe_payment_intent_id);
                    } else {
                        console.log(`Preserving PaymentIntent ${booking.stripe_payment_intent_id} for ${activeSiblings.length} remaining active sibling booking(s).`);
                    }
                }
            } catch (stripeErr: any) {
                console.error("Stripe payment handling error on rejection:", stripeErr);
                // Do not block rejection if Stripe intent was already cancelled or captured
            }
        }

        // Update Booking Status
        const { error: updateErr } = await adminSupabase
            .from('bookings')
            .update({ status: 'Cancelled' })
            .eq('id', bookingId);

        if (updateErr) throw updateErr;

        // Insert Audit Log
        // @ts-ignore: audit_logs might not be in database.types.ts yet
        await adminSupabase.from('audit_logs').insert({
            user_id: user.id,
            action: isWorker ? 'BOOKING_WORKER_DECLINED' : 'BOOKING_LENDER_REJECTED',
            entity_type: 'booking',
            entity_id: bookingId,
            details: { previous_status: 'Pending', new_status: 'Cancelled', declined_by: isWorker ? 'worker' : 'lender_admin' }
        });

        // Notify Borrower Company Admins & Lender Admin (if declined by worker)
        try {
            const { data: lenderCompany } = await adminSupabase
                .from('companies')
                .select('name')
                .eq('id', booking.lender_company_id)
                .maybeSingle();

            const { data: borrowerAdmins } = await adminSupabase
                .from('company_members')
                .select('user_id, roles')
                .eq('company_id', booking.borrower_company_id)
                .eq('status', 'Active');

            const admins = (borrowerAdmins || []).filter(
                (m: any) => (m.roles as string[]).map((r: string) => r.toLowerCase()).includes('admin')
            );

            const declineMessage = isWorker 
                ? `The assigned worker has declined the booking request.`
                : `${lenderCompany?.name || 'The lending company'} has declined your booking request.`;

            for (const admin of admins) {
                await adminSupabase.from('notifications').insert({
                    user_id: admin.user_id,
                    title: 'Booking Declined',
                    message: declineMessage,
                    type: 'warning',
                    read: false,
                    action_url: '/app/bookings'
                });
            }

            // If declined by worker, also notify Lender Company Admins
            if (isWorker) {
                const { data: lenderAdmins } = await adminSupabase
                    .from('company_members')
                    .select('user_id, roles')
                    .eq('company_id', booking.lender_company_id)
                    .eq('status', 'Active');

                const lenderAdminMembers = (lenderAdmins || []).filter(
                    (m: any) => (m.roles as string[]).map((r: string) => r.toLowerCase()).includes('admin')
                );

                for (const lAdmin of lenderAdminMembers) {
                    await adminSupabase.from('notifications').insert({
                        user_id: lAdmin.user_id,
                        title: 'Worker Declined Booking',
                        message: `Worker has declined dispatch for booking #${bookingId.slice(0, 8)}. The booking was cancelled and payment authorization released.`,
                        type: 'warning',
                        read: false,
                        action_url: '/app/bookings'
                    });
                }
            }
        } catch (notifErr) {
            console.error('Failed to send booking rejection notification:', notifErr);
        }

        return NextResponse.json({ success: true, bookingId });
    } catch (error: any) {
        console.error("Booking rejection error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
