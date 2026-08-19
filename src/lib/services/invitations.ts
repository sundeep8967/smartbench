import { createClient, createAdminClient } from '@/lib/supabase/server';

export async function acceptInvite(userId: string, email: string) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();

    // 1. Check for pending invitations for this email
    const { data: invitations, error } = await supabase
        .from('company_invitations')
        .select('*')
        .eq('email', email)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString());

    if (error || !invitations || invitations.length === 0) {
        return; // No pending invites
    }

    // 2. Accept invites
    for (const invite of invitations) {
        const canonicalRole = (() => {
            const raw = (invite.role || 'worker').toLowerCase().trim();
            if (raw === 'admin' || raw === 'superadmin') return raw;
            if (raw === 'office manager' || raw === 'manager') return 'manager';
            if (raw === 'field supervisor' || raw === 'supervisor') return 'supervisor';
            if (raw === 'field worker' || raw === 'worker' || raw === 'employee') return 'worker';
            return 'worker';
        })();

        // Check if user already has an Active company membership (e.g. they own their own company)
        const { data: existingActive } = await adminSupabase
            .from('company_members')
            .select('company_id, roles')
            .eq('user_id', userId)
            .eq('status', 'Active')
            .maybeSingle();

        // If user already owns/manages a company, use 'Member' status for the new company
        // so their existing Active admin membership is preserved and all API routes keep working.
        // 'Member' = accepted worker in another company while still Admin of their own.
        const isAlreadyActiveAdmin = existingActive &&
            Array.isArray(existingActive.roles) &&
            existingActive.roles.some((r: any) =>
                ['admin', 'superadmin', 'manager', 'supervisor'].includes(String(r).toLowerCase())
            );
        const memberStatus = isAlreadyActiveAdmin ? 'Member' : 'Active';

        // a. Add to company_members
        const { error: memberError } = await adminSupabase
            .from('company_members')
            .upsert({
                user_id: userId,
                company_id: invite.company_id,
                roles: [canonicalRole],
                status: memberStatus,
            }, { onConflict: 'user_id, company_id' });

        if (memberError) {
            console.error(`Failed to add user ${userId} to company ${invite.company_id}`, memberError);
            continue;
        }

        // Set user as onboarded in Auth metadata so they aren't forced to Company Setup
        try {
            const { data: userRes } = await adminSupabase.auth.admin.getUserById(userId);
            const existingMeta = userRes?.user?.user_metadata || {};

            await adminSupabase.auth.admin.updateUserById(userId, {
                user_metadata: {
                    ...existingMeta,
                    is_onboarded: true,
                    // Preserve existing admin company; only set new company if they have none
                    company_id: existingMeta.company_id || invite.company_id,
                    role: isAlreadyActiveAdmin ? existingMeta.role : canonicalRole,
                }
            });
        } catch (metaErr) {
            console.warn("Could not update user metadata during invite acceptance:", metaErr);
        }

        // b. Mark invite as accepted
        await adminSupabase
            .from('company_invitations')
            .update({ status: 'accepted' })
            .eq('id', invite.id);

        console.log(`User ${userId} accepted invite ${invite.id} for company ${invite.company_id} as ${canonicalRole}`);

        // c. Notify the joining user
        await adminSupabase.from('notifications').insert({
            user_id: userId,
            title: 'Welcome to the Team!',
            message: `You have successfully joined the company.`,
            type: 'success',
            read: false
        });

        // d. Notify the inviter
        if (invite.invited_by) {
            const { data: userData } = await adminSupabase.from('users').select('full_name').eq('id', userId).maybeSingle();
            const joinerName = userData?.full_name || email;
            
            await adminSupabase.from('notifications').insert({
                user_id: invite.invited_by,
                title: 'New Team Member',
                message: `${joinerName} has accepted your invitation and joined the company.`,
                type: 'success',
                read: false,
                action_url: '/app/employees'
            });
        }
    }
}
