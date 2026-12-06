import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { computeEarliestPossibleArrival, type SlaConfig } from "@/lib/services/sla";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const member = await getTenantContext(supabase, user.id);
    if (!member) {
        return NextResponse.json({ error: "No active company" }, { status: 403 });
    }

    // Fetch cart items for the borrower company
    const { data: cartItems, error: cartError } = await supabase
        .from('cart_items')
        .select('*')
        .eq('borrower_company_id', member.company_id);

    if (cartError) {
        return NextResponse.json({ error: cartError.message }, { status: 500 });
    }

    if (!cartItems || cartItems.length === 0) {
        return NextResponse.json({
            valid: false,
            error: "Cart is empty",
            errors: ["Your cart is empty."],
            invalidItems: [],
        });
    }

    const workerIds = cartItems.map((item: any) => item.worker_id);

    // Use admin client to verify worker and lender company records across tenants
    const adminDb = await createAdminClient();

    // 1. Verify Workers in users and worker_profiles
    const { data: workerUsers } = await adminDb
        .from('users')
        .select('id, full_name, is_banned, user_state')
        .in('id', workerIds);

    const userMap = new Map<string, any>((workerUsers || []).map((u: any) => [u.id, u]));

    const { data: workerProfiles } = await adminDb
        .from('worker_profiles')
        .select('user_id, same_day_notice_hours')
        .in('user_id', workerIds);

    const profileSet = new Set<string>((workerProfiles || []).map((p: any) => p.user_id));
    const noticeHoursMap = new Map<string, number>();
    (workerProfiles || []).forEach((p: any) => {
        if (p.same_day_notice_hours != null) {
            noticeHoursMap.set(p.user_id, Number(p.same_day_notice_hours));
        }
    });

    // 2. Verify Lending Company membership and company existence
    const { data: memberships } = await adminDb
        .from('company_members')
        .select('user_id, company_id, status, companies:companies!company_members_company_id_fkey(id, name, is_banned)')
        .in('user_id', workerIds)
        .eq('status', 'Active');

    const memberCompanyMap = new Map<string, any>();
    const workerCompanyIdMap = new Map<string, string>();
    (memberships || []).forEach((m: any) => {
        if (m.companies) {
            memberCompanyMap.set(m.user_id, m.companies);
            workerCompanyIdMap.set(m.user_id, m.company_id);
        }
    });

    // 3. Verify worker rates
    const { data: workerRates } = await adminDb
        .from('worker_rates')
        .select('worker_id, company_id, hourly_rate')
        .in('worker_id', workerIds);

    const rateMap = new Map<string, number>();
    (workerRates || []).forEach((r: any) => {
        rateMap.set(`${r.worker_id}:${r.company_id}`, Number(r.hourly_rate));
    });

    // 4. Verify worker availability records & calendar dates
    const { data: workerAvailabilityList } = await (adminDb as any)
        .from('worker_availability')
        .select('worker_id, available_dates, is_active')
        .in('worker_id', workerIds);

    const availMap = new Map<string, { available_dates?: string[]; is_active?: boolean }>();
    (workerAvailabilityList || []).forEach((a: any) => {
        availMap.set(a.worker_id, a);
    });

    // 5. Fetch lender company timezones and SLA hours to compute "today" and same-day arrival per lender
    const allLenderCompanyIds = Array.from(new Set(Array.from(workerCompanyIdMap.values())));
    const { data: lenderCompaniesData } = allLenderCompanyIds.length > 0
        ? await adminDb.from('companies').select('id, timezone, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end').in('id', allLenderCompanyIds)
        : { data: [] };
    const lenderTzMap = new Map<string, string>();
    const lenderCompanyMap = new Map<string, any>();
    (lenderCompaniesData || []).forEach((c: any) => {
        lenderTzMap.set(c.id, c.timezone || "America/Chicago");
        lenderCompanyMap.set(c.id, c);
    });

    // 6. Check existing overlapping bookings for workers
    const { data: activeBookings } = await adminDb
        .from('bookings')
        .select('id, worker_id, start_date, end_date, status')
        .in('worker_id', workerIds)
        .in('status', ['Confirmed', 'Active', 'Pending']);

    const invalidItems: Array<{
        id: string;
        worker_id: string;
        worker_name: string;
        reason: string;
        code?: string;
    }> = [];

    const errors: string[] = [];

    // 0. Verify Borrower Account & Company Completeness
    const { data: borrowerUser } = await adminDb
        .from('users')
        .select('id, full_name, mobile_number, is_onboarded')
        .eq('id', user.id)
        .maybeSingle();

    if (borrowerUser && (!borrowerUser.full_name?.trim() || !borrowerUser.mobile_number?.trim())) {
        return NextResponse.json({
            valid: false,
            complianceBlocked: true,
            error: "Your personal profile is incomplete (missing full name or phone number). Please update your Profile in Settings before proceeding to checkout.",
            errors: ["Your personal profile is incomplete. Please add your full name and phone number in Settings."],
            invalidItems: [],
        }, { status: 400 });
    }

    const { data: borrowerCompany } = await adminDb
        .from('companies')
        .select('id, name, address, city, state, zip_code, contact_phone')
        .eq('id', member.company_id)
        .maybeSingle();

    if (borrowerCompany && (!borrowerCompany.contact_phone?.trim() || (!borrowerCompany.address?.trim() && !borrowerCompany.zip_code?.trim()))) {
        return NextResponse.json({
            valid: false,
            complianceBlocked: true,
            error: "Your company profile is incomplete (missing business address or contact phone). Please update your Company Settings before proceeding to checkout.",
            errors: ["Your company profile is incomplete. Please add your company address and phone in Settings."],
            invalidItems: [],
        }, { status: 400 });
    }

    // 0. Verify Borrower Company Insurance Compliance (GL, WC, Auto)
    let maxEndDate = new Date();
    for (const item of cartItems) {
        if (item.end_date) {
            const itemEnd = new Date(item.end_date);
            if (itemEnd > maxEndDate) {
                maxEndDate = itemEnd;
            }
        }
    }
    const requiredValidUntil = new Date(maxEndDate);
    requiredValidUntil.setDate(requiredValidUntil.getDate() + 3);

    const { data: borrowerPolicies } = await adminDb
        .from('insurance_policies')
        .select('*')
        .eq('company_id', member.company_id)
        .eq('is_active', true);

    const bPolicies = borrowerPolicies || [];
    const hasGL = bPolicies.some((p: any) => 
        (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && 
        new Date(p.expiration_date) > requiredValidUntil
    );
    const hasWC = bPolicies.some((p: any) => 
        (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation') && 
        (p.is_self_certified_by_lender || new Date(p.expiration_date) > requiredValidUntil)
    );
    const hasAuto = bPolicies.some((p: any) => 
        (p.insurance_type === 'Automobile_Liability' || 
         p.insurance_type === 'Automobile Liability' || 
         p.insurance_type === 'Commercial_Auto' || 
         p.insurance_type === 'Commercial Auto' || 
         p.insurance_type === 'Auto_Liability') && 
        new Date(p.expiration_date) > requiredValidUntil
    );

    const missingBorrowerInsurances: string[] = [];
    if (!hasGL) missingBorrowerInsurances.push('General Liability');
    if (!hasWC) missingBorrowerInsurances.push('Workers\' Compensation');
    if (!hasAuto) missingBorrowerInsurances.push('Automobile Liability');

    if (missingBorrowerInsurances.length > 0) {
        const dateStr = requiredValidUntil.toLocaleDateString();
        return NextResponse.json({
            valid: false,
            complianceBlocked: true,
            missingTypes: missingBorrowerInsurances,
            error: `Your company is missing active ${missingBorrowerInsurances.join(' and ')} insurance coverage (valid through ${dateStr}). Please update your Insurance Settings before proceeding to checkout.`,
            errors: [`Your company is missing active ${missingBorrowerInsurances.join(' and ')} insurance coverage (valid through ${dateStr}).`],
            invalidItems: [],
        }, { status: 400 });
    }

    for (const item of cartItems) {
        const u = userMap.get(item.worker_id);
        const workerName = u?.full_name || 'Worker';

        // Check worker exists and is active
        if (!u) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker is no longer listed in SmartBench.`,
            });
            errors.push(`${workerName} is no longer listed on SmartBench.`);
            continue;
        }

        if (u.is_banned) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker account is no longer active.`,
            });
            errors.push(`${workerName} is no longer available for hire.`);
            continue;
        }

        const approvedStates = ['Profile_Complete', 'Listed'];
        if (!approvedStates.includes(u.user_state)) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker profile has not been approved by their company administrator.`,
            });
            errors.push(`${workerName}'s profile has not been approved by their administrator.`);
            continue;
        }

        if (!profileSet.has(item.worker_id)) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker profile is no longer listed.`,
            });
            errors.push(`${workerName} is no longer listed in the marketplace.`);
            continue;
        }

        // Check lending company exists and is active
        const company = memberCompanyMap.get(item.worker_id);
        if (!company) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `The lending company that supplies this worker no longer exists or is inactive.`,
            });
            errors.push(`The lending company supplying ${workerName} no longer exists.`);
            continue;
        }

        if (company.is_banned) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `The lending company (${company.name}) is no longer active.`,
            });
            errors.push(`The lending company supplying ${workerName} is no longer active.`);
            continue;
        }

        // Check worker has an active positive lending rate
        const lenderCId = workerCompanyIdMap.get(item.worker_id);
        const rateVal = lenderCId ? rateMap.get(`${item.worker_id}:${lenderCId}`) : undefined;
        if (!rateVal || isNaN(rateVal) || rateVal <= 0) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker does not have an active lending rate configured.`,
            });
            errors.push(`${workerName} does not have an active lending rate set by their administrator.`);
            continue;
        }

        // Cart Abandonment Checks:
        // A. Prevent booking dates in the past
        const tz = (lenderCId ? lenderTzMap.get(lenderCId) : null) || "America/Chicago";
        const todayStrInLenderTz = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
        const checkDates: string[] = Array.isArray((item as any).selected_dates) && (item as any).selected_dates.length > 0
            ? (item as any).selected_dates
            : [item.start_date ? String(item.start_date).slice(0, 10) : ''];

        const pastDate = checkDates.find((d: string) => d && d < todayStrInLenderTz);
        if (pastDate) {
            const [yyyy, mm, dd] = pastDate.split('-');
            const formattedPastDate = yyyy && mm && dd ? `${mm}-${dd}-${yyyy.slice(-2)}` : pastDate;
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `The selected shift on ${formattedPastDate} is in the past.`,
                code: "PAST_DATE",
            });
            errors.push(`${workerName}: Selected date ${formattedPastDate} has already passed. Please update your booking dates.`);
            continue;
        }

        // A2. Same-Day SLA + Notice Earliest Start Time Check (catch expired same-day cart items before /app/checkout)
        if (checkDates.includes(todayStrInLenderTz)) {
            const lenderComp = lenderCId ? lenderCompanyMap.get(lenderCId) : null;
            const slaConfig: SlaConfig = {
                businessHoursStart: String(lenderComp?.business_hours_start || "07:00").slice(0, 5),
                businessHoursEnd: String(lenderComp?.business_hours_end || "17:00").slice(0, 5),
                quietHoursStart: String(lenderComp?.quiet_hours_start || "20:00").slice(0, 5),
                quietHoursEnd: String(lenderComp?.quiet_hours_end || "05:00").slice(0, 5),
                timezone: tz,
            };
            const noticeHours = noticeHoursMap.get(item.worker_id) ?? 1.5;
            const now = new Date();
            const arrivalDate = computeEarliestPossibleArrival(slaConfig, noticeHours, now);
            const arrDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(arrivalDate);

            const h24Parts = new Intl.DateTimeFormat('en-US', {
                timeZone: tz,
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
            }).formatToParts(arrivalDate);
            const arrH24 = Number(h24Parts.find(p => p.type === 'hour')?.value ?? 0) % 24;
            const arrM = Number(h24Parts.find(p => p.type === 'minute')?.value ?? 0);
            const earliestArrivalMinutes = arrH24 * 60 + arrM;
            const arrAmpm = arrH24 >= 12 ? "PM" : "AM";
            const arrH12 = arrH24 % 12 === 0 ? 12 : arrH24 % 12;
            const formattedArrival = `${String(arrH12).padStart(2, "0")}:${String(arrM).padStart(2, "0")} ${arrAmpm}`;

            const itemAny = item as any;
            const todaySched = itemAny.shift_schedules && typeof itemAny.shift_schedules === "object"
                ? itemAny.shift_schedules[todayStrInLenderTz]
                : null;
            const effectiveStartTime = todaySched?.start_time || itemAny.shift_start_time;

            if (arrDateStr > todayStrInLenderTz) {
                const reason = `Same-day booking for today is no longer available (earliest allowable arrival is ${formattedArrival} on ${arrDateStr}). Please edit the schedule.`;
                invalidItems.push({ id: item.id, worker_id: item.worker_id, worker_name: workerName, reason, code: "START_TIME_EXPIRED" });
                errors.push(`${workerName}: ${reason}`);
                continue;
            }

            if (effectiveStartTime) {
                const [sh, sm] = String(effectiveStartTime).split(':').map(Number);
                const shiftStartMinutes = (sh || 0) * 60 + (sm || 0);
                if (shiftStartMinutes < earliestArrivalMinutes) {
                    const reason = `Shift starting at ${String(effectiveStartTime).slice(0, 5)} requires start at or after ${formattedArrival} (30-min SLA + ${noticeHours}h notice). Please edit the schedule.`;
                    invalidItems.push({ id: item.id, worker_id: item.worker_id, worker_name: workerName, reason, code: "START_TIME_EXPIRED" });
                    errors.push(`${workerName}: ${reason}`);
                    continue;
                }
            }
        }

        // B. Real-time Calendar Availability: Verify worker hasn't been unlisted or had dates removed
        const avail = availMap.get(item.worker_id);
        if (avail && avail.is_active === false) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker availability is no longer active.`,
            });
            errors.push(`${workerName} is no longer available on the marketplace.`);
            continue;
        }

        if (avail && Array.isArray(avail.available_dates) && avail.available_dates.length > 0) {
            const unavailableDate = checkDates.find((d: string) => d && !avail.available_dates!.includes(d));
            if (unavailableDate) {
                invalidItems.push({
                    id: item.id,
                    worker_id: item.worker_id,
                    worker_name: workerName,
                    reason: `Worker is no longer marked available on ${unavailableDate}.`,
                });
                errors.push(`${workerName} is no longer available on ${unavailableDate}.`);
                continue;
            }
        }

        // C. Double-Booking / Overlap Conflict Check
        const itemStart = String(item.start_date);
        const itemEnd = String(item.end_date || item.start_date);
        const hasConflict = (activeBookings || []).some((b: any) =>
            b.worker_id === item.worker_id &&
            b.start_date < itemEnd &&
            b.end_date > itemStart
        );
        if (hasConflict) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker was booked by another company for these dates.`,
            });
            errors.push(`${workerName} has already been booked by another party for these dates.`);
            continue;
        }
    }

    if (invalidItems.length > 0) {
        return NextResponse.json({
            valid: false,
            errors,
            invalidItems,
        }, { status: 400 });
    }

    return NextResponse.json({
        valid: true,
        count: cartItems.length,
        errors: [],
        invalidItems: [],
    });
}
