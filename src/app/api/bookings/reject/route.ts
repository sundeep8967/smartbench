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

        if (booking.status?.toLowerCase() !== 'pending') {
            return NextResponse.json({ error: "Only Pending bookings can be rejected" }, { status: 400 });
        }

        // Verify User is Admin of Lender Company
        const { data: membership, error: memberErr } = await supabase
            .from('company_members')
            .select('roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.lender_company_id)
            .single();

        const rolesArray = membership && membership.roles 
            ? (membership.roles as string[]).map(r => r.toLowerCase()) 
            : [];
        const isLenderAuthorized = membership?.status === 'Active' &&
            (rolesArray.includes('admin') || rolesArray.includes('superadmin') || rolesArray.includes('manager'));
        if (memberErr || !membership || !isLenderAuthorized) {
            return NextResponse.json({ error: "Forbidden: Only active Lender Admins or Managers can reject bookings" }, { status: 403 });
        }

        // Cancel Stripe Payment if exists
        if (booking.stripe_payment_intent_id) {
            try {
                await stripe.paymentIntents.cancel(booking.stripe_payment_intent_id);
            } catch (stripeErr: any) {
                console.error("Stripe cancel error:", stripeErr);
                return NextResponse.json({ error: `Failed to cancel payment: ${stripeErr.message}` }, { status: 400 });
            }
        }

        // Update Booking Status
        const adminSupabase = await createAdminClient();
        const { error: updateErr } = await adminSupabase
            .from('bookings')
            .update({ status: 'Cancelled' })
            .eq('id', bookingId);

        if (updateErr) throw updateErr;

        // Insert Audit Log
        // @ts-ignore: audit_logs might not be in database.types.ts yet
        await adminSupabase.from('audit_logs').insert({
            user_id: user.id,
            action: 'BOOKING_LENDER_REJECTED',
            entity_type: 'booking',
            entity_id: bookingId,
            details: { previous_status: 'Pending', new_status: 'Cancelled' }
        });

        // Notify Borrower Company Admins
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

            for (const admin of admins) {
                await adminSupabase.from('notifications').insert({
                    user_id: admin.user_id,
                    title: 'Booking Declined',
                    message: `${lenderCompany?.name || 'The lending company'} has declined your booking request.`,
                    type: 'warning',
                    read: false,
                    action_url: '/app/bookings'
                });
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
