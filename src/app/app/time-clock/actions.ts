"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

interface GpsCoords {
    lat: number;
    lng: number;
    accuracy: number;
}

export async function timeClockAction(
    action: "clock_in" | "clock_out" | "start_break" | "end_break" | "start_travel" | "end_travel",
    projectId?: string,
    timeEntryId?: string,
    gps?: GpsCoords | null,
    photoUrl?: string | null,
    draftData?: {
        clock_in?: string;
        clock_out?: string;
        system_clock_out?: string;
        total_break_minutes?: number;
        travel_duration_minutes?: number;
        notes?: string;
    }
) {
    try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const member = await getTenantContext(supabase, user.id);

    if (!member) throw new Error("No active company");

    let result;

    switch (action) {
        case 'clock_in': {
            let effectivePhotoUrl = photoUrl || null;
            let effectiveGps = gps || null;

            // Check no existing active shift
            const { data: existing } = await supabase
                .from('time_entries')
                .select('id')
                .eq('user_id', user.id)
                .eq('status', 'Active')
                .is('clock_out', null)
                .maybeSingle();

            if (existing) {
                throw new Error("You already have an active shift in progress.");
            }

            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, '0');
            const toUtcDateStr = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
            const companyTz = 'America/Chicago';
            const localDateStr = (() => {
                try {
                    return new Intl.DateTimeFormat('en-CA', { timeZone: companyTz }).format(now);
                } catch {
                    return toUtcDateStr(now);
                }
            })();
            const past14h = new Date(now.getTime() - 14 * 60 * 60 * 1000);
            const future14h = new Date(now.getTime() + 14 * 60 * 60 * 1000);
            const candidateDates = new Set<string>([localDateStr, toUtcDateStr(now), toUtcDateStr(past14h), toUtcDateStr(future14h)]);
            for (const t of [past14h, now, future14h]) {
                try {
                    candidateDates.add(new Intl.DateTimeFormat('en-CA', { timeZone: companyTz }).format(t));
                } catch {
                    candidateDates.add(toUtcDateStr(t));
                }
            }
            const sortedDates = Array.from(candidateDates).sort();
            const queryMinDate = sortedDates[0];
            const queryMaxDate = sortedDates[sortedDates.length - 1];
            const todayStr = localDateStr;

            // Section 7.4: Gated Clock-In — secondary insurance approval must be complete
            let bookingId: string | null = null;
            if (projectId) {
                let { data: bookingData } = await (supabase
                    .from('bookings')
                    .select('id, insurance_status, coi_verified_at, coi_verified_by_user_id')
                    .eq('worker_id', user.id)
                    .eq('project_id', projectId)
                    .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
                    .lte('start_date', queryMaxDate)
                    .gte('end_date', queryMinDate)
                    .order('start_date', { ascending: false })
                    .limit(1)
                    .maybeSingle() as any);

                // Fallback for testing: look up any confirmed/active booking for this project/worker
                if (!bookingData) {
                    const { data: fallbackBooking } = await (supabase
                        .from('bookings')
                        .select('id, insurance_status, coi_verified_at, coi_verified_by_user_id')
                        .eq('worker_id', user.id)
                        .in('status', ['Confirmed', 'Active', 'confirmed', 'active'])
                        .order('created_at', { ascending: false })
                        .limit(1)
                        .maybeSingle() as any);
                    if (fallbackBooking) {
                        bookingData = fallbackBooking;
                    }
                }

                if (bookingData?.insurance_status === 'Pending_Verification') {
                    throw new Error("Cannot clock in: Secondary insurance verification is pending lender approval.");
                }

                // Enforce Worker Dispatch Acceptance: Worker must accept dispatch before clocking in (Legal.md §1 Matrix Row 10)
                if (bookingData?.id && bookingData.id !== 'test-booking-demo') {
                    const adminSupabase = await createAdminClient();
                    const { data: workerAgreements } = await (adminSupabase
                        .from('user_agreements') as any)
                        .select('id')
                        .eq('booking_id', bookingData.id)
                        .or('signer_role.eq.WORKER,signer_role.eq.LENDER_ADMIN_DUAL_CAPACITY,agreement_type.ilike.%Worker_Acceptance%')
                        .limit(1);

                    const isDualCapacity = Boolean(
                        bookingData.coi_verified_at &&
                        bookingData.coi_verified_by_user_id &&
                        bookingData.coi_verified_by_user_id === user.id
                    );

                    if ((!workerAgreements || workerAgreements.length === 0) && !isDualCapacity) {
                        throw new Error("Cannot clock in: You must accept this dispatch assignment before clocking in.");
                    }
                }
                bookingId = bookingData?.id && bookingData.id !== 'test-booking-demo' ? bookingData.id : null;
            }

            // Recover arrival photo and GPS from "I'm Here" check-in (user_agreements) when auto-clocking in
            if (!effectivePhotoUrl || effectivePhotoUrl === 'on_site_checkin_verified' || !effectiveGps) {
                const adminSupabase = await createAdminClient();
                const checkinTypes = Array.from(candidateDates).map(d => `Worker_On_Site_Checkin_${d}`);
                let checkinQuery = (adminSupabase
                    .from('user_agreements') as any)
                    .select('signature_hash')
                    .eq('user_id', user.id)
                    .in('agreement_type', checkinTypes)
                    .order('timestamp', { ascending: false })
                    .limit(1);

                if (bookingId) {
                    checkinQuery = checkinQuery.eq('booking_id', bookingId);
                }

                const { data: checkinAg } = await checkinQuery.maybeSingle();
                if (checkinAg?.signature_hash) {
                    try {
                        const parsed = JSON.parse(Buffer.from(checkinAg.signature_hash, 'base64').toString('utf8'));
                        if ((!effectivePhotoUrl || effectivePhotoUrl === 'on_site_checkin_verified') && parsed.photo_url) {
                            effectivePhotoUrl = parsed.photo_url;
                        }
                        if (!effectiveGps && parsed.gps) {
                            effectiveGps = parsed.gps;
                        }
                    } catch {
                        // Ignore malformed signature_hash
                    }
                }
            }

            if (!effectivePhotoUrl) {
                throw new Error("A project photo is required to clock in.");
            }

            // ── Edge Case & Shift Limit Enforcement ──
            // Calculate total hours already clocked today for this user (looking back 24h to cover local timezone date boundaries)
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const { data: todayEntries } = await supabase
                .from('time_entries')
                .select('id, clock_in, clock_out, total_break_minutes')
                .eq('user_id', user.id)
                .gte('clock_in', twentyFourHoursAgo)
                .not('clock_out', 'is', null);

            let totalMinutesWorkedToday = 0;
            const localTodayDateString = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
            const matchingTodayEntries = (todayEntries || []).filter(e => {
                if (!e.clock_in) return false;
                return new Date(e.clock_in).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) === localTodayDateString;
            });

            matchingTodayEntries.forEach(e => {
                if (e.clock_in && e.clock_out) {
                    const dur = Math.max(0, Math.round((new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime()) / 60000) - (e.total_break_minutes || 0));
                    totalMinutesWorkedToday += dur;
                }
            });
            const totalHoursWorkedToday = totalMinutesWorkedToday / 60;

            // Check if there is an approved overtime request across candidate dates
            let otQuery = supabase
                .from('overtime_requests')
                .select('id, requested_hours, status')
                .eq('worker_id', user.id)
                .in('shift_date', Array.from(candidateDates))
                .eq('status', 'Approved');

            if (bookingId) {
                otQuery = otQuery.eq('booking_id', bookingId);
            }

            const { data: approvedOt } = await (otQuery
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle() as any);

            // Fetch scheduled shift hours and end time from booking if available (robust 12h AM/PM & 24h parsing)
            let scheduledHours = 8;
            if (bookingId) {
                const { data: bData } = await (supabase
                    .from('bookings')
                    .select('shift_start_time, shift_end_time')
                    .eq('id', bookingId)
                    .maybeSingle() as any);
                if (bData?.shift_start_time && bData?.shift_end_time) {
                    const parseMinutes = (t: string) => {
                        const m = String(t).trim().match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
                        if (!m) return null;
                        let h = parseInt(m[1], 10);
                        const min = parseInt(m[2], 10);
                        if (m[3]) {
                            const mer = m[3].toUpperCase();
                            if (mer === "PM" && h < 12) h += 12;
                            if (mer === "AM" && h === 12) h = 0;
                        }
                        return h * 60 + min;
                    };
                    const sm = parseMinutes(bData.shift_start_time);
                    const em = parseMinutes(bData.shift_end_time);
                    if (sm !== null && em !== null) {
                        let diff = em - sm;
                        if (diff < 0) diff += 24 * 60;
                        if (diff > 0) scheduledHours = diff / 60;

                        // Enforce cutoff: Worker cannot clock in to an unstarted shift that has already ended
                        // Use America/Chicago wall-clock time to match shift_start_time / shift_end_time (server runs in UTC)
                        const localParts = new Intl.DateTimeFormat('en-US', {
                            timeZone: 'America/Chicago',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                        }).formatToParts(now);
                        const localH = parseInt(localParts.find(p => p.type === 'hour')?.value || '0', 10) % 24;
                        const localM = parseInt(localParts.find(p => p.type === 'minute')?.value || '0', 10);
                        const nowMins = localH * 60 + localM;
                        let hasShiftEnded = false;
                        if (sm <= em) {
                            // Standard same-day shift (e.g. 12:00 AM - 8:30 AM or 8:00 AM - 4:30 PM)
                            hasShiftEnded = nowMins > em;
                        } else {
                            // Overnight shift crossing midnight (e.g. 10:00 PM - 6:00 AM)
                            // Shift has ended if nowMins is past em AND before sm
                            hasShiftEnded = nowMins > em && nowMins < sm;
                        }

                        if (hasShiftEnded && !approvedOt) {
                            throw new Error("This shift has already ended. Clock-in is closed for unstarted past shifts.");
                        }
                    }
                }
            }

            // If the worker has already clocked out of a shift today, prevent starting another shift without approved overtime
            const hasCompletedShiftToday = matchingTodayEntries.some(e => e.clock_out !== null);
            if (hasCompletedShiftToday && !approvedOt) {
                throw new Error("You have already completed your shift for today. An approved Overtime Request is required from your supervisor to clock back into this shift.");
            }

            // Also check total hours limit against scheduledHours (or standard shift)
            if (totalHoursWorkedToday >= Math.max(1, scheduledHours - 0.25) && !approvedOt) {
                throw new Error("You have already completed your scheduled shift hours for today. An approved Overtime Request is required from your supervisor to clock back into this shift.");
            }

            const clockInTime = new Date().toISOString();

            // Resolve real photo/GPS from "I'm Here" check-in when auto-clock-in passed the placeholder token
            if ((!effectivePhotoUrl || effectivePhotoUrl === 'on_site_checkin_verified') && bookingId) {
                try {
                    const adminSupa = await createAdminClient();
                    const { data: checkinAg } = await (adminSupa.from('user_agreements' as any) as any)
                        .select('signature_hash')
                        .eq('user_id', user.id)
                        .eq('booking_id', bookingId)
                        .like('agreement_type', 'Worker_On_Site_Checkin_%')
                        .order('timestamp', { ascending: false })
                        .limit(1)
                        .maybeSingle();
                    if (checkinAg?.signature_hash) {
                        const parsed = JSON.parse(Buffer.from(checkinAg.signature_hash, 'base64').toString('utf8'));
                        if (parsed?.photo_url) effectivePhotoUrl = parsed.photo_url;
                        if (!effectiveGps && parsed?.gps) effectiveGps = parsed.gps;
                    }
                } catch {
                    // Non-fatal fallback
                }
            }
            if (effectivePhotoUrl === 'on_site_checkin_verified') {
                effectivePhotoUrl = null;
            }

            const isOvertimeShift = totalHoursWorkedToday >= 7.75 && !!approvedOt;

            const { data, error } = await supabase
                .from('time_entries')
                .insert({
                    user_id: user.id,
                    company_id: member.company_id,
                    project_id: projectId || null,
                    booking_id: bookingId,
                    clock_in: clockInTime,
                    // Story 5.8: freeze system time — never overwritten by Draft Mode
                    system_clock_in: clockInTime,
                    status: 'Active',
                    project_photo_url: effectivePhotoUrl,
                    is_overtime: isOvertimeShift,
                    overtime_request_id: isOvertimeShift ? (approvedOt?.id || null) : null,
                    ...(effectiveGps ? { gps_clock_in: { lat: effectiveGps.lat, lng: effectiveGps.lng, accuracy: effectiveGps.accuracy } } : {}),
                } as any)
                .select('*, project:projects(name)')
                .single();

            if (error) throw new Error(error.message);
            result = data;
            break;
        }


        case 'clock_out': {
            if (!timeEntryId) throw new Error("timeEntryId required");

            // The actual clock_out time submitted (may come from Draft Mode edits)
            const clockOut = draftData?.clock_out ? new Date(draftData.clock_out) : new Date();
            // Auto-approval fires exactly 4 hours after submission
            const autoApprovalAt = new Date(Date.now() + 4 * 60 * 60 * 1000);

            // Story 5.8: system_clock_out is the REAL device clock-out time.
            // We only set it once — if the worker ran Draft Mode, system_clock_out
            // will be set to NOW (the actual device time), while clock_out may be the
            // edited value. We check if system_clock_out is already set to avoid overwriting.
            const { data: existingEntry } = await supabase
                .from('time_entries')
                .select('system_clock_out, status, verified_by')
                .eq('id', timeEntryId)
                .single();

            const isAlreadyVerified = existingEntry?.status === 'Verified';
            // Anchor system_clock_out to when the worker clicked Clock Out (not modal confirmation time)
            const nowMs = Date.now();
            let systemClockOutDate = new Date(nowMs);
            if (draftData?.system_clock_out) {
                const candidate = new Date(draftData.system_clock_out);
                if (!isNaN(candidate.getTime()) && candidate.getTime() <= nowMs + 60000 && candidate.getTime() >= nowMs - 2 * 60 * 60 * 1000) {
                    systemClockOutDate = candidate;
                }
            }
            const systemClockOut = systemClockOutDate.toISOString();

            const updatePayload: any = {
                clock_out: clockOut.toISOString(),
                status: isAlreadyVerified ? 'Verified' : 'Pending_Verification',
                auto_approval_at: isAlreadyVerified ? null : autoApprovalAt.toISOString(),
                updated_at: new Date().toISOString(),
                ...(gps ? { gps_clock_out: { lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy } } : {}),
                // Freeze system_clock_out only on first write
                ...(existingEntry?.system_clock_out ? {} : { system_clock_out: systemClockOut }),
            };

            if (photoUrl) {
                updatePayload.clock_out_photo_url = photoUrl;
            }
            if (draftData?.clock_in) {
                updatePayload.clock_in = new Date(draftData.clock_in).toISOString();
            }
            if (draftData?.total_break_minutes !== undefined) {
                updatePayload.total_break_minutes = draftData.total_break_minutes;
            }
            if (draftData?.travel_duration_minutes !== undefined) {
                updatePayload.travel_duration_minutes = draftData.travel_duration_minutes;
            }
            if (draftData?.notes !== undefined) {
                updatePayload.notes = draftData.notes;
            }

            const { error } = await supabase
                .from('time_entries')
                .update(updatePayload)
                .eq('id', timeEntryId)
                .eq('user_id', user.id);

            if (error) throw new Error(error.message);

            // If the shift was pre-verified (e.g. by supervisor offering overtime while shift was in progress),
            // release payment immediately upon clock-out now that hours are finalized!
            if (isAlreadyVerified) {
                try {
                    const { releasePayoutForTimeEntry } = await import("@/lib/services/payout");
                    await releasePayoutForTimeEntry(timeEntryId);
                } catch (payoutErr) {
                    console.error("Automatic payout release on clock-out for pre-verified entry failed:", payoutErr);
                }
            }

            result = null; // Active shift is gone

            // ── Auto-complete the booking if its end_date has passed ──────────
            // After a clock-out, if the booking's end_date is today or in the past
            // and no more Active time_entries remain for this booking, mark it Completed.
            try {
                // Find the booking linked to this time_entry
                const { data: teForBooking } = await supabase
                    .from('time_entries')
                    .select('booking_id')
                    .eq('id', timeEntryId)
                    .single();

                if (teForBooking?.booking_id) {
                    const bookingId = teForBooking.booking_id;
                    const today = new Date().toISOString().split('T')[0];

                    const { data: bk } = await supabase
                        .from('bookings')
                        .select('id, end_date, status')
                        .eq('id', bookingId)
                        .single();

                    // Only auto-complete if the booking end_date has passed and it's still Active
                    if (bk && (bk.status === 'Active' || bk.status === 'active') && bk.end_date <= today) {
                        // Verify no other active time_entries for this booking
                        const { data: stillActive } = await supabase
                            .from('time_entries')
                            .select('id')
                            .eq('booking_id', bookingId)
                            .eq('status', 'Active')
                            .is('clock_out', null)
                            .limit(1);

                        if (!stillActive || stillActive.length === 0) {
                            await supabase
                                .from('bookings')
                                .update({ status: 'Completed' })
                                .eq('id', bookingId);
                        }
                    }
                }
            } catch (bookingErr) {
                // Non-fatal: log but don't fail the clock-out
                console.error('Failed to auto-complete booking after clock-out:', bookingErr);
            }
            break;
        }

        case 'start_break': {
            if (!timeEntryId) throw new Error("timeEntryId required");

            const now = new Date().toISOString();
            const { data, error } = await supabase
                .from('time_entries')
                .update({
                    break_start: now,
                    break_end: null
                })
                .eq('id', timeEntryId)
                .eq('user_id', user.id)
                .select('*, project:projects(name)')
                .single();

            if (error) throw new Error(error.message);
            result = data;
            break;
        }

        case 'end_break': {
            if (!timeEntryId) throw new Error("timeEntryId required");

            const { data: entry } = await supabase
                .from('time_entries')
                .select('break_start, total_break_minutes, notes')
                .eq('id', timeEntryId)
                .single();

            if (!entry?.break_start) throw new Error("No active break");

            const breakStartISO = entry.break_start;
            const breakEndISO = new Date().toISOString();
            const breakMinutes = Math.max(1, Math.round((new Date(breakEndISO).getTime() - new Date(breakStartISO).getTime()) / 60000));

            // Parse existing breaks from notes if present
            let existingBreaks: Array<{ start: string; end: string; duration_minutes: number }> = [];
            const notesStr = entry.notes || '';
            const match = notesStr.match(/\[BREAKS_JSON:(\[[\s\S]*?\])\]/);
            if (match && match[1]) {
                try {
                    existingBreaks = JSON.parse(match[1]);
                } catch {
                    existingBreaks = [];
                }
            }

            existingBreaks.push({
                start: breakStartISO,
                end: breakEndISO,
                duration_minutes: breakMinutes,
            });

            // Update notes with updated [BREAKS_JSON:...] tag
            const cleanedNotes = notesStr.replace(/\[BREAKS_JSON:\[[\s\S]*?\]\]/g, '').trim();
            const updatedNotes = `${cleanedNotes ? cleanedNotes + ' ' : ''}[BREAKS_JSON:${JSON.stringify(existingBreaks)}]`;

            const { data, error } = await supabase
                .from('time_entries')
                .update({
                    break_start: null,
                    break_end: breakEndISO,
                    total_break_minutes: (entry.total_break_minutes || 0) + breakMinutes,
                    notes: updatedNotes,
                })
                .eq('id', timeEntryId)
                .eq('user_id', user.id)
                .select('*, project:projects(name)')
                .single();

            if (error) throw new Error(error.message);
            result = data;
            break;
        }

        case 'start_travel': {
            if (!timeEntryId) throw new Error("timeEntryId required");

            const { data, error } = await supabase
                .from('time_entries')
                .update({ travel_start: new Date().toISOString() }) // We need to add travel_start column for this! Will just store in db directly
                .eq('id', timeEntryId)
                .eq('user_id', user.id)
                .select('*, project:projects(name)')
                .single();

            if (error) throw new Error(error.message);
            result = data;
            break;
        }

        case 'end_travel': {
            if (!timeEntryId) throw new Error("timeEntryId required");

            const { data: entry } = await supabase
                .from('time_entries')
                .select('travel_start, travel_duration_minutes')
                .eq('id', timeEntryId)
                .single();

            if (!entry?.travel_start) throw new Error("No active travel");

            const travelMins = Math.round((Date.now() - new Date(entry.travel_start).getTime()) / 60000);

            const { data, error } = await supabase
                .from('time_entries')
                .update({
                    travel_start: null,
                    travel_duration_minutes: (entry.travel_duration_minutes || 0) + travelMins,
                })
                .eq('id', timeEntryId)
                .eq('user_id', user.id)
                .select('*, project:projects(name)')
                .single();

            if (error) throw new Error(error.message);
            result = data;
            break;
        }

        default:
            throw new Error("Invalid action");
    }

    // This is the magic: Tell Next.js to instantly re-render the server component for this route
    revalidatePath("/app/time-clock");

    return result;
    } catch (err: any) {
        return { error: err?.message || "An unexpected error occurred." };
    }
}

export async function manualTimeEntryAction(
    projectId: string,
    date: string,
    startTime: string,
    endTime: string,
    notes: string
) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const member = await getTenantContext(supabase, user.id);

    if (!member) throw new Error("No active company");

    if (!projectId) throw new Error("Project is required");

    // Construct valid Date objects
    // date is "YYYY-MM-DD", startTime is "HH:mm", endTime is "HH:mm"
    const clockIn = new Date(`${date}T${startTime}:00`);
    let clockOut = new Date(`${date}T${endTime}:00`);

    // Handle overnight shifts across midnight
    if (clockOut < clockIn) {
        clockOut = new Date(clockOut.getTime() + 24 * 60 * 60 * 1000); // Add 1 day
    }

    if (isNaN(clockIn.getTime()) || isNaN(clockOut.getTime())) {
        throw new Error("Invalid date or time provided");
    }

    const autoApprovalAt = new Date(Date.now() + 4 * 60 * 60 * 1000); // 4 hours from SUBMISSION

    const { error } = await supabase
        .from('time_entries')
        .insert({
            user_id: user.id,
            company_id: member.company_id,
            project_id: projectId,
            clock_in: clockIn.toISOString(),
            clock_out: clockOut.toISOString(),
            status: 'Pending_Verification',
            notes: `[Manual Entry] ${notes}`,
            auto_approval_at: autoApprovalAt.toISOString(),
        });

    if (error) throw new Error(error.message);

    revalidatePath("/app/time-clock");
}

// ─── Booking-Aware Timesheet Edit ────────────────────────────────────────────

/**
 * Edit a single field on an existing time_entry with a mandatory reason.
 * Appends an audit record to the `notes` column (temp until edit_audit_log column is added).
 * Cannot edit entries in 'Verified' status.
 */
export async function editTimeEntryFieldAction(
    timeEntryId: string,
    field: 'clock_in' | 'clock_out' | 'break_start' | 'break_end',
    newTime: string, // "HH:mm"
    baseDate: string, // "YYYY-MM-DD" — the shift date for constructing ISO timestamp
    reason: string
) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { data: entryRaw } = await supabase
        .from('time_entries')
        .select('status, clock_in, clock_out, break_start, break_end, edit_audit_log')
        .eq('id', timeEntryId)
        .eq('user_id', user.id)
        .single();

    const entry = entryRaw as any; // edit_audit_log not yet in generated types — cast until types are regenerated

    if (!entry) throw new Error("Time entry not found or unauthorized");
    if (entry.status === 'Verified') {
        throw new Error("This timesheet has been verified and can no longer be edited.");
    }
    if (entry.clock_out) {
        throw new Error("Shift is completed and timesheet is submitted. Edits are locked.");
    }

    const newISO = new Date(`${baseDate}T${newTime}:00`).toISOString();
    const originalValue = (entry as any)[field] ?? null;

    // Structured audit record — appended to edit_audit_log JSONB array
    const auditRecord = {
        field,
        original_value: originalValue,
        new_value: newISO,
        reason,
        edited_by: user.id,
        edited_at: new Date().toISOString(),
    };

    const currentLog: any[] = Array.isArray((entry as any).edit_audit_log)
        ? (entry as any).edit_audit_log
        : [];

    const { error } = await supabase
        .from('time_entries')
        .update({
            [field]: newISO,
            edit_audit_log: [...currentLog, auditRecord],
            updated_at: new Date().toISOString(),
        })
        .eq('id', timeEntryId)
        .eq('user_id', user.id);

    if (error) throw new Error(error.message);
    revalidatePath("/app/time-clock");
}

/**
 * Submit a fully-manual timesheet for a booking the worker is assigned to.
 * Creates a new time_entry with Pending_Verification status.
 * Break1 maps to break_start/break_end; Lunch + Break2 are aggregated into total_break_minutes + notes.
 */
export async function submitManualTimesheetForBookingAction(params: {
    bookingId: string;
    shiftDate: string;       // "YYYY-MM-DD"
    clockIn: string;         // "HH:mm"
    clockOut: string;        // "HH:mm"
    break1Start?: string;
    break1End?: string;
    lunchStart?: string;
    lunchEnd?: string;
    break2Start?: string;
    break2End?: string;
    reason: string;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    // Validate booking belongs to this worker
    const { data: booking } = await supabase
        .from('bookings')
        .select('id, project_id')
        .eq('id', params.bookingId)
        .eq('worker_id', user.id)
        .single();

    if (!booking) throw new Error("Booking not found or not authorized");

    const member = await getTenantContext(supabase, user.id);

    if (!member) throw new Error("No active company membership");

    const d = params.shiftDate;
    const toISO = (t: string) => new Date(`${d}T${t}:00`).toISOString();

    const clockInISO = toISO(params.clockIn);
    let coDate = new Date(`${d}T${params.clockOut}:00`);
    if (coDate.getTime() < new Date(clockInISO).getTime()) {
        coDate = new Date(coDate.getTime() + 86400000); // overnight shift
    }
    const clockOutISO = coDate.toISOString();

    // Aggregate break minutes
    const calcMins = (s?: string, e?: string): number => {
        if (!s || !e) return 0;
        const diff = new Date(`${d}T${e}:00`).getTime() - new Date(`${d}T${s}:00`).getTime();
        return Math.max(0, Math.round(diff / 60000));
    };
    const totalBreakMins =
        calcMins(params.break1Start, params.break1End) +
        calcMins(params.lunchStart, params.lunchEnd) +
        calcMins(params.break2Start, params.break2End);

    const breaksList: Array<{ start: string; end: string; duration_minutes: number }> = [];
    if (params.break1Start && params.break1End) {
        breaksList.push({ start: toISO(params.break1Start), end: toISO(params.break1End), duration_minutes: calcMins(params.break1Start, params.break1End) });
    }
    if (params.lunchStart && params.lunchEnd) {
        breaksList.push({ start: toISO(params.lunchStart), end: toISO(params.lunchEnd), duration_minutes: calcMins(params.lunchStart, params.lunchEnd) });
    }
    if (params.break2Start && params.break2End) {
        breaksList.push({ start: toISO(params.break2Start), end: toISO(params.break2End), duration_minutes: calcMins(params.break2Start, params.break2End) });
    }

    let noteParts = [
        `[Manual Entry] ${params.reason}`,
        params.break1Start ? `Break1: ${params.break1Start}–${params.break1End}` : null,
        params.lunchStart ? `Lunch: ${params.lunchStart}–${params.lunchEnd}` : null,
        params.break2Start ? `Break2: ${params.break2Start}–${params.break2End}` : null,
    ].filter(Boolean).join(' | ');

    if (breaksList.length > 0) {
        noteParts = `${noteParts} [BREAKS_JSON:${JSON.stringify(breaksList)}]`;
    }

    const { error } = await supabase
        .from('time_entries')
        .insert({
            user_id: user.id,
            company_id: member.company_id,
            booking_id: params.bookingId,
            project_id: (booking as any).project_id,
            clock_in: clockInISO,
            system_clock_in: clockInISO,
            clock_out: clockOutISO,
            system_clock_out: clockOutISO,
            status: 'Pending_Verification',
            notes: noteParts,
            auto_approval_at: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
            total_break_minutes: totalBreakMins,
            break_start: params.break1Start ? toISO(params.break1Start) : null,
            break_end: params.break1End ? toISO(params.break1End) : null,
        });

    if (error) throw new Error(error.message);
    revalidatePath("/app/time-clock");
}

export async function reportSickAction(params: {
    bookingId: string;
    projectId?: string | null;
    reason?: string;
}) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return { error: "Unauthorized" };

        const member = await getTenantContext(supabase, user.id);
        if (!member) return { error: "No active company membership" };

        const { data: booking } = await (adminSupabase
            .from('bookings') as any)
            .select('id, worker_id, project_id, lender_company_id, primary_site_contact_id, ot_terms_snapshot, project:projects(name)')
            .eq('id', params.bookingId)
            .maybeSingle();

        if (!booking || booking.worker_id !== user.id) {
            return { error: "Booking not found or not authorized" };
        }

        const nowIso = new Date().toISOString();
        const todayDateStr = nowIso.split("T")[0];
        const todayStartIso = `${todayDateStr}T00:00:00.000Z`;

        // Duplicate guard: prevent multiple Reported_Sick entries for the same booking today
        const { data: existingSick } = await (adminSupabase
            .from('time_entries') as any)
            .select('id')
            .eq('booking_id', params.bookingId)
            .eq('user_id', user.id)
            .eq('status', 'Reported_Sick')
            .gte('clock_in', todayStartIso)
            .limit(1);

        if (existingSick && existingSick.length > 0) {
            return { error: "You have already reported sick for this shift today." };
        }

        const reasonText = params.reason?.trim() || "Worker reported unavailable due to illness.";

        const { error } = await (adminSupabase
            .from('time_entries') as any)
            .insert({
                user_id: user.id,
                company_id: member.company_id,
                booking_id: params.bookingId,
                project_id: params.projectId || booking.project_id || null,
                clock_in: nowIso,
                clock_out: nowIso,
                status: 'Reported_Sick',
                notes: `[Reported Sick - ${todayDateStr}] ${reasonText}`,
            });

        if (error) return { error: error.message };

        // Notify lending company admins/managers and assigned site supervisor (best-effort)
        try {
            const { data: workerRow } = await (adminSupabase.from('users') as any)
                .select('full_name')
                .eq('id', user.id)
                .maybeSingle();
            const workerName = workerRow?.full_name || "A worker";
            const projectName = booking.project?.name || "scheduled shift";

            const recipientIds = new Set<string>();
            const supervisorId = booking.ot_terms_snapshot?.assigned_supervisor_id || booking.primary_site_contact_id;
            if (supervisorId && supervisorId !== user.id) {
                recipientIds.add(supervisorId);
            }

            if (booking.lender_company_id) {
                const { data: lenderMembers } = await (adminSupabase.from('company_members') as any)
                    .select('user_id, roles')
                    .eq('company_id', booking.lender_company_id)
                    .eq('status', 'Active');
                for (const lm of lenderMembers || []) {
                    const rolesLower = ((lm.roles || []) as string[]).map((r: string) => String(r).toLowerCase());
                    if (lm.user_id !== user.id && rolesLower.some((r: string) => ['admin', 'superadmin', 'manager'].includes(r))) {
                        recipientIds.add(lm.user_id);
                    }
                }
            }

            if (recipientIds.size > 0) {
                await (adminSupabase.from('notifications') as any).insert(
                    Array.from(recipientIds).map((uid) => ({
                        user_id: uid,
                        title: "Worker Reported Sick",
                        message: `${workerName} reported sick for ${projectName} (${todayDateStr}): ${reasonText}`,
                        type: "warning",
                        is_read: false,
                    }))
                );
            }
        } catch (notifErr) {
            console.error("Failed to send sick report notifications:", notifErr);
        }

        revalidatePath("/app/time-clock");
        return { success: true };
    } catch (err: any) {
        return { error: err?.message || "Failed to report absence." };
    }
}
