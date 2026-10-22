import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export const dynamic = 'force-dynamic';

/**
 * POST /api/supervisor/checkout
 *
 * Handles supervisor clock-out of the jobsite with strict safety conditions:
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
            return NextResponse.json({ error: "Only supervisors or admins can manage jobsite presence" }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const { booking_id, project_id } = body;

        const adminSupabase = await createAdminClient();
        const todayStr = new Date().toISOString().split('T')[0];
        const checkinAgreementType = `Supervisor_Jobsite_Checkin_${todayStr}`;
        const checkoutAgreementType = `Supervisor_Jobsite_Checkout_${todayStr}`;

        // 1. Verify current supervisor is checked in
        const { data: currentCheckin } = await adminSupabase
            .from('user_agreements')
            .select('id, created_at, timestamp')
            .eq('user_id', user.id)
            .eq('agreement_type', checkinAgreementType)
            .order('timestamp', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (!currentCheckin) {
            return NextResponse.json({ error: "You are not currently checked into this jobsite." }, { status: 400 });
        }

        // 2. Fetch all bookings for this borrower company today
        const { data: companyBookings } = await adminSupabase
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
            .in('status', ['Confirmed', 'Active', 'confirmed', 'active']);

        const bookingIds = (companyBookings || []).map(b => b.id);

        // 3. Find any active time entries (workers still clocked in)
        let activeEntries: any[] = [];
        if (bookingIds.length > 0) {
            const { data: entries } = await adminSupabase
                .from('time_entries')
                .select('id, user_id, booking_id, clock_in, clock_out, status')
                .in('booking_id', bookingIds)
                .eq('status', 'Active')
                .is('clock_out', null);
            activeEntries = entries || [];
        }

        const workersStillClockedIn = activeEntries.length > 0;

        // 4. Check if another supervisor is checked into the project / company today
        let otherSupervisorOnSite = false;
        let incomingSupervisorName = "Another Supervisor";

        // Query checkins today for other users in this company
        const { data: allSupCheckins } = await adminSupabase
            .from('user_agreements')
            .select('id, user_id, timestamp, user:users!user_agreements_user_id_fkey(id, full_name)')
            .eq('company_id', member.company_id)
            .eq('agreement_type', checkinAgreementType)
            .neq('user_id', user.id);

        if (allSupCheckins && allSupCheckins.length > 0) {
            // Check that the other supervisor has not also checked out
            const otherUserIds = allSupCheckins.map(s => s.user_id);
            const { data: otherCheckouts } = await adminSupabase
                .from('user_agreements')
                .select('user_id, timestamp')
                .in('user_id', otherUserIds)
                .eq('agreement_type', checkoutAgreementType);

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
                error: "You cannot clock out while workers are still clocked into the jobsite. A supervisor must remain on-site unless another supervisor has clocked in to relieve you.",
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
                agreement_type: checkoutAgreementType,
                signer_role: 'SUPERVISOR_ON_SITE',
                ip_address: ipAddress,
                user_agent: userAgent,
                signature_hash: Buffer.from(`${user.id}:${todayStr}:SUPERVISOR_CHECKOUT:${Date.now()}`).toString('base64'),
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
                    message: `${currentSupName} has clocked out of the jobsite. ${incomingSupervisorName} has clocked in and is now your active on-site supervisor.`,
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
