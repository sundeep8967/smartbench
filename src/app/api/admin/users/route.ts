import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// GET /api/admin/users
// Needs service role key to access auth.users + public.users
export async function GET(request: NextRequest) {
    try {
        const supabaseServer = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Verify admin status via standard cookie-based client
        const { createClient: createLocalClient } = await import("@/lib/supabase/server");
        const supabase = await createLocalClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { data: memberData } = await supabase
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
        const rolesLower = allRoles.map((r: string) => r.toLowerCase());
        const isSuperAdmin = rolesLower.some((r: string) => r === "superadmin");
        if (!isSuperAdmin) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // 1. Fetch registered users with profiles, roles & companies
        // Note: company_members has TWO FK paths to companies — must use explicit hint
        //   companies!company_members_company_id_fkey  → the correct one (many-to-one)
        const { data: users, error } = await supabaseServer
            .from("users")
            .select(`
                *,
                worker_profiles (
                    trade,
                    skills,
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
                    trade:trades(name),
                    role:roles(name)
                ),
                worker_rates (
                    hourly_rate,
                    base_pay_rate,
                    labor_burden_rate,
                    markup_rate
                ),
                company_members (
                    roles,
                    company:companies!company_members_company_id_fkey(id, name, contact_phone, address, city, state, zip_code)
                )
            `)
            .order("created_at", { ascending: false });

        if (error) {
            console.error("[/api/admin/users] Supabase select error:", error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        // 2. Fetch pending invitations so unaccepted employees appear on the Users tab
        const registeredEmails = new Set((users || []).map((u: any) => u.email?.toLowerCase()));

        const { data: invitations } = await supabaseServer
            .from("company_invitations" as any)
            .select(`
                id,
                email,
                role,
                status,
                full_name,
                created_at,
                company:companies!company_invitations_company_id_fkey(name)
            `);

        const pendingUsers = (invitations || [])
            .filter((inv: any) => inv.email && !registeredEmails.has(inv.email.toLowerCase()))
            .map((inv: any) => ({
                id: `invite-${inv.id}`,
                full_name: inv.full_name || inv.email.split("@")[0],
                email: inv.email,
                is_pending_invite: true,
                created_at: inv.created_at,
                last_sign_in_at: null,
                strikes: 0,
                company_members: [
                    {
                        roles: [],
                        company: {
                            name: inv.company?.name || "Invited",
                        },
                    },
                ],
            }));

        // 3. Fetch auth.users to get last_sign_in_at (requires service role)
        const { data: authList } = await supabaseServer.auth.admin.listUsers({ perPage: 1000 });
        const authMap = new Map((authList?.users || []).map((u: any) => [u.id, u]));

        const usersWithAuth = (users || []).map((u: any) => ({
            ...u,
            last_sign_in_at: authMap.get(u.id)?.last_sign_in_at ?? null,
        }));

        const allUsers = [...usersWithAuth, ...pendingUsers];

        // 4. Optional: per-company stats for the Users marketing view
        if (request.nextUrl.searchParams.get("view") === "users_stats") {
            const { data: bookings } = await supabaseServer
                .from("bookings")
                .select("lender_company_id, borrower_company_id, start_date, end_date, total_amount, status")
                .not("status", "eq", "Cancelled");

            const { data: listings } = await supabaseServer
                .from("worker_availability")
                .select("company_id, worker_id, start_date, end_date")
                .eq("is_active", true);

            const { data: memberCounts } = await supabaseServer
                .from("company_members")
                .select("company_id")
                .eq("status", "Active");

            const daysBetween = (s: string | null, e: string | null) => {
                if (!s || !e) return 1;
                const diff = Math.ceil((new Date(e).getTime() - new Date(s).getTime()) / 86400000);
                return Math.max(diff + 1, 1);
            };

            const employeesPerCompany: Record<string, number> = {};
            (memberCounts || []).forEach((m: any) => {
                employeesPerCompany[m.company_id] = (employeesPerCompany[m.company_id] || 0) + 1;
            });

            const listingsPerCompany: Record<string, { count: number; manDays: number }> = {};
            (listings || []).forEach((l: any) => {
                if (!listingsPerCompany[l.company_id]) listingsPerCompany[l.company_id] = { count: 0, manDays: 0 };
                listingsPerCompany[l.company_id].count += 1;
                listingsPerCompany[l.company_id].manDays += daysBetween(l.start_date, l.end_date);
            });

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

            const usersWithStats = allUsers.map((u: any) => {
                const companyId = u.company_members?.[0]?.company?.id || null;
                return {
                    ...u,
                    stats: {
                        employees: employeesPerCompany[companyId] || 0,
                        listings: listingsPerCompany[companyId] || { count: 0, manDays: 0 },
                        lenderBookings: lenderPerCompany[companyId] || { count: 0, manDays: 0, revenueCents: 0 },
                        borrowerBookings: borrowerPerCompany[companyId] || { count: 0, manDays: 0, revenueCents: 0 },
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
    } catch (err: any) {
        console.error("[/api/admin/users] Unhandled exception:", err);
        return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
    }
}

export async function PATCH(request: NextRequest) {
    const supabaseServer = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { createClient: createLocalClient } = await import("@/lib/supabase/server");
    const supabase = await createLocalClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberData } = await supabase
        .from("company_members")
        .select("roles")
        .eq("user_id", user.id)
        .eq("status", "Active");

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
                banned_at: value.isBanned ? new Date().toISOString() : null,
            })
            .eq("id", userId);

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        await supabaseServer.auth.admin.updateUserById(userId, {
            user_metadata: { is_banned: value.isBanned },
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
    } else if (action === "update_roles") {
        const { roles, companyId } = value || {};
        if (!Array.isArray(roles) || roles.length === 0) {
            return NextResponse.json({ error: "Roles array is required" }, { status: 400 });
        }

        // Validate canonical lowercase roles
        const validRoles = ["superadmin", "admin", "manager", "supervisor", "worker"];
        const sanitizedRoles = roles.map((r: string) => r.toLowerCase().trim()).filter((r: string) => validRoles.includes(r));
        if (sanitizedRoles.length === 0) {
            return NextResponse.json({ error: "At least one valid canonical role is required" }, { status: 400 });
        }

        let q = supabaseServer
            .from("company_members")
            .update({
                roles: sanitizedRoles,
                updated_at: new Date().toISOString()
            })
            .eq("user_id", userId);

        if (companyId) {
            q = q.eq("company_id", companyId);
        }

        const { error } = await q;
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
    try {
        const supabaseServer = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        const { createClient: createLocalClient } = await import("@/lib/supabase/server");
        const supabase = await createLocalClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { data: memberData } = await supabase
            .from("company_members")
            .select("roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
        const rolesLower = allRoles.map((r: string) => r.toLowerCase());
        const isSuperAdmin = rolesLower.some((r: string) => r === "superadmin");
        if (!isSuperAdmin) {
            return NextResponse.json({ error: "Forbidden: Super Admin only" }, { status: 403 });
        }

        const { userId } = await request.json();
        if (!userId) {
            return NextResponse.json({ error: "User ID is required" }, { status: 400 });
        }

        if (userId === user.id) {
            return NextResponse.json({ error: "Cannot purge your own superadmin account." }, { status: 400 });
        }

        // Handle pending invitations (synthetic ID: invite-{uuid})
        if (typeof userId === 'string' && userId.startsWith('invite-')) {
            const rawInviteId = userId.replace(/^invite-/, '');
            const { data: inv } = await supabaseServer
                .from('company_invitations')
                .select('id, email, company_id')
                .eq('id', rawInviteId)
                .maybeSingle();

            if (inv) {
                await Promise.all([
                    supabaseServer.from('company_invitations').delete().eq('id', inv.id),
                    inv.email ? supabaseServer.from('company_members').delete().eq('company_id', inv.company_id).eq('status', 'Invited') : Promise.resolve()
                ]);
            } else {
                await supabaseServer.from('company_invitations').delete().eq('id', rawInviteId);
            }

            return NextResponse.json({ success: true, message: "Invitation cancelled and removed." });
        }

        // Negative Scenario Guard: Block purge if user has active or in-progress shifts
        const { data: activeShifts } = await supabaseServer
            .from('bookings')
            .select('id, status')
            .eq('worker_id', userId)
            .in('status', ['Confirmed', 'confirmed', 'In_Progress', 'in_progress', 'Active', 'active']);

        if (activeShifts && activeShifts.length > 0) {
            return NextResponse.json({
                error: "Cannot purge user with active or in-progress bookings. Please complete or cancel the shift first."
            }, { status: 400 });
        }

        // 1. Fetch user roles in worker_roles to clean up specialties first
        const { data: workerRoles } = await supabaseServer
            .from('worker_roles')
            .select('id')
            .eq('worker_id', userId);

        const roleIds = (workerRoles || []).map((r: any) => r.id);
        if (roleIds.length > 0) {
            await supabaseServer
                .from('worker_role_specialties')
                .delete()
                .in('worker_role_id', roleIds);
        }

        // 2. Fetch email to purge invitations
        const { data: userRecord } = await supabaseServer
            .from('users')
            .select('email')
            .eq('id', userId)
            .maybeSingle();

        const userEmail = userRecord?.email;

        // 3. Identify any companies where this user is the sole member
        const { data: userMemberships } = await supabaseServer
            .from('company_members')
            .select('company_id')
            .eq('user_id', userId);

        const companyIds = (userMemberships || []).map((m: any) => m.company_id);
        const soleCompanyIds: string[] = [];

        for (const cid of companyIds) {
            const { data: otherMembers } = await supabaseServer
                .from('company_members')
                .select('id')
                .eq('company_id', cid)
                .neq('user_id', userId);

            if (!otherMembers || otherMembers.length === 0) {
                soleCompanyIds.push(cid);
            }
        }

        // Helper to cascade delete bookings and all child tables
        const cascadeDeleteBookings = async (targetBookingIds: string[]) => {
            if (!targetBookingIds || targetBookingIds.length === 0) return;

            // Optional Stripe cancellation for pending holds
            if (process.env.STRIPE_SECRET_KEY) {
                try {
                    const { stripe } = await import("@/lib/stripe");
                    const { data: pBookings } = await supabaseServer
                        .from('bookings')
                        .select('stripe_payment_intent_id, status')
                        .in('id', targetBookingIds);

                    for (const pb of (pBookings || [])) {
                        if (pb.stripe_payment_intent_id && ['Pending', 'pending'].includes(pb.status)) {
                            await stripe.paymentIntents.cancel(pb.stripe_payment_intent_id).catch(() => {});
                        }
                    }
                } catch (stripeErr) {
                    console.warn("[DELETE /api/admin/users] Stripe release error (non-fatal):", stripeErr);
                }
            }

            // 1. Time entries & disputes
            const { data: timeEntries } = await supabaseServer
                .from('time_entries')
                .select('id')
                .in('booking_id', targetBookingIds);
            const teIds = (timeEntries || []).map(t => t.id);
            if (teIds.length > 0) {
                await supabaseServer.from('dispute_messages').delete().in('time_entry_id', teIds);
                await supabaseServer.from('time_entries').delete().in('id', teIds);
            }

            // 2. Booking child dependencies
            await Promise.all([
                supabaseServer.from('user_agreements').delete().in('booking_id', targetBookingIds),
                supabaseServer.from('incident_reports').delete().in('booking_id', targetBookingIds),
                supabaseServer.from('account_health_ledger').delete().in('booking_id', targetBookingIds),
                supabaseServer.from('overtime_requests').delete().in('booking_id', targetBookingIds),
                supabaseServer.from('booking_shifts').delete().in('booking_id', targetBookingIds)
            ]);

            // 3. Delete the bookings themselves
            const { error: delBookingsErr } = await supabaseServer.from('bookings').delete().in('id', targetBookingIds);
            if (delBookingsErr) {
                console.error("[DELETE /api/admin/users] Error deleting bookings:", delBookingsErr);
                throw new Error(`Failed to cascade delete bookings: ${delBookingsErr.message}`);
            }
        };

        // 4. If the user is the sole member of any companies, purge those companies and their related data
        for (const cid of soleCompanyIds) {
            // Find bookings belonging to this company
            const { data: compBookings } = await supabaseServer
                .from('bookings')
                .select('id')
                .or(`borrower_company_id.eq.${cid},lender_company_id.eq.${cid}`);
            const compBookingIds = (compBookings || []).map(b => b.id);
            await cascadeDeleteBookings(compBookingIds);

            await Promise.all([
                supabaseServer.from('dispute_messages').delete().eq('sender_company_id', cid),
                supabaseServer.from('saved_searches').delete().eq('borrower_company_id', cid),
                supabaseServer.from('incident_reports').delete().eq('company_id', cid),
                supabaseServer.from('worker_rates').delete().eq('company_id', cid),
                supabaseServer.from('favorites').delete().eq('company_id', cid),
                supabaseServer.from('time_entries').delete().eq('company_id', cid),
                supabaseServer.from('direct_messages').delete().eq('recipient_company_id', cid),
                supabaseServer.from('direct_messages').delete().eq('sender_company_id', cid),
                supabaseServer.from('projects').delete().eq('company_id', cid),
                supabaseServer.from('company_break_lunch_policies').delete().eq('company_id', cid),
                supabaseServer.from('cart_items').delete().eq('borrower_company_id', cid),
                supabaseServer.from('onboarding_sessions').delete().eq('company_id', cid),
                supabaseServer.from('worker_availability').delete().eq('company_id', cid),
                supabaseServer.from('insurance_policies').delete().eq('company_id', cid),
                supabaseServer.from('company_invitations').delete().eq('company_id', cid),
                supabaseServer.from('company_members').delete().eq('company_id', cid),
            ]);

            const { error: compDelError } = await supabaseServer
                .from('companies')
                .delete()
                .eq('id', cid);

            if (compDelError) {
                console.error(`Error deleting company ${cid}:`, compDelError);
            }
        }

        // 5. Decouple non-worker booking references, then cascade-delete bookings where user is the worker
        await Promise.all([
            supabaseServer.from('bookings').update({ cancelled_by: null }).eq('cancelled_by', userId),
            supabaseServer.from('bookings').update({ primary_site_contact_id: null }).eq('primary_site_contact_id', userId)
        ]);

        const { data: userBookings } = await supabaseServer
            .from('bookings')
            .select('id')
            .eq('worker_id', userId);
        const userBookingIds = (userBookings || []).map(b => b.id);
        await cascadeDeleteBookings(userBookingIds);

        // 6. Purge direct time entries, dispute messages, and system settings references
        // Note: time_entries has foreign keys: user_id -> auth.users(id), verified_by -> auth.users(id)
        // dispute_messages has foreign key: sender_id -> auth.users(id)
        // system_settings has foreign key: updated_by -> public.users(id)
        const { data: userDirectTimeEntries } = await supabaseServer
            .from('time_entries')
            .select('id')
            .or(`user_id.eq.${userId},verified_by.eq.${userId}`);
        const directTeIds = (userDirectTimeEntries || []).map((t: any) => t.id);
        if (directTeIds.length > 0) {
            await supabaseServer.from('dispute_messages').delete().in('time_entry_id', directTeIds);
            await supabaseServer.from('time_entries').delete().in('id', directTeIds);
        }
        await supabaseServer.from('dispute_messages').delete().eq('sender_id', userId);
        await supabaseServer.from('system_settings').update({ updated_by: null }).eq('updated_by', userId);

        // 7. Purge all related user relational rows and foreign key references
        await Promise.all([
            supabaseServer.from('company_members').delete().eq('user_id', userId),
            supabaseServer.from('company_invitations').delete().eq('invited_by', userId),
            supabaseServer.from('worker_roles').delete().eq('worker_id', userId),
            supabaseServer.from('worker_certifications').delete().eq('worker_id', userId),
            supabaseServer.from('worker_profiles').delete().eq('user_id', userId),
            supabaseServer.from('worker_rates').delete().eq('worker_id', userId),
            supabaseServer.from('worker_availability').delete().eq('worker_id', userId),
            supabaseServer.from('user_preferences').delete().eq('user_id', userId),
            supabaseServer.from('user_agreements').delete().eq('user_id', userId),
            supabaseServer.from('onboarding_sessions').delete().eq('user_id', userId),
            supabaseServer.from('favorites').delete().eq('user_id', userId),
            supabaseServer.from('favorites').delete().eq('worker_id', userId),
            supabaseServer.from('cart_items').delete().eq('worker_id', userId),
            supabaseServer.from('notifications').delete().eq('user_id', userId),
            supabaseServer.from('incident_reports').delete().eq('reported_by', userId),
            supabaseServer.from('overtime_requests').delete().eq('worker_id', userId),
            supabaseServer.from('overtime_requests').delete().eq('requested_by', userId),
            supabaseServer.from('direct_messages').delete().eq('sender_user_id', userId),
            supabaseServer.from('direct_messages').delete().eq('worker_id', userId),
            ...(userEmail ? [
                supabaseServer.from('company_invitations').delete().ilike('email', userEmail.trim())
            ] : [])
        ]);

        // 8. Delete from public.users table
        const { error: userDeleteError } = await supabaseServer
            .from('users')
            .delete()
            .eq('id', userId);

        if (userDeleteError) {
            console.error("Error deleting from public.users:", userDeleteError);
            return NextResponse.json({ error: `Failed to delete from users: ${userDeleteError.message}` }, { status: 500 });
        }

        // 9. Delete permanently from Supabase Auth (auth.users)
        const { error: authError } = await supabaseServer.auth.admin.deleteUser(userId);
        if (authError) {
            console.error("Error deleting from auth.users:", authError);
            return NextResponse.json({ error: `Failed to delete auth identity: ${authError.message}` }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error("[DELETE /api/admin/users] Error:", err);
        return NextResponse.json({ error: err.message || "Failed to purge account" }, { status: 500 });
    }
}
