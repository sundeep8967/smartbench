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

        // Find today's active/confirmed booking for this worker
        supabase
            .from('bookings')
            .select('id, start_date, end_date, status, lender_company_id, shift_start_time, shift_end_time, project:projects(id, name, address)')
            .eq('worker_id', user.id)
            .in('status', ['Confirmed', 'Active'])
            .lte('start_date', todayStr)
            .gte('end_date', todayStr)
            .order('start_date', { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);

    console.log("=== bookingRes.data ===", JSON.stringify(bookingRes.data, null, 2));

    let todayTimeEntry = null;
    let breakPolicy = null;
    let lenderCompanyName: string | null = null;

    if (bookingRes.data) {
        const booking = bookingRes.data as any;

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

            const windowOpen = new Date(todayStr);
            windowOpen.setHours(startH, startM, 0, 0);
            windowOpen.setMinutes(windowOpen.getMinutes() - 60); // 1 hour before

            const windowClose = new Date(todayStr);
            windowClose.setHours(endH, endM, 0, 0);
            windowClose.setMinutes(windowClose.getMinutes() + 240); // 4 hours after

            withinAccessWindow = now >= windowOpen && now <= windowClose;
        }

        const [timeEntryRes, policyRes, companyRes] = await Promise.all([
            // Look for a time_entry clocked in today for this user
            supabase
                .from('time_entries')
                .select('*')
                .eq('user_id', user.id)
                .gte('clock_in', `${todayStr}T00:00:00+00:00`)
                .order('clock_in', { ascending: false })
                .limit(1)
                .maybeSingle(),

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
        ]);

        todayTimeEntry = timeEntryRes.data;
        breakPolicy = policyRes.data;
        lenderCompanyName = companyRes.data?.name ?? null;
    }

    // Compute access window at the top level for the component (null = no window = full-day access)
    let accessWindow: { open: string; close: string } | null = null;
    let safetyOrientationConfirmed = false;
    
    if (bookingRes.data) {
        const b = bookingRes.data as any;
        if (b.shift_start_time && b.shift_end_time) {
            const [sh, sm] = b.shift_start_time.split(':').map(Number);
            const [eh, em] = b.shift_end_time.split(':').map(Number);
            const open = new Date(todayStr);
            open.setHours(sh, sm, 0, 0);
            open.setMinutes(open.getMinutes() - 60);
            const close = new Date(todayStr);
            close.setHours(eh, em, 0, 0);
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
            activeBooking={bookingRes.data ? {
                ...(bookingRes.data as any),
                lender_company_name: lenderCompanyName,
                access_window: accessWindow,
                safety_orientation_confirmed: safetyOrientationConfirmed
            } : null}
            todayTimeEntry={(todayTimeEntry as any) || null}
            breakPolicy={(breakPolicy as any) || null}
        />
    );
}
