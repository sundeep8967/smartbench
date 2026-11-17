import { createAdminClient } from '@/lib/supabase/server';

export async function acceptInvite(userId: string, email: string, ipAddress?: string | null, userAgent?: string | null) {
    const adminSupabase = await createAdminClient();
    const normalizedEmail = (email || '').toLowerCase().trim();

    if (!userId || !normalizedEmail) return;

    // 1. Check for pending invitations for this email (regardless of expiry —
    //    expiry is informational; if the user clicked the link, we honour it)
    const { data: invitations } = await adminSupabase
        .from('company_invitations')
        .select('*')
        .ilike('email', normalizedEmail)
        .eq('status', 'pending');

    // Also check for any company_members record with status = 'Invited' for this user
    const { data: invitedMemberships } = await adminSupabase
        .from('company_members')
        .select('company_id, roles')
        .eq('user_id', userId)
        .eq('status', 'Invited');

    // 2. Single-company guard: if user already has an Active membership, skip all invites.
    // A user can only belong to one company.
    const { data: existingMembership } = await adminSupabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', userId)
        .eq('status', 'Active')
        .maybeSingle();

    if (existingMembership) {
        // Same company: user was re-invited. Just mark the invite accepted and move on.
        // The user_state reset on removal (deleteEmployeeAction) already handled the re-onboard gate.
        const isSameCompany = (invitations && invitations.length > 0 && invitations[0].company_id === existingMembership.company_id)
            || (invitedMemberships && invitedMemberships.length > 0 && invitedMemberships[0].company_id === existingMembership.company_id);

        if (!isSameCompany) {
            console.log(`User ${userId} already belongs to company ${existingMembership.company_id}. Skipping invite acceptance (single-company policy).`);
            return;
        }
        // Same company re-invite: mark all matching pending invitations as accepted, do not downgrade the membership.
        await adminSupabase
            .from('company_invitations')
            .update({ status: 'accepted' })
            .ilike('email', normalizedEmail)
            .eq('company_id', existingMembership.company_id)
            .eq('status', 'pending');

        if (invitations && invitations.length > 0) {
            const matchingInvite = invitations[0];

            // If an explicit full_name was provided on the invite, update it
            if (matchingInvite.full_name?.trim()) {
                const newName = matchingInvite.full_name.trim();
                await adminSupabase.from('users').update({ full_name: newName }).eq('id', userId);
                try {
                    const { data: userRes } = await adminSupabase.auth.admin.getUserById(userId);
                    const existingMeta = userRes?.user?.user_metadata || {};
                    await adminSupabase.auth.admin.updateUserById(userId, {
                        user_metadata: {
                            ...existingMeta,
                            full_name: newName,
                            name: newName,
                        }
                    });
                } catch (metaErr) {
                    console.warn("Could not update user metadata during re-invite acceptance:", metaErr);
                }
            }
        }
        console.log(`User ${userId} re-accepted invite for same company ${existingMembership.company_id}.`);
        return;
    }

    let targetCompanyId: string | null = null;
    let targetRole: string = 'worker';
    let inviteIdToAccept: string | null = null;
    let invitedBy: string | null = null;
    let invitedFullName: string | null = null;

    if (invitations && invitations.length > 0) {
        const invite = invitations[0];
        targetCompanyId = invite.company_id;
        targetRole = invite.role || 'worker';
        inviteIdToAccept = invite.id;
        invitedBy = invite.invited_by || null;
        invitedFullName = invite.full_name?.trim() || null;
    } else if (invitedMemberships && invitedMemberships.length > 0) {
        const membership = invitedMemberships[0];
        targetCompanyId = membership.company_id;
        const rawRole = Array.isArray(membership.roles) ? (membership.roles as any[])[0] : membership.roles;
        targetRole = String(rawRole || 'worker');
    }

    if (!targetCompanyId) {
        return; // No pending invites
    }

    const canonicalRole = (() => {
        const raw = targetRole.toLowerCase().trim();
        if (raw === 'admin' || raw === 'superadmin') return raw;
        if (raw === 'office manager' || raw === 'manager') return 'manager';
        if (raw === 'field supervisor' || raw === 'supervisor') return 'supervisor';
        if (raw === 'field worker' || raw === 'worker' || raw === 'employee') return 'worker';
        return 'worker';
    })();

    // a. Add to company_members as primary (only) membership with Active status
    const { error: memberError } = await adminSupabase
        .from('company_members')
        .upsert({
            user_id: userId,
            company_id: targetCompanyId,
            roles: [canonicalRole],
            status: 'Active',
        }, { onConflict: 'user_id, company_id' });

    if (memberError) {
        console.error(`Failed to add user ${userId} to company ${targetCompanyId}`, memberError);
        return;
    }

    // b. Update users table and auth metadata
    if (invitedFullName) {
        await adminSupabase
            .from('users')
            .update({ full_name: invitedFullName })
            .eq('id', userId);
    }

    try {
        const { data: userRes } = await adminSupabase.auth.admin.getUserById(userId);
        const existingMeta = userRes?.user?.user_metadata || {};

        await adminSupabase.auth.admin.updateUserById(userId, {
            user_metadata: {
                ...existingMeta,
                is_onboarded: true,
                company_id: targetCompanyId,
                role: canonicalRole,
                ...(invitedFullName ? { full_name: invitedFullName, name: invitedFullName } : {})
            }
        });
    } catch (metaErr) {
        console.warn("Could not update user metadata during invite acceptance:", metaErr);
    }

    // c. Log Legal.md Matrix Row 2 Agreement Acceptances (PP, CoC, WToU)
    const clientIp = ipAddress || 'unknown';
    const clientAgent = userAgent || 'unknown';
    const workerAgreementLogs = [
        {
            user_id: userId,
            agreement_type: 'WToU_Worker_Terms_of_Use',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
        {
            user_id: userId,
            agreement_type: 'Privacy_Policy',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
        {
            user_id: userId,
            agreement_type: 'Code_of_Conduct_AUP',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
    ];

    const { error: agreementError } = await adminSupabase
        .from('user_agreements')
        .insert(workerAgreementLogs);

    if (agreementError) {
        console.error('Failed to log Row 2 worker agreements to user_agreements:', agreementError);
    }

    // d. Mark invite as accepted in company_invitations
    if (inviteIdToAccept) {
        await adminSupabase
            .from('company_invitations')
            .update({ status: 'accepted' })
            .eq('id', inviteIdToAccept);
    }

    // Mark any other pending invites as expired
    await adminSupabase
        .from('company_invitations')
        .update({ status: 'expired' })
        .ilike('email', normalizedEmail)
        .eq('status', 'pending');

    console.log(`User ${userId} accepted invite for company ${targetCompanyId} as ${canonicalRole}`);

    // e. Notify the joining user
    await adminSupabase.from('notifications').insert({
        user_id: userId,
        title: 'Welcome to the Team!',
        message: `You have successfully joined the company.`,
        type: 'success',
        read: false
    });

    // e. Notify the inviter
    if (invitedBy) {
        const { data: userData } = await adminSupabase.from('users').select('full_name').eq('id', userId).maybeSingle();
        const joinerName = userData?.full_name || email;

        await adminSupabase.from('notifications').insert({
            user_id: invitedBy,
            title: 'New Team Member',
            message: `${joinerName} has accepted your invitation and joined the company.`,
            type: 'success',
            read: false,
            action_url: '/app/employees'
        });
    }
}
