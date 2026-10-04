import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/services/mail";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

// POST /api/marketplace/dm — send a direct message to a lending company admin
export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const senderCompanyName = await supabase
        .from('companies')
        .select('name')
        .eq('id', member.company_id)
        .maybeSingle()
        .then(({ data }) => data?.name || 'A company');

    const { recipient_company_id, worker_id, message } = await request.json();

    if (!message?.trim()) {
        return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    // Resolve recipient_company_id from worker_id if not provided
    let resolvedRecipientCompanyId = recipient_company_id;
    if (!resolvedRecipientCompanyId && worker_id) {
        const { data: workerMember } = await adminSupabase
            .from('company_members')
            .select('company_id')
            .eq('user_id', worker_id)
            .eq('status', 'Active')
            .maybeSingle();
        resolvedRecipientCompanyId = workerMember?.company_id || null;

        // Fallback: Check worker_availability if not found directly in company_members
        if (!resolvedRecipientCompanyId) {
            const { data: workerAvail } = await adminSupabase
                .from('worker_availability')
                .select('company_id')
                .eq('worker_id', worker_id)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            resolvedRecipientCompanyId = workerAvail?.company_id || null;
        }
    }

    if (!resolvedRecipientCompanyId) {
        return NextResponse.json({ error: "Could not determine recipient company." }, { status: 400 });
    }

    // Insert the message
    const { data: dm, error } = await adminSupabase
        .from('direct_messages')
        .insert({
            sender_user_id: user.id,
            sender_company_id: member.company_id,
            recipient_company_id: resolvedRecipientCompanyId,
            worker_id: worker_id || null,
            message,
        })
        .select()
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // ── Notify admins/managers in recipient company (in-app + email) ──────────
    const { data: allMembers } = await adminSupabase
        .from('company_members')
        .select('user_id, roles')
        .eq('company_id', resolvedRecipientCompanyId)
        .eq('status', 'Active');

    // Only notify Admin, Manager, SuperAdmin — workers don't access the messages dashboard
    const recipientAdmins = (allMembers || []).filter((m: any) => {
        const roles = (m.roles as string[]) || [];
        return roles.some((r: string) => ['admin', 'manager', 'superadmin'].includes(r.toLowerCase()));
    });

    if (recipientAdmins && recipientAdmins.length > 0) {
        // In-app notifications
        const notificationRows = recipientAdmins.map((admin: any) => ({
            user_id: admin.user_id,
            title: `New message from ${senderCompanyName}`,
            message: message.length > 100 ? message.slice(0, 100) + "…" : message,
            type: "info",
            read: false,
            action_url: "/app/messages",
        }));
        await adminSupabase.from('notifications').insert(notificationRows);

        // Fetch email addresses for all recipient admins
        const recipientUserIds = recipientAdmins.map((a: any) => a.user_id);
        const { data: recipientUsers } = await adminSupabase
            .from('users')
            .select('id, email, full_name')
            .in('id', recipientUserIds);

        // Send email via active provider (SendGrid or Resend)
        if (recipientUsers && recipientUsers.length > 0) {
            const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://smartbench.app";
            try {
                const emailPromises = recipientUsers.map((recipient: any) =>
                    sendEmail({
                        to: recipient.email,
                        subject: `New message from ${senderCompanyName} on SmartBench`,
                        html: `
                            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #f9fafb; border-radius: 8px;">
                                <div style="background: #1e3a5f; padding: 20px 24px; border-radius: 8px 8px 0 0;">
                                    <h1 style="color: white; margin: 0; font-size: 20px;">SmartBench</h1>
                                </div>
                                <div style="background: white; padding: 24px; border-radius: 0 0 8px 8px; border: 1px solid #e5e7eb;">
                                    <p style="color: #374151; font-size: 15px; margin: 0 0 16px;">Hi ${recipient.full_name || "there"},</p>
                                    <p style="color: #374151; font-size: 15px; margin: 0 0 16px;">You have a new message from <strong>${senderCompanyName}</strong>:</p>
                                    <div style="background: #f3f4f6; border-left: 4px solid #1e3a5f; padding: 16px; border-radius: 4px; margin: 0 0 24px;">
                                        <p style="color: #111827; margin: 0; font-size: 15px; line-height: 1.6;">${message}</p>
                                    </div>
                                    <a href="${siteUrl}/app/messages" style="display: inline-block; background: #1e3a5f; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px;">View Message →</a>
                                    <p style="color: #9ca3af; font-size: 12px; margin: 24px 0 0;">This notification was sent from SmartBench.</p>
                                </div>
                            </div>
                        `,
                    }).catch(err => console.error("Email notification error (non-fatal):", err))
                );
                await Promise.all(emailPromises);
            } catch (emailErr) {
                console.error("Email notification error (non-fatal):", emailErr);
            }
        }
    }

    return NextResponse.json({ success: true, dm });
}
