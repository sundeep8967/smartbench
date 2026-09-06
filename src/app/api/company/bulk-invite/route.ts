import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { sendWorkerInvite } from '@/lib/services/mail';
import { getBaseUrl } from '@/lib/utils';
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function POST(request: Request) {
    try {
        const supabase = await createClient();
        const supabaseAdmin = await createAdminClient();

        // Authenticate the current user (admin/manager)
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const { invites } = body; // Array of { email, firstName, lastName, role }

        if (!Array.isArray(invites) || invites.length === 0) {
            return NextResponse.json({ error: 'Invalid invite payload' }, { status: 400 });
        }

        // Verify current user has permission (Admin or Manager)
        const inviterMember = await getTenantContext(supabase, user.id);

        if (!inviterMember) {
            return NextResponse.json({ error: 'No active company membership found' }, { status: 403 });
        }

        const rawRoles = inviterMember.roles;
        const inviterRoles: string[] = Array.isArray(rawRoles)
            ? (rawRoles as string[])
            : typeof rawRoles === 'string'
            ? [rawRoles]
            : [];
        const normalizedRoles = inviterRoles.map(r => r.toLowerCase());
        const canInvite = normalizedRoles.some(r => ['admin', 'manager', 'superadmin'].includes(r));


        if (!canInvite) {
            return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
        }

        const companyId = inviterMember.company_id;
        const { data: companyData } = await supabase
            .from('companies')
            .select('name')
            .eq('id', companyId)
            .maybeSingle();
        const inviterCompanyName = companyData?.name || 'SmartBench';
        const results = [];

        for (const invite of invites) {
            try {
                // Enforce role assignment rules: Managers cannot invite Admins or other Managers
                const isManager = normalizedRoles.includes('manager') && !normalizedRoles.some(r => ['admin', 'superadmin'].includes(r));
                if (isManager && ['admin', 'manager'].includes(invite.role?.toLowerCase())) {

                    results.push({
                        email: invite.email,
                        status: 'failed',
                        error: 'Managers cannot invite other managers or admins',
                    });
                    continue;
                }

                const companyName = inviterCompanyName;

                const normalizedEmail = (invite.email || '').toLowerCase().trim();
                // Check if user exists
                const { data: existingUser } = await supabaseAdmin
                    .from('users')
                    .select('id')
                    .ilike('email', normalizedEmail)
                    .maybeSingle();

                const rawRole = (invite.role || 'worker').toLowerCase();
                const roleToAssign = rawRole === 'field worker' || rawRole === 'employee' ? 'worker' : rawRole;

                if (roleToAssign === 'member') {
                    results.push({
                        email: invite.email,
                        status: 'failed',
                        error: "The 'member' role is currently disabled for new invitations.",
                    });
                    continue;
                }

                if (existingUser) {
                    // Check if user already has an active membership (single-company policy)
                    const { data: existingMembership } = await supabaseAdmin
                        .from('company_members')
                        .select('company_id')
                        .eq('user_id', existingUser.id)
                        .eq('status', 'Active')
                        .maybeSingle();

                    if (existingMembership) {
                        results.push({
                            email: invite.email,
                            status: 'failed',
                            error: 'This user is currently an active member of another company. They must leave their current company before they can join your team.',
                        });
                        continue;
                    }

                    // User exists: Add to company_members in 'Invited' state
                    const { error: memberError } = await supabaseAdmin
                        .from('company_members')
                        .upsert({
                            user_id: existingUser.id,
                            company_id: companyId,
                            roles: [roleToAssign],
                            status: 'Invited'
                        }, { onConflict: 'user_id, company_id' });

                    if (memberError) throw memberError;

                    // Ensure pending invitation record exists for tracking and cancellation/resend
                    const { error: inviteError } = await supabaseAdmin
                        .from('company_invitations')
                        .upsert({
                            company_id: companyId,
                            email: normalizedEmail,
                            role: roleToAssign,
                            status: 'pending',
                            invited_by: user.id
                        }, { onConflict: 'company_id, email' });

                    if (inviteError) throw inviteError;
                } else {
                    // User does not exist: Add to company_invitations
                    const { error: inviteError } = await supabaseAdmin
                        .from('company_invitations')
                        .upsert({
                            company_id: companyId,
                            email: normalizedEmail,
                            role: roleToAssign,
                            status: 'pending',
                            invited_by: user.id
                        }, { onConflict: 'company_id, email' });

                    if (inviteError) throw inviteError;
                }

                // 4. Send Custom SendGrid Email
                const siteUrl = getBaseUrl(request);
                const inviteUrl = `${siteUrl}/login?invite_email=${encodeURIComponent(invite.email)}`;
                await sendWorkerInvite({
                    email: invite.email,
                    inviteUrl,
                    companyName,
                    inviterName: user.user_metadata?.full_name || 'An Admin'
                });

                results.push({ email: invite.email, status: 'success' });
            } catch (err: any) {
                console.error(`Error inviting ${invite.email}:`, err);
                results.push({ email: invite.email, status: 'failed', error: err.message });
            }
        }

        const successCount = results.filter(r => r.status === 'success').length;
        const failedCount = results.filter(r => r.status === 'failed').length;

        if (successCount === 0 && failedCount > 0) {
            return NextResponse.json({
                error: results[0]?.error || 'Failed to send invitations',
                results
            }, { status: 400 });
        }

        return NextResponse.json({
            message: `Successfully invited ${successCount} worker${successCount !== 1 ? 's' : ''}.${failedCount > 0 ? ` ${failedCount} failed.` : ''}`,
            results,
            success: true
        });
    } catch (error: any) {
        console.error('Bulk invite error:', error);
        return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
    }
}
