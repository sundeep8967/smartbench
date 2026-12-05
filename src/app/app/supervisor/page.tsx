import { createClient, createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { SupervisorJobsiteDashboard, type SupervisorJobsiteWorker } from "../time-clock/SupervisorJobsiteDashboard";
import { isBookingActiveInNext12Hours } from "@/lib/utils/booking-active-window";
import { getSupervisorAgreementTypes } from "@/lib/utils/supervisor-agreements";
import { resolveBreakPolicy } from "@/lib/utils/break-policy";

export const metadata = {
    title: "Supervisor | SmartBench",
    description: "On-site project supervisory oversight, worker verification, and attendance tracking.",
};

export default async function SupervisorPage() {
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
                <p className="text-text-secondary">You must be affiliated with an active company to access Supervisor oversight.</p>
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

    // Access control: If user does not have supervisory or management permissions, redirect to Time Clock
    if (!isSupervisorOrAdmin) {
        redirect("/app/time-clock");
    }

    const companyTimezone = (member?.company as any)?.timezone || 'America/Chicago';
    const now = new Date();
    const twelveHoursLater = new Date(now.getTime() + 12 * 60 * 60 * 1000);
    const toCompanyDateStr = (d: Date) => {
        try {
            return new Intl.DateTimeFormat('en-CA', { timeZone: companyTimezone }).format(d);
        } catch {
            return d.toISOString().split('T')[0];
        }
    };

    const todayStr = toCompanyDateStr(now);
    const tomorrowStr = toCompanyDateStr(twelveHoursLater);
    const adminSupabase = await createAdminClient();

    // Check if supervisor has a personal booking today so the UI can display a quick link to their personal time clock
    const { data: personalBooking } = await supabase
        .from('bookings')
        .select('id')
        .eq('worker_id', user.id)
        .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
        .lte('start_date', todayStr)
        .gte('end_date', todayStr)
        .limit(1)
        .maybeSingle();

    // 1. Fetch bookings for today & next 12 hours where this company is the borrower (or supervisor is site contact)
    const { data: jobsiteBookings } = await adminSupabase
        .from('bookings')
        .select(`
            *,
            project:projects(id, name, address, lat, lng),
            worker:users!bookings_worker_id_fkey(id, full_name, email, avatar_url),
            lender_company:companies!bookings_lender_company_id_fkey(name)
        `)
        .or(`borrower_company_id.eq.${member.company_id},primary_site_contact_id.eq.${user.id}`)
        .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
        .lte('start_date', tomorrowStr)
        .gte('end_date', todayStr)
        .order('start_date', { ascending: false });

    // Fetch supervisor project check-in & checkout across active date window
    const { allCheckinTypes, allCheckoutTypes } = getSupervisorAgreementTypes(now);

    const [checkinRes, checkoutRes] = await Promise.all([
        adminSupabase
            .from('user_agreements')
            .select('id, timestamp')
            .eq('user_id', user.id)
            .in('agreement_type', allCheckinTypes)
            .order('timestamp', { ascending: false })
            .limit(1)
            .maybeSingle(),
        adminSupabase
            .from('user_agreements')
            .select('id, timestamp')
            .eq('user_id', user.id)
            .in('agreement_type', allCheckoutTypes)
            .order('timestamp', { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);

    const hasCheckin = !!checkinRes.data;
    const isCheckedOut = hasCheckin && !!checkoutRes.data && !!checkinRes.data && new Date(checkoutRes.data.timestamp).getTime() >= new Date(checkinRes.data.timestamp).getTime();
    const supervisorIsActiveOnSite = hasCheckin && !isCheckedOut;

    if (jobsiteBookings && jobsiteBookings.length > 0) {
        const bookingIds = jobsiteBookings.map(b => b.id);
        const lenderCompanyIds = [...new Set(jobsiteBookings.map(b => b.lender_company_id).filter(Boolean))];

        // Fetch time entries for these bookings: include ALL active shifts
        // plus any entries from today or the past 24 hours
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: jobsiteEntries } = await adminSupabase
            .from('time_entries')
            .select('*')
            .in('booking_id', bookingIds)
            .or(`status.eq.Active,clock_in.gte.${twentyFourHoursAgo},created_at.gte.${twentyFourHoursAgo}`)
            .order('clock_in', { ascending: false });

        // Fetch break & lunch policies for lender companies (override table + primary settings on companies)
        let policiesByCompany: Record<string, any> = {};
        if (lenderCompanyIds.length > 0) {
            const [{ data: policies }, { data: lenderCompanies }] = await Promise.all([
                adminSupabase
                    .from('company_break_lunch_policies')
                    .select('*')
                    .in('company_id', lenderCompanyIds),
                adminSupabase
                    .from('companies')
                    .select('id, break_policy_type, break_duration_minutes, break_required_after_hours, lunch_policy_type, lunch_duration_minutes, lunch_required_after_hours')
                    .in('id', lenderCompanyIds),
            ]);
            const overrideMap = new Map((policies || []).map((p: any) => [p.company_id, p]));
            const companyMap = new Map((lenderCompanies || []).map((c: any) => [c.id, c]));
            lenderCompanyIds.forEach((cid) => {
                policiesByCompany[cid] = resolveBreakPolicy(companyMap.get(cid), overrideMap.get(cid));
            });
        }

        // Fetch safety orientation completions, worker on-site arrival check-ins ("I'm Here"), and early start requests
        const todayDateStr = todayStr;
        const [safetyAgreements, workerCheckinAgreements, earlyStartAgreements] = await Promise.all([
            adminSupabase
                .from('user_agreements' as any)
                .select('booking_id')
                .in('booking_id', bookingIds)
                .eq('signer_role', 'WORKER_SAFETY'),
            adminSupabase
                .from('user_agreements' as any)
                .select('booking_id, timestamp, signature_hash')
                .in('booking_id', bookingIds)
                .eq('agreement_type', `Worker_On_Site_Checkin_${todayDateStr}`),
            adminSupabase
                .from('user_agreements' as any)
                .select('booking_id, timestamp')
                .in('booking_id', bookingIds)
                .eq('agreement_type', `Early_Start_Request_${todayDateStr}`),
        ]);

        const safetySet = new Set(((safetyAgreements.data as any[]) || []).map((s: any) => s.booking_id));
        const checkinMap = new Map<string, string>();
        const checkinPhotoMap = new Map<string, string>();
        const checkinGpsMap = new Map<string, { lat: number; lng: number }>();
        ((workerCheckinAgreements.data as any[]) || []).forEach((c: any) => {
            checkinMap.set(c.booking_id, c.timestamp);
            if (c.signature_hash) {
                try {
                    const parsed = JSON.parse(Buffer.from(c.signature_hash, 'base64').toString('utf8'));
                    if (parsed?.photo_url && typeof parsed.photo_url === 'string') {
                        checkinPhotoMap.set(c.booking_id, parsed.photo_url);
                    }
                    if (parsed?.gps && typeof parsed.gps.lat === 'number' && typeof parsed.gps.lng === 'number') {
                        checkinGpsMap.set(c.booking_id, { lat: parsed.gps.lat, lng: parsed.gps.lng });
                    }
                } catch {
                    // Ignore malformed signature_hash
                }
            }
        });
        const earlyStartSet = new Set(((earlyStartAgreements.data as any[]) || []).map((e: any) => e.booking_id));

        // Extract only projects with active bookings in the next 12 hours (or active today / worker on site)
        const activeProjectMap = new Map<string, { id: string; name: string }>();
        jobsiteBookings.forEach((b: any) => {
            const hasOnSiteCheckin = checkinMap.has(b.id);
            const hasActiveOrTodayEntry = (jobsiteEntries || []).some(
                e => e.booking_id === b.id && (e.status === 'Active' || e.clock_in)
            );
            const isToday = (b.start_date <= todayStr && b.end_date >= todayStr);

            if (isBookingActiveInNext12Hours(b, now) || hasOnSiteCheckin || hasActiveOrTodayEntry || isToday) {
                if (b.project?.id && b.project?.name) {
                    activeProjectMap.set(b.project.id, { id: b.project.id, name: b.project.name });
                }
            }
        });

        // Fallback: If no project was matched by active window, include any project associated with today's jobsite bookings
        if (activeProjectMap.size === 0) {
            jobsiteBookings.forEach((b: any) => {
                if (b.project?.id && b.project?.name) {
                    activeProjectMap.set(b.project.id, { id: b.project.id, name: b.project.name });
                }
            });
        }

        const allProjects = Array.from(activeProjectMap.values()).sort((a, b) => a.name.localeCompare(b.name));

        // Map each booking to a SupervisorJobsiteWorker row (excluding workers whose shift timesheet today is already Verified/approved)
        const supervisorWorkers = (jobsiteBookings as any[]).map((b: any): SupervisorJobsiteWorker | null => {
            const allBookingEntries = (jobsiteEntries || []).filter(e => e.booking_id === b.id);
            const activeEntry = allBookingEntries.find(e => e.status === 'Active' && !e.clock_out);
            const todayCompletedEntries = allBookingEntries.filter((e) => {
                if (!e.clock_out) return false;
                return toCompanyDateStr(new Date(e.clock_out)) === todayStr || (e.clock_in && toCompanyDateStr(new Date(e.clock_in)) === todayStr);
            });
            const latestCompletedToday = todayCompletedEntries[0] || null;

            if (!activeEntry && latestCompletedToday && String(latestCompletedToday.status).toLowerCase() === 'verified') {
                return null;
            }

            let status: SupervisorJobsiteWorker['status'] = 'Not_Clocked_In';
            let currentEntry: any = activeEntry || latestCompletedToday || null;

            if (activeEntry) {
                if (activeEntry.break_start) status = 'On_Break';
                else if (activeEntry.travel_start) status = 'Traveling';
                else status = 'Clocked_In';
            } else if (latestCompletedToday) {
                const rawStatus = String(latestCompletedToday.status || '');
                if (['Reported_Sick', 'Cancelled', 'No_Show', 'Disputed'].includes(rawStatus)) {
                    status = 'Not_Clocked_In';
                    currentEntry = null;
                } else {
                    status = 'Pending_Verification';
                }
            }

            const parseGps = (raw: any): { lat: number; lng: number } | null => {
                if (raw && typeof raw === 'object' && typeof raw.lat === 'number' && typeof raw.lng === 'number') {
                    return { lat: raw.lat, lng: raw.lng };
                }
                return null;
            };
            const parsedGps = parseGps(currentEntry?.gps_clock_in) || checkinGpsMap.get(b.id) || null;
            const parsedGpsOut = parseGps(currentEntry?.gps_clock_out);
            const isImageUrl = (u: any): u is string =>
                typeof u === 'string' && (/^https?:\/\//i.test(u) || u.startsWith('/') || u.startsWith('data:image/'));
            const resolvedStartPhoto = isImageUrl(currentEntry?.project_photo_url)
                ? currentEntry.project_photo_url
                : (checkinPhotoMap.get(b.id) || null);
            const resolvedEndPhoto = isImageUrl(currentEntry?.clock_out_photo_url)
                ? currentEntry.clock_out_photo_url
                : null;

            const lenderPolicy = b.lender_company_id ? policiesByCompany[b.lender_company_id] : null;

            return {
                bookingId: b.id,
                workerId: b.worker_id,
                workerName: b.worker?.full_name || 'Assigned Worker',
                workerEmail: b.worker?.email || undefined,
                workerAvatarUrl: b.worker?.avatar_url || null,
                projectName: b.project?.name || 'Project',
                projectId: b.project?.id || b.project_id || null,
                projectAddress: b.project?.address || undefined,
                projectLat: b.project?.lat ?? null,
                projectLng: b.project?.lng ?? null,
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
                gpsClockOut: parsedGpsOut,
                photoUrl: resolvedStartPhoto,
                clockOutPhotoUrl: resolvedEndPhoto,
                safetyConfirmed: safetySet.has(b.id) || !!b.safety_orientation_confirmed,
                workerCheckedInOnSite: checkinMap.has(b.id),
                workerCheckedInAt: checkinMap.get(b.id) || null,
                earlyStartRequested: earlyStartSet.has(b.id),
                breakPolicy: lenderPolicy || null,
                currentEntry: currentEntry,
                booking: b,
            };
        }).filter((w): w is SupervisorJobsiteWorker => w !== null);

        return (
            <div className="w-full space-y-6">
                <SupervisorJobsiteDashboard
                    workers={supervisorWorkers}
                    projects={allProjects}
                    supervisorOnSite={supervisorIsActiveOnSite}
                    companyName={(member as any).company?.name}
                    hasPersonalBooking={!!personalBooking}
                />
            </div>
        );
    }

    // If no borrowed workers scheduled today, show dashboard with empty project list and supervisor check-in/checkout
    return (
        <div className="w-full space-y-6">
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[]}
                supervisorOnSite={supervisorIsActiveOnSite}
                companyName={(member as any).company?.name}
                hasPersonalBooking={!!personalBooking}
            />
        </div>
    );
}
