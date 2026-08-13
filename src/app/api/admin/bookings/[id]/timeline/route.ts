import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const { id: rawId } = await context.params;
        const supabase = await createClient();

        // 1. Verify Super Admin access (fixed: use 'roles' JSONB array, not 'role')
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { data: memberData } = await supabase
            .from('company_members')
            .select('roles')
            .eq('user_id', user.id)
            .eq('status', 'Active');

        const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
        const rolesLower = allRoles.map((r: string) => r.toLowerCase());
        const isSuperAdmin = rolesLower.some((r: string) => ["superadmin", "super_admin"].includes(r));
        const isDevAdmin = user.email?.endsWith('@smartbench.com') || user.email?.startsWith('sundeep8967') || false;

        if (!isSuperAdmin && !isDevAdmin) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // Use service role to bypass RLS for admin reads
        const adminDb = createAdminClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // 2. Resolve booking ID — support both full UUID and 8-char prefix
        let bookingId = rawId.trim().replace(/^#/, "");
        let booking: any = null;

        const isFullUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId);

        if (isFullUUID) {
            const { data } = await adminDb.from('bookings').select('*').eq('id', bookingId).maybeSingle();
            booking = data;
        } else {
            // Partial ID prefix — find matching booking
            const { data: allBookings } = await adminDb
                .from('bookings')
                .select('*')
                .order('created_at', { ascending: false });
            booking = (allBookings || []).find((b: any) => b.id.startsWith(bookingId.toLowerCase()));
            if (booking) bookingId = booking.id;
        }

        if (!booking) {
            return NextResponse.json({ error: "Booking not found. Try entering the full Booking ID." }, { status: 404 });
        }

        const events: any[] = [];

        events.push({
            id: `booking_created`,
            type: "creation",
            title: "Booking Created",
            description: `Booking #${booking.id.slice(0, 8)} was created.`,
            timestamp: booking.created_at,
            icon: "FilePlus",
            color: "blue"
        });

        if (booking.status === 'Cancelled') {
            events.push({
                id: `booking_cancelled`,
                type: "cancellation",
                title: "Booking Cancelled",
                description: `The booking was cancelled.`,
                timestamp: booking.cancelled_at || booking.updated_at || booking.created_at,
                icon: "XCircle",
                color: "red"
            });
        }

        // 3. Fetch Time Entries
        const { data: timeEntries } = await adminDb
            .from('time_entries')
            .select('*')
            .eq('booking_id', bookingId);

        if (timeEntries) {
            for (const te of timeEntries) {
                if (te.clock_in) {
                    events.push({
                        id: `te_${te.id}_clockin`,
                        type: "clock_in",
                        title: "Worker Clocked In",
                        description: `Worker started their shift.`,
                        timestamp: te.clock_in,
                        icon: "Play",
                        color: "green"
                    });
                }
                if (te.clock_out) {
                    events.push({
                        id: `te_${te.id}_clockout`,
                        type: "clock_out",
                        title: "Worker Clocked Out",
                        description: `Worker ended their shift.`,
                        timestamp: te.clock_out,
                        icon: "LogOut",
                        color: "orange"
                    });
                }
                if (te.verified_at) {
                    events.push({
                        id: `te_${te.id}_verified`,
                        type: "verified",
                        title: "Timesheet Verified",
                        description: te.verified_by ? `Timesheet was manually approved.` : `Timesheet was auto-approved by the system.`,
                        timestamp: te.verified_at,
                        icon: "CheckCircle2",
                        color: "emerald"
                    });
                }
                if (te.stripe_transfer_id && te.payout_released) {
                    events.push({
                        id: `te_${te.id}_payout`,
                        type: "payout",
                        title: "Payout Released",
                        description: `Funds transferred to lender (${te.stripe_transfer_id.slice(0, 10)}…).`,
                        timestamp: te.updated_at || te.verified_at,
                        icon: "DollarSign",
                        color: "purple"
                    });
                }
            }
        }

        // 4. Fetch Reviews
        const { data: reviews } = await (adminDb as any)
            .from('worker_reviews')
            .select('created_at, aggregate_rating')
            .eq('booking_id', bookingId);

        if (reviews) {
            for (const review of reviews) {
                events.push({
                    id: `review_${review.created_at}`,
                    type: "review",
                    title: "Review Submitted",
                    description: `Borrower submitted a ${review.aggregate_rating}-star rating.`,
                    timestamp: review.created_at,
                    icon: "Star",
                    color: "yellow"
                });
            }
        }

        // Newest first
        events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        return NextResponse.json({
            booking: {
                id: booking.id,
                status: booking.status,
                total_amount: booking.total_amount,
                start_date: booking.start_date,
            },
            timeline: events
        });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
