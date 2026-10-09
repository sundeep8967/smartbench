import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import TimeClockClient from "./TimeClockClient";

export default async function TimeClockPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) redirect("/login");

    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) {
        return (
            <div className="flex items-center justify-center py-16">
                <p className="text-text-secondary">You must be affiliated with an active company to track time.</p>
            </div>
        );
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Parallel fetch: active shift, recent shifts, today's booking
    const [activeShiftRes, recentShiftsRes, bookingRes] = await Promise.all([
        supabase
            .from('time_entries')
            .select('*, project:projects(name)')
            .eq('user_id', user.id)
            .eq('status', 'Active')
            .is('clock_out', null)
            .order('clock_in', { ascending: false })
            .limit(1)
            .maybeSingle(),

        supabase
            .from('time_entries')
            .select('*, project:projects(name)')
            .eq('user_id', user.id)
            .not('clock_out', 'is', null)
            .gte('clock_in', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
            .order('clock_in', { ascending: false })
            .limit(10),

        // Find today's active/confirmed booking for this worker.
        // Primary: booking dates include today.
        supabase
            .from('bookings')
            .select('id, start_date, end_date, status, lender_company_id, insurance_status, shift_start_time, shift_end_time, project:projects(id, name, address)')
            .eq('worker_id', user.id)
            .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
            .lte('start_date', todayStr)
            .gte('end_date', todayStr)
            .order('start_date', { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);

    // Fallback: if no booking found for today BUT the worker has an active time_entry
    // linked to a booking (e.g. shift started on a previous date), fetch that booking
    // so the worker can still clock out.
    let resolvedBookingRes = bookingRes;
    if (!bookingRes.data && activeShiftRes.data?.booking_id) {
        const { data: linkedBooking } = await supabase
            .from('bookings')
            .select('id, start_date, end_date, status, lender_company_id, insurance_status, shift_start_time, shift_end_time, project:projects(id, name, address)')
            .eq('id', activeShiftRes.data.booking_id)
            .maybeSingle();
        if (linkedBooking) {
            resolvedBookingRes = { data: linkedBooking, error: null } as any;
        }
    }

    console.log("=== resolvedBookingRes.data ===", JSON.stringify(resolvedBookingRes.data, null, 2));

    let todayTimeEntry = null;
    let breakPolicy = null;
    let lenderCompanyName: string | null = null;
    let todayOvertimeRequests: any[] = [];

    if (resolvedBookingRes.data) {
        const booking = resolvedBookingRes.data as any;

        // ── Access Window Logic ────────────────────────────────────────────────
        // If the booking has shift_start_time and shift_end_time, enforce a window:
        //   Access opens:  shift_start_time  - 1 hour
        //   Access closes: shift_end_time    + 4 hours (matches supervisor validation window)
        // Falls back to full-day access if shift times are not configured.
        const now = new Date();
        let withinAccessWindow = true;

        if (booking.shift_start_time && booking.shift_end_time) {
            const [startH, startM] = booking.shift_start_time.split(':').map(Number);
            const [endH, endM] = booking.shift_end_time.split(':').map(Number);
            const [y, m, d] = todayStr.split('-').map(Number);

            const windowOpen = new Date(y, m - 1, d, startH, startM, 0, 0);
            windowOpen.setMinutes(windowOpen.getMinutes() - 60); // 1 hour before

            const windowClose = new Date(y, m - 1, d, endH, endM, 0, 0);
            windowClose.setMinutes(windowClose.getMinutes() + 240); // 4 hours after

            withinAccessWindow = now >= windowOpen && now <= windowClose;
        }

        const [timeEntriesRes, policyRes, companyRes, overtimeReqRes] = await Promise.all([
            // Look for all time_entries clocked in today for this user
            supabase
                .from('time_entries')
                .select('*')
                .eq('user_id', user.id)
                .gte('clock_in', `${todayStr}T00:00:00+00:00`)
                .order('clock_in', { ascending: false }),

            // Lender's break/lunch policy (may be empty)
            supabase
                .from('company_break_lunch_policies')
                .select('*')
                .eq('company_id', booking.lender_company_id)
                .maybeSingle(),

            // Lender company name
            supabase
                .from('companies')
                .select('name')
                .eq('id', booking.lender_company_id)
                .maybeSingle(),

            // Today's overtime requests for this booking
            supabase
                .from('overtime_requests')
                .select('*, requester:users!overtime_requests_requested_by_fkey(full_name)')
                .eq('booking_id', booking.id)
                .eq('shift_date', todayStr)
                .order('created_at', { ascending: false }),
        ]);

        const todayEntries = (timeEntriesRes.data as any[]) || [];
        todayTimeEntry = todayEntries[0] || null;
        breakPolicy = policyRes.data;
        lenderCompanyName = companyRes.data?.name ?? null;
        todayOvertimeRequests = (overtimeReqRes.data as any[]) || [];
    }

    // Compute scheduled shift hours (default 8)
    let scheduledShiftHours = 8;
    if (resolvedBookingRes.data) {
        const b = resolvedBookingRes.data as any;
        if (b.shift_start_time && b.shift_end_time) {
            const [sh, sm] = b.shift_start_time.split(':').map(Number);
            const [eh, em] = b.shift_end_time.split(':').map(Number);
            const dur = (eh * 60 + em - (sh * 60 + sm)) / 60;
            if (dur > 0) scheduledShiftHours = dur;
        }
    }

    // Compute total hours already worked today across all completed entries
    let totalMinutesWorkedToday = 0;
    if (resolvedBookingRes.data) {
        const { data: allTodayEntries } = await supabase
            .from('time_entries')
            .select('clock_in, clock_out, total_break_minutes')
            .eq('user_id', user.id)
            .gte('clock_in', `${todayStr}T00:00:00+00:00`)
            .not('clock_out', 'is', null);

        (allTodayEntries || []).forEach((e: any) => {
            if (e.clock_in && e.clock_out) {
                const dur = Math.max(
                    0,
                    Math.round((new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime()) / 60000) - (e.total_break_minutes || 0)
                );
                totalMinutesWorkedToday += dur;
            }
        });
    }
    const totalHoursWorkedToday = Math.round((totalMinutesWorkedToday / 60) * 10) / 10;

    // Compute access window at the top level for the component (null = no window = full-day access)
    // If the worker has an active shift on a past booking, bypass the access window so they can clock out.
    let accessWindow: { open: string; close: string } | null = null;
    let safetyOrientationConfirmed = false;

    if (resolvedBookingRes.data) {
        const b = resolvedBookingRes.data as any;
        // Only enforce an access window if the booking is actually for today
        const bookingIsForToday = b.start_date <= todayStr && b.end_date >= todayStr;
        if (bookingIsForToday && b.shift_start_time && b.shift_end_time) {
            const [sh, sm] = b.shift_start_time.split(':').map(Number);
            const [eh, em] = b.shift_end_time.split(':').map(Number);
            const [y, m, d] = todayStr.split('-').map(Number);
            const open = new Date(y, m - 1, d, sh, sm, 0, 0);
            open.setMinutes(open.getMinutes() - 60);
            const close = new Date(y, m - 1, d, eh, em, 0, 0);
            close.setMinutes(close.getMinutes() + 240);
            accessWindow = { open: open.toISOString(), close: close.toISOString() };
        }

        // Check if the worker completed the safety orientation for this booking
        if (activeShiftRes.data) {
            const { data: agreement } = await supabase
                .from('user_agreements')
                .select('id')
                .eq('user_id', user.id)
                .eq('agreement_type', `Safety_Orientation_Booking_${b.id}_Worker`)
                .limit(1)
                .maybeSingle();
            if (agreement) safetyOrientationConfirmed = true;
        }
    }

    return (
        <TimeClockClient
            initialActiveShift={(activeShiftRes.data as any) || null}
            recentShifts={(recentShiftsRes.data as any) || []}
            activeBooking={resolvedBookingRes.data ? {
                ...(resolvedBookingRes.data as any),
                lender_company_name: lenderCompanyName,
                access_window: accessWindow,
                safety_orientation_confirmed: safetyOrientationConfirmed
            } : null}
            todayTimeEntry={(todayTimeEntry as any) || null}
            breakPolicy={(breakPolicy as any) || null}
            todayOvertimeRequests={todayOvertimeRequests}
            totalHoursWorkedToday={totalHoursWorkedToday}
            scheduledShiftHours={scheduledShiftHours}
        />
    );
}
