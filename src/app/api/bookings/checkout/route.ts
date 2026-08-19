
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { calculateServiceFee } from "@/lib/services/billing";
import { sendBookingApprovalRequestEmail } from "@/lib/services/mail";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const body = await request.json();
    const { paymentMethodId, bookingType = 'Short-Term', projectId } = body;

    if (!paymentMethodId) {
        return NextResponse.json({ error: "paymentMethodId is required" }, { status: 400 });
    }

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 1. Get Borrower Company & OT Terms
    const { data: member } = await supabase
        .from('company_members')
        .select(`
            company_id,
            company:companies(
                name,
                ot_rate_type,
                ot_rule_daily,
                ot_rule_weekend,
                ot_rule_weekly
            )
        `)
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .eq('is_primary_company', true)
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });


    try {
        // 2. Fetch Cart Items
        const { data: cartItems, error: cartError } = await supabase
            .from('cart_items')
            .select(`
                *,
                employee:users!worker_id(full_name)
            `)
            .eq('borrower_company_id', member.company_id);

        if (cartError) throw cartError;
        if (!cartItems || cartItems.length === 0) {
            return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
        }

        // 3. Process each item into a booking
        const bookingsToInsert = [];
        let totalCartAmountCents = 0;

        const adminSupabase = await createAdminClient();
        const employeeIds = cartItems.map(item => item.worker_id);
        const { data: workerAvailability, error: availError } = await adminSupabase
            .from('worker_availability')
            .select('worker_id, company_id')
            .in('worker_id', employeeIds)
            .eq('is_active', true);

        if (availError) throw availError;

        const workerCompanyMap = new Map();
        workerAvailability?.forEach(w => workerCompanyMap.set(w.worker_id, w.company_id));

        // Fetch Insurance Policies for Borrower and all Lender Companies
        const lenderCompanyIds = Array.from(new Set(
            (workerAvailability || [])
                .map((w: any) => w.company_id as string)
                .filter(Boolean)
        ));
        const allCompaniesToCheck = [...lenderCompanyIds, member.company_id];
        const { data: insurancePolicies, error: insError } = await adminSupabase
            .from('insurance_policies')
            .select('*')
            .in('company_id', allCompaniesToCheck)
            .eq('is_active', true);

        if (insError) throw insError;

        // Find the maximum end date across all cart items connected to these lenders
        let maxEndDate = new Date();
        for (const item of cartItems) {
            const itemEnd = new Date(item.end_date);
            if (itemEnd > maxEndDate) {
                maxEndDate = itemEnd;
            }
        }

        // 3-Day Gate: Insurance must be valid for the entire booking + 3 calendar days safety buffer
        const requiredValidUntil = new Date(maxEndDate);
        requiredValidUntil.setDate(requiredValidUntil.getDate() + 3);

        // Validate Insurance for Borrower and Lenders
        for (const companyId of allCompaniesToCheck) {
            const policies = insurancePolicies?.filter(p => p.company_id === companyId) || [];
            const hasGL = policies.some(p => (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && new Date(p.expiration_date) > requiredValidUntil);
            const hasWC = policies.some(p => (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation') && (p.is_self_certified_by_lender || new Date(p.expiration_date) > requiredValidUntil));

            if (!hasGL || !hasWC) {
                console.log("Validation Failed:", { companyId, isBorrower: companyId === member.company_id, policies, requiredValidUntil });
                const isBorrower = companyId === member.company_id;
                const missingType = !hasGL ? 'General Liability' : 'Workers\' Compensation';
                const dateStr = requiredValidUntil.toLocaleDateString();
                
                return NextResponse.json({
                    error: isBorrower 
                        ? `Your company must have an active ${missingType} policy valid through the end of this booking (until ${dateStr}). Please update your insurance settings.`
                        : `Your booking cannot proceed because a lending company's ${missingType} policy lacks coverage through the required booking period (validity required until ${dateStr}). Please contact them or try a different employee.`
                }, { status: 400 });
            }
        }

        const skippedEmployees: string[] = [];
        for (const item of cartItems) {
            const lenderCompanyId = workerCompanyMap.get(item.worker_id);
            if (!lenderCompanyId) {
                const name = (item as any).employee?.full_name || item.worker_id;
                skippedEmployees.push(name);
                continue;
            }

            const start = new Date(item.start_date);
            const end = new Date(item.end_date);
            const diffTime = Math.abs(end.getTime() - start.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
            const estimatedHours = diffDays * 8;

            const totalAmountCents = Math.round(item.hourly_rate * 100 * estimatedHours);
            const fees = calculateServiceFee(totalAmountCents);

            totalCartAmountCents += fees.totalAmount;

            const otTermsSnapshot = {
                ot_rate_type: (member as any).company?.ot_rate_type || '1.5x',
                ot_rule_daily: (member as any).company?.ot_rule_daily || false,
                ot_rule_weekend: (member as any).company?.ot_rule_weekend || false,
                ot_rule_weekly: (member as any).company?.ot_rule_weekly !== false, // default true
            };

            const booking: any = {
                project_id: item.project_id || projectId,
                worker_id: item.worker_id,
                borrower_company_id: member.company_id,
                lender_company_id: lenderCompanyId,
                start_date: item.start_date,
                end_date: item.end_date,
                status: 'Pending',
                payment_type: 'Credit Card',
                currency_code: 'USD',
                total_amount: fees.totalAmount,
                service_fee_amount: fees.serviceFee,
                worker_payout_amount: fees.workerPayout,
                booking_type: bookingType,
                ot_terms_snapshot: otTermsSnapshot,
                // Shift times — copied from cart item if borrower set them during cart review
                ...((item as any).shift_start_time ? { shift_start_time: (item as any).shift_start_time } : {}),
                ...((item as any).shift_end_time ? { shift_end_time: (item as any).shift_end_time } : {}),
            };

            bookingsToInsert.push(booking);
        }

        if (bookingsToInsert.length === 0) {
            const reason = skippedEmployees.length > 0 
                ? ` The following employees are not associated with an active lender company: ${skippedEmployees.join(', ')}`
                : " No valid bookings could be created.";
            return NextResponse.json({ error: reason }, { status: 400 });
        }

        // 4. Get Borrower's Stripe Customer ID
        const { data: companyData } = await (supabase
            .from('companies')
            .select('stripe_customer_id')
            .eq('id', member.company_id)
            .single() as any);

        if (!companyData?.stripe_customer_id) {
            return NextResponse.json({ error: "Borrower company lacks a Stripe setup." }, { status: 400 });
        }

        // 5. Create PaymentIntent to hold funds in Escrow
        const paymentIntent = await stripe.paymentIntents.create({
            amount: totalCartAmountCents,
            currency: 'usd',
            customer: companyData.stripe_customer_id,
            payment_method: paymentMethodId,
            confirm: true,
            capture_method: 'manual', // Hold Escrow
            description: `SmartBench Escrow for ${bookingsToInsert.length} booking(s)`,
            return_url: `${process.env.NEXT_PUBLIC_SITE_URL}/app/bookings`, // Unused since off_session
            off_session: true, // We have the card on file and user is present but elements auth was via SetupIntent earlier or directly. Wait, if we use setupintent, off_session is true. If they just entered it, confirm: true might require redirect unless off_session. We'll use off_session: true to force MIT flow. 
        });

        // 6. Append payment intent to all bookings
        bookingsToInsert.forEach(b => {
            b.stripe_payment_intent_id = paymentIntent.id;
        });

        // 6. Insert Bookings
        const { error: insertError } = await adminSupabase
            .from('bookings')
            .insert(bookingsToInsert);

        if (insertError) throw insertError;

        // 8. Clear Cart
        const { error: clearError } = await supabase
            .from('cart_items')
            .delete()
            .eq('borrower_company_id', member.company_id);

        if (clearError) {
            console.error("Failed to clear cart after booking:", clearError);
        }

        // 9. Notify Lender Admins
        try {
            const borrowerName = (member as any).company?.name || 'A company';
            const { data: lenderAdmins } = await adminSupabase
                .from('company_members')
                .select(`
                    company_id,
                    roles,
                    user:users!user_id(email, full_name, id)
                `)
                .in('company_id', lenderCompanyIds)
                .eq('status', 'Active');

            for (const lenderId of lenderCompanyIds) {
                const lenderBookings = bookingsToInsert.filter(b => b.lender_company_id === lenderId);
                if (lenderBookings.length === 0) continue;
                
                const admins = lenderAdmins?.filter(a => a.company_id === lenderId && (a.roles as string[])?.map(r => r.toLowerCase()).includes('admin')) || [];
                for (const admin of admins) {
                    const adminUser = (admin as any).user;

                    // In-app Notification
                    if (adminUser?.id) {
                        await adminSupabase.from('notifications').insert({
                            user_id: adminUser.id,
                            title: 'New Booking Request',
                            message: `${borrowerName} has requested to book ${lenderBookings.length} of your employee(s).`,
                            type: 'info',
                            read: false,
                            action_url: '/app/bookings'
                        });
                    }

                    // Email Notification
                    if (adminUser?.email) {
                        await sendBookingApprovalRequestEmail({
                            adminEmail: adminUser.email,
                            adminName: adminUser.full_name || 'Admin',
                            borrowerCompanyName: borrowerName,
                            workerCount: lenderBookings.length,
                        });
                    }
                }
            }
        } catch (emailErr) {
            console.error("Failed to send lender approval emails:", emailErr);
        }

        return NextResponse.json({ success: true, count: bookingsToInsert.length });

    } catch (error: any) {
        console.error("Checkout error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
