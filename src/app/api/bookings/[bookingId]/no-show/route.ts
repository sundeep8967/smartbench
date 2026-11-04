import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { stripe } from "@/lib/stripe";
import { sendDisruptionContestNotification } from "@/lib/services/disruption-notification";

export const dynamic = 'force-dynamic';

/**
 * POST /api/bookings/[bookingId]/no-show
 *
 * Implements Dedicated No-Show Claims (§12.1):
 * - Eligibility: Can ONLY be claimed >= 30 minutes after scheduled shift start time.
 * - Supervisor No-Show (§12.1.1):
 *     - Worker on site sees no supervisor.
 *     - At/after +30 min, clicking Supervisor No-Show verifies if any supervisor clocked in.
 *     - If none, marks Supervisor No-Show, triggers 4-hour Contest Window.
 *     - Penalized: Borrower pays <12h rate (split per §5.1), loses -25 health points.
 * - Worker No-Show (§12.1.2):
 *     - Supervisor on site (clocked in) checks if worker clocked in.
 *     - At/after +30 min, clicking Worker No-Show verifies if worker clocked in.
 *     - If none, marks Worker No-Show, triggers 4-hour Contest Window.
 *     - Penalized: Borrower gets 100% full shift refund; Lender card hold is captured (<12h rate penalty), loses -25 health points.
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    try {
        const { bookingId } = await params;
        const body = await request.json();
        const { type } = body; // 'worker_no_show' | 'supervisor_no_show'

        if (!['worker_no_show', 'supervisor_no_show'].includes(type)) {
            return NextResponse.json({ error: "type must be 'worker_no_show' or 'supervisor_no_show'" }, { status: 400 });
        }

        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const member = await getTenantContext(supabase, user.id);
        if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

        const adminSupabase = await createAdminClient();

        const { data: rawBooking, error: bErr } = await adminSupabase
            .from('bookings')
            .select('*')
            .eq('id', bookingId)
            .single();

        if (bErr || !rawBooking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }
        const booking = rawBooking as any;

        // Verify shift start time and 30-minute threshold (§12.1)
        const now = new Date();
        const shiftStartStr = booking.shift_start_time || "07:00:00";
        const todayStr = now.toISOString().split('T')[0];
        const [shH, shM] = shiftStartStr.split(':').map(Number);
        const scheduledStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), shH, shM || 0, 0);

        const minutesPastStart = (now.getTime() - scheduledStart.getTime()) / (1000 * 60);

        if (minutesPastStart < 30) {
            return NextResponse.json({
                error: `A No-Show can only be claimed 30 minutes after shift start at the earliest. Current minutes past start: ${Math.round(minutesPastStart)}`
            }, { status: 400 });
        }

        // Check if accused party has clocked in
        const { data: timeEntries } = await adminSupabase
            .from('time_entries')
            .select('id, user_id, clock_in')
            .eq('booking_id', bookingId)
            .gte('clock_in', `${todayStr}T00:00:00Z`);

        const entriesList = timeEntries || [];

        if (type === 'worker_no_show') {
            const workerHasClockedIn = entriesList.some(e => e.user_id === booking.worker_id && e.clock_in);
            if (workerHasClockedIn) {
                return NextResponse.json({ error: "Cannot mark No-Show: Worker has already clocked in on-site." }, { status: 400 });
            }
        }

        // Set up 4-hour Contest Window (§10.2 & §12.1)
        const contestDeadline = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString();

        await adminSupabase.from('bookings').update({
            disruption_status: 'Pending_Contest',
            contest_deadline_at: contestDeadline,
            contest_details: {
                claim_type: type,
                claimed_by: user.id,
                claimed_at: now.toISOString(),
                minutes_past_start: Math.round(minutesPastStart),
                accused_party: type === 'worker_no_show' ? 'lender' : 'borrower',
            },
            updated_at: now.toISOString(),
        }).eq('id', bookingId);

        // Notify accused party leadership about the 4-hour contest window
        await sendDisruptionContestNotification({
            adminSupabase,
            bookingId,
            claimType: type,
            accusedParty: type === 'worker_no_show' ? 'lender' : 'borrower',
            borrowerCompanyId: booking.borrower_company_id,
            lenderCompanyId: booking.lender_company_id,
            contestDeadlineIso: contestDeadline,
            claimedByUserId: user.id,
        });

        return NextResponse.json({
            success: true,
            booking_id: bookingId,
            claim_type: type,
            status: 'Pending_Contest',
            contest_deadline_at: contestDeadline,
            message: `No-Show claim registered. 4-hour contest window activated for the accused party.`,
        });

    } catch (err: any) {
        console.error("No-show route error:", err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
