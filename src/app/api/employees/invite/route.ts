
import { NextRequest, NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { sendWorkerInvite } from '@/lib/services/mail';
import { getCurrentUserRole } from '@/lib/auth/rbac';
import { getBaseUrl } from '@/lib/utils';
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const body = await request.json();

        // Normalize input: accepts { emails: string[] } OR { email: string }
        const emails: string[] = body.emails || (body.email ? [body.email] : []);
        const rawFullName = body.fullName || body.full_name || '';
        const inviteFullName = typeof rawFullName === 'string' ? rawFullName.trim() : '';
        const rawRole = body.role || 'worker';
        const role = typeof rawRole === 'string' ? rawRole.toLowerCase() : 'worker';
        const normalizedRoleToAssign = role === 'field worker' || role === 'employee' ? 'worker' : role;

        if (normalizedRoleToAssign === 'member') {
            return NextResponse.json(
                { error: "The 'member' role is currently disabled for new invitations." },
                { status: 400 }
            );
        }

        if (emails.length === 0) {
            return NextResponse.json({ error: 'No emails provided' }, { status: 400 });
        }

        // 1. Auth & RBAC Check
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // 2. Get Admin's Company Context
        const adminMember = await getTenantContext(supabase, user.id);

        if (!adminMember) {
            return NextResponse.json({ error: 'Admin is not part of an active company' }, { status: 400 });
        }

        const companyId = adminMember.company_id;

        // Fetch company name separately (getTenantContext doesn't include the companies join)
        const { data: companyData } = await adminSupabase
            .from('companies')
            .select('name')
            .eq('id', companyId)
            .maybeSingle();
        const companyName = companyData?.name || 'SmartBench';

        // Ensure user is Admin or Manager or SuperAdmin
        const rawRoles: string[] = Array.isArray(adminMember.roles)
            ? (adminMember.roles as any[]).map((r: any) => String(r))
            : typeof adminMember.roles === 'string'
            ? [adminMember.roles]
            : [];
        const normalizedUserRoles = rawRoles.map((r: string) => r.toLowerCase());
        const isAdminOrManager = normalizedUserRoles.includes('admin') || normalizedUserRoles.includes('manager') || normalizedUserRoles.includes('superadmin');

        if (!isAdminOrManager) {
            return NextResponse.json({ error: 'Forbidden: Insufficient permissions' }, { status: 403 });
        }

        // Privilege Escalation Prevention: Only Admins and Superadmins can invite new Admins or Superadmins
        const isCallerAdmin = normalizedUserRoles.includes('admin') || normalizedUserRoles.includes('superadmin');
        if ((normalizedRoleToAssign === 'admin' || normalizedRoleToAssign === 'superadmin') && !isCallerAdmin) {
            return NextResponse.json({ error: 'Forbidden: Only company admins can invite admin users' }, { status: 403 });
        }

        const results = [];

        // 3. Process each email
        for (const email of emails) {
            try {
                const normalizedEmail = email.toLowerCase().trim();
                // Check if user exists
                const { data: existingUser } = await adminSupabase
                    .from('users')
                    .select('id')
                    .ilike('email', normalizedEmail)
                    .maybeSingle();

                if (existingUser) {
                    // Check if user already has an active membership (single-company policy)
                    const { data: existingMembership } = await adminSupabase
                        .from('company_members')
                        .select('company_id')
                        .eq('user_id', existingUser.id)
                        .eq('status', 'Active')
                        .maybeSingle();

                    if (existingMembership) {
                        results.push({
                            email,
                            status: 'error',
                            success: false,
                            error: 'This user is currently an active member of another company. They must leave their current company before they can join your team.'
                        });
                        continue;
                    }

                    // If full_name is provided, update existing user record as well
                    if (inviteFullName) {
                        await adminSupabase
                            .from('users')
                            .update({ full_name: inviteFullName })
                            .eq('id', existingUser.id);

                        try {
                            const { data: authUserRes } = await adminSupabase.auth.admin.getUserById(existingUser.id);
                            const currentMeta = authUserRes?.user?.user_metadata || {};
                            await adminSupabase.auth.admin.updateUserById(existingUser.id, {
                                user_metadata: {
                                    ...currentMeta,
                                    full_name: inviteFullName,
                                    name: inviteFullName,
                                }
                            });
                        } catch (metaErr) {
                            console.warn("Could not update auth metadata for existing user invite:", metaErr);
                        }
                    }

                    // User exists: Add to company_members in 'Invited' state
                    const { error: memberError } = await adminSupabase
                        .from('company_members')
                        .upsert({
                            user_id: existingUser.id,
                            company_id: companyId,
                            roles: [normalizedRoleToAssign],
                            status: 'Invited'
                        }, { onConflict: 'user_id, company_id' });

                    if (memberError) throw memberError;

                    // Ensure pending invitation record exists; always refresh expires_at on re-invite
                    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
                    const { error: inviteError } = await adminSupabase
                        .from('company_invitations')
                        .upsert({
                            company_id: companyId,
                            email: normalizedEmail,
                            role: normalizedRoleToAssign,
                            status: 'pending',
                            invited_by: user.id,
                            expires_at: newExpiresAt,
                            ...(inviteFullName ? { full_name: inviteFullName } : {})
                        }, { onConflict: 'company_id, email' });

                    if (inviteError) throw inviteError;
                } else {
                    // User does not exist: Add to company_invitations with fresh expiry
                    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
                    const { error: inviteError } = await adminSupabase
                        .from('company_invitations')
                        .upsert({
                            company_id: companyId,
                            email: normalizedEmail,
                            role: normalizedRoleToAssign,
                            status: 'pending',
                            invited_by: user.id,
                            expires_at: newExpiresAt,
                            ...(inviteFullName ? { full_name: inviteFullName } : {})
                        }, { onConflict: 'company_id, email' });

                    if (inviteError) throw inviteError;
                }

                const siteUrl = getBaseUrl(request);
                const inviteUrl = `${siteUrl}/login?invite_email=${encodeURIComponent(email)}`;

                await sendWorkerInvite({
                    email,
                    inviteUrl,
                    companyName,
                    inviterName: user.user_metadata?.full_name || 'An Admin'
                });

                results.push({ email, status: 'sent', inviteUrl });

            } catch (innerError: any) {
                console.error(`Failed to invite ${email}:`, innerError);
                results.push({ email, status: 'error', error: innerError.message });
            }
        }

        // Check if any errors occurred
        const allErrors = results.every(r => r.status === 'error');
        if (allErrors && results.length > 0) {
            return NextResponse.json({ error: results[0].error || 'Failed to send invitation', results }, { status: 400 });
        }

        // Return inviteUrls to client if SendGrid is mocked to allow local/dev testing
        const isMocked = !process.env.SENDGRID_API_KEY || process.env.SENDGRID_API_KEY.includes('your_sendgrid') || process.env.SENDGRID_API_KEY.includes('SG.pqofm');

        return NextResponse.json({ 
            message: 'Invitation sent successfully',
            success: true,
            results: isMocked ? results : results.map(r => ({ ...r, inviteUrl: undefined }))
        });

    } catch (error: any) {
        console.error('Bulk Invite Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
