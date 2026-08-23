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

    // 2. Single-company guard: if user already has an Active membership, skip all invites.
    // A user can only belong to one company.
    const { data: existingMembership } = await adminSupabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', userId)
        .eq('status', 'Active')
        .maybeSingle();

    if (existingMembership) {
        console.log(`User ${userId} already belongs to company ${existingMembership.company_id}. Skipping invite acceptance (single-company policy).`);
        return;
    }

    // 3. Accept the first valid invite only (single-company: one membership max)
    const invite = invitations[0];
    const canonicalRole = (() => {
        const raw = (invite.role || 'worker').toLowerCase().trim();
        if (raw === 'admin' || raw === 'superadmin') return raw;
        if (raw === 'office manager' || raw === 'manager') return 'manager';
        if (raw === 'field supervisor' || raw === 'supervisor') return 'supervisor';
        if (raw === 'field worker' || raw === 'worker' || raw === 'employee') return 'worker';
        return 'worker';
    })();

    // a. Add to company_members as primary (only) membership
    const { error: memberError } = await adminSupabase
        .from('company_members')
        .upsert({
            user_id: userId,
            company_id: invite.company_id,
            roles: [canonicalRole],
            status: 'Active',
        }, { onConflict: 'user_id, company_id' });

    if (memberError) {
        console.error(`Failed to add user ${userId} to company ${invite.company_id}`, memberError);
        return;
    }

    // b. Update auth metadata
    try {
        const { data: userRes } = await adminSupabase.auth.admin.getUserById(userId);
        const existingMeta = userRes?.user?.user_metadata || {};

        await adminSupabase.auth.admin.updateUserById(userId, {
            user_metadata: {
                ...existingMeta,
                is_onboarded: true,
                company_id: invite.company_id,
                role: canonicalRole,
            }
        });
    } catch (metaErr) {
        console.warn("Could not update user metadata during invite acceptance:", metaErr);
    }

    // c. Mark invite as accepted (and expire any remaining pending invites for this user)
    await adminSupabase
        .from('company_invitations')
        .update({ status: 'accepted' })
        .eq('id', invite.id);

    // Mark any other pending invites as expired (can't join multiple companies)
    if (invitations.length > 1) {
        const otherIds = invitations.slice(1).map(i => i.id);
        await adminSupabase
            .from('company_invitations')
            .update({ status: 'expired' })
            .in('id', otherIds);
    }

    console.log(`User ${userId} accepted invite ${invite.id} for company ${invite.company_id} as ${canonicalRole}`);

    // d. Notify the joining user
    await adminSupabase.from('notifications').insert({
        user_id: userId,
        title: 'Welcome to the Team!',
        message: `You have successfully joined the company.`,
        type: 'success',
        read: false
    });

    // e. Notify the inviter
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
