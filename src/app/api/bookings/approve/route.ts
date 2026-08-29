import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import Stripe from "stripe";
import { computeArtMinutes, SlaConfig } from "@/lib/services/sla";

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

        // Fetch booking with lender company settings
        const { data: booking, error: bookingErr } = await supabase
            .from('bookings')
            .select(`
                *,
                lender_company:companies!bookings_lender_company_id_fkey(
                    id, name, manager_delegation_id, delegate_employee_insurance_verification,
                    timezone, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end
                )
            `)
            .eq('id', bookingId)
            .single();

        if (bookingErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        if (booking.status?.toLowerCase() !== 'pending') {
            return NextResponse.json({ error: "Only Pending bookings can be approved" }, { status: 400 });
        }

        const lenderCompany = (booking as any).lender_company;

        // Verify authorization:
        // Allowed: active lender admin/manager/superadmin, OR the manager delegate,
        // OR the worker themselves if delegate_employee_insurance_verification is enabled.
        const { data: membership } = await supabase
            .from('company_members')
            .select('id, roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.lender_company_id)
            .maybeSingle();

        const rolesArray = membership && membership.roles 
            ? (membership.roles as string[]).map(r => r.toLowerCase()) 
            : [];
        const isLenderAdmin = membership?.status === 'Active' &&
            (rolesArray.includes('admin') || rolesArray.includes('superadmin') || rolesArray.includes('manager'));

        // Check if caller is the designated manager delegate
        const isManagerDelegate = lenderCompany?.manager_delegation_id &&
            membership?.id === lenderCompany.manager_delegation_id;

        // Check if caller is the worker and COI delegation is enabled
        const isWorker = booking.worker_id === user.id;
        const delegationEnabled = lenderCompany?.delegate_employee_insurance_verification === true;
        const isAuthorizedWorker = isWorker && delegationEnabled;

        if (!isLenderAdmin && !isManagerDelegate && !isAuthorizedWorker) {
            return NextResponse.json({ error: "Forbidden: Only active Lender Admins, the designated manager delegate, or the authorized worker can approve bookings" }, { status: 403 });
        }

        // Capture Stripe Payment if exists
        if (booking.stripe_payment_intent_id) {
            try {
                await stripe.paymentIntents.capture(booking.stripe_payment_intent_id);
            } catch (stripeErr: any) {
                console.error("Stripe capture error:", stripeErr);
                return NextResponse.json({ error: `Failed to capture payment: ${stripeErr.message}` }, { status: 400 });
            }
        }

        // Update Booking Status
        const adminSupabase = await createAdminClient();
        const now = new Date();
        const { error: updateErr } = await adminSupabase
            .from('bookings')
            .update({ status: 'Confirmed', updated_at: now.toISOString() })
            .eq('id', bookingId);

        if (updateErr) throw updateErr;

        // Update worker avg_response_time_minutes + total_requests (Spec §4.1 — quiet-hours-aware)
        try {
            const createdAt = new Date(booking.created_at ?? Date.now());
            const lc = (booking as any).lender_company;
            const slaConfig: SlaConfig = {
                businessHoursStart: lc?.business_hours_start?.slice(0,5) ?? '05:00',
                businessHoursEnd:   lc?.business_hours_end?.slice(0,5)   ?? '16:00',
                quietHoursStart:    lc?.quiet_hours_start?.slice(0,5)    ?? '20:00',
                quietHoursEnd:      lc?.quiet_hours_end?.slice(0,5)      ?? '05:00',
                timezone:           lc?.timezone ?? 'America/Chicago',
            };
            const responseMinutes = computeArtMinutes(slaConfig, createdAt, now);
            const { data: workerStats } = await (adminSupabase as any)
                .from('worker_profiles')
                .select('total_requests, avg_response_time_minutes')
                .eq('user_id', booking.worker_id)
                .maybeSingle();
            if (workerStats) {
                const ws = workerStats as any;
                const oldTotal = ws.total_requests || 0;
                const oldAvg = ws.avg_response_time_minutes;
                const newTotal = oldTotal + 1;
                const newAvg = oldAvg != null
                    ? ((oldAvg * oldTotal) + responseMinutes) / newTotal
                    : responseMinutes;
                // @ts-ignore: new columns not yet in generated types
                await (adminSupabase.from('worker_profiles') as any).update({
                    total_requests: newTotal,
                    avg_response_time_minutes: newAvg.toFixed(1),
                }).eq('user_id', booking.worker_id);
            }
        } catch (statsErr) {
            console.error('Failed to update worker response stats:', statsErr);
        }

        // Insert Audit Log
        // @ts-ignore: audit_logs might not be in database.types.ts yet
        await adminSupabase.from('audit_logs').insert({
            user_id: user.id,
            action: 'BOOKING_LENDER_APPROVED',
            entity_type: 'booking',
            entity_id: bookingId,
            details: { previous_status: 'Pending', new_status: 'Confirmed' }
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
                    title: 'Booking Approved! ✅',
                    message: `${lenderCompany?.name || 'The lending company'} has approved your booking request.`,
                    type: 'success',
                    read: false,
                    action_url: '/app/bookings'
                });
            }
        } catch (notifErr) {
            console.error('Failed to send booking approval notification:', notifErr);
        }

        return NextResponse.json({ success: true, bookingId });
    } catch (error: any) {
        console.error("Booking approval error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
