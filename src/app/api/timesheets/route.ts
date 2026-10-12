import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { releasePayoutForTimeEntry } from "@/lib/services/payout";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

// GET — fetch time entries for verification (admin view)
export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Only Supervisors, Managers, Admins, or SuperAdmins can view company timesheets
    const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
    const rolesLower = memberRoles.map(r => r.toLowerCase());
    const allowedRoles = ['superadmin', 'admin', 'manager', 'supervisor'];
    if (!rolesLower.some(r => allowedRoles.includes(r))) {
        return NextResponse.json({ error: "Forbidden: Only supervisors, managers, and admins can view company timesheets" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") || "Pending";
    const perspective = searchParams.get("perspective") || "borrowed"; // 'borrowed' | 'lent'

    // Use admin client so borrowing company supervisors can view time_entries for workers borrowed on their projects
    const adminSupabase = await createAdminClient();

    // 1. Find all bookings affiliated with this company
    const { data: affiliatedBookings } = await adminSupabase
        .from('bookings')
        .select(`
            id,
            lender_company_id,
            borrower_company_id,
            work_order_id,
            lender:companies!bookings_lender_company_id_fkey(name),
            borrower:companies!bookings_borrower_company_id_fkey(name)
        `)
        .or(`lender_company_id.eq.${member.company_id},borrower_company_id.eq.${member.company_id}`);

    const bookingMap = new Map((affiliatedBookings || []).map(b => [b.id, b]));

    // Determine booking IDs for the active perspective
    const borrowedBookingIds = (affiliatedBookings || [])
        .filter(b => b.borrower_company_id === member.company_id)
        .map(b => b.id);

    const lentBookingIds = (affiliatedBookings || [])
        .filter(b => b.lender_company_id === member.company_id)
        .map(b => b.id);

    // Build query filter based on perspective
    let entriesQuery = adminSupabase
        .from('time_entries')
        .select(`
            *,
            project:projects(name, address, lat, lng, city, state, zip)
        `)
        .order('clock_in', { ascending: false });

    // Status filter
    if (statusParam === "Pending" || statusParam === "Pending_Verification") {
        entriesQuery = entriesQuery.in('status', ['Pending', 'Pending_Verification']);
    } else {
        entriesQuery = entriesQuery.eq('status', statusParam);
    }

    if (perspective === "borrowed") {
        // Borrowed workers: entries on bookings where current company is the borrower
        if (borrowedBookingIds.length > 0) {
            entriesQuery = entriesQuery.in('booking_id', borrowedBookingIds);
        } else {
            // No borrowed bookings exist
            return NextResponse.json({
                entries: [],
                counts: { Pending: 0, Disputed: 0, Verified: 0 },
            });
        }
    } else {
        // Lent workers: entries from workers of our company or on bookings where current company is the lender
        if (lentBookingIds.length > 0) {
            entriesQuery = entriesQuery.or(`company_id.eq.${member.company_id},booking_id.in.(${lentBookingIds.join(',')})`);
        } else {
            entriesQuery = entriesQuery.eq('company_id', member.company_id);
        }
    }

    const { data: entries, error } = await entriesQuery;

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Fetch worker info from public.users
    const userIds = [...new Set((entries || []).map(e => e.user_id))];
    const { data: users } = userIds.length > 0
        ? await adminSupabase.from('users').select('id, full_name, email').in('id', userIds)
        : { data: [] };
    const usersMap = new Map((users || []).map(u => [u.id, u]));

    // Attach worker & booking info
    const enrichedEntries = (entries || []).map(e => {
        const b = e.booking_id ? bookingMap.get(e.booking_id) : null;
        return {
            ...e,
            worker: usersMap.get(e.user_id) || null,
            booking: b ? {
                id: b.id,
                lender_company_id: b.lender_company_id,
                borrower_company_id: b.borrower_company_id,
                lender_name: (b.lender as any)?.name,
                borrower_name: (b.borrower as any)?.name,
            } : null,
        };
    });

    // Compute status counts for the selected perspective
    const statusCounts: Record<string, number> = { Pending: 0, Disputed: 0, Verified: 0 };
    let countsQuery = adminSupabase.from('time_entries').select('status');

    if (perspective === "borrowed") {
        if (borrowedBookingIds.length > 0) {
            countsQuery = countsQuery.in('booking_id', borrowedBookingIds);
        } else {
            return NextResponse.json({
                entries: enrichedEntries,
                counts: { Pending: 0, Disputed: 0, Verified: 0 },
            });
        }
    } else {
        if (lentBookingIds.length > 0) {
            countsQuery = countsQuery.or(`company_id.eq.${member.company_id},booking_id.in.(${lentBookingIds.join(',')})`);
        } else {
            countsQuery = countsQuery.eq('company_id', member.company_id);
        }
    }

    const { data: allEntries } = await countsQuery;

    (allEntries || []).forEach(e => {
        if (e.status === 'Pending' || e.status === 'Pending_Verification') {
            statusCounts['Pending']++;
        } else if (e.status === 'Disputed') {
            statusCounts['Disputed']++;
        } else if (e.status === 'Verified' || e.status === 'Completed') {
            statusCounts['Verified']++;
        }
    });

    return NextResponse.json({
        entries: enrichedEntries,
        counts: { Pending: statusCounts.Pending, Disputed: statusCounts.Disputed, Verified: statusCounts.Verified },
    });
}

// PATCH — approve or dispute a time entry (supervisor action)
export async function PATCH(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Verify company membership
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Only Supervisors, Managers, Admins, or SuperAdmins can verify timesheets
    const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
    const rolesLower = memberRoles.map(r => r.toLowerCase());
    const allowedRoles = ['superadmin', 'admin', 'manager', 'supervisor'];
    const hasPermission = rolesLower.some(r => allowedRoles.includes(r));
    if (!hasPermission) {
        return NextResponse.json({ error: "Insufficient permissions to verify timesheets" }, { status: 403 });
    }

    const body = await request.json();
    const { time_entry_id, action } = body;

    if (!time_entry_id || !action) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

    const adminSupabase = await createAdminClient();

    // Verify time entry exists and belongs to either lender company or borrower company
    const { data: targetEntry, error: targetError } = await adminSupabase
        .from('time_entries')
        .select('id, user_id, company_id, booking_id, booking:bookings(borrower_company_id, lender_company_id)')
        .eq('id', time_entry_id)
        .maybeSingle();

    if (targetError || !targetEntry) {
        return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
    }

    // 🔒 Conflict of Interest: A worker can NEVER approve or verify their own timesheet
    if (targetEntry.user_id === user.id) {
        return NextResponse.json({
            error: "Conflict of Interest: You cannot approve, dispute, or verify your own timesheet. Verification must be performed by the host company supervisor or admin."
        }, { status: 403 });
    }

    const bookingData = (targetEntry as any).booking;
    const isLenderCompany = targetEntry.company_id === member.company_id || bookingData?.lender_company_id === member.company_id;
    const isBorrowerCompany = bookingData?.borrower_company_id === member.company_id;

    if (!isLenderCompany && !isBorrowerCompany && !rolesLower.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: You do not have permission to verify this time entry" }, { status: 403 });
    }

    // Only borrowing company (host employer) supervisors/admins can approve timesheets to release escrow payouts
    if (action === "approve" && !isBorrowerCompany && !rolesLower.includes("superadmin")) {
        return NextResponse.json({
            error: "Forbidden: Only the borrowing (host) company supervisor or admin can approve timesheets and authorize payouts."
        }, { status: 403 });
    }

    const now = new Date().toISOString();

    if (action === "approve") {
        // Update status to Verified and set verified_at / verified_by
        const { data, error } = await adminSupabase
            .from('time_entries')
            .update({
                status: 'Verified',
                verified_at: now,
                verified_by: user.id,
                updated_at: now,
            })
            .eq('id', time_entry_id)
            .select()
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        // 🔑 Trigger Stripe payout (non-fatal — log errors but don't fail the response)
        const payoutResult = await releasePayoutForTimeEntry(time_entry_id);
        if (!payoutResult.success) {
            console.error(`Payout failed for time entry ${time_entry_id}:`, payoutResult.error);
            return NextResponse.json({
                ...data,
                payout_status: 'failed',
                payout_error: payoutResult.error,
            });
        }

        // Notify the worker their timesheet was approved
        try {
            const entryData = data as any;
            if (entryData?.user_id) {
                const projectName = entryData.project_id
                    ? (await adminSupabase.from('projects').select('name').eq('id', entryData.project_id).maybeSingle()).data?.name
                    : null;
                await adminSupabase.from('notifications').insert({
                    user_id: entryData.user_id,
                    title: 'Timesheet Approved ✅',
                    message: `Your timesheet for ${projectName || 'your recent shift'} has been approved and payment released.`,
                    type: 'success',
                    read: false,
                    action_url: '/app/time-clock'
                });
            }
        } catch (notifErr) {
            console.error('Failed to send timesheet approval notification:', notifErr);
        }

        return NextResponse.json({
            ...data,
            payout_status: 'released',
            payout_amount_cents: payoutResult.payoutAmountCents,
            stripe_transfer_id: payoutResult.transferId,
        });

    } else if (action === "no_show") {
        const { data, error } = await adminSupabase
            .from('time_entries')
            .update({
                status: 'No_Show',
                notes: `[Marked No-Show by Supervisor] Worker failed to attend scheduled shift.`,
                updated_at: now,
            })
            .eq('id', time_entry_id)
            .select()
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true, ...data });

    } else if (action === "dispute") {
        const { data, error } = await adminSupabase
            .from('time_entries')
            .update({
                status: 'Disputed',
                updated_at: now,
            })
            .eq('id', time_entry_id)
            .select()
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        // Inject system message to start the chat
        await supabase.from('dispute_messages').insert({
            time_entry_id: time_entry_id,
            sender_id: user.id,
            sender_company_id: member.company_id,
            message: "Supervisor flagged this timesheet for review.",
            is_system_message: true,
        });

        // Notify the worker their timesheet was disputed
        try {
            const adminSupabase = await createAdminClient();
            const entryData = data as any;
            if (entryData?.user_id) {
                const projectName = entryData.project_id
                    ? (await adminSupabase.from('projects').select('name').eq('id', entryData.project_id).maybeSingle()).data?.name
                    : null;
                await adminSupabase.from('notifications').insert({
                    user_id: entryData.user_id,
                    title: 'Timesheet Disputed ⚠️',
                    message: `Your supervisor has flagged your timesheet for ${projectName || 'a recent shift'} for review.`,
                    type: 'warning',
                    read: false,
                    action_url: '/app/time-clock'
                });
            }
        } catch (notifErr) {
            console.error('Failed to send timesheet dispute notification:', notifErr);
        }

        return NextResponse.json(data);

    } else {
        return NextResponse.json({ error: "Invalid action. Use 'approve' or 'dispute'" }, { status: 400 });
    }
}
