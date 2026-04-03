import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

// POST /api/marketplace/dm — send a direct message to a lending company admin
export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: member } = await supabase
        .from('company_members')
        .select('company_id, companies(name)')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const senderCompanyName = (member.companies as any)?.name || "A company";

    const { recipient_company_id, worker_id, message } = await request.json();

    if (!message?.trim()) {
        return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    // Resolve recipient_company_id from worker if not provided directly
    let resolvedRecipientCompanyId = recipient_company_id;

    if (!resolvedRecipientCompanyId && worker_id) {
        // Look up the worker's company via company_members
        const { data: workerMember } = await adminSupabase
            .from('company_members')
            .select('company_id')
            .eq('user_id', worker_id)
            .eq('status', 'Active')
            .maybeSingle();
        resolvedRecipientCompanyId = workerMember?.company_id || null;
    }

    if (!resolvedRecipientCompanyId) {
        return NextResponse.json({ error: "Could not determine recipient company. Please try again." }, { status: 400 });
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

    // ── Notify all admins/managers in the recipient company ──────────────────
    const { data: recipientAdmins } = await adminSupabase
        .from('company_members')
        .select('user_id, roles')
        .eq('company_id', resolvedRecipientCompanyId)
        .eq('status', 'Active');

    if (recipientAdmins && recipientAdmins.length > 0) {
        const notificationRows = recipientAdmins.map((admin: any) => ({
            user_id: admin.user_id,
            title: `New Inquiry from ${senderCompanyName}`,
            message: message.length > 100 ? message.slice(0, 100) + "…" : message,
            type: "info",
            read: false,
            action_url: "/dashboard/messages",
        }));

        await adminSupabase.from('notifications').insert(notificationRows);
    }

    return NextResponse.json({ success: true, dm });
}
