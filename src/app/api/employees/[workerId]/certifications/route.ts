import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

// GET /api/employees/[workerId]/certifications — get worker's certifications
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ workerId: string }> }
) {
    const { workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: certifications, error } = await adminSupabase
        .from('worker_certifications')
        .select(`
            id,
            custom_name,
            expiration_date,
            document_url,
            system_certification_id,
            system_certifications(id, name),
            created_at
        `)
        .eq('worker_id', workerId)
        .order('created_at');

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Normalize to a simple shape
    const normalized = (certifications || []).map((c: any) => ({
        id: c.id,
        name: c.system_certifications?.name || c.custom_name || 'Unnamed',
        is_system: !!c.system_certification_id,
        system_certification_id: c.system_certification_id,
        expiration_date: c.expiration_date,
        document_url: c.document_url,
    }));

    return NextResponse.json({ certifications: normalized });
}

// POST /api/employees/[workerId]/certifications — add, update, or delete a certification
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ workerId: string }> }
) {
    const { workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Verify the user has access to this worker
    const { data: requesterMember } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!requesterMember) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const { data: workerMember } = await adminSupabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .maybeSingle();

    if (!workerMember && user.id !== workerId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { action, certification_id, system_certification_id, custom_name, expiration_date, document_url } = body;

    if (action === "add") {
        const { data: newCert, error } = await adminSupabase
            .from('worker_certifications')
            .insert({
                worker_id: workerId,
                system_certification_id: system_certification_id || null,
                custom_name: system_certification_id ? null : (custom_name || null),
                expiration_date: expiration_date || null,
                document_url: document_url || null,
            })
            .select()
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true, certification: newCert });
    }

    if (action === "update") {
        const updateData: any = { updated_at: new Date().toISOString() };
        if (expiration_date !== undefined) updateData.expiration_date = expiration_date || null;
        if (document_url !== undefined) updateData.document_url = document_url || null;
        if (custom_name !== undefined) updateData.custom_name = custom_name;

        const { error } = await adminSupabase
            .from('worker_certifications')
            .update(updateData)
            .eq('id', certification_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    if (action === "delete") {
        const { error } = await adminSupabase
            .from('worker_certifications')
            .delete()
            .eq('id', certification_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
