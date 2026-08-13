"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { sendWorkerInvite, sendInviteCancelledEmail } from "@/lib/services/mail";

export async function deleteEmployeeAction(userId: string) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) throw new Error("Unauthorized");

        // Verify company relation and admin role
        const { data: member } = await supabase
            .from('company_members')
        .select('company_id, roles')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .single();

    if (!member) throw new Error("Forbidden");

    // Check Role
    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager')) {
        throw new Error("You must be an admin or manager to remove employees.");
    }

    // Remove from company
        const adminSupabase = await createAdminClient();
        const { error } = await adminSupabase
            .from('company_members')
            .delete()
            .eq('user_id', userId)
            .eq('company_id', member.company_id);

        if (error) throw new Error(error.message);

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
