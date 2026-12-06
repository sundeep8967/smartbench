
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { calculateServiceFee } from "@/lib/services/billing";
import { sendBookingApprovalRequestEmail } from "@/lib/services/mail";
import { classifyAndComputeSla, computeEarliestPossibleArrival } from "@/lib/services/sla";
import { calculateDistance, getZipCoordinates } from "@/lib/services/zip-codes";
import { getStatutoryRider } from "@/lib/services/agreements";
import Stripe from "stripe";

import { getTenantContext } from "@/lib/auth/get-tenant-context";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const body = await request.json();
    const { paymentMethodId, bookingType = 'Short-Term', projectId, roleTitle, sector, projectType, projectAssignments } = body;

    if (!paymentMethodId) {
        return NextResponse.json({ error: "paymentMethodId is required" }, { status: 400 });
    }

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 1. Get Borrower Company & OT Terms
    const { data: memberData, error: memberErr } = await supabase
        .from('company_members')
        .select(`
            company_id,
            roles,
            company:companies!company_members_company_id_fkey(
                name,
                ot_rate_type,
                ot_rule_daily,
                ot_rule_weekend,
                ot_rule_weekly
            )
        `)
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    let member = memberData;

    // Fallback for multi-company memberships where maybeSingle returns PGRST116
    if (!member) {
        const tenantContext = await getTenantContext(supabase, user.id);
        const adminDb = await createAdminClient();
        let fallbackQuery = adminDb
            .from('company_members')
            .select(`
                company_id,
                roles,
                company:companies!company_members_company_id_fkey(
                    name,
                    ot_rate_type,
                    ot_rule_daily,
                    ot_rule_weekend,
                    ot_rule_weekly
                )
            `)
            .eq('user_id', user.id)
            .eq('status', 'Active');

        if (tenantContext?.company_id) {
            fallbackQuery = fallbackQuery.eq('company_id', tenantContext.company_id);
        }

        const { data: fallbackList } = await fallbackQuery.limit(1);
        member = fallbackList?.[0] || null;
    }

    if (!member) {
        console.error("Checkout member lookup failed:", memberErr);
        return NextResponse.json({ error: "No active company found for your account. Please ensure your company is registered." }, { status: 403 });
    }

    const memberRoles = ((member.roles as string[]) || []).map(r => r.toLowerCase());
    if (!memberRoles.includes("admin") && !memberRoles.includes("manager") && !memberRoles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can complete bookings and checkout" }, { status: 403 });
    }

    // Borrower Account Setup & Onboarding Verification:
    // Accounts that have not completed onboarding/profile setup are not permitted to hire workers.
    const preAdminClient = await createAdminClient();
    const { data: borrowerUser } = await preAdminClient
        .from('users')
        .select('id, full_name, mobile_number, is_onboarded')
        .eq('id', user.id)
        .maybeSingle();

    if (borrowerUser && (!borrowerUser.full_name?.trim() || !borrowerUser.mobile_number?.trim())) {
        return NextResponse.json({
            error: "Incomplete Profile: Please complete your profile with your full name and contact phone number in Settings before hiring workers."
        }, { status: 400 });
    }

    const { data: borrowerCompany } = await preAdminClient
        .from('companies')
        .select('id, name, address, city, state, zip_code, contact_phone')
        .eq('id', member.company_id)
        .maybeSingle();

    if (borrowerCompany && (!borrowerCompany.contact_phone?.trim() || (!borrowerCompany.address?.trim() && !borrowerCompany.zip_code?.trim()))) {
        return NextResponse.json({
            error: "Incomplete Company Profile: Please complete your company business address and contact phone in Settings before hiring workers."
        }, { status: 400 });
    }

    // Fetch Project State for State-Specific Secondment Addendum (MN vs WI)
    let projectState: string | null = null;
    if (projectId) {
        const { data: projData } = await preAdminClient.from('projects').select('state').eq('id', projectId).maybeSingle();
        projectState = projData?.state || null;
    }


    try {
        // 2. Fetch Cart Items
        const { data: cartItems, error: cartError } = await supabase
            .from('cart_items')
            .select(`
                *,
                employee:users!worker_id(full_name)
            `)
            .eq('borrower_company_id', member.company_id);

        if (cartError) throw cartError;
        if (!cartItems || cartItems.length === 0) {
            return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
        }

        // 3. Process each item into a booking
        const bookingsToInsert = [];
        let totalCartAmountCents = 0;

        const adminSupabase = await createAdminClient();
        const employeeIds = cartItems.map(item => item.worker_id);
        const { data: workerAvailability, error: availError } = await (adminSupabase as any)
            .from('worker_availability')
            .select('worker_id, company_id, available_dates, is_active, minimum_shift_length_hours')
            .in('worker_id', employeeIds)
            .eq('is_active', true);

        if (availError) throw availError;

        const workerCompanyMap = new Map();
        const workerAvailDatesMap = new Map<string, string[]>();
        const workerMinShiftMap = new Map<string, number>();
        (workerAvailability || []).forEach((w: any) => {
            workerCompanyMap.set(w.worker_id, w.company_id);
            if (Array.isArray(w.available_dates)) {
                workerAvailDatesMap.set(w.worker_id, w.available_dates);
            }
            if (w.minimum_shift_length_hours != null) {
                workerMinShiftMap.set(w.worker_id, Number(w.minimum_shift_length_hours));
            }
        });

        // Fetch Insurance Policies for Borrower and all Lender Companies
        const lenderCompanyIds: string[] = Array.from(new Set(
            (workerAvailability || [])
                .map((w: any) => w.company_id as string)
                .filter(Boolean)
        ));
        const allCompaniesToCheck: string[] = [...lenderCompanyIds, member.company_id];
        const { data: insurancePolicies, error: insError } = await adminSupabase
            .from('insurance_policies')
            .select('*')
            .in('company_id', allCompaniesToCheck)
            .eq('is_active', true);

        if (insError) throw insError;

        // Find the maximum end date across all cart items connected to these lenders
        let maxEndDate = new Date();
        for (const item of cartItems) {
            const itemEnd = new Date(item.end_date);
            if (itemEnd > maxEndDate) {
                maxEndDate = itemEnd;
            }
        }

        // 3-Day Gate: Insurance must be valid for the entire booking + 3 calendar days safety buffer
        const requiredValidUntil = new Date(maxEndDate);
        requiredValidUntil.setDate(requiredValidUntil.getDate() + 3);

        // Validate Insurance for Borrower and Lenders (GL, WC, Auto Liability)
        for (const companyId of allCompaniesToCheck) {
            const policies = insurancePolicies?.filter(p => p.company_id === companyId) || [];
            const hasGL = policies.some(p => (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && new Date(p.expiration_date) > requiredValidUntil);
            const hasWC = policies.some(p => (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation') && (p.is_self_certified_by_lender || new Date(p.expiration_date) > requiredValidUntil));
            const hasAuto = policies.some(p => (p.insurance_type === 'Automobile_Liability' || p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Commercial_Auto' || p.insurance_type === 'Commercial Auto' || p.insurance_type === 'Auto_Liability') && new Date(p.expiration_date) > requiredValidUntil);

            if (!hasGL || !hasWC || !hasAuto) {
                console.log("Validation Failed:", { companyId, isBorrower: companyId === member.company_id, policies, requiredValidUntil });
                const isBorrower = companyId === member.company_id;
                const missingTypes = [];
                if (!hasGL) missingTypes.push('General Liability');
                if (!hasWC) missingTypes.push('Workers\' Compensation');
                if (!hasAuto) missingTypes.push('Automobile Liability');
                const missingTypeStr = missingTypes.join(' and ');
                const dateStr = requiredValidUntil.toLocaleDateString();
                
                return NextResponse.json({
                    error: isBorrower 
                        ? `Your company must have active ${missingTypeStr} policy coverage valid through the end of this booking (until ${dateStr}). Please update your insurance settings.`
                        : `Your booking cannot proceed because a lending company lacks active ${missingTypeStr} coverage through the required booking period (validity required until ${dateStr}). Please contact them or try a different employee.`
                }, { status: 400 });
            }
        }

        // ── Fetch lender company SLA settings (timezone, business hours, quiet hours) ──
        // We'll use the first lender company's settings (all in same region typically)
        // For multi-lender carts, we use the most restrictive (shortest) deadline
        const lenderCompanySettingsMap = new Map<string, any>();
        if (lenderCompanyIds.length > 0) {
            const { data: lenderCompanies } = await adminSupabase
                .from('companies')
                .select('id, timezone, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end, company_rep_delegation_id, minimum_shift_length_hours, trial_policy, acord_fallback_penalty_hours, same_day_opt_in')
                .in('id', lenderCompanyIds);
            lenderCompanies?.forEach((c: any) => lenderCompanySettingsMap.set(c.id, c));
        }

        // Fetch worker profiles for same_day_notice_hours (commute buffer) & travel radius validation — Spec §2.B / §3.2
        const { data: workerProfilesRaw } = await adminSupabase
            .from('worker_profiles')
            .select('user_id, same_day_notice_hours, same_day_opt_in, earliest_start_time, latest_end_time, lat, lng, home_zip_code, travel_radius_miles, max_travel_distance_miles')
            .in('user_id', employeeIds);
        const workerProfileMap = new Map<string, any>();
        (workerProfilesRaw || []).forEach((wp: any) => workerProfileMap.set(wp.user_id, wp));

        const skippedEmployees: string[] = [];
        const expiredStartSuggestions: any[] = [];
        const now = new Date();

        for (const item of cartItems) {
            const lenderCompanyId = workerCompanyMap.get(item.worker_id);
            if (!lenderCompanyId) {
                const name = (item as any).employee?.full_name || item.worker_id;
                skippedEmployees.push(name);
                continue;
            }

            // Compute actual days accurately using selected_dates if available, or calendar day span
            const selectedDatesList = Array.isArray((item as any).selected_dates) && (item as any).selected_dates.length > 0
                ? (item as any).selected_dates
                : null;

            let diffDays = 1;
            if (selectedDatesList) {
                diffDays = Math.max(1, selectedDatesList.length);
            } else if (item.start_date && item.end_date) {
                const startStr = String(item.start_date).slice(0, 10);
                const endStr = String(item.end_date).slice(0, 10);
                if (startStr === endStr) {
                    diffDays = 1;
                } else {
                    const s = String(item.start_date).trim();
                    const e = String(item.end_date).trim();
                    const sNorm = /[+-]\d{2}$/.test(s) ? s + ":00" : s;
                    const eNorm = /[+-]\d{2}$/.test(e) ? e + ":00" : e;
                    const sDt = new Date(sNorm);
                    const eDt = new Date(eNorm);
                    if (!isNaN(sDt.getTime()) && !isNaN(eDt.getTime())) {
                        const diffMs = Math.abs(eDt.getTime() - sDt.getTime());
                        if (diffMs <= 30 * 60 * 60 * 1000) {
                            diffDays = 1;
                        } else {
                            diffDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
                        }
                    }
                }
            }

            // Spec §2.A — enforce lender's minimum_shift_length_hours billing floor
            const lenderSettings = lenderCompanySettingsMap.get(lenderCompanyId);
            const minimumBillableHoursPerDay = Number(lenderSettings?.minimum_shift_length_hours ?? 4);

            let rawHoursPerDay = (item as any).shift_hours ? Number((item as any).shift_hours) : 8;
            if ((item as any).shift_start_time && (item as any).shift_end_time) {
                const [sh, sm] = String((item as any).shift_start_time).split(':').map(Number);
                const [eh, em] = String((item as any).shift_end_time).split(':').map(Number);
                if (!isNaN(sh) && !isNaN(eh)) {
                    let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                    if (elapsed <= 0) {
                        elapsed += 24 * 60; // Overnight shift spanning midnight
                    }
                    const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                    const netMins = Math.max(0, elapsed - unpaid);
                    if (netMins > 0) {
                        rawHoursPerDay = netMins / 60;
                    }
                }
            }

            const billableHoursPerDay = Math.max(rawHoursPerDay, minimumBillableHoursPerDay);
            const itemShiftSchedules = (item as any).shift_schedules;
            let estimatedHours = diffDays * billableHoursPerDay;
            if (
                selectedDatesList &&
                selectedDatesList.length > 0 &&
                itemShiftSchedules &&
                typeof itemShiftSchedules === 'object'
            ) {
                estimatedHours = selectedDatesList.reduce((sum: number, dStr: string) => {
                    const sched = itemShiftSchedules[dStr];
                    let dayHours = rawHoursPerDay;
                    if (sched) {
                        if (sched.hours != null && Number.isFinite(Number(sched.hours)) && Number(sched.hours) > 0) {
                            dayHours = Number(sched.hours);
                        } else if (sched.start_time && sched.end_time) {
                            const [csh, csm] = String(sched.start_time).split(':').map(Number);
                            const [ceh, cem] = String(sched.end_time).split(':').map(Number);
                            if (!isNaN(csh) && !isNaN(ceh)) {
                                let elapsed = (ceh * 60 + (cem || 0)) - (csh * 60 + (csm || 0));
                                if (elapsed <= 0) elapsed += 24 * 60;
                                const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                                const net = Math.max(0, elapsed - unpaid);
                                if (net > 0) dayHours = net / 60;
                            }
                        }
                    }
                    return sum + Math.max(dayHours, minimumBillableHoursPerDay);
                }, 0);
            }

            const totalAmountCents = Math.round(item.hourly_rate * 100 * estimatedHours);
            const fees = calculateServiceFee(totalAmountCents);

            totalCartAmountCents += fees.totalAmount;

            const otTermsSnapshot = {
                ot_rate_type: (member as any).company?.ot_rate_type || '1.5x',
                ot_rule_daily: (member as any).company?.ot_rule_daily || false,
                ot_rule_weekend: (member as any).company?.ot_rule_weekend || false,
                ot_rule_weekly: (member as any).company?.ot_rule_weekly !== false, // default true
            };

            // ── SLA Classification (v3.0 spec) ──────────────────────────────────
            const slaConfig = {
                businessHoursStart: lenderSettings?.business_hours_start?.slice(0,5) ?? '05:00',
                businessHoursEnd:   lenderSettings?.business_hours_end?.slice(0,5)   ?? '16:00',
                quietHoursStart:    lenderSettings?.quiet_hours_start?.slice(0,5)    ?? '20:00',
                quietHoursEnd:      lenderSettings?.quiet_hours_end?.slice(0,5)      ?? '05:00',
                timezone:           lenderSettings?.timezone ?? 'America/Chicago',
            };

            const { slaType, slaDeadlineAt, clockStart } = classifyAndComputeSla(
                slaConfig,
                item.start_date,
                now
            );

            // Spec §3.2 — Earliest Start Time = clockStart + SLA window + same_day_notice_hours
            const workerProfile = workerProfileMap.get(item.worker_id);

            // Corner-case gate: If checkout includes today in lender timezone, verify both worker & lender company are opted into same-day bookings
            const todayStrInLenderTz = new Intl.DateTimeFormat('en-CA', { timeZone: slaConfig.timezone }).format(now);
            const checkDates: string[] = Array.isArray((item as any).selected_dates) && (item as any).selected_dates.length > 0
                ? (item as any).selected_dates
                : [String(item.start_date).slice(0, 10)];

            // 1. Cart Abandonment / Past Date Cutoff Gate: No prior days are allowed to be booked
            const pastDate = checkDates.find((d: string) => d && d < todayStrInLenderTz);
            if (pastDate) {
                const workerDisplayName = (item as any).employee?.full_name || workerProfile?.full_name || 'Selected worker';
                return NextResponse.json({
                    error: `Cannot book ${workerDisplayName}: Selected date ${pastDate} is in the past. Please update your cart with upcoming dates.`
                }, { status: 400 });
            }

            // 2. Real-Time Calendar Availability Verification
            const configuredAvailableDates = workerAvailDatesMap.get(item.worker_id);
            if (configuredAvailableDates && configuredAvailableDates.length > 0) {
                const unavailableDate = checkDates.find((d: string) => d && !configuredAvailableDates.includes(d));
                if (unavailableDate) {
                    const workerDisplayName = (item as any).employee?.full_name || workerProfile?.full_name || 'Selected worker';
                    return NextResponse.json({
                        error: `Cannot book ${workerDisplayName}: Worker is no longer available on ${unavailableDate}. Please return to the marketplace to choose another available date.`
                    }, { status: 400 });
                }
            }

            // 3. Prevent Double-Booking / Overlap Conflicts
            // Find existing confirmed, active, or pending bookings for this worker that overlap with the cart date range
            const itemStartIso = String(item.start_date);
            const itemEndIso = String(item.end_date || item.start_date);
            const { data: overlappingBookings } = await adminSupabase
                .from('bookings')
                .select('id, start_date, end_date, status')
                .eq('worker_id', item.worker_id)
                .in('status', ['Confirmed', 'Active', 'Pending'])
                .lt('start_date', itemEndIso)
                .gt('end_date', itemStartIso)
                .limit(1);

            if (overlappingBookings && overlappingBookings.length > 0) {
                const conflict = overlappingBookings[0];
                const workerDisplayName = (item as any).employee?.full_name || workerProfile?.full_name || 'Selected worker';
                const conflictStart = new Date(conflict.start_date).toLocaleDateString();
                const conflictEnd = new Date(conflict.end_date).toLocaleDateString();
                return NextResponse.json({
                    error: `Cannot book ${workerDisplayName}: Worker was already reserved by another party from ${conflictStart} to ${conflictEnd} (${conflict.status}). Please choose another worker or date range.`
                }, { status: 400 });
            }

            if (checkDates.includes(todayStrInLenderTz)) {
                const isWorkerOptedIn = Boolean(workerProfile?.same_day_opt_in);
                const isLenderOptedIn = Boolean(lenderSettings?.same_day_opt_in);
                if (!isWorkerOptedIn || !isLenderOptedIn) {
                    return NextResponse.json({
                        error: `Worker ${workerProfile?.full_name || 'selected'} or lending company is not opted into same-day bookings.`
                    }, { status: 400 });
                }
            }

            const noticeHours   = Number(workerProfile?.same_day_notice_hours ?? 1.5);

            const workerName = (item as any).employee?.full_name || 'Selected worker';

            // Spec: Booking & SLA Timers.md — Same-Day Allowable Start Time Validation at Checkout Gate
            if (checkDates.includes(todayStrInLenderTz)) {
                const earliestArrival = computeEarliestPossibleArrival(slaConfig, noticeHours, now);
                const arrDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: slaConfig.timezone }).format(earliestArrival);

                const h24Parts = new Intl.DateTimeFormat('en-US', {
                    timeZone: slaConfig.timezone,
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                }).formatToParts(earliestArrival);
                const arrH24 = Number(h24Parts.find(p => p.type === 'hour')?.value ?? 0) % 24;
                const arrM = Number(h24Parts.find(p => p.type === 'minute')?.value ?? 0);
                const earliestArrivalMinutes = arrH24 * 60 + arrM;

                const arrivalParts = new Intl.DateTimeFormat('en-US', {
                    timeZone: slaConfig.timezone,
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                }).formatToParts(earliestArrival);
                const h12 = arrivalParts.find(p => p.type === 'hour')?.value ?? '12';
                const mStr = arrivalParts.find(p => p.type === 'minute')?.value ?? '00';
                const dayPeriod = arrivalParts.find(p => p.type === 'dayPeriod')?.value?.toUpperCase() ?? 'AM';
                const formattedArrival = `${h12.padStart(2, "0")}:${mStr} ${dayPeriod}`;

                if (arrDateStr > todayStrInLenderTz) {
                    return NextResponse.json({
                        error: `Same-day booking for today is no longer available. The earliest allowable arrival time is ${formattedArrival} on ${arrDateStr}.`
                    }, { status: 400 });
                }

                const buildStartTimeSuggestion = (
                    expiredStartTimeStr: string,
                    expiredEndTimeStr: string | null | undefined,
                    isOverride: boolean,
                    errorMessage: string
                ) => {
                    const pad2 = (n: number) => String(n).padStart(2, "0");
                    const format12h = (totalMins: number) => {
                        const wrapped = ((totalMins % (24 * 60)) + 24 * 60) % (24 * 60);
                        const h24 = Math.floor(wrapped / 60);
                        const m = wrapped % 60;
                        const ampm = h24 >= 12 ? "PM" : "AM";
                        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                        return `${pad2(h12)}:${pad2(m)} ${ampm}`;
                    };
                    const format24h = (totalMins: number) => {
                        const wrapped = ((totalMins % (24 * 60)) + 24 * 60) % (24 * 60);
                        const h24 = Math.floor(wrapped / 60);
                        const m = wrapped % 60;
                        return `${pad2(h24)}:${pad2(m)}:00`;
                    };

                    const [osh, osm] = String(expiredStartTimeStr).split(":").map(Number);
                    const origStartMins = (osh || 0) * 60 + (osm || 0);
                    let durationMins = 8 * 60;
                    if (expiredEndTimeStr) {
                        const [oeh, oem] = String(expiredEndTimeStr).split(":").map(Number);
                        if (!isNaN(oeh)) {
                            let diff = (oeh * 60 + (oem || 0)) - origStartMins;
                            if (diff <= 0) diff += 24 * 60;
                            if (diff > 0) durationMins = diff;
                        }
                    }

                    const calcBillableHours = (elapsedMins: number) => {
                        const unpaid = elapsedMins > 5 * 60 ? (elapsedMins >= 9 * 60 ? 60 : 30) : 0;
                        return Math.round((Math.max(0, elapsedMins - unpaid) / 60) * 100) / 100;
                    };
                    const origEndMins = origStartMins + durationMins;
                    const origBillableHours = calcBillableHours(durationMins);

                    // Suggest next valid 15-min increment with 7-min checkout buffer
                    const suggestedStartMins = Math.ceil((earliestArrivalMinutes + 7) / 15) * 15;
                    if (suggestedStartMins >= 24 * 60) {
                        return null;
                    }

                    let suggestedEndMins = suggestedStartMins + durationMins;
                    let suggestedBillableHours = origBillableHours;
                    let isShortened = false;

                    // Check worker availability window (cap shift end if worker's latest_end_time comes sooner)
                    const parseTimeMins = (t?: string | null) => {
                        if (!t) return null;
                        const [hh, mm] = String(t).split(":").map(Number);
                        return isNaN(hh) ? null : hh * 60 + (mm || 0);
                    };
                    const wEarliest = parseTimeMins(workerProfile?.earliest_start_time);
                    const wLatest = parseTimeMins(workerProfile?.latest_end_time);
                    const isWorker24h =
                        wEarliest === null ||
                        wLatest === null ||
                        (wEarliest === 0 && (wLatest === 0 || wLatest >= 23 * 60 + 59));

                    if (!isWorker24h && wEarliest !== null && wLatest !== null) {
                        const isOvernightWindow = wLatest <= wEarliest;
                        let maxEndMins = wLatest;
                        if (isOvernightWindow) {
                            maxEndMins = suggestedStartMins >= wEarliest ? wLatest + 24 * 60 : wLatest;
                        }
                        if (suggestedStartMins >= maxEndMins) {
                            return null;
                        }
                        if (suggestedEndMins > maxEndMins) {
                            const cappedElapsed = maxEndMins - suggestedStartMins;
                            const cappedHours = calcBillableHours(cappedElapsed);
                            const minAllowedHours = Number(
                                workerMinShiftMap.get(item.worker_id) ??
                                lenderSettings?.minimum_shift_length_hours ??
                                4
                            );
                            if (cappedHours < minAllowedHours) {
                                return null;
                            }
                            suggestedEndMins = maxEndMins;
                            suggestedBillableHours = cappedHours;
                            isShortened = cappedHours < origBillableHours;
                        }
                    }

                    return {
                        cart_item_id: item.id,
                        worker_name: workerName,
                        worker_avatar_url: (item as any).employee?.avatar_url || null,
                        lender_company_name: lenderSettings?.name || null,
                        project_name: projectAssignments?.[item.id]?.projectName || null,
                        shift_date: todayStrInLenderTz,
                        is_override: isOverride,
                        override_date: isOverride ? todayStrInLenderTz : null,
                        current_start_time_12h: format12h(origStartMins),
                        current_end_time_12h: format12h(origEndMins),
                        original_hours: origBillableHours,
                        suggested_start_time_24h: format24h(suggestedStartMins),
                        suggested_end_time_24h: format24h(suggestedEndMins),
                        suggested_start_time_12h: format12h(suggestedStartMins),
                        suggested_end_time_12h: format12h(suggestedEndMins),
                        suggested_hours: suggestedBillableHours,
                        is_shortened: isShortened,
                        error_message: errorMessage,
                    };
                };

                const itemAny = item as any;
                const todaySched = itemAny.shift_schedules && typeof itemAny.shift_schedules === "object"
                    ? itemAny.shift_schedules[todayStrInLenderTz]
                    : null;

                if (todaySched?.start_time) {
                    const [sh, sm] = String(todaySched.start_time).split(":").map(Number);
                    const schedStartMinutes = (sh || 0) * 60 + (sm || 0);
                    if (schedStartMinutes < earliestArrivalMinutes) {
                        const msg = `Cannot book shift for ${todayStrInLenderTz} starting at ${todaySched.start_time}: Minimum 30-minute SLA and ${noticeHours}-hour same-day notice requirement requires shift to start at or after ${formattedArrival}.`;
                        const suggestion = buildStartTimeSuggestion(todaySched.start_time, todaySched.end_time || itemAny.shift_end_time, true, msg);
                        if (!suggestion) {
                            return NextResponse.json({
                                error: `No valid same-day shift start time remains for today (${todayStrInLenderTz}). Please reschedule or remove ${workerName}.`
                            }, { status: 400 });
                        }
                        expiredStartSuggestions.push(suggestion);
                        continue;
                    }
                } else if (itemAny.shift_start_time) {
                    const [sh, sm] = String(itemAny.shift_start_time).split(":").map(Number);
                    const shiftStartMinutes = (sh || 0) * 60 + (sm || 0);
                    if (shiftStartMinutes < earliestArrivalMinutes) {
                        const msg = `Cannot book shift starting at ${itemAny.shift_start_time}: Minimum 30-minute SLA and ${noticeHours}-hour same-day notice requirement requires shift to start at or after ${formattedArrival}.`;
                        const suggestion = buildStartTimeSuggestion(itemAny.shift_start_time, itemAny.shift_end_time, false, msg);
                        if (!suggestion) {
                            return NextResponse.json({
                                error: `No valid same-day shift start time remains for today (${todayStrInLenderTz}). Please reschedule or remove ${workerName}.`
                            }, { status: 400 });
                        }
                        expiredStartSuggestions.push(suggestion);
                        continue;
                    }
                }
            }

            const slaMinutes    = slaType === 'SAME_DAY_EMERGENCY' ? 30 : 60;
            const earliestStartAt = new Date(
                clockStart.getTime() + slaMinutes * 60_000 + noticeHours * 3_600_000
            );
            // ────────────────────────────────────────────────────────────────────

            const assignedProjId = projectAssignments?.[item.id]?.projectId || item.project_id || projectId;

            // Travel Radius Validation: Verify assigned project is within worker travel radius
            if (assignedProjId && workerProfile) {
                const { data: targetProj } = await adminSupabase
                    .from('projects')
                    .select('id, name, lat, lng, zip, address')
                    .eq('id', assignedProjId)
                    .maybeSingle();

                if (targetProj) {
                    let pLat = targetProj.lat && Number(targetProj.lat) !== 0 ? Number(targetProj.lat) : null;
                    let pLng = targetProj.lng && Number(targetProj.lng) !== 0 ? Number(targetProj.lng) : null;
                    const pZip = targetProj.zip || String(targetProj.address || "").match(/\b\d{5}\b/)?.[0] || null;
                    if ((!pLat || !pLng) && pZip) {
                        const pCoords = await getZipCoordinates(pZip, adminSupabase);
                        if (pCoords) {
                            pLat = pCoords.lat;
                            pLng = pCoords.lng;
                        }
                    }

                    let wLat = workerProfile.lat && Number(workerProfile.lat) !== 0 ? Number(workerProfile.lat) : null;
                    let wLng = workerProfile.lng && Number(workerProfile.lng) !== 0 ? Number(workerProfile.lng) : null;
                    if ((!wLat || !wLng) && workerProfile.home_zip_code) {
                        const wCoords = await getZipCoordinates(workerProfile.home_zip_code, adminSupabase);
                        if (wCoords) {
                            wLat = wCoords.lat;
                            wLng = wCoords.lng;
                        }
                    }

                    const maxRadius = Number(workerProfile.travel_radius_miles || workerProfile.max_travel_distance_miles || 50);

                    if (pLat && pLng && wLat && wLng) {
                        const dist = calculateDistance(wLat, wLng, pLat, pLng);
                        if (dist > maxRadius) {
                            return NextResponse.json({
                                error: `Cannot book ${workerName}: Project "${targetProj.name}" is ${Math.round(dist)} miles away, which exceeds the worker's maximum travel radius of ${maxRadius} miles.`
                            }, { status: 400 });
                        }
                    }
                }
            }

            const assignment = projectAssignments?.[item.id];
            const supervisorId = assignment?.supervisorId || null;

            // Merge supervisor details into ot_terms_snapshot so lender and worker can access them even if primary_site_contact_id is null
            const updatedTermsSnapshot = {
                ...(otTermsSnapshot || {}),
                assigned_supervisor_id: supervisorId,
                assigned_supervisor_name: assignment?.supervisorName || null,
                assigned_supervisor_phone: assignment?.supervisorPhone || null,
            };

            const resolvedBookingType = (item as any).booking_type === 'long' || (item as any).booking_type === 'Long-Term'
                ? 'Long-Term'
                : ((item as any).booking_type === 'short' || (item as any).booking_type === 'Short-Term'
                    ? 'Short-Term'
                    : bookingType);

            const booking: any = {
                project_id: assignedProjId,
                worker_id: item.worker_id,
                borrower_company_id: member.company_id,
                lender_company_id: lenderCompanyId,
                start_date: item.start_date,
                end_date: item.end_date,
                status: 'Pending',
                payment_type: 'Credit Card',
                currency_code: 'USD',
                total_amount: fees.totalAmount,
                service_fee_amount: fees.serviceFee,
                worker_payout_amount: fees.workerPayout,
                booking_type: resolvedBookingType,
                ot_terms_snapshot: updatedTermsSnapshot,
                primary_site_contact_id: supervisorId,
                sla_type: slaType,
                sla_deadline_at: slaDeadlineAt.toISOString(),
                // Spec §3.2 — Earliest Possible Arrival stored at checkout for later reference
                earliest_start_at: earliestStartAt.toISOString(),
                // All-inclusive billing rate snapshot — required by fallback cron for accurate penalty calculation
                marketplace_hourly_rate: item.hourly_rate,
                // Trial Policy Snapshot — locks the lender's trial window at checkout time so
                // policy changes don't retroactively affect live bookings (used by cancel route)
                trial_policy_snapshot: (lenderSettings?.trial_policy || 'None'),
                // Fallback ACORD Certificate Penalty Snapshot — locks lender's penalty hours setting at checkout
                acord_fallback_penalty_hours_snapshot: Number(lenderSettings?.acord_fallback_penalty_hours ?? 4),
                // Scope of work designations (Legal.md §6 — required SWO binding fields)
                ...(roleTitle ? { hired_role: roleTitle } : {}),
                ...(sector ? { hired_sector: sector } : {}),
                ...(projectType ? { hired_project_type: projectType } : {}),
                // Shift times — copied from cart item if borrower set them during cart review
                ...((item as any).shift_start_time ? { shift_start_time: (item as any).shift_start_time } : {}),
                ...((item as any).shift_end_time ? { shift_end_time: (item as any).shift_end_time } : {}),
                // Weather dependency configuration
                weather_dependent: Boolean((item as any).weather_dependent),
                weather_categories: (item as any).weather_dependent && (item as any).weather_condition
                    ? [(item as any).weather_condition]
                    : [],
            };

            bookingsToInsert.push({ booking, lenderSettings, slaType });
        }

        if (bookingsToInsert.length === 0) {
            const reason = skippedEmployees.length > 0 
                ? ` The following employees are not associated with an active lender company: ${skippedEmployees.join(', ')}`
                : " No valid bookings could be created.";
            return NextResponse.json({ error: reason }, { status: 400 });
        }

        // 4. Get Borrower's Stripe Customer ID
        const { data: companyData } = await (supabase
            .from('companies')
            .select('stripe_customer_id')
            .eq('id', member.company_id)
            .single() as any);

        if (expiredStartSuggestions.length > 0) {
            return NextResponse.json({
                error: expiredStartSuggestions[0].error_message,
                code: "START_TIME_EXPIRED",
                startTimeSuggestions: expiredStartSuggestions,
                startTimeSuggestion: expiredStartSuggestions[0],
            }, { status: 400 });
        }

        if (!companyData?.stripe_customer_id) {
            return NextResponse.json({ error: "Borrower company lacks a Stripe setup." }, { status: 400 });
        }

        // 5. Create PaymentIntent to hold funds in Escrow
        // Retrieve the PaymentMethod to verify its customer ownership
        let effectiveCustomerId = companyData.stripe_customer_id;
        try {
            const pm = await stripe.paymentMethods.retrieve(paymentMethodId);
            if (pm.customer) {
                if (pm.customer !== effectiveCustomerId) {
                    // Update company's stripe_customer_id to match the active payment method's customer
                    await (adminSupabase as any)
                        .from('companies')
                        .update({ stripe_customer_id: pm.customer })
                        .eq('id', member.company_id);
                    effectiveCustomerId = pm.customer as string;
                }
            } else {
                // If unattached, attach to the company customer
                await stripe.paymentMethods.attach(paymentMethodId, {
                    customer: effectiveCustomerId,
                });
            }
        } catch (pmErr: any) {
            console.warn("Payment method verification notice:", pmErr.message);
        }

        const paymentIntent = await stripe.paymentIntents.create({
            amount: totalCartAmountCents,
            currency: 'usd',
            customer: effectiveCustomerId,
            payment_method: paymentMethodId,
            confirm: true,
            capture_method: 'manual', // Hold Escrow
            description: `SmartBench Escrow for ${bookingsToInsert.length} booking(s)`,
            return_url: `${process.env.NEXT_PUBLIC_SITE_URL}/app/bookings`,
            off_session: true,
        });

        // 6. Append payment intent to all bookings and insert
        const rowsToInsert = bookingsToInsert.map(b => ({
            ...b.booking,
            stripe_payment_intent_id: paymentIntent.id,
        }));

        const { data: insertedBookingsRaw, error: insertError } = await (adminSupabase as any)
            .from('bookings')
            .insert(rowsToInsert)
            .select('id, lender_company_id, worker_id, sla_type, sla_deadline_at, start_date');

        const insertedBookings = (insertedBookingsRaw || []) as any[];
        if (insertError) throw insertError;

        // Seed an initial message thread in direct_messages for each created booking
        if (insertedBookings.length > 0) {
            try {
                await (adminSupabase as any)
                    .from('direct_messages')
                    .insert(
                        insertedBookings.map((b) => ({
                            sender_user_id: user.id,
                            sender_company_id: member.company_id,
                            recipient_company_id: b.lender_company_id,
                            worker_id: b.worker_id || null,
                            message: `Booking #${String(b.id).slice(0, 8)} created (starts ${b.start_date}). Use this thread to coordinate shift details.`,
                        }))
                    );
            } catch (dmErr) {
                console.error("Failed to create initial booking message thread:", dmErr);
            }
        }

        // 7. Clear Cart
        const { error: clearError } = await supabase
            .from('cart_items')
            .delete()
            .eq('borrower_company_id', member.company_id);

        if (clearError) {
            console.error("Failed to clear cart after booking:", clearError);
        }

        // --- Legal.md §1 Matrix: Row 8 (Borrower Checkout SWO Acceptance) ---
        const ipAddress = request.headers.get("x-forwarded-for") || (request as any).ip || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";
        
        // Determine state-specific addendum prefix (Danek vs Seaman)
        const statutory = getStatutoryRider(projectState);
        const swoPrefix = statutory.stateCode === 'MN' ? 'SWO_MN_Danek' : statutory.stateCode === 'WI' ? 'SWO_WI_Seaman' : 'SWO';

        const agreementLogs = insertedBookings.map(b => ({
            user_id: user.id,
            agreement_type: `${swoPrefix}_Borrower_Checkout_Booking_${b.id}`,
            ip_address: ipAddress,
            user_agent: userAgent,
            booking_id: b.id,
            company_id: member.company_id,
            signer_role: 'BORROWER',
            signature_hash: Buffer.from(`${user.id}:${b.id}:BORROWER:${Date.now()}`).toString('base64'),
            document_version: swoPrefix,
        }));
        if (agreementLogs.length > 0) {
            const { error: logError } = await adminSupabase.from('user_agreements').insert(agreementLogs);
            if (logError) {
                console.error("Failed to log Borrower SWO acceptance:", logError);
            }
        }
        // --------------------------------------------------------------------

        // 8. T+0 Concurrent Notifications — Company Rep (or Manager Delegate) AND Worker
        try {
            const borrowerName = (member as any).company?.name || 'A company';

            for (const inserted of (insertedBookings || [])) {
                const lenderSettings = lenderCompanySettingsMap.get(inserted.lender_company_id);
                const isSameDay = inserted.sla_type === 'SAME_DAY_EMERGENCY';
                const slaMinutes = isSameDay ? 30 : 60;
                const deadlineStr = inserted.sla_deadline_at
                    ? new Date(inserted.sla_deadline_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
                    : `${slaMinutes} minutes`;
                const urgencyLabel = isSameDay ? '🚨 SAME-DAY URGENT' : '📋 New Booking Request';

                // ── Find notification recipient: manager delegate → owner/admin ──
                let recipientUserId: string | null = null;
                let recipientEmail: string | null = null;
                let recipientName: string | null = null;

                const delegateId = lenderSettings?.company_rep_delegation_id;
                if (delegateId) {
                    // Fetch the designated company representative
                    const { data: delegate } = await adminSupabase
                        .from('company_members')
                        .select('user_id, users(full_name, email)')
                        .eq('id', delegateId)
                        .eq('status', 'Active')
                        .maybeSingle();
                    if (delegate) {
                        recipientUserId = delegate.user_id;
                        recipientEmail = (delegate as any).users?.email;
                        recipientName = (delegate as any).users?.full_name;
                    }
                }

                // Fall back to all active admins of lender company
                if (!recipientUserId) {
                    const { data: lenderAdmins } = await adminSupabase
                        .from('company_members')
                        .select('user_id, users(full_name, email)')
                        .eq('company_id', inserted.lender_company_id)
                        .eq('status', 'Active');

                    const admin = (lenderAdmins || []).find((a: any) =>
                        (a.roles as string[])?.map((r: string) => r.toLowerCase()).some(r =>
                            ['admin', 'superadmin', 'manager'].includes(r)
                        )
                    );
                    if (admin) {
                        recipientUserId = admin.user_id;
                        recipientEmail = (admin as any).users?.email;
                        recipientName = (admin as any).users?.full_name;
                    }
                }

                const formattedDate = inserted.start_date ? inserted.start_date.split('T')[0] : 'upcoming shift';

                // In-app notification to Company Rep
                if (recipientUserId) {
                    await adminSupabase.from('notifications').insert({
                        user_id: recipientUserId,
                        title: `${urgencyLabel}: Action Required`,
                        message: `${borrowerName} has booked one of your workers for ${formattedDate}. You have ${slaMinutes} minutes to approve or the booking auto-cancels (deadline: ${deadlineStr}).`,
                        type: isSameDay ? 'warning' : 'info',
                        read: false,
                        action_url: '/app/bookings',
                    });
                }

                // Email to Company Rep
                if (recipientEmail) {
                    await sendBookingApprovalRequestEmail({
                        adminEmail: recipientEmail,
                        adminName: recipientName || 'Admin',
                        borrowerCompanyName: borrowerName,
                        workerCount: 1,
                    });
                }

                // ── Also notify the WORKER concurrently (Three-Party Agreement: Row 10) ──
                await adminSupabase.from('notifications').insert({
                    user_id: inserted.worker_id,
                    title: `${urgencyLabel}: Shift Booking`,
                    message: `You have a new shift request from ${borrowerName} for ${formattedDate}. As part of the three-party agreement, you must review and accept the dispatch order.`,
                    type: isSameDay ? 'warning' : 'info',
                    read: false,
                    action_url: '/app/bookings',
                });
            }
        } catch (notifErr) {
            console.error("Failed to send T+0 notifications:", notifErr);
        }

        return NextResponse.json({ success: true, count: bookingsToInsert.length });

    } catch (error: any) {
        console.error("Checkout error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
