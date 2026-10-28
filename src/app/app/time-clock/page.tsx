import { createClient, createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import TimeClockClient from "./TimeClockClient";
import { SupervisorJobsiteDashboard, type SupervisorJobsiteWorker } from "./SupervisorJobsiteDashboard";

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
        .select('company_id, roles, company:companies!company_members_company_id_fkey(name)')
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
            .select('id, borrower_company_id, start_date, end_date, status, lender_company_id, insurance_status, shift_start_time, shift_end_time, project:projects(id, name, address)')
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
    if (!resolvedBookingRes.data && activeShiftRes.data?.booking_id) {
        const { data: linkedBooking } = await supabase
            .from('bookings')
            .select('id, borrower_company_id, start_date, end_date, status, lender_company_id, insurance_status, shift_start_time, shift_end_time, project:projects(id, name, address)')
            .eq('id', activeShiftRes.data.booking_id)
            .maybeSingle();
        if (linkedBooking) {
            resolvedBookingRes = { data: linkedBooking, error: null } as any;
        }
    }

    // Fallback 2: Worker testing / simulation fallback
    // If no active booking is scheduled for today, fetch the worker's most recent confirmed/active booking
    if (!resolvedBookingRes.data) {
        const { data: latestBooking } = await supabase
            .from('bookings')
            .select('id, borrower_company_id, start_date, end_date, status, lender_company_id, insurance_status, shift_start_time, shift_end_time, project:projects(id, name, address)')
            .eq('worker_id', user.id)
            .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (latestBooking) {
            resolvedBookingRes = { data: latestBooking, error: null } as any;
        }
    }

    // Fallback 3: If still no booking exists at all for this user, check any company booking or project so worker can test Take Photo & Clock In immediately
    if (!resolvedBookingRes.data) {
        const adminSupabase = await createAdminClient();
        const { data: companyBooking } = await adminSupabase
            .from('bookings')
            .select('id, borrower_company_id, start_date, end_date, status, lender_company_id, insurance_status, shift_start_time, shift_end_time, project:projects(id, name, address)')
            .or(`borrower_company_id.eq.${member.company_id},lender_company_id.eq.${member.company_id}`)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (companyBooking) {
            resolvedBookingRes = { data: companyBooking, error: null } as any;
        } else {
            // Find any project in the user's company or create a simulated test booking
            const { data: anyProject } = await adminSupabase
                .from('projects')
                .select('id, name, address')
                .eq('company_id', member.company_id)
                .limit(1)
                .maybeSingle();

            resolvedBookingRes = {
                data: {
                    id: "test-booking-demo",
                    borrower_company_id: member.company_id,
                    start_date: todayStr,
                    end_date: todayStr,
                    status: "Confirmed",
                    lender_company_id: member.company_id,
                    insurance_status: "Verified",
                    shift_start_time: "08:00",
                    shift_end_time: "16:30",
                    project: anyProject || {
                        id: "demo-project-id",
                        name: "SmartBench Jobsite Project",
                        address: "Active Jobsite Location",
                    },
                },
                error: null,
            } as any;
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
        // If todayEntries is empty, check recentShiftsRes for any entry completed today or matching this booking
        const fallbackRecent = (recentShiftsRes.data as any[] || []).find((s: any) => {
            if (!s.clock_out) return false;
            const shiftDateStr = new Date(s.clock_in).toISOString().split('T')[0];
            const localShiftDate = new Date(s.clock_in).toLocaleDateString("en-CA"); // YYYY-MM-DD
            return shiftDateStr === todayStr || localShiftDate === todayStr || s.booking_id === booking.id;
        });
        todayTimeEntry = todayEntries[0] || fallbackRecent || null;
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

        const listToSum = (allTodayEntries && allTodayEntries.length > 0)
            ? allTodayEntries
            : (todayTimeEntry?.clock_out ? [todayTimeEntry] : []);

        (listToSum || []).forEach((e: any) => {
            if (e.clock_in && e.clock_out) {
                const diffMs = new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime();
                const rawDur = Math.max(
                    0,
                    Math.round(diffMs / 60000) - (e.total_break_minutes || 0)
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

    // ── Supervisor Jobsite Oversight View ──────────────────────────────────
    // If user is a supervisor/manager/admin AND has no personal active shift,
    // show the Jobsite Oversight view for borrowed workers scheduled on their job sites.
    // If user requested ?view=worker, show Worker view.
    const shouldShowSupervisorView = 
        requestedView === 'supervisor' ||
        (isSupervisorOrAdmin && !activeShiftRes.data && requestedView !== 'worker');

    if (shouldShowSupervisorView) {
        const adminSupabase = await createAdminClient();

        // 1. Fetch bookings for today where this company is the borrower (or supervisor is site contact)
        const { data: jobsiteBookings } = await adminSupabase
            .from('bookings')
            .select(`
                *,
                project:projects(id, name, address),
                worker:users!bookings_worker_id_fkey(id, full_name, email, avatar_url),
                lender_company:companies!bookings_lender_company_id_fkey(name)
            `)
            .or(`borrower_company_id.eq.${member.company_id},primary_site_contact_id.eq.${user.id}`)
            .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
            .lte('start_date', todayStr)
            .gte('end_date', todayStr)
            .order('start_date', { ascending: false });

        if (jobsiteBookings && jobsiteBookings.length > 0) {
            const bookingIds = jobsiteBookings.map(b => b.id);
            const workerIds = jobsiteBookings.map(b => b.worker_id).filter(Boolean);
            const lenderCompanyIds = [...new Set(jobsiteBookings.map(b => b.lender_company_id).filter(Boolean))];

            // Fetch time entries for these bookings: include ALL active shifts (regardless of when clocked in)
            // plus any entries from today or the past 24 hours
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const { data: jobsiteEntries } = await adminSupabase
                .from('time_entries')
                .select('*')
                .in('booking_id', bookingIds)
                .or(`status.eq.Active,clock_in.gte.${twentyFourHoursAgo},created_at.gte.${twentyFourHoursAgo}`)
                .order('clock_in', { ascending: false });

            // Fetch break & lunch policies for lender companies
            let policiesByCompany: Record<string, any> = {};
            if (lenderCompanyIds.length > 0) {
                const { data: policies } = await adminSupabase
                    .from('company_break_lunch_policies')
                    .select('*')
                    .in('company_id', lenderCompanyIds);
                if (policies) {
                    policies.forEach((p: any) => {
                        policiesByCompany[p.company_id] = p;
                    });
                }
            }

            // Fetch all projects for this borrower company for the Project Picker
            const { data: companyProjects } = await adminSupabase
                .from('projects')
                .select('id, name')
                .eq('company_id', member.company_id)
                .order('name', { ascending: true });

            // Combine projects from current bookings with company projects to ensure all active projects appear
            const projectMap = new Map<string, { id: string; name: string }>();
            (companyProjects || []).forEach((p: any) => projectMap.set(p.id, { id: p.id, name: p.name }));
            jobsiteBookings.forEach((b: any) => {
                if (b.project?.id && b.project?.name) {
                    projectMap.set(b.project.id, { id: b.project.id, name: b.project.name });
                }
            });
            const allProjects = Array.from(projectMap.values());

            // Fetch supervisor jobsite check-in & checkout today
            const checkinAgreementType = `Supervisor_Jobsite_Checkin_${todayStr}`;
            const checkoutAgreementType = `Supervisor_Jobsite_Checkout_${todayStr}`;

            const [checkinRes, checkoutRes] = await Promise.all([
                adminSupabase
                    .from('user_agreements')
                    .select('id, timestamp')
                    .eq('user_id', user.id)
                    .eq('agreement_type', checkinAgreementType)
                    .order('timestamp', { ascending: false })
                    .limit(1)
                    .maybeSingle(),
                adminSupabase
                    .from('user_agreements')
                    .select('id, timestamp')
                    .eq('user_id', user.id)
                    .eq('agreement_type', checkoutAgreementType)
                    .order('timestamp', { ascending: false })
                    .limit(1)
                    .maybeSingle(),
            ]);

            const hasCheckin = !!checkinRes.data;
            const isCheckedOut = hasCheckin && !!checkoutRes.data && !!checkinRes.data && new Date(checkoutRes.data.timestamp).getTime() >= new Date(checkinRes.data.timestamp).getTime();
            const supervisorIsActiveOnSite = hasCheckin && !isCheckedOut;

            // Fetch safety orientation completions
            const { data: safetyAgreements } = await (adminSupabase
                .from('user_agreements' as any) as any)
                .select('booking_id')
                .in('booking_id', bookingIds)
                .eq('signer_role', 'WORKER_SAFETY');

            const safetySet = new Set(((safetyAgreements as any[]) || []).map((s: any) => s.booking_id));

            // Map each booking to a SupervisorJobsiteWorker row
            const supervisorWorkers: SupervisorJobsiteWorker[] = (jobsiteBookings as any[]).map((b: any) => {
                const workerEntries = (jobsiteEntries || []).filter(e => e.booking_id === b.id);
                const activeEntry = workerEntries.find(e => e.status === 'Active' && !e.clock_out);
                const latestCompleted = workerEntries.find(e => e.clock_out);

                let status: SupervisorJobsiteWorker['status'] = 'Not_Clocked_In';
                let currentEntry = activeEntry || latestCompleted || null;

                if (activeEntry) {
                    if (activeEntry.break_start) status = 'On_Break';
                    else if (activeEntry.travel_start) status = 'Traveling';
                    else status = 'Clocked_In';
                } else if (latestCompleted) {
                    status = 'Pending_Verification';
                }

                let parsedGps: { lat: number; lng: number } | null = null;
                if (currentEntry?.gps_clock_in && typeof currentEntry.gps_clock_in === 'object') {
                    const g = currentEntry.gps_clock_in as any;
                    if (typeof g.lat === 'number' && typeof g.lng === 'number') {
                        parsedGps = { lat: g.lat, lng: g.lng };
                    }
                }

                const lenderPolicy = b.lender_company_id ? policiesByCompany[b.lender_company_id] : null;

                return {
                    bookingId: b.id,
                    workerId: b.worker_id,
                    workerName: b.worker?.full_name || 'Assigned Worker',
                    workerEmail: b.worker?.email || undefined,
                    workerAvatarUrl: b.worker?.avatar_url || null,
                    projectName: b.project?.name || 'Jobsite Project',
                    projectId: b.project?.id || b.project_id || null,
                    projectAddress: b.project?.address || undefined,
                    lenderCompanyName: b.lender_company?.name || undefined,
                    shiftStartTime: b.shift_start_time || null,
                    shiftEndTime: b.shift_end_time || null,
                    status,
                    timeEntryId: currentEntry?.id || null,
                    clockInTime: currentEntry?.clock_in || null,
                    clockOutTime: currentEntry?.clock_out || null,
                    breakStart: currentEntry?.break_start || null,
                    breakEnd: currentEntry?.break_end || null,
                    notes: currentEntry?.notes || null,
                    editAuditLog: (currentEntry as any)?.edit_audit_log || null,
                    systemClockIn: (currentEntry as any)?.system_clock_in || null,
                    systemClockOut: (currentEntry as any)?.system_clock_out || null,
                    totalBreakMinutes: currentEntry?.total_break_minutes || 0,
                    gpsClockIn: parsedGps,
                    photoUrl: currentEntry?.project_photo_url || null,
                    safetyConfirmed: safetySet.has(b.id) || !!b.safety_orientation_confirmed,
                    breakPolicy: lenderPolicy || null,
                    currentEntry: currentEntry,
                    booking: b,
                };
            });

            return (
                <div className="w-full space-y-6">
                    <SupervisorJobsiteDashboard
                        workers={supervisorWorkers}
                        projects={allProjects}
                        supervisorOnSite={supervisorIsActiveOnSite}
                        companyName={(member as any).company?.name}
                        hasPersonalBooking={!!resolvedBookingRes.data}
                    />
                </div>
            );
        } else {
            // When no borrowed workers are scheduled today, still render the SupervisorJobsiteDashboard
            // so the supervisor can confirm on-site presence for the company jobsite.
            const { data: companyProjects } = await adminSupabase
                .from('projects')
                .select('id, name')
                .eq('company_id', member.company_id)
                .order('name', { ascending: true });

            const checkinAgreementType = `Supervisor_Jobsite_Checkin_${todayStr}`;
            const checkoutAgreementType = `Supervisor_Jobsite_Checkout_${todayStr}`;

            const [checkinRes, checkoutRes] = await Promise.all([
                adminSupabase
                    .from('user_agreements')
                    .select('id, timestamp')
                    .eq('user_id', user.id)
                    .eq('agreement_type', checkinAgreementType)
                    .order('timestamp', { ascending: false })
                    .limit(1)
                    .maybeSingle(),
                adminSupabase
                    .from('user_agreements')
                    .select('id, timestamp')
                    .eq('user_id', user.id)
                    .eq('agreement_type', checkoutAgreementType)
                    .order('timestamp', { ascending: false })
                    .limit(1)
                    .maybeSingle(),
            ]);

            const hasCheckin = !!checkinRes.data;
            const isCheckedOut = hasCheckin && !!checkoutRes.data && !!checkinRes.data && new Date(checkoutRes.data.timestamp).getTime() >= new Date(checkinRes.data.timestamp).getTime();
            const supervisorIsActiveOnSite = hasCheckin && !isCheckedOut;

            return (
                <div className="w-full space-y-6">
                    <SupervisorJobsiteDashboard
                        workers={[]}
                        projects={companyProjects || []}
                        supervisorOnSite={supervisorIsActiveOnSite}
                        companyName={(member as any).company?.name}
                        hasPersonalBooking={!!resolvedBookingRes.data}
                    />
                </div>
            );
        }
    }

    // Check if a supervisor has checked into the jobsite for this booking today (and has not checked out)
    // Note: user_agreements table has RLS restricting queries to the signer's own user_id.
    // We use createAdminClient() here so workers can see supervisor presence for their booking/company.
    let supervisorOnSiteToday = false;
    if (resolvedBookingRes.data) {
        const b = resolvedBookingRes.data as any;
        const adminSupabase = await createAdminClient();
        
        let query = adminSupabase
            .from('user_agreements')
            .select('id, user_id, timestamp')
            .eq('agreement_type', `Supervisor_Jobsite_Checkin_${todayStr}`);

        if (b.borrower_company_id && b.id) {
            query = query.or(`booking_id.eq.${b.id},company_id.eq.${b.borrower_company_id}`);
        } else if (b.id) {
            query = query.eq('booking_id', b.id);
        } else if (b.borrower_company_id) {
            query = query.eq('company_id', b.borrower_company_id);
        }

        const { data: supCheckins } = await query;
        if (supCheckins && supCheckins.length > 0) {
            const supervisorUserIds = supCheckins.map(s => s.user_id);
            const { data: supCheckouts } = await adminSupabase
                .from('user_agreements')
                .select('user_id, timestamp')
                .in('user_id', supervisorUserIds)
                .eq('agreement_type', `Supervisor_Jobsite_Checkout_${todayStr}`);

            const checkoutMap = new Map((supCheckouts || []).map(c => [c.user_id, c.timestamp]));

            // If at least one checked-in supervisor has no checkout or their checkin is after checkout:
            const hasActiveSupervisor = supCheckins.some(s => {
                const checkoutTime = checkoutMap.get(s.user_id);
                if (!checkoutTime) return true;
                return new Date(s.timestamp).getTime() > new Date(checkoutTime).getTime();
            });

            if (hasActiveSupervisor) supervisorOnSiteToday = true;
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
                safety_orientation_confirmed: safetyOrientationConfirmed,
                supervisor_on_site: supervisorOnSiteToday
            } : null}
            todayTimeEntry={(todayTimeEntry as any) || null}
            breakPolicy={(breakPolicy as any) || null}
            todayOvertimeRequests={todayOvertimeRequests}
            totalHoursWorkedToday={totalHoursWorkedToday}
            scheduledShiftHours={scheduledShiftHours}
            isSupervisorOrAdmin={isSupervisorOrAdmin}
        />
    );
}
