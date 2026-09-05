import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { getStatutoryRider } from "@/lib/services/agreements";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    try {
        const { bookingId } = await params;
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);
        if (!member?.company_id) {
            return NextResponse.json({ error: "No active company context" }, { status: 403 });
        }

        const roles = (member.roles as unknown as string[]) || [];
        const isSuperAdmin = roles.some(r => r.toLowerCase() === 'superadmin');

        // Query booking details with joined relations
        const { data: bookingData, error: bookingErr } = await supabase
            .from('bookings')
            .select(`
                *,
                borrower_company:companies!bookings_borrower_company_id_fkey(id, name, contact_email, contact_phone, address, city, state, zip),
                lender_company:companies!bookings_lender_company_id_fkey(id, name, contact_email, contact_phone, address, city, state, zip, stripe_account_id),
                worker:users!bookings_worker_id_fkey(id, full_name, email),
                project:projects(id, name, address, city, state, zip)
            `)
            .eq('id', bookingId)
            .maybeSingle();

        if (bookingErr || !bookingData) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const booking = bookingData as any;

        // Check company access permissions
        const isBorrower = booking.borrower_company_id === member.company_id;
        const isLender = booking.lender_company_id === member.company_id;

        if (!isBorrower && !isLender && !isSuperAdmin) {
            return NextResponse.json({ error: "Access denied to this receipt" }, { status: 403 });
        }

        const viewerRole = isBorrower ? 'BORROWER' : isLender ? 'LENDER' : 'SUPERADMIN';
        const projectState = booking.project?.state || booking.borrower_company?.state || 'MN';
        const statutory = getStatutoryRider(projectState);

        // Calculate hours and amounts
        const totalAmountCents = Number(booking.total_amount || 0);
        const serviceFeeCents = Number(booking.service_fee_amount || 0);
        const lenderPayoutCents = Number(booking.worker_payout_amount || (totalAmountCents - serviceFeeCents));

        const startDate = new Date(booking.start_date);
        const endDate = new Date(booking.end_date);
        const daysCount = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);
        const estimatedDailyHours = 8;
        const totalHours = Math.round(totalAmountCents / (Number(booking.all_inclusive_billing_rate || booking.hourly_rate || 50) * 100)) || (daysCount * estimatedDailyHours);

        // Fetch approved or completed overtime requests for this booking
        const { data: otRequests } = await supabase
            .from('overtime_requests')
            .select('*')
            .eq('booking_id', bookingId)
            .in('status', ['Approved', 'Completed']);

        let otTotalCents = 0;
        let otServiceFeeCents = 0;
        let otLenderPayoutCents = 0;

        const overtimeLineItems = (otRequests || []).map((ot: any) => {
            const amountCents = Number(ot.total_amount_cents || 0);
            const feeCents = Number(ot.service_fee_amount_cents || Math.round(amountCents * 0.3));
            const payoutCents = Number(ot.worker_payout_amount_cents || (amountCents - feeCents));

            otTotalCents += amountCents;
            otServiceFeeCents += feeCents;
            otLenderPayoutCents += payoutCents;

            return {
                id: ot.id,
                shiftDate: ot.shift_date,
                hours: Number(ot.requested_hours || 0),
                rate: Number(ot.overtime_rate || 0).toFixed(2),
                totalAmount: (amountCents / 100).toFixed(2),
                serviceFee: (feeCents / 100).toFixed(2),
                lenderPayout: (payoutCents / 100).toFixed(2),
                paymentStatus: ot.payment_status,
                status: ot.status,
            };
        });

        const combinedTotalAmountCents = totalAmountCents + otTotalCents;
        const combinedServiceFeeCents = serviceFeeCents + otServiceFeeCents;
        const combinedLenderPayoutCents = lenderPayoutCents + otLenderPayoutCents;

        const receiptData = {
            bookingId: booking.id,
            receiptNumber: isBorrower ? `INV-SB-${booking.id.slice(0, 8).toUpperCase()}` : `REM-SB-${booking.id.slice(0, 8).toUpperCase()}`,
            issueDate: booking.created_at || new Date().toISOString(),
            status: booking.status,
            viewerRole,
            receiptType: isBorrower ? 'BORROWER_INVOICE' : 'LENDER_REMITTANCE',
            
            paymentDetails: {
                stripePaymentIntentId: booking.stripe_payment_intent_id || 'pi_confirmed',
                stripeTransferId: booking.stripe_transfer_id || null,
                paymentStatus: 'PAID',
                paidAt: booking.created_at,
            },

            borrower: {
                name: booking.borrower_company?.name || 'Borrowing Contractor',
                email: booking.borrower_company?.contact_email || '',
                phone: booking.borrower_company?.contact_phone || '',
                address: booking.borrower_company?.address || '',
                city: booking.borrower_company?.city || '',
                state: booking.borrower_company?.state || 'MN',
                zip: booking.borrower_company?.zip || '',
            },

            lender: {
                name: booking.lender_company?.name || 'Lending Contractor',
                email: booking.lender_company?.contact_email || '',
                phone: booking.lender_company?.contact_phone || '',
                address: booking.lender_company?.address || '',
                city: booking.lender_company?.city || '',
                state: booking.lender_company?.state || 'MN',
                zip: booking.lender_company?.zip || '',
                stripeAccountId: booking.lender_company?.stripe_account_id || null,
            },

            dispatchedWorker: {
                name: booking.worker?.full_name || 'Dispatched Personnel',
                role: (booking.role_snapshot as any)?.trade || (booking.role_snapshot as any)?.specialty || 'Skilled Tradesperson',
            },

            project: {
                name: booking.project?.name || 'Commercial Construction Project',
                address: booking.project?.address || 'Site Address',
                city: booking.project?.city || '',
                state: booking.project?.state || 'MN',
                zip: booking.project?.zip || '',
            },

            schedule: {
                startDate: booking.start_date,
                endDate: booking.end_date,
                totalDays: daysCount,
                estimatedHours: totalHours,
            },

            overtimeLineItems,

            financials: {
                // Regular and Overtime breakdown
                regularLaborAmount: (totalAmountCents / 100).toFixed(2),
                overtimeLaborAmount: (otTotalCents / 100).toFixed(2),

                // Borrower viewpoint
                hourlyRate: Number(booking.all_inclusive_billing_rate || booking.hourly_rate || (totalAmountCents / totalHours / 100)).toFixed(2),
                subtotalAmount: (combinedTotalAmountCents / 100).toFixed(2),
                platformFeeAmount: (combinedServiceFeeCents / 100).toFixed(2),
                taxAmount: '0.00', // B2B Employee Secondments are non-taxable labor services
                totalPaidAmount: (combinedTotalAmountCents / 100).toFixed(2),

                // Lender viewpoint
                lenderGrossRate: Number(booking.marketplace_hourly_rate || (lenderPayoutCents / totalHours / 100)).toFixed(2),
                lenderGrossAmount: (combinedLenderPayoutCents / 100).toFixed(2),
                platformFeeDeduction: (combinedServiceFeeCents / 100).toFixed(2),
                lenderNetPayout: (combinedLenderPayoutCents / 100).toFixed(2),
            },

            statutoryFramework: {
                state: projectState,
                doctrine: statutory.doctrine,
                riderSummary: statutory.riderText,
            }
        };

        return NextResponse.json(receiptData);
    } catch (err: any) {
        console.error('[Receipt API Error]:', err);
        return NextResponse.json({ error: err.message || "Failed to generate receipt" }, { status: 500 });
    }
}
