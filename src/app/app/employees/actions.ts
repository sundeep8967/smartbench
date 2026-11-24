"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { sendWorkerInvite, sendInviteCancelledEmail } from "@/lib/services/mail";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function deleteEmployeeAction(userId: string) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) throw new Error("Unauthorized");

        // Verify company relation and admin role
        const member = await getTenantContext(supabase, user.id);

        if (!member) throw new Error("Forbidden");

    // Check Role
    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('superadmin')) {
        throw new Error("You must be an admin or manager to remove employees.");
    }

    if (userId === user.id) {
        throw new Error("You cannot remove yourself from your company.");
    }

    const adminSupabase = await createAdminClient();

    // Guard: Prevent removing an employee with active or pending bookings
    const { data: activeBookings } = await adminSupabase
        .from('bookings')
        .select('id, status')
        .eq('worker_id', userId)
        .or(`lender_company_id.eq.${member.company_id},borrower_company_id.eq.${member.company_id}`)
        .in('status', ['Pending', 'pending', 'Confirmed', 'confirmed', 'In_Progress', 'in_progress'])
        .limit(1);

    if (activeBookings && activeBookings.length > 0) {
        throw new Error("Cannot remove employee with active or pending bookings. Please complete or cancel all active bookings first.");
    }

    // 1. Fetch user info (email) before deleting any records to guarantee email resolution
    const { data: removedUser } = await adminSupabase
        .from('users')
        .select('email')
        .eq('id', userId)
        .maybeSingle();

    // 2. Fetch auth user email fallback if public.users didn't have email
    let userEmail = removedUser?.email || null;
    if (!userEmail) {
        try {
            const { data: authUser } = await adminSupabase.auth.admin.getUserById(userId);
            if (authUser?.user?.email) {
                userEmail = authUser.user.email;
            }
        } catch (e) {
            console.warn("Could not fetch auth user email fallback in deleteEmployeeAction:", e);
        }
    }

    // 3. Remove ALL company_members rows for this user in this company (both Active and Invited)
    const { error } = await adminSupabase
        .from('company_members')
        .delete()
        .eq('user_id', userId)
        .eq('company_id', member.company_id);

    if (error) throw new Error(error.message);

    // 4. Purge ALL invitations for this user in this company (by email, case-insensitive, any status)
    if (userEmail) {
        const trimmedEmail = userEmail.trim().toLowerCase();
        await adminSupabase
            .from('company_invitations')
            .delete()
            .ilike('email', trimmedEmail)
            .eq('company_id', member.company_id);
    }

    // 5. Reset user_state back to Pending_Profile so if they are re-invited,
    // they must complete and re-submit their profile for approval again.
    // Only reset non-admin/non-manager/non-supervisor workers.
    await adminSupabase
        .from('users')
        .update({ user_state: 'Pending_Profile', updated_at: new Date().toISOString() })
        .eq('id', userId)
        .not('user_state', 'is', null);

    // Clean up worker company associations (rates and availability for this company)
    await Promise.all([
        adminSupabase
            .from('worker_rates')
            .delete()
            .eq('worker_id', userId)
            .eq('company_id', member.company_id),
        adminSupabase
            .from('worker_availability')
            .delete()
            .eq('worker_id', userId)
            .eq('company_id', member.company_id)
    ]);

    // 6. If the user has no remaining company memberships and no booking history,
    // clean up their orphaned user account so they do not linger as "Unassigned" in Super Admin > Users.
    const { count: remainingMemberships } = await adminSupabase
        .from('company_members')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);

    if ((remainingMemberships ?? 0) === 0) {
        const { count: bookingCount } = await adminSupabase
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .or(`worker_id.eq.${userId},cancelled_by.eq.${userId},primary_site_contact_id.eq.${userId}`);

        if ((bookingCount ?? 0) === 0) {
            try {
                const { data: workerRoles } = await adminSupabase
                    .from('worker_roles')
                    .select('id')
                    .eq('worker_id', userId);
                const roleIds = (workerRoles || []).map((r: any) => r.id);
                if (roleIds.length > 0) {
                    await adminSupabase
                        .from('worker_role_specialties')
                        .delete()
                        .in('worker_role_id', roleIds);
                }

                await Promise.all([
                    adminSupabase.from('worker_roles').delete().eq('worker_id', userId),
                    adminSupabase.from('worker_certifications').delete().eq('worker_id', userId),
                    adminSupabase.from('worker_profiles').delete().eq('user_id', userId),
                    adminSupabase.from('worker_rates').delete().eq('worker_id', userId),
                    adminSupabase.from('worker_availability').delete().eq('worker_id', userId),
                    adminSupabase.from('user_preferences').delete().eq('user_id', userId),
                    adminSupabase.from('user_agreements').delete().eq('user_id', userId),
                    adminSupabase.from('onboarding_sessions').delete().eq('user_id', userId),
                    adminSupabase.from('favorites').delete().eq('user_id', userId),
                    adminSupabase.from('favorites').delete().eq('worker_id', userId),
                    adminSupabase.from('cart_items').delete().eq('worker_id', userId),
                    adminSupabase.from('notifications').delete().eq('user_id', userId),
                    adminSupabase.from('direct_messages').delete().eq('sender_user_id', userId),
                    adminSupabase.from('direct_messages').delete().eq('worker_id', userId),
                    ...(userEmail ? [
                        adminSupabase.from('company_invitations').delete().ilike('email', userEmail.trim())
                    ] : [])
                ]);

                const { error: pubDelErr } = await adminSupabase
                    .from('users')
                    .delete()
                    .eq('id', userId);

                if (!pubDelErr) {
                    await adminSupabase.auth.admin.deleteUser(userId).catch((authErr) => {
                        console.warn("[deleteEmployeeAction] Auth user cleanup warning:", authErr);
                    });
                } else {
                    console.warn("[deleteEmployeeAction] Public user cleanup skipped:", pubDelErr.message);
                }
            } catch (cleanupErr) {
                console.warn("[deleteEmployeeAction] Orphaned user cleanup warning:", cleanupErr);
            }
        }
    }

    return { success: true };
    } catch (error: any) {
        console.error("deleteEmployeeAction error:", error);
        return { error: error.message || "Failed to delete employee" };
    }
}

export async function resendInviteAction(inviteId: string) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) throw new Error("Unauthorized");

        // Look up by invite ID in company_invitations first, fallback to company_members if invite was for existing user
        let inviteEmail: string | null = null;
        let inviteCompanyId: string | null = null;

        const { data: invite } = await supabase
            .from('company_invitations')
            .select('*')
            .eq('id', inviteId)
            .maybeSingle();

        if (invite) {
            inviteEmail = invite.email;
            inviteCompanyId = invite.company_id;
        } else {
            // Check if inviteId is a company_members id
            const adminSupabase = await createAdminClient();
            const { data: memberRecord } = await adminSupabase
                .from('company_members')
                .select('company_id, user_id, user:users(email)')
                .eq('id', inviteId)
                .maybeSingle();

            if (memberRecord) {
                const u = Array.isArray(memberRecord.user) ? memberRecord.user[0] : (memberRecord.user as any);
                inviteEmail = u?.email || null;
                inviteCompanyId = memberRecord.company_id;
            }
        }
            
        if (!inviteEmail || !inviteCompanyId) throw new Error("Invite not found");

        // Verify company relation and admin role
        const { data: member } = await supabase
            .from('company_members')
            .select('company_id, roles, companies!company_members_company_id_fkey(name)')
            .eq('user_id', user.id)
            .eq('company_id', inviteCompanyId)
            .eq('status', 'Active')
            .single();

        if (!member) throw new Error("Forbidden");

        // Check Role
        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('superadmin')) {
            throw new Error("You must be an admin or manager to manage invites.");
        }
        
        // Also check if they are part of companies array response in member
        const companyData = Array.isArray(member.companies) ? member.companies[0] : member.companies;
        const companyName = (companyData as any)?.name || 'SmartBench';
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
        const inviteUrl = `${siteUrl}/login?invite_email=${encodeURIComponent(inviteEmail)}`;

        await sendWorkerInvite({
            email: inviteEmail,
            inviteUrl,
            companyName,
            inviterName: user.user_metadata?.full_name || 'An Admin'
        });

        return { success: true };
    } catch (error: any) {
        console.error("resendInviteAction error:", error);
        return { error: error.message || "Failed to resend invite" };
    }
}

export async function deleteInviteAction(inviteId: string) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) throw new Error("Unauthorized");

        let inviteEmail: string | null = null;
        let inviteCompanyId: string | null = null;
        let memberRecordUserId: string | null = null;

        // 1. Try finding in company_invitations first
        const { data: invite } = await supabase
            .from('company_invitations')
            .select('id, company_id, email')
            .eq('id', inviteId)
            .maybeSingle();

        if (invite) {
            inviteEmail = invite.email;
            inviteCompanyId = invite.company_id;
        } else {
            // 2. Fallback: check if inviteId is a company_members id (for invited existing members)
            const adminSupabase = await createAdminClient();
            const { data: memberRecord } = await adminSupabase
                .from('company_members')
                .select('id, company_id, user_id, user:users(email)')
                .eq('id', inviteId)
                .maybeSingle();

            if (memberRecord) {
                const u = Array.isArray(memberRecord.user) ? memberRecord.user[0] : (memberRecord.user as any);
                inviteEmail = u?.email || null;
                inviteCompanyId = memberRecord.company_id;
                memberRecordUserId = memberRecord.user_id;
            }
        }
            
        if (!inviteEmail || !inviteCompanyId) throw new Error("Invite not found");

        // Verify company relation and admin/superadmin role
        const { data: allUserMemberships } = await supabase
            .from('company_members')
            .select('company_id, roles, companies!company_members_company_id_fkey(name)')
            .eq('user_id', user.id)
            .eq('status', 'Active');

        const isSuperAdmin = (allUserMemberships || []).some(m =>
            (m.roles as string[] || []).some(r => r.toLowerCase() === 'superadmin')
        );

        let authorizedMember = (allUserMemberships || []).find(m => m.company_id === inviteCompanyId);

        if (!isSuperAdmin) {
            if (!authorizedMember) throw new Error("Forbidden");
            const roles = (authorizedMember.roles as string[] || []).map(r => r.toLowerCase());
            if (!roles.includes('admin') && !roles.includes('manager')) {
                throw new Error("You must be an admin or manager to manage invites.");
            }
        }

        const adminSupabase = await createAdminClient();

        // Delete from company_invitations (by id or by company_id + email)
        await adminSupabase
            .from('company_invitations')
            .delete()
            .or(`id.eq.${inviteId},and(company_id.eq.${inviteCompanyId},email.ilike.${inviteEmail.trim()})`);

        // Clean up any company_members record with status 'Invited'
        if (memberRecordUserId) {
            await adminSupabase
                .from('company_members')
                .delete()
                .eq('user_id', memberRecordUserId)
                .eq('company_id', inviteCompanyId);
        } else {
            const { data: inviteUser } = await adminSupabase
                .from('users')
                .select('id')
                .ilike('email', inviteEmail.trim())
                .maybeSingle();

            if (inviteUser) {
                await adminSupabase
                    .from('company_members')
                    .delete()
                    .eq('user_id', inviteUser.id)
                    .eq('company_id', inviteCompanyId)
                    .eq('status', 'Invited');
            }
        }

        // Send cancellation email
        const targetMember = authorizedMember || (allUserMemberships && allUserMemberships[0]);
        const companyData = targetMember ? (Array.isArray(targetMember.companies) ? targetMember.companies[0] : targetMember.companies) : null;
        const companyName = (companyData as any)?.name || 'SmartBench';
        await sendInviteCancelledEmail(
            inviteEmail,
            companyName,
            user.user_metadata?.full_name || 'An Admin'
        );

        return { success: true };
    } catch (error: any) {
        console.error("deleteInviteAction error:", error);
        return { error: error.message || "Failed to delete invite" };
    }
}

/**
 * Super Admin only: Completely purge an employee's account from SmartBench.
 * - Deletes all user data across all tables
 * - Deletes user identity from Supabase Auth (auth.users)
 * - Releases the email so the PO/tester can reuse it as a fresh account
 */
export async function hardPurgeEmployeeAccountAction(targetUserId: string) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) throw new Error("Unauthorized");

        const member = await getTenantContext(supabase, user.id);
        if (!member) throw new Error("Forbidden");

        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes('superadmin')) {
            throw new Error("Access Denied: Only Super Admin users can permanently purge accounts.");
        }

        if (targetUserId === user.id) {
            throw new Error("You cannot purge your own account from the employee list. Use account settings instead.");
        }

        const adminSupabase = await createAdminClient();

        // Negative Scenario Guard: Block purge if user has active or in-progress shifts
        const { data: activeShifts } = await adminSupabase
            .from('bookings')
            .select('id, status')
            .eq('worker_id', targetUserId)
            .in('status', ['Confirmed', 'confirmed', 'In_Progress', 'in_progress', 'Active', 'active']);

        if (activeShifts && activeShifts.length > 0) {
            throw new Error("Cannot purge user with active or in-progress bookings. Please complete or cancel the shift first.");
        }

        // 1. Fetch user's roles in worker_roles to clean up worker_role_specialties first
        const { data: workerRoles } = await adminSupabase
            .from('worker_roles')
            .select('id')
            .eq('worker_id', targetUserId);

        const roleIds = (workerRoles || []).map((r: any) => r.id);
        if (roleIds.length > 0) {
            await adminSupabase
                .from('worker_role_specialties')
                .delete()
                .in('worker_role_id', roleIds);
        }

        // 2. Fetch email to purge invitations
        const { data: userRecord } = await adminSupabase
            .from('users')
            .select('email')
            .eq('id', targetUserId)
            .maybeSingle();

        const userEmail = userRecord?.email;

        // 3. Decouple non-worker booking references, then cascade-delete bookings where user is the worker
        await Promise.all([
            adminSupabase.from('bookings').update({ cancelled_by: null }).eq('cancelled_by', targetUserId),
            adminSupabase.from('bookings').update({ primary_site_contact_id: null }).eq('primary_site_contact_id', targetUserId)
        ]);

        const { data: userBookings } = await adminSupabase
            .from('bookings')
            .select('id, stripe_payment_intent_id, status')
            .eq('worker_id', targetUserId);
        const userBookingIds = (userBookings || []).map(b => b.id);

        if (userBookingIds.length > 0) {
            // Cancel pending holds on Stripe if secret key is configured
            if (process.env.STRIPE_SECRET_KEY) {
                try {
                    const { stripe } = await import("@/lib/stripe");
                    for (const pb of userBookings || []) {
                        if (pb.stripe_payment_intent_id && ['Pending', 'pending'].includes(pb.status)) {
                            await stripe.paymentIntents.cancel(pb.stripe_payment_intent_id).catch(() => {});
                        }
                    }
                } catch (stripeErr) {
                    console.warn("[hardPurgeEmployeeAccountAction] Stripe cancellation error:", stripeErr);
                }
            }

            // Clean up time_entries and dispute_messages
            const { data: timeEntries } = await adminSupabase
                .from('time_entries')
                .select('id')
                .in('booking_id', userBookingIds);
            const teIds = (timeEntries || []).map(t => t.id);
            if (teIds.length > 0) {
                await adminSupabase.from('dispute_messages').delete().in('time_entry_id', teIds);
                await adminSupabase.from('time_entries').delete().in('id', teIds);
            }

            // Clean up other child tables referencing bookings
            await Promise.all([
                adminSupabase.from('user_agreements').delete().in('booking_id', userBookingIds),
                adminSupabase.from('incident_reports').delete().in('booking_id', userBookingIds),
                (adminSupabase as any).from('account_health_ledger').delete().in('booking_id', userBookingIds),
                adminSupabase.from('overtime_requests').delete().in('booking_id', userBookingIds),
                (adminSupabase as any).from('booking_shifts').delete().in('booking_id', userBookingIds)
            ]);

            // Delete bookings
            const { error: delBookingsErr } = await adminSupabase.from('bookings').delete().in('id', userBookingIds);
            if (delBookingsErr) {
                console.error("[hardPurgeEmployeeAccountAction] Error deleting bookings:", delBookingsErr);
                throw new Error(`Failed to cascade delete bookings: ${delBookingsErr.message}`);
            }
        }

        // 4. Purge direct time entries, dispute messages, and system settings references
        // Note: time_entries has foreign keys: user_id -> auth.users(id), verified_by -> auth.users(id)
        // dispute_messages has foreign key: sender_id -> auth.users(id)
        // system_settings has foreign key: updated_by -> public.users(id)
        const { data: userDirectTimeEntries } = await adminSupabase
            .from('time_entries')
            .select('id')
            .or(`user_id.eq.${targetUserId},verified_by.eq.${targetUserId}`);
        const directTeIds = (userDirectTimeEntries || []).map((t: any) => t.id);
        if (directTeIds.length > 0) {
            await adminSupabase.from('dispute_messages').delete().in('time_entry_id', directTeIds);
            await adminSupabase.from('time_entries').delete().in('id', directTeIds);
        }
        await adminSupabase.from('dispute_messages').delete().eq('sender_id', targetUserId);
        await adminSupabase.from('system_settings').update({ updated_by: null }).eq('updated_by', targetUserId);

        // 5. Purge all related relational rows
        await Promise.all([
            adminSupabase.from('company_members').delete().eq('user_id', targetUserId),
            adminSupabase.from('worker_roles').delete().eq('worker_id', targetUserId),
            adminSupabase.from('worker_certifications').delete().eq('worker_id', targetUserId),
            adminSupabase.from('worker_profiles').delete().eq('user_id', targetUserId),
            adminSupabase.from('worker_rates').delete().eq('worker_id', targetUserId),
            adminSupabase.from('worker_availability').delete().eq('worker_id', targetUserId),
            adminSupabase.from('user_preferences').delete().eq('user_id', targetUserId),
            adminSupabase.from('user_agreements').delete().eq('user_id', targetUserId),
            adminSupabase.from('onboarding_sessions').delete().eq('user_id', targetUserId),
            adminSupabase.from('favorites').delete().eq('user_id', targetUserId),
            adminSupabase.from('favorites').delete().eq('worker_id', targetUserId),
            adminSupabase.from('cart_items').delete().eq('worker_id', targetUserId),
            adminSupabase.from('notifications').delete().eq('user_id', targetUserId),
            adminSupabase.from('incident_reports').delete().eq('reported_by', targetUserId),
            adminSupabase.from('overtime_requests').delete().eq('worker_id', targetUserId),
            adminSupabase.from('overtime_requests').delete().eq('requested_by', targetUserId),
            adminSupabase.from('direct_messages').delete().eq('sender_user_id', targetUserId),
            adminSupabase.from('direct_messages').delete().eq('worker_id', targetUserId),
            ...(userEmail ? [
                adminSupabase.from('company_invitations').delete().ilike('email', userEmail.trim())
            ] : [])
        ]);

        // 5. Delete from public.users table
        await adminSupabase
            .from('users')
            .delete()
            .eq('id', targetUserId);

        // 6. Delete permanently from Supabase Auth (auth.users)
        const { error: authError } = await adminSupabase.auth.admin.deleteUser(targetUserId);
        if (authError) {
            console.error("Error deleting from auth.users:", authError);
            throw new Error(`Failed to delete auth identity: ${authError.message}`);
        }

        return { success: true };
    } catch (error: any) {
        console.error("hardPurgeEmployeeAccountAction error:", error);
        return { error: error.message || "Failed to purge account" };
    }
}
