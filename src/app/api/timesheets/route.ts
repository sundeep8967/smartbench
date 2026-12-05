import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { releasePayoutForTimeEntry } from "@/lib/services/payout";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { sweepExpiredTimesheets } from "@/lib/services/timesheet-auto-approve";
import { resolveBreakPolicy } from "@/lib/utils/break-policy";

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
    const { data: affiliatedBookingsRaw } = await (adminSupabase
        .from('bookings') as any)
        .select(`
            id,
            lender_company_id,
            borrower_company_id,
            work_order_id,
            shift_start_time,
            shift_end_time,
            disruption_status,
            contest_deadline_at,
            lender:companies!bookings_lender_company_id_fkey(name, break_policy_type, break_duration_minutes, break_required_after_hours, lunch_policy_type, lunch_duration_minutes, lunch_required_after_hours),
            borrower:companies!bookings_borrower_company_id_fkey(name)
        `)
        .or(`lender_company_id.eq.${member.company_id},borrower_company_id.eq.${member.company_id}`);

    const affiliatedBookings: any[] = affiliatedBookingsRaw || [];
    const bookingMap = new Map(affiliatedBookings.map(b => [b.id, b]));

    // Determine booking IDs for the active perspective
    const borrowedBookingIds = affiliatedBookings
        .filter(b => b.borrower_company_id === member.company_id)
        .map(b => b.id);

    const lentBookingIds = affiliatedBookings
        .filter(b => b.lender_company_id === member.company_id)
        .map(b => b.id);

    // Identify any bookings actively in a 4-Hour Contest Window (§10.2 & §12.1)
    // Their timesheets are governed by the contest hold rather than standard supervisor manual approval
    const pendingContestBookingIds = new Set(
        affiliatedBookings
            .filter(b => b.disruption_status === 'Pending_Contest')
            .map(b => b.id)
    );

    // Filter out contest bookings from manual approval lists
    const eligibleBorrowedBookingIds = borrowedBookingIds.filter(id => !pendingContestBookingIds.has(id));
    const eligibleLentBookingIds = lentBookingIds.filter(id => !pendingContestBookingIds.has(id));

    // Self-healing: auto-approve any expired timesheets on load (PRD Story 5.9 SLA)
    const allCompanyBookingIds = [...borrowedBookingIds, ...lentBookingIds];
    if (allCompanyBookingIds.length > 0) {
        try {
            await sweepExpiredTimesheets(adminSupabase, { bookingIds: allCompanyBookingIds });
        } catch (sweepErr) {
            console.error('[Timesheets] Self-healing auto-approve sweep error:', sweepErr);
        }
    }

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
        // Exclude bookings currently undergoing a 4-Hour Contest Window from manual approval queues
        const targetBookingIds = (statusParam === "Pending" || statusParam === "Pending_Verification")
            ? eligibleBorrowedBookingIds
            : borrowedBookingIds;

        if (targetBookingIds.length > 0) {
            entriesQuery = entriesQuery.in('booking_id', targetBookingIds);
        } else {
            // No matching borrowed bookings exist
            return NextResponse.json({
                entries: [],
                counts: { Pending: 0, Disputed: 0, Verified: 0 },
            });
        }
    } else {
        // Lent workers: entries from workers of our company or on bookings where current company is the lender
        const targetBookingIds = (statusParam === "Pending" || statusParam === "Pending_Verification")
            ? eligibleLentBookingIds
            : lentBookingIds;

        if (targetBookingIds.length > 0) {
            entriesQuery = entriesQuery.or(`company_id.eq.${member.company_id},booking_id.in.(${targetBookingIds.join(',')})`);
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
                shift_start_time: (b as any)?.shift_start_time,
                shift_end_time: (b as any)?.shift_end_time,
                lender_name: (b.lender as any)?.name,
                borrower_name: (b.borrower as any)?.name,
                lender_break_policy: resolveBreakPolicy(b.lender as any, null),
            } : null,
        };
    });

    // Compute status counts for the selected perspective
    // Note: Pending count excludes shifts currently paused in a 4-Hour Contest Window
    const statusCounts: Record<string, number> = { Pending: 0, Disputed: 0, Verified: 0 };
    let countsQuery = adminSupabase.from('time_entries').select('booking_id, status');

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
            // Exclude from "Needs My Approval" count if booking is actively in 4-Hour Contest Hold
            if (!e.booking_id || !pendingContestBookingIds.has(e.booking_id)) {
                statusCounts['Pending']++;
            }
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

    } else if (action === "edit") {
        const { field, new_time, reason, timezone, break_index } = body;
        if (!field || !new_time) {
            return NextResponse.json({ error: "field and new_time required for edit" }, { status: 400 });
        }

        const validFields = ['clock_in', 'clock_out', 'break_start', 'break_end'];
        if (!validFields.includes(field)) {
            return NextResponse.json({ error: "Invalid field for time edit" }, { status: 400 });
        }

        // Fetch current entry to get original value and current edit_audit_log
        const { data: currentEntryRaw, error: fetchErr } = await (adminSupabase
            .from('time_entries') as any)
            .select('clock_in, clock_out, break_start, break_end, edit_audit_log, notes, status')
            .eq('id', time_entry_id)
            .single();

        const currentEntry = currentEntryRaw as any;
        if (fetchErr || !currentEntry) {
            return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
        }

        if (currentEntry.status === 'Verified') {
            return NextResponse.json({ error: "Verified timesheets cannot be edited" }, { status: 400 });
        }

        // Construct ISO timestamp for the new time on the same date as clock_in in the target timezone
        const targetTz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : 'America/Chicago';
        const baseDateStr = (() => {
            if (!currentEntry.clock_in) return new Date().toISOString().slice(0, 10);
            try {
                return new Intl.DateTimeFormat('en-CA', { timeZone: targetTz }).format(new Date(currentEntry.clock_in));
            } catch {
                return currentEntry.clock_in.slice(0, 10);
            }
        })();

        let newISO: string;
        if (new_time.includes("T")) {
            newISO = new Date(new_time).toISOString();
        } else {
            const [y, m, d] = baseDateStr.split('-').map(Number);
            const [hh, mm] = String(new_time).split(':').map(Number);
            const approxUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0));
            let offsetMs = 0;
            try {
                const utcDate = new Date(approxUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
                const tzDate = new Date(approxUtc.toLocaleString('en-US', { timeZone: targetTz }));
                offsetMs = tzDate.getTime() - utcDate.getTime();
            } catch {
                offsetMs = 0;
            }
            newISO = new Date(approxUtc.getTime() - offsetMs).toISOString();
        }

        const originalValue = (currentEntry as any)[field] ?? null;
        const auditRecord = {
            field,
            original_value: originalValue,
            new_value: newISO,
            reason: reason || "Supervisor edit from Timesheets",
            edited_by: user.id,
            edited_by_role: "supervisor",
            edited_at: now,
        };

        const currentLog: any[] = Array.isArray((currentEntry as any).edit_audit_log)
            ? (currentEntry as any).edit_audit_log
            : [];

        const updatePayload: any = {
            [field]: newISO,
            edit_audit_log: [...currentLog, auditRecord],
            updated_at: now,
        };

        // Recalculate total_break_minutes and sync [BREAKS_JSON] if editing break times
        if (field === 'break_start' || field === 'break_end') {
            const bStart = field === 'break_start' ? new Date(newISO) : (currentEntry.break_start ? new Date(currentEntry.break_start) : null);
            const bEnd = field === 'break_end' ? new Date(newISO) : (currentEntry.break_end ? new Date(currentEntry.break_end) : null);
            if (bStart && bEnd && bEnd > bStart) {
                updatePayload.total_break_minutes = Math.round((bEnd.getTime() - bStart.getTime()) / 60000);
            }

            if (typeof currentEntry.notes === 'string' && currentEntry.notes.includes('[BREAKS_JSON:')) {
                const match = currentEntry.notes.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
                if (match && match[1]) {
                    try {
                        const breaksArr = JSON.parse(match[1]);
                        if (Array.isArray(breaksArr) && breaksArr.length > 0) {
                            const idx = Number.isInteger(break_index) && break_index >= 0 && break_index < breaksArr.length ? break_index : 0;
                            const targetBreak = { ...(breaksArr[idx] || {}) };
                            if (field === 'break_start') targetBreak.start = newISO;
                            if (field === 'break_end') targetBreak.end = newISO;
                            if (targetBreak.start && targetBreak.end) {
                                const dur = Math.round((new Date(targetBreak.end).getTime() - new Date(targetBreak.start).getTime()) / 60000);
                                if (dur >= 0) targetBreak.duration_minutes = dur;
                            }
                            breaksArr[idx] = targetBreak;
                            const totalFromBreaks = breaksArr.reduce((sum: number, b: any) => sum + (Number(b.duration_minutes) || 0), 0);
                            if (totalFromBreaks > 0) {
                                updatePayload.total_break_minutes = totalFromBreaks;
                            }
                            const cleanedNotes = currentEntry.notes.replace(/\[BREAKS_JSON:\[[\s\S]*?\]\]/g, '').trim();
                            updatePayload.notes = `${cleanedNotes ? cleanedNotes + ' ' : ''}[BREAKS_JSON:${JSON.stringify(breaksArr)}]`;
                        }
                    } catch {
                        // Ignore malformed [BREAKS_JSON]
                    }
                }
            }
        }

        const { data: updatedData, error: updateErr } = await adminSupabase
            .from('time_entries')
            .update(updatePayload)
            .eq('id', time_entry_id)
            .select()
            .single();

        if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 });
        return NextResponse.json({ success: true, ...updatedData });

    } else {
        return NextResponse.json({ error: "Invalid action. Use 'approve', 'dispute', 'no_show', or 'edit'" }, { status: 400 });
    }
}
