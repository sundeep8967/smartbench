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

    // Remove from company
    const { error } = await adminSupabase
        .from('company_members')
        .delete()
        .eq('user_id', userId)
        .eq('company_id', member.company_id);

    if (error) throw new Error(error.message);

    // Reset user_state back to Pending_Profile so if they are re-invited,
    // they must complete and re-submit their profile for approval again.
    // Only reset non-admin/non-manager/non-supervisor workers.
    await adminSupabase
        .from('users')
        .update({ user_state: 'Pending_Profile', updated_at: new Date().toISOString() })
        .eq('id', userId)
        .not('user_state', 'is', null);

    // Also purge all pending invitations for this user in this company
    const { data: removedUser } = await adminSupabase
        .from('users')
        .select('email')
        .eq('id', userId)
        .maybeSingle();
    if (removedUser?.email) {
        await adminSupabase
            .from('company_invitations')
            .delete()
            .ilike('email', removedUser.email.trim())
            .eq('company_id', member.company_id);
    }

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

        // get the invite
        const { data: invite } = await supabase
            .from('company_invitations')
            .select('*')
            .eq('id', inviteId)
            .single();
            
        if (!invite) throw new Error("Invite not found");

        // Verify company relation and admin role
        const { data: member } = await supabase
            .from('company_members')
            .select('company_id, roles, companies(name)')
            .eq('user_id', user.id)
            .eq('company_id', invite.company_id)
            .eq('status', 'Active')
            .single();

        if (!member) throw new Error("Forbidden");

        // Check Role
        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('manager')) {
            throw new Error("You must be an admin or manager to manage invites.");
        }
        
        // Also check if they are part of companies array response in member
        const companyData = Array.isArray(member.companies) ? member.companies[0] : member.companies;
        const companyName = (companyData as any)?.name || 'SmartBench';
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
        const inviteUrl = `${siteUrl}/login?invite_email=${encodeURIComponent(invite.email)}`;

        await sendWorkerInvite({
            email: invite.email,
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

        // get the invite
        const { data: invite } = await supabase
            .from('company_invitations')
            .select('company_id, email')
            .eq('id', inviteId)
            .single();
            
        if (!invite) throw new Error("Invite not found");

        // Verify company relation and admin role
        const { data: member } = await supabase
            .from('company_members')
            .select('company_id, roles, companies(name)')
            .eq('user_id', user.id)
            .eq('company_id', invite.company_id)
            .eq('status', 'Active')
            .single();

        if (!member) throw new Error("Forbidden");

        // Check Role
        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('manager')) {
            throw new Error("You must be an admin or manager to manage invites.");
        }

        const adminSupabase = await createAdminClient();
        const { error } = await adminSupabase
            .from('company_invitations')
            .delete()
            .eq('id', inviteId);

        if (error) throw new Error(error.message);

        // Also clean up any 'Invited' company_members record for this user
        const { data: inviteUser } = await adminSupabase
            .from('users')
            .select('id')
            .ilike('email', invite.email.trim())
            .maybeSingle();

        if (inviteUser) {
            await adminSupabase
                .from('company_members')
                .delete()
                .eq('user_id', inviteUser.id)
                .eq('company_id', invite.company_id)
                .eq('status', 'Invited');
        }

        // Send cancellation email
        const companyData = Array.isArray(member.companies) ? member.companies[0] : member.companies;
        const companyName = (companyData as any)?.name || 'SmartBench';
        await sendInviteCancelledEmail(
            invite.email,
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

        // 3. Purge all related relational rows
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
            ...(userEmail ? [
                adminSupabase.from('company_invitations').delete().ilike('email', userEmail.trim())
            ] : [])
        ]);

        // 4. Delete from public.users table
        await adminSupabase
            .from('users')
            .delete()
            .eq('id', targetUserId);

        // 5. Delete permanently from Supabase Auth (auth.users)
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
