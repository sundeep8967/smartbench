import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

// GET /api/messages — fetch all messages for my company (both sent & received)
export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ messages: [], conversations: [] });

    const myCompanyId = member.company_id;

    // Fetch all messages related to my company
    const { data: messages, error } = await adminSupabase
        .from('direct_messages')
        .select('id, message, is_read, created_at, worker_id, sender_company_id, sender_user_id, recipient_company_id')
        .or(`recipient_company_id.eq.${myCompanyId},sender_company_id.eq.${myCompanyId}`)
        .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Collect all company IDs for name lookup
    const allCompanyIds = [...new Set([
        ...(messages || []).map((m: any) => m.sender_company_id),
        ...(messages || []).map((m: any) => m.recipient_company_id),
    ])];
    let companyMap: Record<string, string> = {};
    if (allCompanyIds.length > 0) {
        const { data: companies } = await adminSupabase
            .from('companies')
            .select('id, name')
            .in('id', allCompanyIds);
        companyMap = Object.fromEntries((companies || []).map((c: any) => [c.id, c.name]));
    }

    // Fetch sender user names
    const senderUserIds = [...new Set((messages || []).map((m: any) => m.sender_user_id))];
    let userMap: Record<string, string> = {};
    if (senderUserIds.length > 0) {
        const { data: users } = await adminSupabase
            .from('users')
            .select('id, full_name, email')
            .in('id', senderUserIds);
        userMap = Object.fromEntries((users || []).map((u: any) => [u.id, u.full_name || u.email]));
    }

    // Fetch worker names
    const workerIds = [...new Set((messages || []).filter((m: any) => m.worker_id).map((m: any) => m.worker_id))];
    let workerMap: Record<string, string> = {};
    if (workerIds.length > 0) {
        const { data: workers } = await adminSupabase
            .from('worker_profiles')
            .select('user_id, display_name')
            .in('user_id', workerIds);
        workerMap = Object.fromEntries((workers || []).map((w: any) => [w.user_id, w.display_name]));
    }

    const enriched = (messages || []).map((m: any) => ({
        ...m,
        is_mine: m.sender_company_id === myCompanyId,
        sender_company_name: companyMap[m.sender_company_id] || "Unknown",
        recipient_company_name: companyMap[m.recipient_company_id] || "Unknown",
        sender_user_name: userMap[m.sender_user_id] || "Unknown",
        worker_name: m.worker_id ? (workerMap[m.worker_id] || null) : null,
        other_company_id: m.sender_company_id === myCompanyId ? m.recipient_company_id : m.sender_company_id,
        other_company_name: m.sender_company_id === myCompanyId
            ? (companyMap[m.recipient_company_id] || "Unknown")
            : (companyMap[m.sender_company_id] || "Unknown"),
    }));

    // Group into conversations by other_company_id
    const convMap: Record<string, any> = {};
    for (const m of enriched) {
        const key = m.other_company_id;
        if (!convMap[key]) {
            convMap[key] = {
                other_company_id: key,
                other_company_name: m.other_company_name,
                last_message: m.message,
                last_message_at: m.created_at,
                unread_count: 0,
                messages: [],
            };
        }
        convMap[key].messages.push(m);
        if (!m.is_mine && !m.is_read) convMap[key].unread_count++;
    }

    const conversations = Object.values(convMap).sort((a: any, b: any) =>
        new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
    );

    // Total unread (only received messages)
    const totalUnread = enriched.filter((m: any) => !m.is_mine && !m.is_read).length;

    return NextResponse.json({ conversations, messages: enriched, my_company_id: myCompanyId, total_unread: totalUnread });
}

// PATCH /api/messages — mark messages as read
export async function PATCH(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const body = await request.json();
    const { message_id, mark_all, other_company_id } = body;

    if (mark_all || other_company_id) {
        let q = adminSupabase
            .from('direct_messages')
            .update({ is_read: true })
            .eq('recipient_company_id', member.company_id)
            .eq('is_read', false);
        if (other_company_id) q = q.eq('sender_company_id', other_company_id);
        await q;
    } else if (message_id) {
        await adminSupabase
            .from('direct_messages')
            .update({ is_read: true })
            .eq('id', message_id)
            .eq('recipient_company_id', member.company_id);
    }

    return NextResponse.json({ success: true });
}
