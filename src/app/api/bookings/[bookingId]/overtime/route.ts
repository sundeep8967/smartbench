import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { calculateServiceFee } from "@/lib/services/billing";
import { releasePayoutForTimeEntry } from "@/lib/services/payout";

/**
 * GET /api/bookings/[bookingId]/overtime
 *
 * Checks if the lending company allows overtime, retrieves the worker's
 * overtime rate, and returns any overtime requests for today's shift.
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    const { bookingId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 1. Fetch booking with lender company policies
    const { data: booking, error: bookingErr } = await supabase
        .from('bookings')
        .select(`
            id,
            start_date,
            end_date,
            status,
            worker_id,
            borrower_company_id,
            lender_company_id,
            ot_terms_snapshot,
            lender_company:companies!bookings_lender_company_id_fkey(
                id,
                name,
                ot_rate_type,
                ot_rule_daily,
                ot_rule_weekly,
                ot_rule_weekend
            )
        `)
        .eq('id', bookingId)
        .single();

    if (bookingErr || !booking) {
        return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    const lender = (booking as any).lender_company;
    const lenderAllowsOt = lender?.ot_rate_type === 'Custom_Rate';

    // 2. Fetch worker's configured rates
    const { data: workerRate } = await supabase
        .from('worker_rates')
        .select('hourly_rate, overtime_rate')
        .eq('worker_id', booking.worker_id)
        .eq('company_id', booking.lender_company_id)
        .maybeSingle();

    const hourlyRate = workerRate?.hourly_rate ? Number(workerRate.hourly_rate) : 0;
    const overtimeRate = workerRate?.overtime_rate
        ? Number(workerRate.overtime_rate)
        : hourlyRate > 0
            ? Number((hourlyRate * 1.5).toFixed(2))
            : 0;

    // 3. Fetch today's regular timesheet for this booking/worker
    const todayStr = new Date().toISOString().split('T')[0];
    const { data: todayTimesheet } = await supabase
        .from('time_entries')
        .select('id, clock_in, clock_out, break_start, break_end, total_break_minutes, status, project_photo_url, is_overtime')
        .eq('booking_id', bookingId)
        .gte('clock_in', `${todayStr}T00:00:00+00:00`)
        .order('clock_in', { ascending: false })
        .limit(1)
        .maybeSingle();

    // 4. Fetch today's overtime requests for this booking
    const { data: requests, error: reqErr } = await supabase
        .from('overtime_requests')
        .select('*')
        .eq('booking_id', bookingId)
        .eq('shift_date', todayStr)
        .order('created_at', { ascending: false });

    if (reqErr) {
        console.error("Error fetching overtime requests:", reqErr);
    }

    const isLastOrOnlyDay = todayStr >= booking.end_date || booking.start_date === booking.end_date;

    return NextResponse.json({
        booking_id: booking.id,
        allows_overtime: lenderAllowsOt,
        lender_company_name: lender?.name,
        hourly_rate: hourlyRate,
        overtime_rate: overtimeRate,
        is_last_or_only_day: isLastOrOnlyDay,
        payment_method_type: isLastOrOnlyDay ? 'Card_Full_Charge' : 'Escrow_Authorization',
        requests: requests || [],
        today_timesheet: todayTimesheet || null,
    });
}

/**
 * POST /api/bookings/[bookingId]/overtime
 *
 * Borrower initiates an overtime request specifying requested_hours.
 * Enforces that the lending company has activated Overtime.
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    const { bookingId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const member = await getTenantContext(supabase, user.id);
    if (!member) {
        return NextResponse.json({ error: "No active company affiliation" }, { status: 403 });
    }

    // Role check: superadmin, admin, supervisor, manager
    const roles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
    const qualifies = roles.some(r => ['superadmin', 'admin', 'supervisor', 'manager'].includes(r.toLowerCase()));
    if (!qualifies) {
        return NextResponse.json({ error: "Only administrators and supervisors can request overtime." }, { status: 403 });
    }

    const body = await request.json();
    const requestedHours = Number(body.requested_hours);
    const notes = typeof body.notes === 'string' ? body.notes.trim() : null;

    if (!requestedHours || isNaN(requestedHours) || requestedHours <= 0 || requestedHours > 16) {
        return NextResponse.json({ error: "Requested hours must be between 0.5 and 16." }, { status: 400 });
    }

    const adminSupabase = await createAdminClient();

    // 1. Fetch booking with borrower and lender info
    const { data: booking, error: bookingErr } = await adminSupabase
        .from('bookings')
        .select(`
            id,
            start_date,
            end_date,
            status,
            worker_id,
            borrower_company_id,
            lender_company_id,
            borrower_company:companies!bookings_borrower_company_id_fkey(id, name, stripe_customer_id),
            lender_company:companies!bookings_lender_company_id_fkey(id, name, ot_rate_type)
        `)
        .eq('id', bookingId)
        .single();

    if (bookingErr || !booking) {
        return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // Must match borrower company
    if (booking.borrower_company_id !== member.company_id) {
        return NextResponse.json({ error: "Access denied. Booking belongs to another company." }, { status: 403 });
    }

    // Booking must be active or confirmed
    if (!['Active', 'Confirmed'].includes(booking.status)) {
        return NextResponse.json({ error: `Cannot request overtime for booking in '${booking.status}' status.` }, { status: 400 });
    }

    // 2. Enforce: Lending Company must have activated Overtime
    const lenderCompany = (booking as any).lender_company;
    if (lenderCompany?.ot_rate_type !== 'Custom_Rate') {
        return NextResponse.json({
            error: "The lending company has not enabled Overtime for this worker. Overtime requests cannot be initiated."
        }, { status: 400 });
    }

    // 3. Look up worker's rate
    const { data: workerRate } = await adminSupabase
        .from('worker_rates')
        .select('hourly_rate, overtime_rate')
        .eq('worker_id', booking.worker_id)
        .eq('company_id', booking.lender_company_id)
        .maybeSingle();

    const hourlyRate = workerRate?.hourly_rate ? Number(workerRate.hourly_rate) : 0;
    const overtimeRate = workerRate?.overtime_rate
        ? Number(workerRate.overtime_rate)
        : hourlyRate > 0
            ? Number((hourlyRate * 1.5).toFixed(2))
            : 0;

    if (overtimeRate <= 0) {
        return NextResponse.json({ error: "Worker does not have a valid overtime rate configured." }, { status: 400 });
    }

    // 4. Calculate financials using standard platform fees
    const totalAmountCents = Math.round(requestedHours * overtimeRate * 100);
    const fees = calculateServiceFee(totalAmountCents);

    // 5. Determine Payment Strategy:
    //    Last day or only day: Card_Full_Charge
    //    Future scheduled date with escrow: Escrow_Authorization
    const todayStr = new Date().toISOString().split('T')[0];
    const isLastOrOnlyDay = todayStr >= booking.end_date || booking.start_date === booking.end_date;
    const paymentMethodType = isLastOrOnlyDay ? 'Card_Full_Charge' : 'Escrow_Authorization';

    // 6. Automatically Approve Current Shift Timesheet & Release Regular Payout
    let approvedTimesheetId: string | null = null;
    let regularShiftPayoutSuccess = false;

    const { data: regularEntry } = await adminSupabase
        .from('time_entries')
        .select('id, status, clock_in, clock_out')
        .eq('booking_id', booking.id)
        .eq('user_id', booking.worker_id)
        .gte('clock_in', `${todayStr}T00:00:00+00:00`)
        .order('clock_in', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (regularEntry) {
        approvedTimesheetId = regularEntry.id;
        if (regularEntry.status !== 'Verified') {
            const nowISO = new Date().toISOString();
            await adminSupabase
                .from('time_entries')
                .update({
                    status: 'Verified',
                    verified_at: nowISO,
                    verified_by: user.id,
                    updated_at: nowISO,
                })
                .eq('id', regularEntry.id);

            // Release payment for the original shift
            try {
                const payoutRes = await releasePayoutForTimeEntry(regularEntry.id);
                regularShiftPayoutSuccess = payoutRes.success;
                if (!payoutRes.success) {
                    console.error(`Automatic payout release failed for time entry ${regularEntry.id}:`, payoutRes.error);
                }
            } catch (payoutErr) {
                console.error(`Error in releasePayoutForTimeEntry for ${regularEntry.id}:`, payoutErr);
            }
        } else {
            regularShiftPayoutSuccess = true;
        }
    }

    // 7. Insert Overtime Request
    const { data: newRequest, error: insertErr } = await adminSupabase
        .from('overtime_requests')
        .insert({
            booking_id: booking.id,
            worker_id: booking.worker_id,
            borrower_company_id: booking.borrower_company_id,
            requested_by: user.id,
            shift_date: todayStr,
            requested_hours: requestedHours,
            hourly_rate: hourlyRate,
            overtime_rate: overtimeRate,
            total_amount_cents: totalAmountCents,
            service_fee_amount_cents: fees.serviceFee,
            worker_payout_amount_cents: fees.workerPayout,
            status: 'Pending_Worker_Approval',
            payment_status: 'Pending',
            payment_method_type: paymentMethodType,
            notes: notes ? `[Timesheet ${approvedTimesheetId ? `Approved: ${approvedTimesheetId}` : 'None'}] ${notes}` : (approvedTimesheetId ? `Timesheet Approved: ${approvedTimesheetId}` : null),
        })
        .select()
        .single();

    if (insertErr || !newRequest) {
        console.error("Error creating overtime request:", insertErr);
        return NextResponse.json({ error: insertErr?.message || "Failed to create overtime request" }, { status: 500 });
    }

    // 8. Send In-App Notification to Worker
    try {
        await adminSupabase.from('notifications').insert({
            user_id: booking.worker_id,
            title: "Timesheet Approved & Overtime Requested ⏱️",
            message: `${(member as any).company?.name || 'Borrowing Company'} approved your shift timesheet and requested ${requestedHours} hour(s) of overtime.`,
            type: 'info',
            read: false,
            action_url: '/app/time-clock',
        });
    } catch (notifyErr) {
        console.error("Failed to notify worker of overtime request:", notifyErr);
    }

    return NextResponse.json({
        success: true,
        overtime_request: newRequest,
        timesheet_approved: !!approvedTimesheetId,
        timesheet_id: approvedTimesheetId,
        regular_payout_released: regularShiftPayoutSuccess,
        message: "Regular shift timesheet approved and overtime request submitted to worker.",
    }, { status: 201 });
}
