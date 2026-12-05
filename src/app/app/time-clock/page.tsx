import { createClient, createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import TimeClockClient from "./TimeClockClient";
import { getSupervisorAgreementTypes } from "@/lib/utils/supervisor-agreements";
import { resolveBreakPolicy, calcNonBillableBreakMinutes } from "@/lib/utils/break-policy";

export const dynamic = "force-dynamic";

export default async function TimeClockPage({
    searchParams,
}: {
    searchParams?: Promise<{ view?: string }>;
}) {
    const sp = await searchParams;
    const requestedView = sp?.view; // 'worker' | 'supervisor'
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) redirect("/login");

    const { data: members } = await supabase
        .from('company_members')
        .select('company_id, roles, company:companies!company_members_company_id_fkey(name, timezone)')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    if (!members || members.length === 0) {
        return (
            <div className="flex items-center justify-center py-16">
                <p className="text-text-secondary">You must be affiliated with an active company to track time.</p>
            </div>
        );
    }

    // If user belongs to multiple companies, prioritize the one with admin/superadmin/supervisor roles
    const member = members.find((m: any) => {
        const roles = Array.isArray(m.roles) ? m.roles.map((r: string) => String(r).toLowerCase()) : [];
        return roles.some((r: string) => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r));
    }) || members[0];

    const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
    const rolesLower = memberRoles.map(r => r.toLowerCase());
    const isSupervisorOrAdmin = rolesLower.some(r => ['supervisor', 'admin', 'superadmin', 'manager'].includes(r));

    // Resolve date window across company timezone and UTC to avoid shift cutoffs when UTC rolls over past 6:00/7:00 PM local time
    const companyTimezone = (member?.company as any)?.timezone || 'America/Chicago';
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toUtcDateStr = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    
    const localDateStr = (() => {
        try {
            return new Intl.DateTimeFormat('en-CA', { timeZone: companyTimezone }).format(now);
        } catch {
            return toUtcDateStr(now);
        }
    })();

    const past14h = new Date(now.getTime() - 14 * 60 * 60 * 1000);
    const future16h = new Date(now.getTime() + 16 * 60 * 60 * 1000);
    const candidateDates = new Set<string>();
    candidateDates.add(localDateStr);
    candidateDates.add(toUtcDateStr(now));
    candidateDates.add(toUtcDateStr(past14h));
    candidateDates.add(toUtcDateStr(future16h));
    for (const t of [past14h, now, future16h]) {
        try {
            candidateDates.add(new Intl.DateTimeFormat('en-CA', { timeZone: companyTimezone }).format(t));
        } catch {
            candidateDates.add(toUtcDateStr(t));
        }
    }
    const sortedDates = Array.from(candidateDates).sort();
    const queryMinDate = sortedDates[0];
    const queryMaxDate = sortedDates[sortedDates.length - 1];
    const todayStr = localDateStr;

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

        // Find candidate active/confirmed bookings for this worker across the 24h local/UTC window.
        supabase
            .from('bookings')
            .select(`
                id, borrower_company_id, worker_id, start_date, end_date, status, lender_company_id, insurance_status, coi_verified_at, coi_verified_by_user_id, shift_start_time, shift_end_time, primary_site_contact_id, ot_terms_snapshot,
                project:projects(id, name, address, city, state, zip, lat, lng),
                borrower_company:companies!bookings_borrower_company_id_fkey(id, name, logo_url),
                primary_site_contact:users!bookings_primary_site_contact_id_fkey(id, full_name, email, mobile_number, avatar_url)
            `)
            .eq('worker_id', user.id)
            .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
            .lte('start_date', queryMaxDate)
            .gte('end_date', queryMinDate)
            .order('start_date', { ascending: false })
            .limit(5),
    ]);

    const parseTzOffsetMins = (date: Date, tz: string) => {
        try {
            const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
            const tzDate = new Date(date.toLocaleString('en-US', { timeZone: tz }));
            return (tzDate.getTime() - utcDate.getTime()) / 60000;
        } catch {
            return 0;
        }
    };

    const getBookingPostShiftCloseMs = (b: any): number | null => {
        if (!b?.shift_start_time || !b?.shift_end_time) return null;
        const [sh, sm] = String(b.shift_start_time).split(':').map(Number);
        const [eh, em] = String(b.shift_end_time).split(':').map(Number);
        if (isNaN(sh) || isNaN(eh)) return null;
        const targetDateStr = (todayStr >= b.start_date && todayStr <= b.end_date)
            ? todayStr
            : (b.end_date || b.start_date);
        const [y, m, d] = String(targetDateStr).split('-').map(Number);
        const offsetMins = parseTzOffsetMins(now, companyTimezone);
        let closeUtcMs = Date.UTC(y, m - 1, d, eh, em || 0, 0) - (offsetMins * 60000);
        if (eh * 60 + (em || 0) <= sh * 60 + (sm || 0)) {
            closeUtcMs += 24 * 60 * 60 * 1000;
        }
        return closeUtcMs + 4 * 60 * 60 * 1000;
    };

    const candidateBookings = (bookingRes.data as any[]) || [];
    const activeLinkedId = activeShiftRes.data?.booking_id;
    const selectedBooking = candidateBookings.find((b) => {
        if (activeLinkedId && b.id === activeLinkedId) return true;
        if (b.end_date && b.end_date > todayStr) return true;
        const closeMs = getBookingPostShiftCloseMs(b);
        return closeMs === null || now.getTime() <= closeMs;
    }) || candidateBookings[0] || null;

    // Fallback: if no booking found for today BUT the worker has an active time_entry
    // linked to a booking (e.g. shift started on a previous date), fetch that booking
    // so the worker can still clock out.
    let resolvedBookingRes = { data: selectedBooking, error: bookingRes.error } as any;
    let effectiveActiveShift = activeShiftRes.data;

    if (activeShiftRes.data?.booking_id) {
        if (!resolvedBookingRes.data) {
            const { data: linkedBooking } = await supabase
                .from('bookings')
                .select(`
                    id, borrower_company_id, worker_id, start_date, end_date, status, lender_company_id, insurance_status, coi_verified_at, coi_verified_by_user_id, shift_start_time, shift_end_time, primary_site_contact_id, ot_terms_snapshot,
                    project:projects(id, name, address, city, state, zip, lat, lng),
                    borrower_company:companies!bookings_borrower_company_id_fkey(id, name, logo_url),
                    primary_site_contact:users!bookings_primary_site_contact_id_fkey(id, full_name, email, mobile_number, avatar_url)
                `)
                .eq('id', activeShiftRes.data.booking_id)
                .maybeSingle();
            if (linkedBooking) {
                resolvedBookingRes = { data: linkedBooking, error: null } as any;
            }
        }

        // Defensive corner case: If the linked booking was cancelled or completed,
        // the shift is orphaned. Automatically close the time entry so the worker isn't stuck with an ongoing timer.
        const linkedStatus = (resolvedBookingRes.data as any)?.status;
        if (linkedStatus && ['cancelled', 'completed'].includes(String(linkedStatus).toLowerCase())) {
            const adminSupabase = await createAdminClient();
            const nowIso = new Date().toISOString();
            await adminSupabase
                .from('time_entries')
                .update({
                    clock_out: nowIso,
                    status: 'Pending_Verification',
                    auto_approval_at: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
                    updated_at: nowIso,
                    notes: `Shift ended because booking was ${linkedStatus}.`,
                })
                .eq('id', activeShiftRes.data.id)
                .is('clock_out', null);

            effectiveActiveShift = null;
        }
    }

    console.log("=== resolvedBookingRes.data ===", JSON.stringify(resolvedBookingRes.data, null, 2));

    let todayTimeEntry = null;
    let breakPolicy = null;
    let lenderCompanyName: string | null = null;
    let todayOvertimeRequests: any[] = [];

    if (resolvedBookingRes.data) {
        const booking = resolvedBookingRes.data as any;
        const adminSupabase = await createAdminClient();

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
            // Look for all time_entries clocked in recently (within past 24 hours or candidate dates) for this user
            supabase
                .from('time_entries')
                .select('*')
                .eq('user_id', user.id)
                .gte('clock_in', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())
                .order('clock_in', { ascending: false }),

            // Lender's break/lunch policy override (may be empty)
            adminSupabase
                .from('company_break_lunch_policies')
                .select('*')
                .eq('company_id', booking.lender_company_id)
                .maybeSingle(),

            // Lender company name & primary break policy columns saved by Company Settings > Breaks
            adminSupabase
                .from('companies')
                .select('name, break_policy_type, break_duration_minutes, break_required_after_hours, lunch_policy_type, lunch_duration_minutes, lunch_required_after_hours')
                .eq('id', booking.lender_company_id)
                .maybeSingle(),

            // Overtime requests for this booking across candidate dates
            supabase
                .from('overtime_requests')
                .select('*, requester:users!overtime_requests_requested_by_fkey(full_name)')
                .eq('booking_id', booking.id)
                .in('shift_date', Array.from(candidateDates))
                .order('created_at', { ascending: false }),
        ]);

        const todayEntries = (timeEntriesRes.data as any[]) || [];
        const getLocalDateInTz = (iso: string) => {
            try {
                return new Intl.DateTimeFormat('en-CA', { timeZone: companyTimezone }).format(new Date(iso));
            } catch {
                return new Date(iso).toISOString().split('T')[0];
            }
        };
        const currentShiftCloseMs = getBookingPostShiftCloseMs(booking);
        const withinCurrentPostShiftWindow = currentShiftCloseMs === null || now.getTime() <= currentShiftCloseMs;

        // Filter entries to today's company-timezone date (or an entry for this booking still inside its 4h post-shift window)
        const matchingEntriesToday = todayEntries.filter((e: any) => {
            if (!e.clock_in) return false;
            if (getLocalDateInTz(e.clock_in) === todayStr) return true;
            return e.booking_id === booking.id && withinCurrentPostShiftWindow && (!e.clock_out || (Date.now() - new Date(e.clock_out).getTime()) <= 4 * 60 * 60 * 1000);
        });

        // If todayEntries is empty, check recentShiftsRes for an entry from today (or matching this booking if still within 4h post-shift window)
        const fallbackRecent = (recentShiftsRes.data as any[] || []).find((s: any) => {
            if (!s.clock_out) return false;
            const localShiftDate = getLocalDateInTz(s.clock_in);
            if (localShiftDate === todayStr) return true;
            return s.booking_id === booking.id && withinCurrentPostShiftWindow && (Date.now() - new Date(s.clock_out).getTime()) <= 4 * 60 * 60 * 1000;
        });
        todayTimeEntry = matchingEntriesToday[0] || fallbackRecent || null;
        breakPolicy = resolveBreakPolicy(companyRes.data, policyRes.data);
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

    // Compute total hours already worked today across all completed entries (excluding non-worked statuses like Reported_Sick)
    const NON_WORKED_STATUSES = ['Reported_Sick', 'No_Show', 'Cancelled'];
    let totalMinutesWorkedToday = 0;
    if (resolvedBookingRes.data) {
        const { data: allTodayEntries } = await supabase
            .from('time_entries')
            .select('clock_in, clock_out, total_break_minutes, status, notes')
            .eq('user_id', user.id)
            .gte('clock_in', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())
            .not('clock_out', 'is', null);

        const listToSum = (allTodayEntries && allTodayEntries.length > 0)
            ? allTodayEntries
            : (todayTimeEntry?.clock_out ? [todayTimeEntry] : []);

        (listToSum || [])
            .filter((e: any) => {
                if (NON_WORKED_STATUSES.includes(String(e.status || ''))) return false;
                if (!e.clock_in) return false;
                try {
                    const entryLocalDate = new Intl.DateTimeFormat('en-CA', { timeZone: companyTimezone }).format(new Date(e.clock_in));
                    return entryLocalDate === todayStr;
                } catch {
                    return new Date(e.clock_in).toISOString().split('T')[0] === todayStr;
                }
            })
            .forEach((e: any) => {
                if (e.clock_in && e.clock_out) {
                    const diffMs = new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime();
                    if (diffMs <= 0) return;
                    const nonBillableBreakMins = calcNonBillableBreakMinutes({
                        totalBreakMinutes: e.total_break_minutes || 0,
                        scheduledHours: scheduledShiftHours,
                        policy: breakPolicy,
                        notes: e.notes,
                    });
                    const rawDur = Math.max(
                        0,
                        Math.round(diffMs / 60000) - nonBillableBreakMins
                    );
                    // Corner case: short shift under 6 mins counts as at least 6 mins (0.1h)
                    const dur = (diffMs > 0 && rawDur === 0) ? 6 : rawDur;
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
        // Calculate shift access window using company timezone and handling overnight crossing midnight
        if (b.shift_start_time && b.shift_end_time) {
            const [sh, sm] = b.shift_start_time.split(':').map(Number);
            const [eh, em] = b.shift_end_time.split(':').map(Number);
            
            const targetDateStr = (todayStr >= b.start_date && todayStr <= b.end_date)
                ? todayStr
                : b.start_date;
            const [y, m, d] = targetDateStr.split('-').map(Number);

            const parseTzOffsetMins = (date: Date, tz: string) => {
                const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
                const tzDate = new Date(date.toLocaleString('en-US', { timeZone: tz }));
                return (tzDate.getTime() - utcDate.getTime()) / 60000;
            };

            const offsetMins = parseTzOffsetMins(now, companyTimezone);
            const openUtcMs = Date.UTC(y, m - 1, d, sh, sm, 0) - (offsetMins * 60000) - (60 * 60 * 1000);
            let closeUtcMs = Date.UTC(y, m - 1, d, eh, em, 0) - (offsetMins * 60000);
            if (eh * 60 + em <= sh * 60 + sm) {
                closeUtcMs += 24 * 60 * 60 * 1000; // Overnight shift crossing midnight
            }
            closeUtcMs += 4 * 60 * 60 * 1000; // 4 hours after shift ends

            accessWindow = {
                open: new Date(openUtcMs).toISOString(),
                close: new Date(closeUtcMs).toISOString()
            };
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

    // If supervisor view is explicitly requested via old query parameter, redirect to the new dedicated Supervisor tab
    if (requestedView === 'supervisor' && isSupervisorOrAdmin) {
        redirect("/app/supervisor");
    }

    // Check if a supervisor has checked into the project for this booking (and has not checked out)
    // Note: user_agreements table has RLS restricting queries to the signer's own user_id.
    // We use createAdminClient() here so workers can see supervisor presence for their booking/company.
    let supervisorOnSiteToday = false;
    let workerSignedDispatch = false;
    let companyApprovedBooking = false;

    if (resolvedBookingRes.data) {
        const b = resolvedBookingRes.data as any;
        const adminSupabase = await createAdminClient();

        // Check if the worker has accepted/signed dispatch for this booking
        const { data: workerAgreements } = await (adminSupabase
            .from('user_agreements') as any)
            .select('id, signer_role, agreement_type')
            .eq('booking_id', b.id)
            .or('signer_role.eq.WORKER,signer_role.eq.LENDER_ADMIN_DUAL_CAPACITY,agreement_type.ilike.%Worker_Acceptance%')
            .limit(1);

        const isDualCapacityCoiVerified = Boolean(
            b.coi_verified_at &&
            b.coi_verified_by_user_id &&
            b.coi_verified_by_user_id === user.id
        );

        if ((workerAgreements && workerAgreements.length > 0) || isDualCapacityCoiVerified) {
            workerSignedDispatch = true;
        }

        // Check company approval
        const { data: lenderAgreements } = await (adminSupabase
            .from('user_agreements') as any)
            .select('id, signer_role, agreement_type')
            .eq('booking_id', b.id)
            .or('signer_role.eq.LENDER_ADMIN,signer_role.eq.LENDER_ADMIN_COI,signer_role.eq.LENDER_ADMIN_DUAL_CAPACITY,agreement_type.ilike.%Lender_Approval%')
            .limit(1);

        if (b.coi_verified_at || (lenderAgreements && lenderAgreements.length > 0)) {
            companyApprovedBooking = true;
        }

        const { allCheckinTypes, allCheckoutTypes } = getSupervisorAgreementTypes();
        
        // Find supervisor checkin for this specific booking or assigned supervisor or project
        let query = adminSupabase
            .from('user_agreements')
            .select('id, user_id, timestamp')
            .in('agreement_type', allCheckinTypes);

        if (b.primary_site_contact_id) {
            query = query.eq('user_id', b.primary_site_contact_id);
        } else if (b.id) {
            query = query.eq('booking_id', b.id);
        } else if (b.borrower_company_id) {
            query = query.eq('company_id', b.borrower_company_id);
        }

        const { data: supCheckins } = await query;
        if (supCheckins && supCheckins.length > 0) {
            const supervisorUserIds = [...new Set(supCheckins.map(s => s.user_id))];
            const { data: supCheckouts } = await adminSupabase
                .from('user_agreements')
                .select('user_id, timestamp')
                .in('user_id', supervisorUserIds)
                .in('agreement_type', allCheckoutTypes)
                .order('timestamp', { ascending: false });

            const latestCheckoutMap = new Map<string, string>();
            (supCheckouts || []).forEach(c => {
                if (!latestCheckoutMap.has(c.user_id)) {
                    latestCheckoutMap.set(c.user_id, c.timestamp);
                }
            });

            // Group checkins by user and find their latest checkin
            const latestCheckinMap = new Map<string, string>();
            supCheckins.forEach(s => {
                const existing = latestCheckinMap.get(s.user_id);
                if (!existing || new Date(s.timestamp).getTime() > new Date(existing).getTime()) {
                    latestCheckinMap.set(s.user_id, s.timestamp);
                }
            });

            // A supervisor is active on site if their latest checkin is strictly AFTER their latest checkout (or no checkout)
            const hasActiveSupervisor = Array.from(latestCheckinMap.entries()).some(([userId, checkinTime]) => {
                const checkoutTime = latestCheckoutMap.get(userId);
                if (!checkoutTime) return true;
                return new Date(checkinTime).getTime() > new Date(checkoutTime).getTime();
            });

            if (hasActiveSupervisor) supervisorOnSiteToday = true;
        }

        // Fetch worker on-site arrival check-in ("I'm Here") and Early Start status for today only
        const todayOnlyTypes = Array.from(new Set([todayStr, toUtcDateStr(now)]));
        const checkinTypes = todayOnlyTypes.map(d => `Worker_On_Site_Checkin_${d}`);
        const earlyStartTypes = todayOnlyTypes.map(d => `Early_Start_Request_${d}`);

        const [workerCheckinAg, earlyStartReqAg] = await Promise.all([
            (adminSupabase
                .from('user_agreements' as any) as any)
                .select('id, timestamp, signature_hash')
                .eq('user_id', user.id)
                .eq('booking_id', b.id)
                .in('agreement_type', checkinTypes)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle(),
            (adminSupabase
                .from('user_agreements' as any) as any)
                .select('id, timestamp, user:users!user_agreements_user_id_fkey(full_name)')
                .eq('booking_id', b.id)
                .in('agreement_type', earlyStartTypes)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle(),
        ]);

        if (workerCheckinAg?.data) {
            (b as any).worker_checked_in = true;
            (b as any).worker_checked_in_at = (workerCheckinAg.data as any).timestamp;
            if ((workerCheckinAg.data as any).signature_hash) {
                try {
                    const parsed = JSON.parse(Buffer.from((workerCheckinAg.data as any).signature_hash, 'base64').toString('utf8'));
                    (b as any).worker_checked_in_photo_url = parsed.photo_url || null;
                    (b as any).worker_checked_in_gps = parsed.gps || null;
                } catch {
                    // Ignore malformed signature_hash
                }
            }
        }
        if (earlyStartReqAg?.data) {
            (b as any).early_start_requested = true;
            (b as any).early_start_requested_at = (earlyStartReqAg.data as any).timestamp;
            (b as any).early_start_requested_by = (earlyStartReqAg.data as any)?.user?.full_name || "Supervisor";
        }
    }

    return (
        <TimeClockClient
            initialActiveShift={(effectiveActiveShift as any) || null}
            recentShifts={(recentShiftsRes.data as any) || []}
            activeBooking={resolvedBookingRes.data ? {
                ...(resolvedBookingRes.data as any),
                lender_company_name: lenderCompanyName,
                access_window: accessWindow,
                safety_orientation_confirmed: safetyOrientationConfirmed,
                supervisor_on_site: supervisorOnSiteToday,
                worker_signed: workerSignedDispatch,
                company_signed: companyApprovedBooking,
                worker_checked_in: (resolvedBookingRes.data as any).worker_checked_in ?? false,
                worker_checked_in_at: (resolvedBookingRes.data as any).worker_checked_in_at ?? null,
                worker_checked_in_photo_url: (resolvedBookingRes.data as any).worker_checked_in_photo_url ?? null,
                worker_checked_in_gps: (resolvedBookingRes.data as any).worker_checked_in_gps ?? null,
                early_start_requested: (resolvedBookingRes.data as any).early_start_requested ?? false,
                early_start_requested_at: (resolvedBookingRes.data as any).early_start_requested_at ?? null,
                early_start_requested_by: (resolvedBookingRes.data as any).early_start_requested_by ?? null,
            } : null}
            todayTimeEntry={(todayTimeEntry as any) || null}
            breakPolicy={(breakPolicy as any) || null}
            todayOvertimeRequests={todayOvertimeRequests}
            totalHoursWorkedToday={totalHoursWorkedToday}
            scheduledShiftHours={scheduledShiftHours}
            isSupervisorOrAdmin={isSupervisorOrAdmin}
            companyTimezone={companyTimezone}
        />
    );
}
