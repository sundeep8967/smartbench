import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { getSupervisorAgreementTypes } from "@/lib/utils/supervisor-agreements";

export const dynamic = 'force-dynamic';

/**
 * POST /api/supervisor/checkout
 *
 * Handles supervisor check-out of the project with strict safety conditions:
 * Condition 1: All workers on-site have already clocked out.
 * Condition 2: If workers are still clocked in, another supervisor MUST be checked into the project.
 * If Condition 2 is met, all currently clocked-in workers receive a notification of supervisor change.
 */
export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);
        if (!member) {
            return NextResponse.json({ error: "No active company" }, { status: 403 });
        }

        const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
        const rolesLower = memberRoles.map(r => r.toLowerCase());
        const allowedRoles = ['superadmin', 'admin', 'manager', 'supervisor'];
        if (!rolesLower.some(r => allowedRoles.includes(r))) {
            return NextResponse.json({ error: "Only supervisors or admins can manage project presence" }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const { booking_id, project_id } = body;

        const adminSupabase = await createAdminClient();
        const { primaryDateStr, primaryCheckoutType, allCheckinTypes, allCheckoutTypes } = getSupervisorAgreementTypes();

        // 1. Verify current supervisor is checked in (query all checkins and checkouts across the active date window)
        const [userCheckinRes, userCheckoutRes] = await Promise.all([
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

        const latestCheckin = userCheckinRes.data;
        const latestCheckout = userCheckoutRes.data;

        const isCurrentlyCheckedIn = !!latestCheckin && (
            !latestCheckout || new Date(latestCheckin.timestamp).getTime() > new Date(latestCheckout.timestamp).getTime()
        );

        if (!isCurrentlyCheckedIn) {
            return NextResponse.json({ error: "You are not currently checked into this project." }, { status: 400 });
        }

        // 2. Fetch active bookings for this borrower company / site contact within the current +/- 24h window
        // (excludes stale past-date bookings while preserving overnight shifts)
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const toUtcDateStr = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
        const yesterdayStr = toUtcDateStr(new Date(now.getTime() - 24 * 60 * 60 * 1000));
        const tomorrowStr = toUtcDateStr(new Date(now.getTime() + 24 * 60 * 60 * 1000));
        const thirtySixHoursAgoIso = new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString();

        let bookingsQuery = adminSupabase
            .from('bookings')
            .select(`
                id,
                worker_id,
                project_id,
                borrower_company_id,
                worker:users!bookings_worker_id_fkey(id, full_name),
                project:projects(id, name)
            `)
            .or(`borrower_company_id.eq.${member.company_id},primary_site_contact_id.eq.${user.id}`)
            .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
            .lte('start_date', tomorrowStr)
            .gte('end_date', yesterdayStr);

        if (typeof project_id === 'string' && project_id.trim()) {
            bookingsQuery = bookingsQuery.eq('project_id', project_id.trim());
        }

        const { data: companyBookings } = await bookingsQuery;

        const bookingIds = (companyBookings || []).map(b => b.id);

        // 3. Find any recent active time entries (workers still clocked in within the active shift window)
        let activeEntries: any[] = [];
        if (bookingIds.length > 0) {
            const { data: entries } = await adminSupabase
                .from('time_entries')
                .select('id, user_id, booking_id, clock_in, clock_out, status')
                .in('booking_id', bookingIds)
                .eq('status', 'Active')
                .is('clock_out', null)
                .gte('clock_in', thirtySixHoursAgoIso);
            activeEntries = entries || [];
        }

        const workersStillClockedIn = activeEntries.length > 0;

        // 4. Check if another supervisor is checked into the project / company
        let otherSupervisorOnSite = false;
        let incomingSupervisorName = "Another Supervisor";

        // Query checkins for other users in this company across active date window
        const { data: allSupCheckins } = await adminSupabase
            .from('user_agreements')
            .select('id, user_id, timestamp, user:users!user_agreements_user_id_fkey(id, full_name)')
            .eq('company_id', member.company_id)
            .in('agreement_type', allCheckinTypes)
            .neq('user_id', user.id);

        if (allSupCheckins && allSupCheckins.length > 0) {
            // Check that the other supervisor has not also checked out
            const otherUserIds = allSupCheckins.map(s => s.user_id);
            const { data: otherCheckouts } = await adminSupabase
                .from('user_agreements')
                .select('user_id, timestamp')
                .in('user_id', otherUserIds)
                .in('agreement_type', allCheckoutTypes);

            const checkoutMap = new Map((otherCheckouts || []).map(c => [c.user_id, c.timestamp]));

            // An active other supervisor is one whose latest checkin is AFTER their checkout (or no checkout)
            const activeOtherSup = allSupCheckins.find(s => {
                const checkoutTime = checkoutMap.get(s.user_id);
                if (!checkoutTime) return true;
                return new Date(s.timestamp).getTime() > new Date(checkoutTime).getTime();
            });

            if (activeOtherSup) {
                otherSupervisorOnSite = true;
                incomingSupervisorName = (activeOtherSup.user as any)?.full_name || "Another Supervisor";
            }
        }

        // 5. Evaluate conditions:
        // Option 1: Worker has already clocked out (workersStillClockedIn === false) -> ALLOW
        // Option 2: Worker is still clocked in AND another supervisor is clocked in -> ALLOW & NOTIFY
        if (workersStillClockedIn && !otherSupervisorOnSite) {
            return NextResponse.json({
                error: "You cannot check out while workers are still clocked into the project. A supervisor must remain on-site unless another supervisor has checked in to relieve you.",
                active_workers_count: activeEntries.length,
                requires_relief_supervisor: true,
            }, { status: 400 });
        }

        // 6. Record supervisor checkout agreement record
        const ipAddress = request.headers.get("x-forwarded-for") || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";

        const { data: checkoutData, error: checkoutErr } = await adminSupabase
            .from('user_agreements')
            .insert({
                user_id: user.id,
                company_id: member.company_id,
                booking_id: booking_id || null,
                agreement_type: primaryCheckoutType,
                signer_role: 'SUPERVISOR_ON_SITE',
                ip_address: ipAddress,
                user_agent: userAgent,
                signature_hash: Buffer.from(`${user.id}:${primaryDateStr}:SUPERVISOR_CHECKOUT:${Date.now()}`).toString('base64'),
            })
            .select()
            .single();

        if (checkoutErr) {
            return NextResponse.json({ error: checkoutErr.message }, { status: 500 });
        }

        // 7. If Option 2 occurred (workers still clocked in, relief supervisor present),
        // send notifications to all currently clocked-in workers!
        if (workersStillClockedIn && otherSupervisorOnSite) {
            const currentSupName = (user.user_metadata?.full_name as string) || "Your Supervisor";
            const notificationRows = activeEntries.map(entry => {
                return {
                    user_id: entry.user_id,
                    type: 'info',
                    title: 'Supervisor Handover Notice 🔄',
                    message: `${currentSupName} has checked out of the project. ${incomingSupervisorName} has checked in and is now your active on-site supervisor.`,
                    read: false,
                    action_url: '/app/time-clock',
                };
            });

            if (notificationRows.length > 0) {
                try {
                    await adminSupabase.from('notifications').insert(notificationRows);
                } catch (notifErr) {
                    console.error("Failed to insert supervisor handover notifications:", notifErr);
                }
            }
        }

        return NextResponse.json({
            success: true,
            checked_out_at: new Date().toISOString(),
            record_id: checkoutData.id,
            handover_occurred: workersStillClockedIn && otherSupervisorOnSite,
            relief_supervisor: otherSupervisorOnSite ? incomingSupervisorName : null,
        });
    } catch (err: any) {
        console.error("Supervisor checkout error:", err);
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}
