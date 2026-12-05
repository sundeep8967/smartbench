import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { formatCancellationTier } from "@/lib/utils/cancellation-tiers";
import { calculateDistance, getZipCoordinates } from "@/lib/services/zip-codes";
import { computeEarliestPossibleArrival, SlaConfig } from "@/lib/services/sla";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const roles = (member.roles || []).map(r => r.toLowerCase());
    if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can view cart" }, { status: 403 });
    }

    const { data: cartItems, error } = await supabase
        .from('cart_items')
        .select(`
            *,
            employee_profile:worker_profiles(*),
            project:projects(id, name, address, zip)
        `)
        .eq('borrower_company_id', member.company_id)
        .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (cartItems && cartItems.length > 0) {
        const employeeIds = cartItems.map(item => item.worker_id);

        const adminSupabase = await createAdminClient();

        // Fetch worker names and avatars separately using admin client (join on users via FK silently fails due to RLS)
        const { data: workerUsers } = await adminSupabase
            .from('users')
            .select('id, full_name, avatar_url')
            .in('id', employeeIds);

        const namesMap = new Map((workerUsers || []).map(u => [u.id, u.full_name]));
        const avatarsMap = new Map((workerUsers || []).map(u => [u.id, u.avatar_url]));

        const { data: currentRates } = await adminSupabase
            .from('worker_rates')
            .select('worker_id, hourly_rate')
            .in('worker_id', employeeIds);

        const ratesMap = new Map((currentRates || []).map(r => [r.worker_id, r.hourly_rate]));

        const rateSyncPromises: PromiseLike<any>[] = [];
        for (const item of cartItems) {
            const currentRate = ratesMap.get(item.worker_id);
            if (currentRate !== undefined && currentRate !== item.hourly_rate) {
                item.hourly_rate = currentRate;
                rateSyncPromises.push(
                    adminSupabase.from('cart_items')
                        .update({ hourly_rate: currentRate })
                        .eq('id', item.id)
                        .eq('borrower_company_id', member.company_id)
                );
            }
        }
        if (rateSyncPromises.length > 0) {
            await Promise.all(rateSyncPromises);
        }
        const { data: certsData } = await adminSupabase
            .from('worker_certifications')
            .select(`
                id,
                worker_id,
                custom_name,
                document_url,
                expiration_date,
                credential_type,
                cert_number,
                issuing_org,
                issue_date,
                years_experience,
                appointing_employer,
                admin_note,
                system_certification_id,
                system_certifications(id, name, credential_type)
            `)
            .in('worker_id', employeeIds);

        const certsMap = new Map<string, any[]>();
        (certsData || []).forEach((c: any) => {
            let meta: any = {};
            if (c.admin_note) {
                try { meta = JSON.parse(c.admin_note); } catch { /* ignore non-JSON */ }
            }
            const arr = certsMap.get(c.worker_id) || [];
            arr.push({
                id: c.id,
                name: c.system_certifications?.name || c.custom_name || 'Unnamed',
                custom_name: c.custom_name,
                document_url: c.document_url,
                expiration_date: c.expiration_date,
                credential_type: c.credential_type || c.system_certifications?.credential_type || 'training_cert',
                cert_number: c.cert_number,
                issuing_org: c.issuing_org,
                issue_date: c.issue_date,
                years_experience: c.years_experience,
                appointing_employer: c.appointing_employer,
                does_not_expire: Boolean(meta.does_not_expire),
                last_operated: meta.last_operated,
                verification_type: meta.verification_type,
                supporting_course: meta.supporting_course,
            });
            certsMap.set(c.worker_id, arr);
        });

        // Fetch worker roles, trades, specialties, sectors, and project types (Legal.md §6)
        const { data: workerRolesData } = await adminSupabase
            .from('worker_roles')
            .select(`
                id,
                worker_id,
                role_type,
                years_of_experience,
                trade_id,
                role_id,
                sectors,
                project_types,
                trades(id, name),
                roles(id, name)
            `)
            .in('worker_id', employeeIds);

        const workerRoleIds = (workerRolesData || []).map((r: any) => r.id);
        let workerSpecialties: any[] = [];
        if (workerRoleIds.length > 0) {
            const { data: specs } = await adminSupabase
                .from('worker_role_specialties')
                .select(`
                    worker_role_id,
                    specialty_id,
                    specialties(id, name)
                `)
                .in('worker_role_id', workerRoleIds);
            workerSpecialties = specs || [];
        }

        const workerRolesMap = new Map<string, any[]>();
        (workerRolesData || []).forEach((role: any) => {
            const specs = (workerSpecialties || [])
                .filter((s: any) => s.worker_role_id === role.id)
                .map((s: any) => s.specialties?.name || '');
            const arr = workerRolesMap.get(role.worker_id) || [];
            arr.push({
                ...role,
                trade_name: role.trades?.name || '',
                role_name: role.roles?.name || '',
                specialties: specs.filter(Boolean),
                sectors: role.sectors || [],
                project_types: role.project_types || [],
            });
            workerRolesMap.set(role.worker_id, arr);
        });

        // Fetch lender company settings (business hours, timezone, address, etc.) via admin client (RLS prevents borrower from reading lender company_members)
        const { data: lenderMembers } = await adminSupabase
            .from('company_members')
            .select('user_id, company_id, companies:companies!company_members_company_id_fkey(id, name, logo_url, address, city, state, zip_code, timezone, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end, trial_policy, cancellation_tier_id, long_term_recall_notice_days)')
            .in('user_id', employeeIds)
            .eq('status', 'Active');

        const lenderCompanyIds = [...new Set((lenderMembers || []).map((lm: any) => lm.company_id).filter(Boolean))];
        const companyStatsMap = new Map<string, { total_bookings: number; total_shifts: number }>();

        if (lenderCompanyIds.length > 0) {
            const { data: lenderBookings } = await (adminSupabase
                .from('bookings') as any)
                .select('id, lender_company_id')
                .in('lender_company_id', lenderCompanyIds)
                .neq('status', 'Cancelled');

            const bookingCompanyMap = new Map<string, string>();
            for (const b of lenderBookings || []) {
                const cid = b.lender_company_id;
                bookingCompanyMap.set(b.id, cid);
                const cur = companyStatsMap.get(cid) || { total_bookings: 0, total_shifts: 0 };
                cur.total_bookings += 1;
                companyStatsMap.set(cid, cur);
            }

            const bookingIds = Array.from(bookingCompanyMap.keys());
            if (bookingIds.length > 0) {
                const { data: lenderEntries } = await (adminSupabase
                    .from('time_entries') as any)
                    .select('booking_id')
                    .in('booking_id', bookingIds)
                    .not('clock_out', 'is', null);

                for (const te of lenderEntries || []) {
                    const cid = bookingCompanyMap.get(te.booking_id);
                    if (cid) {
                        const cur = companyStatsMap.get(cid) || { total_bookings: 0, total_shifts: 0 };
                        cur.total_shifts += 1;
                        companyStatsMap.set(cid, cur);
                    }
                }
            }
        }

        const lenderCompanyMap = new Map<string, any>();
        (lenderMembers || []).forEach((lm: any) => {
            if (lm.companies) {
                const stats = companyStatsMap.get(lm.company_id) || { total_bookings: 0, total_shifts: 0 };
                lenderCompanyMap.set(lm.user_id, {
                    ...lm.companies,
                    total_bookings: stats.total_bookings,
                    total_shifts: stats.total_shifts,
                });
            }
        });

        // Fetch worker availability (Legal.md §2, available_dates for calendar display + per-worker listing overrides)
        const { data: availabilityRecords } = await adminSupabase
            .from('worker_availability')
            .select('worker_id, available_dates, blocked_dates, start_date, end_date, minimum_shift_length_hours, trial_policy, no_show_fee_hours, cancellation_tier_id')
            .in('worker_id', employeeIds)
            .eq('is_active', true);

        const availabilityMap = new Map<string, any>();
        (availabilityRecords || []).forEach((av: any) => {
            availabilityMap.set(av.worker_id, av);
        });

        // Fetch real cancellation_tiers rows for all company defaults + worker overrides
        const tierIds = [...new Set([
            ...(lenderMembers || []).map((lm: any) => lm.companies?.cancellation_tier_id).filter(Boolean),
            ...(availabilityRecords || []).map((av: any) => av.cancellation_tier_id).filter(Boolean),
        ])];
        const tierMap = new Map<string, any>();
        if (tierIds.length > 0) {
            const { data: tiersData } = await (adminSupabase as any)
                .from('cancellation_tiers')
                .select('*')
                .in('id', tierIds);
            for (const t of tiersData || []) {
                tierMap.set(t.id, formatCancellationTier(t));
            }
        }

        // Compute real per-worker total_bookings, total_shifts, and reviews/ratings
        const workerStatsMap = new Map<string, { total_bookings: number; total_shifts: number }>();
        const workerReviewsMap = new Map<string, { sum: number; count: number; texts: string[] }>();
        if (employeeIds.length > 0) {
            const [{ data: workerBookings }, { data: workerEntries }] = await Promise.all([
                (adminSupabase.from('bookings') as any)
                    .select('id, worker_id')
                    .in('worker_id', employeeIds)
                    .neq('status', 'Cancelled'),
                (adminSupabase.from('time_entries') as any)
                    .select('id, user_id')
                    .in('user_id', employeeIds)
                    .not('clock_out', 'is', null),
            ]);

            for (const b of workerBookings || []) {
                const cur = workerStatsMap.get(b.worker_id) || { total_bookings: 0, total_shifts: 0 };
                cur.total_bookings += 1;
                workerStatsMap.set(b.worker_id, cur);
            }
            for (const te of workerEntries || []) {
                const cur = workerStatsMap.get(te.user_id) || { total_bookings: 0, total_shifts: 0 };
                cur.total_shifts += 1;
                workerStatsMap.set(te.user_id, cur);
            }

            try {
                const { data: reviewRows, error: revErr } = await (adminSupabase as any).from('worker_reviews')
                    .select('worker_id, aggregate_rating, testimonial_text')
                    .in('worker_id', employeeIds)
                    .order('created_at', { ascending: false });
                if (!revErr && Array.isArray(reviewRows)) {
                    for (const r of reviewRows) {
                        const cur = workerReviewsMap.get(r.worker_id) || { sum: 0, count: 0, texts: [] };
                        if (r.aggregate_rating != null) {
                            cur.sum += Number(r.aggregate_rating);
                            cur.count += 1;
                        }
                        if (typeof r.testimonial_text === 'string' && r.testimonial_text.trim()) {
                            cur.texts.push(r.testimonial_text.trim());
                        }
                        workerReviewsMap.set(r.worker_id, cur);
                    }
                }
            } catch {
                // worker_reviews optional if table is unavailable
            }
        }

        // Map for frontend consistency
        const responseData = cartItems.map(item => {
            const wStats = workerStatsMap.get(item.worker_id) || { total_bookings: 0, total_shifts: 0 };
            const wRevs = workerReviewsMap.get(item.worker_id) || { sum: 0, count: 0, texts: [] };
            const computedWorkerRating = item.employee_profile?.overall_rating
                ?? (wRevs.count > 0 ? Number((wRevs.sum / wRevs.count).toFixed(1)) : null);
            const avail = availabilityMap.get(item.worker_id) || null;
            const baseLender = lenderCompanyMap.get(item.worker_id) || null;
            const effectiveTierId = avail?.cancellation_tier_id || baseLender?.cancellation_tier_id || null;
            const tier = effectiveTierId ? tierMap.get(effectiveTierId) : null;
            const resolvedLender = baseLender ? {
                ...baseLender,
                rating: baseLender.rating ?? computedWorkerRating,
                reviews: Array.isArray(baseLender.reviews) ? baseLender.reviews : wRevs.texts,
                cancellation_tier_id: effectiveTierId,
                cancellation_tier_name: tier?.name || baseLender.cancellation_tier_name || null,
                min_notice_hours: tier?.min_notice_hours ?? baseLender.min_notice_hours ?? null,
                cancellation_schedule: tier ? [
                    { label: "> 72h", pct: Number(tier.fee_percent_gt_72h ?? 0) },
                    { label: "48 – 72h", pct: Number(tier.fee_percent_48_72h ?? 0) },
                    { label: "24 – 48h", pct: Number(tier.fee_percent_24_48h ?? 0) },
                    { label: "12 – 24h", pct: Number(tier.fee_percent_12_24h ?? 0) },
                    { label: "< 12h", pct: Number(tier.fee_percent_lt_12h ?? 0) },
                ] : null,
            } : null;

            return {
                ...item,
                employee_id: item.worker_id,
                employee_profile: {
                    ...(item.employee_profile || {}),
                    total_bookings: wStats.total_bookings,
                    total_shifts: wStats.total_shifts,
                    rating: computedWorkerRating,
                    reviews: wRevs.texts,
                },
                employee_roles: workerRolesMap.get(item.worker_id) || [],
                worker_availability: avail,
                lender_company: resolvedLender,
                certifications: certsMap.get(item.worker_id) || [],
                employee_user: {
                    full_name: namesMap.get(item.worker_id) || null,
                    avatar_url: avatarsMap.get(item.worker_id) || null,
                }
            };
        });

        return NextResponse.json(responseData);
    }

    // Map for frontend consistency
    const responseData = (cartItems || []).map(item => ({
        ...item,
        employee_id: item.worker_id,
        employee_profile: item.employee_profile,
        employee_user: { full_name: null, avatar_url: null }
    }));

    return NextResponse.json(responseData);
}

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { employee_id, hourly_rate, start_date, end_date } = body;
    let shift_start_time = body.shift_start_time || body.start_time || null;
    let shift_end_time = body.shift_end_time || body.end_time || null;

    if (shift_start_time && typeof shift_start_time === "string" && shift_start_time.includes(" ")) {
        const match = shift_start_time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (match) {
            let hours = parseInt(match[1], 10);
            const minutes = match[2];
            const ampm = match[3].toUpperCase();
            if (ampm === "PM" && hours < 12) hours += 12;
            if (ampm === "AM" && hours === 12) hours = 0;
            shift_start_time = `${String(hours).padStart(2, "0")}:${minutes}`;
        }
    }

    if (shift_start_time && !shift_end_time && body.shift_hours) {
        const [sh, sm] = shift_start_time.split(":").map(Number);
        const totalMin = (sh || 0) * 60 + (sm || 0) + Number(body.shift_hours) * 60;
        const endH = Math.floor(totalMin / 60) % 24;
        const endM = totalMin % 60;
        shift_end_time = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
    }

    // Get Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const roles = (member.roles || []).map(r => r.toLowerCase());
    if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can add items to cart" }, { status: 403 });
    }

    // Validate inputs
    if (!employee_id || !start_date || !end_date) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verify worker exists, is active, and has an approved profile
    const adminDb = await createAdminClient();
    const { data: workerCheck } = await adminDb
        .from('users')
        .select('id, full_name, user_state, is_banned')
        .eq('id', employee_id)
        .maybeSingle();

    if (!workerCheck || workerCheck.is_banned) {
        return NextResponse.json({ error: "This worker is no longer listed or active on SmartBench" }, { status: 400 });
    }

    const approvedStates = ['Profile_Complete', 'Listed'];
    if (!approvedStates.includes(workerCheck.user_state)) {
        return NextResponse.json({
            error: "Cannot add worker to cart: Worker profile has not been approved by their company administrator."
        }, { status: 400 });
    }

    // Verify lending company exists and is active
    const { data: memberCheck } = await adminDb
        .from('company_members')
        .select('company_id, status, companies:companies!company_members_company_id_fkey(id, is_banned)')
        .eq('user_id', employee_id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!memberCheck || !memberCheck.companies || (memberCheck.companies as any).is_banned) {
        return NextResponse.json({ error: "The lending company supplying this worker no longer exists or is inactive" }, { status: 400 });
    }

    const lenderCompanyId = memberCheck.company_id;

    // Verify worker has an active positive lending rate
    const { data: workerRateCheck } = await adminDb
        .from('worker_rates')
        .select('hourly_rate')
        .eq('worker_id', employee_id)
        .eq('company_id', lenderCompanyId)
        .maybeSingle();

    const verifiedHourlyRate = Number(workerRateCheck?.hourly_rate);
    if (!workerRateCheck || isNaN(verifiedHourlyRate) || verifiedHourlyRate <= 0) {
        return NextResponse.json({
            error: "Cannot add worker to cart: Worker does not have an active lending rate set by their company administrator."
        }, { status: 400 });
    }

    // Verify lending company has active, valid insurance (General Liability, Workers' Comp, Automobile Liability)
    const { data: lenderPolicies } = await adminDb
        .from('insurance_policies')
        .select('insurance_type, expiration_date, is_active, is_self_certified_by_lender')
        .eq('company_id', lenderCompanyId)
        .eq('is_active', true);

    const now = new Date();
    const isPolicyValid = (p: any) =>
        Boolean(p.is_self_certified_by_lender) || (Boolean(p.expiration_date) && new Date(p.expiration_date) > now);

    const policies = lenderPolicies || [];
    const hasGL = policies.some((p: any) =>
        (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && isPolicyValid(p)
    );
    const hasWC = policies.some((p: any) =>
        (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation' || p.insurance_type === "Workers' Compensation" || p.insurance_type === 'Workers Comp') && isPolicyValid(p)
    );
    const hasAuto = policies.some((p: any) =>
        (p.insurance_type === 'Automobile_Liability' || p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Commercial_Auto' || p.insurance_type === 'Commercial Auto' || p.insurance_type === 'Auto_Liability') && isPolicyValid(p)
    );

    if (!hasGL || !hasWC || !hasAuto) {
        const missing = [];
        if (!hasGL) missing.push("General Liability");
        if (!hasWC) missing.push("Workers' Compensation");
        if (!hasAuto) missing.push("Automobile Liability");
        return NextResponse.json({
            error: `Cannot add worker to cart: The lending company lacks active ${missing.join(" and ")} insurance coverage required on SmartBench.`
        }, { status: 400 });
    }

    // Programmatic Shift Hours & Window Validation
    const { data: workerProfile } = await (adminDb as any)
        .from('worker_profiles')
        .select('earliest_start_time, latest_end_time, lat, lng, home_zip_code, travel_radius_miles, max_travel_distance_miles, same_day_notice_hours, same_day_opt_in')
        .eq('user_id', employee_id)
        .maybeSingle();

    const { data: workerAvail } = await (adminDb as any)
        .from('worker_availability')
        .select('minimum_shift_length_hours, available_dates, start_date, end_date, is_active')
        .eq('worker_id', employee_id)
        .maybeSingle();

    // Check worker calendar availability
    const requestedDates: string[] = Array.isArray(body.selected_dates) && body.selected_dates.length > 0
        ? body.selected_dates
        : [start_date ? String(start_date).slice(0, 10) : ''];

    if (workerAvail) {
        if (!workerAvail.is_active) {
            return NextResponse.json({
                error: "This worker's availability is currently inactive on the marketplace."
            }, { status: 400 });
        }

        if (Array.isArray(workerAvail.available_dates) && workerAvail.available_dates.length > 0) {
            const unavailableDate = requestedDates.find((d: string) => d && !workerAvail.available_dates.includes(d));
            if (unavailableDate) {
                return NextResponse.json({
                    error: `Worker is not available on ${unavailableDate}. Please select an available green day from the worker's calendar.`
                }, { status: 400 });
            }
        } else if (Array.isArray(workerAvail.available_dates) && workerAvail.available_dates.length === 0) {
            return NextResponse.json({
                error: "This worker has no available dates configured on their calendar."
            }, { status: 400 });
        }
    }

    // Validate project distance vs worker travel radius if project_id is provided
    if (body.project_id && workerProfile) {
        const { data: targetProject } = await adminDb
            .from('projects')
            .select('name, lat, lng, zip, address')
            .eq('id', body.project_id)
            .maybeSingle();

        if (targetProject) {
            let pLat = targetProject.lat && Number(targetProject.lat) !== 0 ? Number(targetProject.lat) : null;
            let pLng = targetProject.lng && Number(targetProject.lng) !== 0 ? Number(targetProject.lng) : null;
            const pZip = targetProject.zip || String(targetProject.address || "").match(/\b\d{5}\b/)?.[0] || null;
            if ((!pLat || !pLng) && pZip) {
                const pCoords = await getZipCoordinates(pZip, adminDb);
                if (pCoords) {
                    pLat = pCoords.lat;
                    pLng = pCoords.lng;
                }
            }

            let wLat = workerProfile.lat && Number(workerProfile.lat) !== 0 ? Number(workerProfile.lat) : null;
            let wLng = workerProfile.lng && Number(workerProfile.lng) !== 0 ? Number(workerProfile.lng) : null;
            if ((!wLat || !wLng) && workerProfile.home_zip_code) {
                const wCoords = await getZipCoordinates(workerProfile.home_zip_code, adminDb);
                if (wCoords) {
                    wLat = wCoords.lat;
                    wLng = wCoords.lng;
                }
            }

            if (pLat && pLng && wLat && wLng) {
                const dist = calculateDistance(wLat, wLng, pLat, pLng);
                const maxRadius = workerProfile.travel_radius_miles || workerProfile.max_travel_distance_miles || 50;
                if (dist > maxRadius) {
                    return NextResponse.json({
                        error: `Project "${targetProject.name}" is ${Math.round(dist)} miles away, which exceeds the worker's maximum travel radius of ${maxRadius} miles.`
                    }, { status: 400 });
                }
            }
        }
    }

    if (workerProfile || workerAvail) {
        const parseTimeToMinutes = (tStr?: string | null): number | null => {
            if (!tStr) return null;
            const parts = tStr.trim().split(":");
            if (parts.length < 2) return null;
            const h = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) || 0;
            return isNaN(h) ? null : h * 60 + m;
        };

        const wEarliest = parseTimeToMinutes(workerProfile?.earliest_start_time);
        const wLatest = parseTimeToMinutes(workerProfile?.latest_end_time);
        const minShift = workerAvail?.minimum_shift_length_hours || 4;

        const is24h = (workerProfile?.earliest_start_time?.slice(0, 5) === "00:00" && 
            (workerProfile?.latest_end_time?.slice(0, 5) === "24:00" || 
             workerProfile?.latest_end_time?.slice(0, 5) === "00:00" || 
             workerProfile?.latest_end_time?.startsWith("24")));

        const isOvernight = !is24h && wEarliest !== null && wLatest !== null && wEarliest > wLatest;

        if (body.shift_hours && Number(body.shift_hours) < minShift) {
            return NextResponse.json({
                error: `Requested shift length (${body.shift_hours} hrs) is below the worker's minimum required shift length (${minShift} hrs).`
            }, { status: 400 });
        }

        if (!is24h && wEarliest !== null && wLatest !== null) {
            const effectiveWindowMinutes = isOvernight ? (wLatest + 24 * 60) - wEarliest : (wLatest - wEarliest);
            const maxAvailableHours = Math.floor(effectiveWindowMinutes / 60);
            if (body.shift_hours && Number(body.shift_hours) > maxAvailableHours) {
                return NextResponse.json({
                    error: `Requested shift length (${body.shift_hours} hrs) exceeds the worker's maximum daily availability window (${maxAvailableHours} hrs).`
                }, { status: 400 });
            }
        }

        if (!is24h && shift_start_time && wEarliest !== null) {
            const sMin = parseTimeToMinutes(shift_start_time);
            if (sMin !== null) {
                if (isOvernight && wLatest !== null) {
                    // Overnight window: must start between wEarliest and 24h or 0 and wLatest
                    const inWindow = sMin >= wEarliest || sMin <= wLatest;
                    if (!inWindow) {
                        return NextResponse.json({
                            error: `Shift start time (${shift_start_time}) is outside worker's available overnight window.`
                        }, { status: 400 });
                    }
                } else if (sMin < wEarliest) {
                    return NextResponse.json({
                        error: `Shift start time (${shift_start_time}) is earlier than worker's earliest available time.`
                    }, { status: 400 });
                }
            }
        }

        if (!is24h && shift_end_time && wLatest !== null) {
            const eMin = parseTimeToMinutes(shift_end_time);
            if (eMin !== null) {
                if (isOvernight && wEarliest !== null) {
                    // For overnight shifts, end time can be next day up to wLatest
                    const sMin = shift_start_time ? parseTimeToMinutes(shift_start_time) : null;
                    const elapsedEndMin = (sMin !== null && eMin < sMin) ? eMin + 24 * 60 : eMin;
                    if (elapsedEndMin > (wLatest + 24 * 60)) {
                        return NextResponse.json({
                            error: `Shift end time (${shift_end_time}) exceeds worker's latest available time.`
                        }, { status: 400 });
                    }
                } else if (eMin > wLatest) {
                    return NextResponse.json({
                        error: `Shift end time (${shift_end_time}) exceeds worker's latest available time.`
                    }, { status: 400 });
                }
            }
        }
    }

    // Spec: Booking & SLA Timers.md — Same-Day Allowable Start Time Validation
    // Earliest Possible Arrival = MAX(Search Time, Business Hours Start) + SLA Timer (30m) + Same-Day Notice Requirement
    const { data: lenderComp } = await (adminDb as any)
        .from('companies')
        .select('business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end, timezone, same_day_opt_in')
        .eq('id', lenderCompanyId)
        .maybeSingle();

    const lenderTz = lenderComp?.timezone || "America/Chicago";
    const nowUtc = new Date();
    const todayStrInLenderTz = new Intl.DateTimeFormat('en-CA', { timeZone: lenderTz }).format(nowUtc);

    const checkDates = Array.isArray(body.selected_dates) && body.selected_dates.length > 0
        ? body.selected_dates
        : [start_date ? String(start_date).slice(0, 10) : todayStrInLenderTz];

    if (checkDates.includes(todayStrInLenderTz)) {
        // Enforce Same-Day Opt-In Gate: both worker and lending company must be opted in
        const isWorkerSameDay = Boolean(workerProfile?.same_day_opt_in);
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
        const noticeHours = Number(workerProfile?.same_day_notice_hours ?? 1.5);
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

        // Validate shift_start_time
        if (shift_start_time) {
            const [sh, sm] = shift_start_time.split(":").map(Number);
            const shiftStartMinutes = (sh || 0) * 60 + (sm || 0);
            if (shiftStartMinutes < earliestArrivalMinutes) {
                return NextResponse.json({
                    error: `Cannot book shift starting at ${body.shift_start_time || shift_start_time}: Minimum 30-minute SLA and ${noticeHours}-hour same-day notice requirement requires shift to start at or after ${formattedArrival}.`
                }, { status: 400 });
            }
        }

        // Validate per-date override if today has an override
        if (body.shift_schedules && typeof body.shift_schedules === "object" && body.shift_schedules[todayStrInLenderTz]) {
            const sched = body.shift_schedules[todayStrInLenderTz];
            if (sched.start_time) {
                const [sh, sm] = sched.start_time.split(":").map(Number);
                const schedStartMinutes = (sh || 0) * 60 + (sm || 0);
                if (schedStartMinutes < earliestArrivalMinutes) {
                    return NextResponse.json({
                        error: `Cannot book shift for ${todayStrInLenderTz} starting at ${sched.start_time}: Minimum 30-minute SLA and ${noticeHours}-hour same-day notice requirement requires shift to start at or after ${formattedArrival}.`
                    }, { status: 400 });
                }
            }
        }
    }

    // Check for existing duplicate to prevent "Same person two times in cart"
    const { data: existing } = await supabase
        .from('cart_items')
        .select('id')
        .eq('borrower_company_id', member.company_id)
        .eq('worker_id', employee_id)
        .maybeSingle();

    if (existing) {
        return NextResponse.json({ error: "Employee is already in cart" }, { status: 409 });
    }

    // Extract scope and dates
    const {
        booking_type,
        role_title,
        specialty,
        sector,
        project_type,
        selected_dates,
        project_id,
        weather_dependent,
        weather_condition,
        shift_hours,
        shift_schedules,
    } = body;

    const sanitizedShiftHours =
        shift_hours !== undefined && shift_hours !== null && Number.isFinite(Number(shift_hours)) && Number(shift_hours) > 0
            ? Number(shift_hours)
            : null;
    const sanitizedShiftSchedules =
        shift_schedules && typeof shift_schedules === 'object' && !Array.isArray(shift_schedules)
            ? shift_schedules
            : {};

    // Insert
    const { data, error } = await supabase
        .from('cart_items')
        .insert({
            borrower_company_id: member.company_id,
            worker_id: employee_id,
            hourly_rate: verifiedHourlyRate,
            start_date,
            end_date,
            ...(shift_start_time ? { shift_start_time } : {}),
            ...(shift_end_time ? { shift_end_time } : {}),
            ...(sanitizedShiftHours !== null ? { shift_hours: sanitizedShiftHours } : {}),
            shift_schedules: sanitizedShiftSchedules,
            booking_type: booking_type === 'long' || booking_type === 'Long-Term' ? 'Long-Term' : 'Short-Term',
            ...(role_title ? { role_title } : {}),
            ...(specialty ? { specialty } : {}),
            ...(sector ? { sector } : {}),
            ...(project_type ? { project_type } : {}),
            ...(project_id ? { project_id } : {}),
            selected_dates: Array.isArray(selected_dates) ? selected_dates : [],
            weather_dependent: Boolean(weather_dependent),
            ...(weather_condition ? { weather_condition } : {}),
        })
        .select()
        .maybeSingle();

    if (error) {
        if (error.code === '23505') { // Unique violation
            return NextResponse.json({ error: "Employee is already in cart" }, { status: 409 });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
}
