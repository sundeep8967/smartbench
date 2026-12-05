import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { computeEarliestPossibleArrival, SlaConfig } from "@/lib/services/sla";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id: cartItemId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Get Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const roles = (member.roles || []).map(r => r.toLowerCase());
    if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can remove cart items" }, { status: 403 });
    }

    const { error } = await supabase
        .from('cart_items')
        .delete()
        .eq('id', cartItemId)
        .eq('borrower_company_id', member.company_id); // Security: Ensure deleting own item

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id: cartItemId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const roles = (member.roles || []).map(r => r.toLowerCase());
    if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can modify cart items" }, { status: 403 });
    }

    const body = await request.json();
    const updates: Record<string, any> = {};

    // Allow updating shift time, scheduled dates, and scope fields via PATCH
    if ('shift_start_time' in body) updates.shift_start_time = body.shift_start_time || null;
    if ('shift_end_time' in body) updates.shift_end_time = body.shift_end_time || null;
    if ('selected_dates' in body) {
        updates.selected_dates = Array.isArray(body.selected_dates) ? body.selected_dates : [];
    }
    if ('start_date' in body) updates.start_date = body.start_date;
    if ('end_date' in body) updates.end_date = body.end_date;
    if ('role_title' in body) updates.role_title = body.role_title;
    if ('specialty' in body) updates.specialty = body.specialty;
    if ('sector' in body) updates.sector = body.sector;
    if ('project_type' in body) updates.project_type = body.project_type;
    if ('booking_type' in body) {
        updates.booking_type = body.booking_type === 'long' || body.booking_type === 'Long-Term' ? 'Long-Term' : 'Short-Term';
    }
    if ('hourly_rate' in body && typeof body.hourly_rate === 'number') {
        updates.hourly_rate = body.hourly_rate;
    }
    if ('project_id' in body) {
        updates.project_id = body.project_id || null;
    }
    if ('weather_dependent' in body) {
        updates.weather_dependent = Boolean(body.weather_dependent);
    }
    if ('weather_condition' in body) {
        updates.weather_condition = body.weather_condition || null;
    }
    if ('shift_schedules' in body && body.shift_schedules && typeof body.shift_schedules === 'object' && !Array.isArray(body.shift_schedules)) {
        updates.shift_schedules = body.shift_schedules;
    }
    if ('shift_hours' in body && body.shift_hours != null && Number.isFinite(Number(body.shift_hours))) {
        updates.shift_hours = Number(body.shift_hours);
    }

    if (Object.keys(updates).length === 0) {
        return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    // Spec: Booking & SLA Timers.md — Same-Day Allowable Start Time Validation on Update
    const adminDb = await createAdminClient();
    const { data: currentItem } = await (adminDb as any)
        .from('cart_items')
        .select('worker_id, start_date, selected_dates, shift_start_time, shift_schedules')
        .eq('id', cartItemId)
        .eq('borrower_company_id', member.company_id)
        .maybeSingle();

    if (currentItem) {
        const workerId = currentItem.worker_id;
        const { data: memberCheck } = await (adminDb as any)
            .from('company_members')
            .select('company_id, companies:companies!company_members_company_id_fkey(business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end, timezone, same_day_opt_in)')
            .eq('user_id', workerId)
            .eq('status', 'Active')
            .maybeSingle();

        const { data: workerProf } = await (adminDb as any)
            .from('worker_profiles')
            .select('same_day_notice_hours, same_day_opt_in')
            .eq('user_id', workerId)
            .maybeSingle();

        const lenderComp = memberCheck?.companies as any;
        const lenderTz = lenderComp?.timezone || "America/Chicago";
        const nowUtc = new Date();
        const todayStrInLenderTz = new Intl.DateTimeFormat('en-CA', { timeZone: lenderTz }).format(nowUtc);

        const checkDates: string[] = updates.selected_dates || currentItem.selected_dates || (
            updates.start_date ? [String(updates.start_date).slice(0, 10)] : (
                currentItem.start_date ? [String(currentItem.start_date).slice(0, 10)] : [todayStrInLenderTz]
            )
        );

        if (checkDates.includes(todayStrInLenderTz)) {
            // Enforce Same-Day Opt-In Gate: both worker and lending company must be opted in
            const isWorkerSameDay = Boolean(workerProf?.same_day_opt_in);
            const isCompanySameDay = Boolean(lenderComp?.same_day_opt_in);
            if (!isWorkerSameDay || !isCompanySameDay) {
                return NextResponse.json({
                    error: "This worker and lending company are not opted into same-day bookings."
                }, { status: 400 });
            }
            const slaConfig: SlaConfig = {
                businessHoursStart: (lenderComp?.business_hours_start || "07:00").slice(0, 5),
                businessHoursEnd: (lenderComp?.business_hours_end || "17:00").slice(0, 5),
                quietHoursStart: (lenderComp?.quiet_hours_start || "20:00").slice(0, 5),
                quietHoursEnd: (lenderComp?.quiet_hours_end || "05:00").slice(0, 5),
                timezone: lenderTz,
            };
            const noticeHours = Number(workerProf?.same_day_notice_hours ?? 1.5);
            const earliestArrival = computeEarliestPossibleArrival(slaConfig, noticeHours, nowUtc);

            const h24Parts = new Intl.DateTimeFormat('en-US', {
                timeZone: lenderTz,
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
            }).formatToParts(earliestArrival);
            const arrH24 = Number(h24Parts.find(p => p.type === 'hour')?.value ?? 0);
            const arrM = Number(h24Parts.find(p => p.type === 'minute')?.value ?? 0);
            const earliestArrivalMinutes = arrH24 * 60 + arrM;

            const arrDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: lenderTz }).format(earliestArrival);

            const arrivalParts = new Intl.DateTimeFormat('en-US', {
                timeZone: lenderTz,
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
            }).formatToParts(earliestArrival);
            const h12 = arrivalParts.find(p => p.type === 'hour')?.value ?? '12';
            const mStr = arrivalParts.find(p => p.type === 'minute')?.value ?? '00';
            const dayPeriod = arrivalParts.find(p => p.type === 'dayPeriod')?.value?.toUpperCase() ?? 'AM';
            const formattedArrival = `${h12.padStart(2, "0")}:${mStr} ${dayPeriod}`;

            // If earliest allowable arrival has rolled over to tomorrow or later, same-day booking for today is no longer possible
            if (arrDateStr > todayStrInLenderTz) {
                return NextResponse.json({
                    error: `Same-day booking for today is no longer available. The earliest allowable arrival time is ${formattedArrival} on ${arrDateStr}.`
                }, { status: 400 });
            }

            const mergedSchedules = updates.shift_schedules || body.shift_schedules || (currentItem as any).shift_schedules;
            const todayOverrideSched =
                mergedSchedules && typeof mergedSchedules === "object"
                    ? mergedSchedules[todayStrInLenderTz]
                    : null;

            if (todayOverrideSched?.start_time) {
                const [sh, sm] = String(todayOverrideSched.start_time).split(":").map(Number);
                const schedStartMinutes = (sh || 0) * 60 + (sm || 0);
                if (schedStartMinutes < earliestArrivalMinutes) {
                    return NextResponse.json({
                        error: `Cannot update shift for ${todayStrInLenderTz} starting at ${todayOverrideSched.start_time}: Minimum 30-minute SLA and ${noticeHours}-hour same-day notice requirement requires shift to start at or after ${formattedArrival}.`
                    }, { status: 400 });
                }
            } else {
                const targetStartTime = updates.shift_start_time || currentItem.shift_start_time;
                if (targetStartTime) {
                    const [sh, sm] = String(targetStartTime).split(":").map(Number);
                    const shiftStartMinutes = (sh || 0) * 60 + (sm || 0);
                    if (shiftStartMinutes < earliestArrivalMinutes) {
                        return NextResponse.json({
                            error: `Cannot update shift starting at ${targetStartTime}: Minimum 30-minute SLA and ${noticeHours}-hour same-day notice requirement requires shift to start at or after ${formattedArrival}.`
                        }, { status: 400 });
                    }
                }
            }
        }
    }

    const { error } = await supabase
        .from('cart_items')
        .update(updates)
        .eq('id', cartItemId)
        .eq('borrower_company_id', member.company_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
}
