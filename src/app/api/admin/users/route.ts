import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// GET /api/admin/users
// Needs service role key to access auth.users + public.users
export async function GET(request: NextRequest) {
    const supabaseServer = await createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // To verify admin status via standard client
    const { createClient: createLocalClient } = await import("@/lib/supabase/server");
    const supabase = await createLocalClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberData } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
    const rolesLower = allRoles.map((r: string) => r.toLowerCase());
    const isSuperAdmin = rolesLower.some((r: string) => r === "superadmin");
    if (!isSuperAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 1. Fetch registered users with profiles, roles & companies
    const { data: users, error } = await supabaseServer
        .from("users")
        .select(`
            *,
            worker_profiles (
                trade,
                skills,
                certifications,
                home_city,
                home_state,
                home_zip_code,
                travel_radius_miles,
                tools_equipment,
                earliest_start_time,
                latest_end_time
            ),
            worker_roles (
                role_type,
                years_of_experience,
                trades(name),
                roles(name)
            ),
            worker_rates (
                hourly_rate,
                base_pay_rate,
                labor_burden_rate,
                markup_rate
            ),
            company_members (
                roles,
                company:companies(id, name, contact_phone, address, city, state, zip_code)
            )
        `)
        .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // 2. Fetch pending invitations so unaccepted employees appear on the Users tab
    const registeredEmails = new Set((users || []).map(u => u.email?.toLowerCase()));

    const { data: invitations } = await supabaseServer
        .from("company_invitations" as any)
        .select(`
            id,
            email,
            role,
            status,
            created_at,
            company:companies(name)
        `);

    const pendingUsers = (invitations || [])
        .filter((inv: any) => inv.email && !registeredEmails.has(inv.email.toLowerCase()))
        .map((inv: any) => ({
            id: `invite-${inv.id}`,
            full_name: inv.email.split('@')[0],
            email: inv.email,
            is_pending_invite: true,
            created_at: inv.created_at,
            last_sign_in_at: null,
            strikes: 0,
            company_members: [
                {
                    roles: [],
                    company: {
                        name: inv.company?.name || 'Invited'
                    }
                }
            ]
        }));

    // 3. Fetch auth.users to get last_sign_in_at (requires service role)
    const { data: authList } = await supabaseServer.auth.admin.listUsers({ perPage: 1000 });
    const authMap = new Map((authList?.users || []).map((u: any) => [u.id, u]));

    const usersWithAuth = (users || []).map((u: any) => ({
        ...u,
        last_sign_in_at: authMap.get(u.id)?.last_sign_in_at ?? null,
    }));

    const allUsers = [...usersWithAuth, ...pendingUsers];

    // ── Optional: per-company stats for the Users marketing view ──────────────
    if (request.nextUrl.searchParams.get("view") === "users_stats") {
        // Fetch all bookings with date range and amounts
        const { data: bookings } = await supabaseServer
            .from("bookings")
            .select("lender_company_id, borrower_company_id, start_date, end_date, total_amount, status")
            .not("status", "eq", "Cancelled");

        // Fetch all active listings (worker_availability) with date range
        const { data: listings } = await supabaseServer
            .from("worker_availability")
            .select("company_id, worker_id, start_date, end_date")
            .eq("is_active", true);

        // Fetch employee counts per company
        const { data: memberCounts } = await supabaseServer
            .from("company_members")
            .select("company_id")
            .eq("status", "Active");

        // Build company-level aggregates (inclusive calendar days)
        const daysBetween = (s: string | null, e: string | null) => {
            if (!s || !e) return 1;
            const diff = Math.ceil((new Date(e).getTime() - new Date(s).getTime()) / 86400000);
            return Math.max(diff + 1, 1);
        };

        // Employees per company
        const employeesPerCompany: Record<string, number> = {};
        (memberCounts || []).forEach((m: any) => {
            employeesPerCompany[m.company_id] = (employeesPerCompany[m.company_id] || 0) + 1;
        });

        // Listings per company: { count, manDays }
        const listingsPerCompany: Record<string, { count: number; manDays: number }> = {};
        (listings || []).forEach((l: any) => {
            if (!listingsPerCompany[l.company_id]) listingsPerCompany[l.company_id] = { count: 0, manDays: 0 };
            listingsPerCompany[l.company_id].count += 1;
            listingsPerCompany[l.company_id].manDays += daysBetween(l.start_date, l.end_date);
        });

        // Bookings as Lender & Borrower per company
        const lenderPerCompany: Record<string, { count: number; manDays: number; revenueCents: number }> = {};
        const borrowerPerCompany: Record<string, { count: number; manDays: number; revenueCents: number }> = {};
        (bookings || []).forEach((b: any) => {
            const days = daysBetween(b.start_date, b.end_date);
            const rev = Number(b.total_amount) || 0;
            if (b.lender_company_id) {
                if (!lenderPerCompany[b.lender_company_id]) lenderPerCompany[b.lender_company_id] = { count: 0, manDays: 0, revenueCents: 0 };
                lenderPerCompany[b.lender_company_id].count += 1;
                lenderPerCompany[b.lender_company_id].manDays += days;
                lenderPerCompany[b.lender_company_id].revenueCents += rev;
            }
            if (b.borrower_company_id) {
                if (!borrowerPerCompany[b.borrower_company_id]) borrowerPerCompany[b.borrower_company_id] = { count: 0, manDays: 0, revenueCents: 0 };
                borrowerPerCompany[b.borrower_company_id].count += 1;
                borrowerPerCompany[b.borrower_company_id].manDays += days;
                borrowerPerCompany[b.borrower_company_id].revenueCents += rev;
            }
        });

        // Attach stats to each user
        const usersWithStats = allUsers.map((u: any) => {
            const companyId = u.company_members?.[0]?.company?.id || null;
            return {
                ...u,
                stats: {
                    employees: employeesPerCompany[companyId] || 0,
                    listings: listingsPerCompany[companyId] || { count: 0, manDays: 0 },
                    lenderBookings: lenderPerCompany[companyId] || { count: 0, manDays: 0, revenueCents: 0 },
                    borrowerBookings: borrowerPerCompany[companyId] || { count: 0, manDays: 0, revenueCents: 0 },
                    // Revenue = total booking value / 2 (two-sided marketplace)
                    revenueCents: Math.round(
                        ((lenderPerCompany[companyId]?.revenueCents || 0) +
                        (borrowerPerCompany[companyId]?.revenueCents || 0)) / 2
                    ),
                },
            };
        });

        return NextResponse.json({ users: usersWithStats });
    }

    return NextResponse.json({ users: allUsers });
}

export async function PATCH(request: NextRequest) {
    const supabaseServer = await createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { createClient: createLocalClient } = await import("@/lib/supabase/server");
    const supabase = await createLocalClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberData } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
    const rolesLower = allRoles.map((r: string) => r.toLowerCase());
    const isSuperAdmin = rolesLower.some((r: string) => r === "superadmin");
    if (!isSuperAdmin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { action, userId, value } = await request.json();

    if (action === "ban") {
        const { error } = await supabaseServer
            .from("users")
            .update({
                is_banned: value.isBanned,
                banned_reason: value.reason || null,
                banned_at: value.isBanned ? new Date().toISOString() : null
            })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        // Optionally update auth user meta to prevent token refresh
        await supabaseServer.auth.admin.updateUserById(userId, {
            user_metadata: { is_banned: value.isBanned }
        });

    } else if (action === "strike") {
        const { error } = await supabaseServer
            .from("users")
            .update({ strikes: value })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else if (action === "shadow_ban") {
        const { error } = await supabaseServer
            .from("users")
            .update({ is_shadow_banned: value.isShadowBanned })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
}
