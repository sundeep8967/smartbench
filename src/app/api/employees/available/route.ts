import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { computeEarliestPossibleArrival } from "@/lib/services/sla";
import { getStateAbbreviation } from "@/lib/utils/format-location";
import { calculateDistance, getZipCoordinates } from "@/lib/services/zip-codes";

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    // Auth check uses session-scoped client
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Use admin (service role) client for all data reads — bypasses RLS on worker_availability
    const db = await createAdminClient();

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.toLowerCase() || "";
    const tradeId = searchParams.get("trade_id") || "";
    const roleId = searchParams.get("role_id") || "";
    const specialtyId = searchParams.get("specialty_id") || "";
    const certificationId = searchParams.get("certification_id") || "";
    const longTermOnly = searchParams.get("long_term_only") === "true";
    const projectId = searchParams.get("projectId") || "";
    const shiftHoursParam = searchParams.get("shift_hours");
    const requestedShiftHours = shiftHoursParam ? parseInt(shiftHoursParam) : null;
    const sortBy = searchParams.get("sort") || "best_match";
    const sectorsParam = searchParams.get("sectors") || "";       // comma-separated
    const projectTypesParam = searchParams.get("project_types") || ""; // comma-separated
    const primaryRoleOnly = searchParams.get("primary_role_only") === "true";
    const zipParam = searchParams.get("zip")?.trim() || "";
    const roleExpParam = searchParams.get("role_exp") || ""; // format: roleId:minYears,roleId2:minYears
    const specialtyExpParam = searchParams.get("specialty_exp") || ""; // format: specId:minYears
    const sectorExpParam = searchParams.get("sector_exp") || ""; // format: sectorName:minYears
    const projectTypeExpParam = searchParams.get("project_type_exp") || ""; // format: typeName:minYears
    // Date and time filters
    const startDateSearch = searchParams.get("start_date");
    const endDateSearch = searchParams.get("end_date");
    const startTimeSearch = searchParams.get("start_time");

    // Helper to parse min years from formatted string like "3 +" or raw number
    const parseExpNum = (val: string): number => {
        const cleaned = val.replace(/[^\d]/g, "");
        const parsed = parseInt(cleaned, 10);
        return isNaN(parsed) ? 0 : parsed;
    };

    let requestedStartTimeStr: string | null = null;
    if (startTimeSearch && startTimeSearch.includes("M")) {
        const [time, period] = startTimeSearch.split(" ");
        let [hours, mins] = time.split(":");
        let h = parseInt(hours, 10);
        if (period === "PM" && h !== 12) h += 12;
        if (period === "AM" && h === 12) h = 0;
        requestedStartTimeStr = `${h.toString().padStart(2, "0")}:${mins}`;
    }

    // Legacy trade string filter (backward compat)
    const legacyTrade = searchParams.get("trade") || "";

    // Get user's company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    console.log('[DEBUG] member.company_id:', member.company_id);

    // Get all active worker availability listings
    const { data: availabilityRecords, error: availError } = await (db as any)
        .from('worker_availability')
        .select(`
            worker_id, 
            minimum_shift_length_hours, 
            company_id,
            start_date,
            end_date,
            blocked_dates,
            available_dates,
            companies(id, name, break_policy_type, break_duration_minutes, break_required_after_hours, lunch_policy_type, lunch_duration_minutes, lunch_required_after_hours, break_policy_details, is_shadow_banned, city, state, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end, timezone, same_day_opt_in, long_term_opt_in)
        `)
        .eq('is_active', true)
        .neq('company_id', member.company_id);

    console.log('[DEBUG] availabilityRecords count:', availabilityRecords?.length, 'error:', availError?.message);
    if (availabilityRecords?.length > 0) {
        console.log('[DEBUG] sample availability:', JSON.stringify(availabilityRecords[0]));
    }

    // Filter out shadow-banned companies in JS (PostgREST dot-notation filter on joined tables causes 400)
    let candidateAvailability = (availabilityRecords || []).filter(
        (a: any) => a.companies?.is_shadow_banned !== true
    );

    // Mandatory Insurance Gate: Worker cannot appear in the marketplace unless the lending company
    // holds active, non-expired coverage for General Liability, Workers' Compensation, and Automobile Liability
    const candidateLenderCompanyIds: string[] = Array.from(new Set(candidateAvailability.map((a: any) => a.companies?.id || a.company_id).filter(Boolean))) as string[];
    const compliantLenderIds = new Set<string>();

    if (candidateLenderCompanyIds.length > 0) {
        const { data: lenderInsuranceRows } = await (db as any)
            .from('insurance_policies')
            .select('company_id, insurance_type, expiration_date, is_active, is_self_certified_by_lender')
            .in('company_id', candidateLenderCompanyIds)
            .eq('is_active', true);

        const now = new Date();
        const policiesByCompany = new Map<string, any[]>();
        (lenderInsuranceRows || []).forEach((p: any) => {
            const list = policiesByCompany.get(p.company_id) || [];
            list.push(p);
            policiesByCompany.set(p.company_id, list);
        });

        const isPolicyValid = (p: any) =>
            Boolean(p.is_self_certified_by_lender) || (Boolean(p.expiration_date) && new Date(p.expiration_date) > now);

        candidateLenderCompanyIds.forEach((cid) => {
            const policies = policiesByCompany.get(cid) || [];
            const hasGL = policies.some((p: any) =>
                (p.insurance_type === 'General_Liability' || p.insurance_type === 'General Liability') && isPolicyValid(p)
            );
            const hasWC = policies.some((p: any) =>
                (p.insurance_type === 'Workers_Compensation' || p.insurance_type === 'Workers Compensation' || p.insurance_type === "Workers' Compensation" || p.insurance_type === 'Workers Comp') && isPolicyValid(p)
            );
            const hasAuto = policies.some((p: any) =>
                (p.insurance_type === 'Automobile_Liability' || p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Commercial_Auto' || p.insurance_type === 'Commercial Auto' || p.insurance_type === 'Auto_Liability') && isPolicyValid(p)
            );

            if (hasGL && hasWC && hasAuto) {
                compliantLenderIds.add(cid);
            }
        });
    }

    const filteredAvailability = candidateAvailability.filter((a: any) => {
        const cId = a.companies?.id || a.company_id;
        return compliantLenderIds.has(cId);
    });

    const availabilityMap = new Map<string, {
        min_shift: number | null;
        company_id: string;
        company_name: string;
        break_policy: string | null;
        break_duration_minutes: number | null;
        break_required_after_hours: number | null;
        lunch_policy: string | null;
        lunch_duration_minutes: number | null;
        lunch_required_after_hours: number | null;
        break_policy_details: string | null;
        insurances: any;
        city: string | null;
        state: string | null;
        start_date: string | null;
        end_date: string | null;
        blocked_dates: string[] | null;
        available_dates: string[] | null;
        company_same_day_opt_in: boolean;
        company_long_term_opt_in: boolean;
        sla_config: {
            businessHoursStart: string;
            businessHoursEnd: string;
            quietHoursStart: string;
            quietHoursEnd: string;
            timezone: string;
        };
    }>(
        (filteredAvailability).map((a: any) => [a.worker_id, {
            min_shift: a.minimum_shift_length_hours,
            company_id: a.companies?.id || a.company_id,
            company_name: a.companies?.name || "A Partner Company",
            break_policy: a.companies?.break_policy_type || null,
            break_duration_minutes: a.companies?.break_duration_minutes ?? null,
            break_required_after_hours: a.companies?.break_required_after_hours ?? null,
            lunch_policy: a.companies?.lunch_policy_type || null,
            lunch_duration_minutes: a.companies?.lunch_duration_minutes ?? null,
            lunch_required_after_hours: a.companies?.lunch_required_after_hours ?? null,
            break_policy_details: a.companies?.break_policy_details || null,
            insurances: null,
            city: a.companies?.city || null,
            state: a.companies?.state || null,
            start_date: a.start_date,
            end_date: a.end_date,
            blocked_dates: a.blocked_dates,
            available_dates: a.available_dates,
            company_same_day_opt_in: a.companies?.same_day_opt_in ?? false,
            company_long_term_opt_in: a.companies?.long_term_opt_in ?? false,
            sla_config: {
                businessHoursStart: a.companies?.business_hours_start || "07:00",
                businessHoursEnd: a.companies?.business_hours_end || "17:00",
                quietHoursStart: a.companies?.quiet_hours_start || "20:00",
                quietHoursEnd: a.companies?.quiet_hours_end || "05:00",
                timezone: a.companies?.timezone || "America/Chicago",
            },
        }])
    );

    const listedWorkerIds = Array.from(availabilityMap.keys());
    console.log('[DEBUG] listedWorkerIds:', listedWorkerIds);
    if (listedWorkerIds.length === 0) return NextResponse.json({ workers: [] });

    // Get worker profiles with new fields
    let profilesQuery = (db as any)
        .from('worker_profiles')
        .select(`
            *,
            user:users(id, full_name, email, user_state, is_shadow_banned)
        `)
        .in('user_id', listedWorkerIds)
        .limit(100);

    if (longTermOnly) {
        profilesQuery = profilesQuery.eq('long_term_eligible', true);
    }

    // Legacy trade filter
    if (legacyTrade && legacyTrade !== "All") {
        profilesQuery = profilesQuery.ilike('trade', `%${legacyTrade}%`);
    }

    const { data: workersRaw, error } = await profilesQuery;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Get rates
    const { data: rates } = await db
        .from('worker_rates')
        .select('worker_id, hourly_rate, overtime_rate');
    const ratesMap = new Map((rates || []).map((r: any) => [r.worker_id, r]));

    // Filter shadow-banned users in JS (PostgREST dot-notation filter causes 400)
    // Supabase returns joined user relation as array — extract first element.
    // Also enforce strict profile approval and marketplace readiness:
    // 1. Worker user_state must be 'Profile_Complete' or 'Listed'
    // 2. Worker must have an active positive hourly rate (hourly_rate > 0)
    // 3. Worker must have complete marketplace preferences (travel radius > 0, shift times)
    const workers = (workersRaw || []).map((w: any) => ({
        ...w,
        user: Array.isArray(w.user) ? w.user[0] : w.user,
    })).filter((w: any) => {
        if (w.user?.is_shadow_banned === true) return false;
        
        // Strict approval verification
        const userState = w.user?.user_state;
        if (userState !== 'Profile_Complete' && userState !== 'Listed') {
            return false;
        }

        // Strict rate verification: worker must have a positive lending rate configured
        const rateRecord = ratesMap.get(w.user_id);
        const hourlyRateVal = Number(rateRecord?.hourly_rate);
        if (!rateRecord || isNaN(hourlyRateVal) || hourlyRateVal <= 0) {
            return false;
        }

        // Strict marketplace preferences verification
        const radius = w.travel_radius_miles ?? w.max_travel_distance_miles;
        if (typeof radius !== 'number' || radius <= 0) {
            return false;
        }
        if (!w.earliest_start_time || !w.latest_end_time) {
            return false;
        }

        // Strict completeness verification: Tools & Equipment and About Me are required
        const hasTools = Boolean(w.tools_equipment && typeof w.tools_equipment === 'string' && w.tools_equipment.trim());
        const hasAboutMe = Boolean(
            (w.about_me && typeof w.about_me === 'string' && w.about_me.trim()) ||
            (w.skills?.about_me && typeof w.skills.about_me === 'string' && w.skills.about_me.trim())
        );
        if (!hasTools || !hasAboutMe) {
            return false;
        }

        return true;
    });

    // Get structured roles (with specialties) for all listed workers
    const { data: workerRoles } = await (db as any)
        .from('worker_roles')
        .select(`
            id,
            worker_id,
            role_type,
            years_of_experience,
            average_rating,
            trade_id,
            role_id,
            sectors,
            project_types,
            trades(id, name),
            roles(id, name),
            worker_role_specialties(
                specialties(id, name)
            )
        `)
        .in('worker_id', listedWorkerIds);

    // Group roles by worker
    const rolesByWorker = new Map<string, any[]>();
    for (const r of (workerRoles || [])) {
        const list = rolesByWorker.get(r.worker_id) || [];
        list.push({
            ...r,
            specialties: (r.worker_role_specialties || []).map((s: any) => s.specialties).filter(Boolean),
        });
        rolesByWorker.set(r.worker_id, list);
    }

    // Get certifications for all listed workers
    const { data: workerCerts, error: certsError } = await (db as any)
        .from('worker_certifications')
        .select(`
            id,
            worker_id,
            system_certification_id,
            custom_name,
            expiration_date,
            document_url,
            system_certifications(name, credential_type)
        `)
        .in('worker_id', listedWorkerIds);

    if (certsError) {
        console.error('Error fetching worker certifications:', certsError);
    }

    const certsByWorker = new Map<string, any[]>();
    for (const c of (workerCerts || [])) {
        const workerId = c.worker_id;
        const list = certsByWorker.get(workerId) || [];
        list.push({
            id: c.id,
            name: c.system_certifications?.name || c.custom_name,
            credential_type: c.system_certifications?.credential_type || 'training_cert',
            expiration_date: c.expiration_date,
            document_url: c.document_url,
            system_certification_id: c.system_certification_id,
        });
        certsByWorker.set(workerId, list);
    }

    // Filter by search query
    let filteredWorkers: any[] = workers || [];
    if (query) {
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const name = (w.user?.full_name || "").toLowerCase();
            const workerTrade = (w.trade || "").toLowerCase();
            const skills = Array.isArray(w.skills)
                ? (w.skills as string[]).map((s: string) => s.toLowerCase()).join(" ")
                : "";
            const roles = rolesByWorker.get(w.user_id) || [];
            const roleNames = roles.map((r: any) => (r.roles?.name || "").toLowerCase()).join(" ");
            const tradeNames = roles.map((r: any) => (r.trades?.name || "").toLowerCase()).join(" ");

            // Collect sectors across roles (with default fallback to commercial & residential if not explicitly set)
            const roleSectors = roles.flatMap((r: any) => (r.sectors && r.sectors.length > 0 ? r.sectors : ["commercial", "residential"]));
            const sectors = roleSectors.map((s: string) => (s || "").toLowerCase()).join(" ");

            const projectTypes = roles.flatMap((r: any) => r.project_types || []).map((pt: string) => (pt || "").toLowerCase()).join(" ");
            const specialties = roles.flatMap((r: any) => (r.specialties || []).map((sp: any) => sp.name || "")).map((s: string) => (s || "").toLowerCase()).join(" ");
            const certs = (certsByWorker.get(w.user_id) || []).map((c: any) => (c.name || "").toLowerCase()).join(" ");

            return (
                name.includes(query) ||
                workerTrade.includes(query) ||
                tradeNames.includes(query) ||
                skills.includes(query) ||
                roleNames.includes(query) ||
                sectors.includes(query) ||
                projectTypes.includes(query) ||
                specialties.includes(query) ||
                certs.includes(query)
            );
        });
    }

    // Exclude self
    filteredWorkers = filteredWorkers.filter((w: any) => w.user_id !== user.id);

    // Helper to get roles to evaluate based on primary_role_only toggle
    const getRolesToEvaluate = (userId: string) => {
        const roles = rolesByWorker.get(userId) || [];
        if (primaryRoleOnly) {
            return roles.filter((r: any) => r.role_type === 'primary');
        }
        return roles;
    };

    // Filter by trade_id (new role-based)
    if (tradeId) {
        const tradeIdsArray = tradeId.split(",");
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const roles = getRolesToEvaluate(w.user_id);
            return roles.some((r: any) => tradeIdsArray.includes(r.trade_id));
        });
    }

    // Filter by role_id
    if (roleId) {
        const roleIdsArray = roleId.split(",");
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const roles = getRolesToEvaluate(w.user_id);
            return roles.some((r: any) => roleIdsArray.includes(r.role_id));
        });
    }

    // Filter by specialty_id
    if (specialtyId) {
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const roles = getRolesToEvaluate(w.user_id);
            return roles.some((r: any) =>
                (r.specialties || []).some((s: any) => s.id === specialtyId)
            );
        });
    }

    // Filter by certification (supports multiple comma-separated IDs)
    if (certificationId) {
        const certIdsArray = certificationId.split(",").filter(Boolean);
        if (certIdsArray.length > 0) {
            filteredWorkers = filteredWorkers.filter((w: any) => {
                const certs = certsByWorker.get(w.user_id) || [];
                return certIdsArray.some((id: string) => certs.some((c: any) => c.system_certification_id === id));
            });
        }
    }

    // Filter by sectors (comma-separated; worker must have at least one matching sector)
    if (sectorsParam) {
        const requestedSectors = sectorsParam.split(",").filter(Boolean);
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const roles = getRolesToEvaluate(w.user_id);
            return roles.some((r: any) =>
                (r.sectors || []).some((s: string) => requestedSectors.includes(s))
            );
        });
    }

    // Filter by project_types (comma-separated; worker must have at least one matching type)
    if (projectTypesParam) {
        const requestedTypes = projectTypesParam.split(",").filter(Boolean);
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const roles = getRolesToEvaluate(w.user_id);
            return roles.some((r: any) =>
                (r.project_types || []).some((pt: string) => requestedTypes.includes(pt))
            );
        });
    }

    // Filter by Years of Experience: Roles
    if (roleExpParam) {
        // e.g. "roleId1:3,roleId2:5"
        const roleExpRequirements = roleExpParam.split(",").map(part => {
            const [rId, expStr] = part.split(":");
            return { roleId: rId, minYears: parseExpNum(expStr || "") };
        }).filter(item => item.roleId && item.minYears > 0);

        if (roleExpRequirements.length > 0) {
            filteredWorkers = filteredWorkers.filter((w: any) => {
                const roles = getRolesToEvaluate(w.user_id);
                // Worker must satisfy the experience requirement for their matching roles
                return roleExpRequirements.every(req => {
                    const matchingRole = roles.find((r: any) => r.role_id === req.roleId);
                    if (!matchingRole) return false;
                    return (matchingRole.years_of_experience || 0) >= req.minYears;
                });
            });
        }
    }

    // Filter by Years of Experience: Specialties
    if (specialtyExpParam) {
        // e.g. "specId1:3,specId2:5"
        const specExpRequirements = specialtyExpParam.split(",").map(part => {
            const [sId, expStr] = part.split(":");
            return { specId: sId, minYears: parseExpNum(expStr || "") };
        }).filter(item => item.specId && item.minYears > 0);

        if (specExpRequirements.length > 0) {
            filteredWorkers = filteredWorkers.filter((w: any) => {
                const roles = getRolesToEvaluate(w.user_id);
                // Worker must have this specialty under a role that satisfies minYears
                return specExpRequirements.every(req => {
                    return roles.some((r: any) => {
                        const hasSpec = (r.specialties || []).some((s: any) => s.id === req.specId);
                        return hasSpec && (r.years_of_experience || 0) >= req.minYears;
                    });
                });
            });
        }
    }

    // Filter by Years of Experience: Sectors
    if (sectorExpParam) {
        // e.g. "commercial:3,residential:5"
        const sectorExpRequirements = sectorExpParam.split(",").map(part => {
            const [secName, expStr] = part.split(":");
            return { sector: secName, minYears: parseExpNum(expStr || "") };
        }).filter(item => item.sector && item.minYears > 0);

        if (sectorExpRequirements.length > 0) {
            filteredWorkers = filteredWorkers.filter((w: any) => {
                const roles = getRolesToEvaluate(w.user_id);
                return sectorExpRequirements.every(req => {
                    return roles.some((r: any) => {
                        const hasSec = (r.sectors || []).includes(req.sector);
                        return hasSec && (r.years_of_experience || 0) >= req.minYears;
                    });
                });
            });
        }
    }

    // Filter by Years of Experience: Project Types
    if (projectTypeExpParam) {
        // e.g. "new_construction:3"
        const ptExpRequirements = projectTypeExpParam.split(",").map(part => {
            const [ptName, expStr] = part.split(":");
            return { projectType: ptName, minYears: parseExpNum(expStr || "") };
        }).filter(item => item.projectType && item.minYears > 0);

        if (ptExpRequirements.length > 0) {
            filteredWorkers = filteredWorkers.filter((w: any) => {
                const roles = getRolesToEvaluate(w.user_id);
                return ptExpRequirements.every(req => {
                    return roles.some((r: any) => {
                        const hasPt = (r.project_types || []).includes(req.projectType);
                        return hasPt && (r.years_of_experience || 0) >= req.minYears;
                    });
                });
            });
        }
    }



    // Filter by min shift length
    if (requestedShiftHours !== null) {
        filteredWorkers = filteredWorkers.filter((w: any) => {
            const workerMin = availabilityMap.get(w.user_id)?.min_shift;
            if (workerMin === null || workerMin === undefined) return true;
            return workerMin <= requestedShiftHours;
        });
    }

    // ── Pre-booked conflict dates for all listed workers ─────
    // Query active/confirmed/pending bookings so marketplace search & worker cards
    // reflect booked dates. Cancelled bookings are strictly excluded so dates are released immediately.
    const conflictDatesMap = new Map<string, string[]>(); // user_id → ['YYYY-MM-DD', ...]
    if (listedWorkerIds.length > 0) {
        try {
            const nowIso = new Date().toISOString();
            const { data: existingBookings } = await (db as any)
                .from('bookings')
                .select('worker_id, start_date, end_date, status, sla_deadline_at')
                .in('worker_id', listedWorkerIds)
                .in('status', ['Pending', 'Confirmed', 'Active', 'pending', 'confirmed', 'active']);

            for (const b of (existingBookings || [])) {
                if (!b.start_date) continue;
                // If a pending booking has an SLA deadline in the past, it is expired and no longer blocks the worker
                const isPending = b.status?.toLowerCase() === 'pending';
                if (isPending && b.sla_deadline_at && b.sla_deadline_at < nowIso) {
                    continue;
                }

                const dates = conflictDatesMap.get(b.worker_id) || [];
                const startStr = String(b.start_date).slice(0, 10);
                const endStr = String(b.end_date || b.start_date).slice(0, 10);

                const s = String(b.start_date).trim();
                const e = String(b.end_date || b.start_date).trim();
                const sNorm = /[+-]\d{2}$/.test(s) ? s + ":00" : s;
                const eNorm = /[+-]\d{2}$/.test(e) ? e + ":00" : e;
                const sDt = new Date(sNorm);
                const eDt = new Date(eNorm);
                const isSingleDayHeuristic = !isNaN(sDt.getTime()) && !isNaN(eDt.getTime()) && Math.abs(eDt.getTime() - sDt.getTime()) <= 30 * 60 * 60 * 1000;

                if (startStr === endStr || isSingleDayHeuristic) {
                    dates.push(startStr);
                } else {
                    const cur = new Date(startStr + "T00:00:00.000Z");
                    const end = new Date(endStr + "T00:00:00.000Z");
                    while (cur <= end) {
                        dates.push(cur.toISOString().slice(0, 10));
                        cur.setUTCDate(cur.getUTCDate() + 1);
                    }
                }
                conflictDatesMap.set(b.worker_id, Array.from(new Set(dates)));
            }
        } catch (conflictErr) {
            console.error('[available] Failed to fetch conflict dates:', conflictErr);
        }
    }

    // Filter out workers who have no active current/future available dates.
    // If a worker has an empty available_dates array or all their marked dates are in the past,
    // they should not appear in the marketplace.
    const todayStrUtc = new Date().toISOString().slice(0, 10);
    filteredWorkers = filteredWorkers.filter((w: any) => {
        const avail = availabilityMap.get(w.user_id);
        if (!avail) return false;

        // If available_dates is explicitly defined as an array, require at least one date >= today
        if (Array.isArray(avail.available_dates)) {
            const hasFutureDate = avail.available_dates.some((d: string) => typeof d === 'string' && d.slice(0, 10) >= todayStrUtc);
            if (!hasFutureDate) return false;
        } else if (!avail.start_date) {
            // No available_dates array and no start_date configured
            return false;
        }

        return true;
    });

    // Filter by Date Range and Start Time
    if (startDateSearch || endDateSearch || requestedStartTimeStr) {
        // Normalize date search parameters to clean YYYY-MM-DD
        const cleanStartStr = startDateSearch ? (startDateSearch.includes("T") ? startDateSearch.split("T")[0] : startDateSearch.trim()).slice(0, 10) : null;
        const cleanEndStr = endDateSearch ? (endDateSearch.includes("T") ? endDateSearch.split("T")[0] : endDateSearch.trim()).slice(0, 10) : null;

        const isWeekend = (dayStr: string): boolean => {
            const [y, m, d] = dayStr.split("-").map(Number);
            const dt = new Date(Date.UTC(y, m - 1, d));
            const dayOfWeek = dt.getUTCDay();
            return dayOfWeek === 0 || dayOfWeek === 6;
        };

        filteredWorkers = filteredWorkers.filter((w: any) => {
            const avail = availabilityMap.get(w.user_id);
            if (!avail) return false;

            // Date Range Check
            if (cleanStartStr || cleanEndStr) {
                const availStartClean = avail.start_date ? avail.start_date.slice(0, 10) : null;
                const availEndClean = avail.end_date ? avail.end_date.slice(0, 10) : null;

                // Worker's listing window boundaries
                if (availStartClean && cleanEndStr && availStartClean > cleanEndStr) return false;
                if (availEndClean && cleanStartStr && availEndClean < cleanStartStr) return false;
                if (availEndClean && cleanEndStr && availEndClean < cleanEndStr) return false;
                if (availStartClean && cleanStartStr && availStartClean > cleanStartStr) return false;

                // Blocked Dates Check (if range is requested)
                if (avail.blocked_dates && avail.blocked_dates.length > 0) {
                    const rangeStart = cleanStartStr || cleanEndStr!;
                    const rangeEnd = cleanEndStr || cleanStartStr!;
                    const hasBlocked = avail.blocked_dates.some((dateStr: string) => {
                        const dClean = dateStr.slice(0, 10);
                        return dClean >= rangeStart && dClean <= rangeEnd;
                    });
                    if (hasBlocked) return false;
                }

                // Available Dates Check: worker MUST have configured available_dates containing the requested dates
                if (avail.available_dates && avail.available_dates.length > 0) {
                    const startStr = cleanStartStr || cleanEndStr!;
                    const endStr = cleanEndStr || cleanStartStr!;
                    const cur = new Date(startStr + "T00:00:00.000Z");
                    const end = new Date(endStr + "T00:00:00.000Z");
                    const isMultiDay = startStr !== endStr;

                    while (cur <= end) {
                        const dayStr = cur.toISOString().slice(0, 10);
                        // In a multi-day span (e.g. Fri-Mon), weekend days are skipped if worker only works standard business shifts
                        if (isMultiDay && isWeekend(dayStr)) {
                            // Weekend day inside a range - only require if worker explicitly offers weekend shifts
                            if (!avail.available_dates.includes(dayStr)) {
                                cur.setUTCDate(cur.getUTCDate() + 1);
                                continue;
                            }
                        }

                        if (!avail.available_dates.includes(dayStr)) return false;
                        cur.setUTCDate(cur.getUTCDate() + 1);
                    }
                } else if (cleanStartStr || cleanEndStr) {
                    // Worker has no available_dates configured or empty array — they are not available on the requested date
                    return false;
                }

                // Active Bookings (conflict dates) Check: hide worker if any requested day has an active booking
                const conflicts = conflictDatesMap.get(w.user_id);
                if (conflicts && conflicts.length > 0) {
                    const startStr = cleanStartStr || cleanEndStr!;
                    const endStr = cleanEndStr || cleanStartStr!;
                    const cur = new Date(startStr + "T00:00:00.000Z");
                    const end = new Date(endStr + "T00:00:00.000Z");
                    while (cur <= end) {
                        const dayStr = cur.toISOString().slice(0, 10);
                        if (conflicts.includes(dayStr)) return false;
                        cur.setUTCDate(cur.getUTCDate() + 1);
                    }
                }

                // Same-Day Opt-In Gate: if search range includes today, both worker AND company must be opted in
                const tz = avail.sla_config.timezone || "America/Chicago";
                const todayStrInLenderTz = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
                const startStr = cleanStartStr || cleanEndStr!;
                const endStr = cleanEndStr || cleanStartStr!;
                const includesToday = todayStrInLenderTz >= startStr && todayStrInLenderTz <= endStr;
                if (includesToday) {
                    const isWorkerSameDay = Boolean(w.same_day_opt_in);
                    const isCompanySameDay = Boolean(avail.company_same_day_opt_in);
                    if (!isWorkerSameDay || !isCompanySameDay) {
                        return false;
                    }
                }
            }

            // Start Time Check
            if (requestedStartTimeStr) {
                const earliest = w.earliest_start_time?.slice(0, 5) || "00:00";
                const latest = w.latest_end_time?.slice(0, 5) || "23:59";
                if (requestedStartTimeStr < earliest || requestedStartTimeStr > latest) return false;

                // Spec: Booking & SLA Timers.md — Part 1: The Search Visibility Formula
                // Earliest Possible Arrival = MAX(Search Time, Business Hours Start) + SLA Timer (30m) + Same-Day Notice Requirement
                // If requestedStart is today's local date (or search is same-day):
                const now = new Date();
                const tz = avail.sla_config.timezone || "America/Chicago";
                const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
                const searchDateStr = startDateSearch || todayStr;

                if (searchDateStr === todayStr) {
                    const isWorkerSameDay = Boolean(w.same_day_opt_in);
                    const isCompanySameDay = Boolean(avail.company_same_day_opt_in);
                    if (!isWorkerSameDay || !isCompanySameDay) {
                        return false;
                    }

                    const noticeHours = Number(w.same_day_notice_hours ?? 1.5);
                    const earliestArrival = computeEarliestPossibleArrival(avail.sla_config, noticeHours, now);

                    // Parse requested shift start time on search date into Date
                    const [reqH, reqM] = requestedStartTimeStr.split(':').map(Number);
                    const reqShiftTimeStr = `${String(reqH).padStart(2, '0')}:${String(reqM || 0).padStart(2, '0')}:00`;

                    // Format earliestArrival to local time string "HH:MM" in lender's timezone
                    const earliestArrivalLocalParts = new Intl.DateTimeFormat('en-US', {
                        timeZone: tz,
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                    }).formatToParts(earliestArrival);
                    const arrH = Number(earliestArrivalLocalParts.find(p => p.type === 'hour')?.value ?? 0);
                    const arrM = Number(earliestArrivalLocalParts.find(p => p.type === 'minute')?.value ?? 0);
                    const earliestArrivalMinutes = arrH * 60 + arrM;
                    const requestedShiftMinutes = reqH * 60 + (reqM || 0);

                    // If Earliest Possible Arrival > Shift Start Time, hide the worker
                    if (earliestArrivalMinutes > requestedShiftMinutes) {
                        return false;
                    }
                }
            }

            return true;
        });
    }

    const distanceMap = new Map<string, number>();

    // Apply Project or Zip Code travel radius constraints
    if (projectId && projectId !== "All") {
        const { data: project } = await db
            .from('projects')
            .select('daily_start_time, lat, lng, zip, address')
            .eq('id', projectId)
            .single();

        if (project) {
            let pLat = project.lat && Number(project.lat) !== 0 ? Number(project.lat) : null;
            let pLng = project.lng && Number(project.lng) !== 0 ? Number(project.lng) : null;
            const projectZip = project.zip || String(project.address || "").match(/\b\d{5}\b/)?.[0] || null;
            if ((!pLat || !pLng) && projectZip) {
                const pCoords = await getZipCoordinates(projectZip, db);
                if (pCoords) {
                    pLat = pCoords.lat;
                    pLng = pCoords.lng;
                }
            }

            // Pre-resolve worker coordinates if missing from profile
            const workerCoordsMap = new Map<string, { lat: number; lng: number }>();
            for (const w of filteredWorkers) {
                if (w.lat && w.lng && Number(w.lat) !== 0 && Number(w.lng) !== 0) {
                    workerCoordsMap.set(w.user_id, { lat: Number(w.lat), lng: Number(w.lng) });
                } else if (w.home_zip_code) {
                    const clean = String(w.home_zip_code).match(/\b\d{5}\b/)?.[0] || String(w.home_zip_code).replace(/[^\d]/g, "").slice(0, 5);
                    const coords = await getZipCoordinates(clean, db);
                    if (coords) {
                        workerCoordsMap.set(w.user_id, coords);
                        // Write back resolved coordinates to worker_profiles in background if supported by db client
                        try {
                            const table = db.from('worker_profiles');
                            if (typeof table?.update === 'function') {
                                Promise.resolve(table.update({ lat: coords.lat, lng: coords.lng }).eq('user_id', w.user_id)).catch(() => {});
                            }
                        } catch { /* Ignore */ }
                    }
                }
            }

            filteredWorkers = filteredWorkers.filter((w: any) => {
                if (project.daily_start_time) {
                    const projectTime = project.daily_start_time.slice(0, 5);
                    const earliest = w.earliest_start_time?.slice(0, 5) || "00:00";
                    const latest = w.latest_end_time?.slice(0, 5) || "23:59";
                    if (projectTime < earliest || projectTime > latest) return false;
                }
                if (pLat && pLng) {
                    const wCoords = workerCoordsMap.get(w.user_id);
                    if (wCoords) {
                        const distance = calculateDistance(pLat, pLng, wCoords.lat, wCoords.lng);
                        const workerRadius = w.travel_radius_miles || w.max_travel_distance_miles || 50;
                        if (distance > workerRadius) return false;
                        distanceMap.set(w.user_id, Math.round(distance));
                        return true;
                    }
                }
                return true;
            });
        }
    } else if (zipParam) {
        // Direct Zip Code search when no project is selected
        const cleanZip = String(zipParam).match(/\b\d{5}\b/)?.[0] || String(zipParam).replace(/[^\d]/g, "").slice(0, 5);
        const searchCoords = await getZipCoordinates(cleanZip, db);

        // Pre-resolve worker coordinates if missing from profile
        const workerCoordsMap = new Map<string, { lat: number; lng: number }>();
        for (const w of filteredWorkers) {
            if (w.lat && w.lng && Number(w.lat) !== 0 && Number(w.lng) !== 0) {
                workerCoordsMap.set(w.user_id, { lat: Number(w.lat), lng: Number(w.lng) });
            } else if (w.home_zip_code) {
                const clean = String(w.home_zip_code).match(/\b\d{5}\b/)?.[0] || String(w.home_zip_code).replace(/[^\d]/g, "").slice(0, 5);
                const coords = await getZipCoordinates(clean, db);
                if (coords) {
                    workerCoordsMap.set(w.user_id, coords);
                    // Write back resolved coordinates to worker_profiles in background if supported by db client
                    try {
                        const table = db.from('worker_profiles');
                        if (typeof table?.update === 'function') {
                            Promise.resolve(table.update({ lat: coords.lat, lng: coords.lng }).eq('user_id', w.user_id)).catch(() => {});
                        }
                    } catch { /* Ignore */ }
                }
            }
        }

        filteredWorkers = filteredWorkers.filter((w: any) => {
            const workerZip = String(w.home_zip_code || "").match(/\b\d{5}\b/)?.[0] || String(w.home_zip_code || "").replace(/[^\d]/g, "").slice(0, 5);

            // 1. Calculate Great-Circle distance if coordinates exist
            if (searchCoords) {
                const wCoords = workerCoordsMap.get(w.user_id);
                if (wCoords) {
                    const distance = calculateDistance(searchCoords.lat, searchCoords.lng, wCoords.lat, wCoords.lng);
                    const workerRadius = w.travel_radius_miles || w.max_travel_distance_miles || 50;
                    if (distance <= workerRadius) {
                        distanceMap.set(w.user_id, Math.round(distance));
                        return true;
                    }
                    return false; // Beyond travel radius
                }
            }

            // 2. Fallback when coordinates unavailable for either: exact zip match
            if (cleanZip && workerZip && cleanZip === workerZip) {
                distanceMap.set(w.user_id, 0);
                return true;
            }

            return false;
        });
    }

    // On-time % via RPC
    const workerIds = filteredWorkers.map((w: any) => w.user_id);
    const onTimePctMap = new Map<string, number | null>();
    if (workerIds.length > 0) {
        try {
            const { data: onTimeData } = await (db as any).rpc('get_worker_on_time_pct', { worker_ids: workerIds });
            if (Array.isArray(onTimeData)) {
                for (const row of onTimeData) onTimePctMap.set(row.worker_id, row.on_time_pct);
            }
        } catch { /* RPC not yet available */ }
    }

    // Company metrics
    const lenderCompanyIds = [...new Set(
        filteredWorkers.map((w: any) => availabilityMap.get(w.user_id)?.company_id).filter(Boolean) as string[]
    )];
    const companyMetricsMap = new Map<string, { fulfillment_score: number | null; reliable_partner: boolean }>();
    if (lenderCompanyIds.length > 0) {
        try {
            const { data: companyData } = await (db as any).rpc('get_lender_company_metrics', { company_ids: lenderCompanyIds });
            if (Array.isArray(companyData)) {
                for (const row of companyData) {
                    companyMetricsMap.set(row.company_id, { fulfillment_score: row.fulfillment_score, reliable_partner: row.reliable_partner });
                }
            }
        } catch { /* Silently skip */ }
    }

    // Completed shifts count from time_entries (live count, matching Checkout Step 3 Total Shifts)
    const completedShiftsMap = new Map<string, number>();
    let hasLiveShiftCounts = false;
    if (workerIds.length > 0) {
        try {
            const { data: shiftEntries, error: shiftErr } = await (db as any)
                .from('time_entries')
                .select('user_id, booking:bookings!time_entries_booking_id_fkey(status)')
                .in('user_id', workerIds)
                .not('clock_out', 'is', null);
            if (!shiftErr && Array.isArray(shiftEntries)) {
                hasLiveShiftCounts = true;
                for (const row of shiftEntries) {
                    if (String(row.booking?.status || '').toLowerCase() === 'cancelled') continue;
                    completedShiftsMap.set(row.user_id, (completedShiftsMap.get(row.user_id) || 0) + 1);
                }
            }
        } catch { /* Fall back to stored shifts_worked if query unavailable */ }
    }

    // Reviews / ratings
    const { data: reviewsData } = await (db as any)
        .from('worker_reviews')
        .select('worker_id, aggregate_rating')
        .in('worker_id', listedWorkerIds);
    const ratingsMap = new Map<string, { sum: number; count: number }>();
    if (reviewsData && Array.isArray(reviewsData)) {
        for (const row of reviewsData) {
            const current = ratingsMap.get(row.worker_id) || { sum: 0, count: 0 };
            current.sum += Number(row.aggregate_rating);
            current.count += 1;
            ratingsMap.set(row.worker_id, current);
        }
    }

    // Pre-booked conflict dates were populated above and are mapped below (v3.0 spec §6.1)

    // Build final result
    let workersWithData = filteredWorkers.map((w: any) => {
        const rate = ratesMap.get(w.user_id);
        const avail = availabilityMap.get(w.user_id);
        const companyMetrics = companyMetricsMap.get(avail?.company_id || '') || null;
        const roles = rolesByWorker.get(w.user_id) || [];
        const primaryRole = roles.find((r: any) => r.role_type?.toLowerCase() === "primary") || null;
        const secondaryRoles = roles.filter((r: any) => r.role_type?.toLowerCase() === "secondary");
        const certs = certsByWorker.get(w.user_id) || [];
        const ratingData = ratingsMap.get(w.user_id);
        const hourlyRate = rate?.hourly_rate ?? 0;

        // Use live completed shifts count when available; fall back to stored metric if unavailable
        const shiftsWorked = hasLiveShiftCounts ? (completedShiftsMap.get(w.user_id) ?? 0) : (w.shifts_worked ?? 0);
        const onTimeRating = w.on_time_rating ?? onTimePctMap.get(w.user_id) ?? null;
        const overallRating = w.overall_rating ?? (ratingData ? ratingData.sum / ratingData.count : null);
        const reviewCount = ratingData?.count || 0;

        return {
            // Identity (NO real company name — masked at API level)
            id: w.id,
            user_id: w.user_id,
            // Only first name + last initial for privacy
            display_name: (() => {
                const fullName = w.user?.full_name || "";
                if (!fullName) return "Worker";
                const nameParts = fullName.trim().split(" ");
                return nameParts[0] + (nameParts[1] ? ` ${nameParts[1][0]}.` : "");
            })(),
            photo_url: w.photo_url,
            home_zip_code: w.home_zip_code,

            // Structured roles
            primary_role: primaryRole ? (() => {
                const storedExp = (w.years_of_experience && typeof w.years_of_experience === 'object') ? w.years_of_experience : {};
                const primaryExp = storedExp.primary || {};
                return {
                    id: primaryRole.id,
                    trade_id: primaryRole.trade_id,
                    trade_name: primaryRole.trades?.name || "",
                    role_id: primaryRole.role_id,
                    role_name: primaryRole.roles?.name || "",
                    years_of_experience: primaryRole.years_of_experience || 0,
                    average_rating: primaryRole.average_rating,
                    sectors: primaryRole.sectors || [],
                    sector_years: primaryExp.sectors || {},
                    project_types: primaryRole.project_types || [],
                    project_type_years: primaryExp.project_types || {},
                    specialties: primaryRole.specialties || [],
                    specialty_years: primaryExp.specialties || {},
                };
            })() : null,
            secondary_roles: secondaryRoles.map((r: any) => {
                const storedExp = (w.years_of_experience && typeof w.years_of_experience === 'object') ? w.years_of_experience : {};
                const secExp = storedExp.secondary?.[r.id] || {};
                return {
                    id: r.id,
                    trade_id: r.trade_id,
                    trade_name: r.trades?.name || "",
                    role_id: r.role_id,
                    role_name: r.roles?.name || "",
                    years_of_experience: r.years_of_experience || 0,
                    average_rating: r.average_rating,
                    sectors: r.sectors || [],
                    sector_years: secExp.sectors || {},
                    project_types: r.project_types || [],
                    project_type_years: secExp.project_types || {},
                    specialties: r.specialties || [],
                    specialty_years: secExp.specialties || {},
                };
            }),

            // Certifications
            certifications: certs,

            // Legacy fields (keep for backward compat)
            trade: w.trade,
            skills: w.skills,
            about_me:
                (typeof w.about_me === 'string' && w.about_me.trim() ? w.about_me.trim() : null) ||
                (typeof w.skills?.about_me === 'string' && w.skills.about_me.trim() ? w.skills.about_me.trim() : null),
            tools_equipment: w.tools_equipment,
            languages: w.languages,

            // Financials
            hourly_rate: hourlyRate,
            overtime_rate: rate?.overtime_rate || null,

            // Performance metrics
            shifts_worked: shiftsWorked,
            on_time_pct: onTimeRating,
            overall_rating: overallRating ? Number(overallRating).toFixed(1) : null,
            review_count: reviewCount,
            long_term_eligible: Boolean(w.long_term_eligible && (avail ? avail.company_long_term_opt_in : true)),
            same_day_opt_in: Boolean(w.same_day_opt_in && (avail ? avail.company_same_day_opt_in : true)),

            // Gamification (v3.0 spec)
            reliability_score: w.reliability_score != null ? Number(w.reliability_score) : 100,
            avg_response_time_minutes: w.avg_response_time_minutes != null ? Number(w.avg_response_time_minutes) : null,

            // Pre-booked dates for calendar conflict warning (v3.0 spec §6.1)
            conflict_dates: conflictDatesMap.get(w.user_id) || [],

            // Availability
            minimum_shift_length_hours: avail?.min_shift ?? null,
            start_date: avail?.start_date ?? null,
            end_date: avail?.end_date ?? null,
            blocked_dates: avail?.blocked_dates ?? null,
            available_dates: avail?.available_dates ?? null,
            distance: distanceMap.get(w.user_id) ?? null,

            // Lender company — MASKED: only show after checkout/approval
            lender_company_id: avail?.company_id ?? null,
            lender_city: w.home_city ?? avail?.city ?? null,
            lender_state: getStateAbbreviation(w.home_state ?? avail?.state) || null,
            // NOTE: lender_company_name is intentionally WITHHELD until booking is confirmed
            lender_break_policy: avail?.break_policy ?? null,
            lender_break_duration_minutes: avail?.break_duration_minutes ?? null,
            lender_break_required_after_hours: avail?.break_required_after_hours ?? null,
            lender_lunch_policy: avail?.lunch_policy ?? null,
            lender_lunch_duration_minutes: avail?.lunch_duration_minutes ?? null,
            lender_lunch_required_after_hours: avail?.lunch_required_after_hours ?? null,
            lender_break_policy_details: avail?.break_policy_details ?? null,
            lender_insurances: avail?.insurances ?? null,
            lender_business_hours_start: avail?.sla_config?.businessHoursStart ?? '07:00',
            lender_business_hours_end: avail?.sla_config?.businessHoursEnd ?? '17:00',
            lender_quiet_hours_start: avail?.sla_config?.quietHoursStart ?? '20:00',
            lender_quiet_hours_end: avail?.sla_config?.quietHoursEnd ?? '05:00',
            lender_timezone: avail?.sla_config?.timezone ?? 'America/Chicago',

            // Company metrics
            fulfillment_score: companyMetrics?.fulfillment_score ?? null,
            reliable_partner: companyMetrics?.reliable_partner ?? false,

            // Shift requirements & preferences
            earliest_start_time: w.earliest_start_time ?? null,
            latest_end_time: w.latest_end_time ?? null,
            same_day_notice_hours: w.same_day_notice_hours != null ? Number(w.same_day_notice_hours) : 1.5,
            overtime_available: Boolean(rate?.overtime_rate),
            travel_radius_miles: w.travel_radius_miles ?? w.max_travel_distance_miles ?? 50,
            lat: w.lat ? Number(w.lat) : null,
            lng: w.lng ? Number(w.lng) : null,

            // Programmatic Matching Classification (Best Match vs Possible Match)
            match_type: (() => {
                let isPossible = false;
                // Check if worker requires fewer hours than requested (e.g. willing to work 7h or min shift is slightly different)
                const workerMin = avail?.min_shift;
                if (requestedShiftHours !== null && workerMin !== null && workerMin !== undefined) {
                    if (workerMin > requestedShiftHours) {
                        isPossible = true;
                    }
                }

                // Check worker window width vs requested shift
                if (w.earliest_start_time && w.latest_end_time && requestedShiftHours !== null) {
                    const [eh, em] = w.earliest_start_time.split(':').map(Number);
                    const [lh, lm] = w.latest_end_time.split(':').map(Number);
                    const windowHours = Math.floor(((lh * 60 + (lm || 0)) - (eh * 60 + (em || 0))) / 60);
                    if (windowHours < requestedShiftHours) {
                        isPossible = true;
                    }
                }

                // Check start time offset
                if (requestedStartTimeStr && w.earliest_start_time) {
                    const earliest = w.earliest_start_time.slice(0, 5);
                    if (requestedStartTimeStr < earliest) {
                        isPossible = true;
                    }
                }

                return isPossible ? 'possible' : 'best';
            })(),
        };
    });

    // Sorting
    switch (sortBy) {
        case "top_rated":
            workersWithData.sort((a, b) => {
                // Best matches first, then rating
                if (a.match_type !== b.match_type) {
                    return a.match_type === 'best' ? -1 : 1;
                }
                return (Number(b.overall_rating) || 0) - (Number(a.overall_rating) || 0);
            });
            break;
        case "lowest_price":
            workersWithData.sort((a, b) => {
                if (a.match_type !== b.match_type) {
                    return a.match_type === 'best' ? -1 : 1;
                }
                return a.hourly_rate - b.hourly_rate;
            });
            break;
        case "experience":
            workersWithData.sort((a, b) => {
                if (a.match_type !== b.match_type) {
                    return a.match_type === 'best' ? -1 : 1;
                }
                return (b.primary_role?.years_of_experience || 0) - (a.primary_role?.years_of_experience || 0);
            });
            break;
        case "best_match":
        default:
            // Best match: match_type 'best' first, then score
            workersWithData.sort((a, b) => {
                if (a.match_type !== b.match_type) {
                    return a.match_type === 'best' ? -1 : 1;
                }
                const aScore = (a.primary_role ? 10 : 0) + (Number(a.overall_rating) || 0) * 2 + Math.min(a.shifts_worked / 10, 5);
                const bScore = (b.primary_role ? 10 : 0) + (Number(b.overall_rating) || 0) * 2 + Math.min(b.shifts_worked / 10, 5);
                return bScore - aScore;
            });
            break;
    }

    return NextResponse.json(
        { workers: workersWithData },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
}
