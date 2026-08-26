import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

async function verifyAdmin() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: memberData } = await supabase
        .from('company_members')
        .select('roles, company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active');
    const allRoles = (memberData || []).flatMap((m: any) => m.roles || []);
    const rolesLower = allRoles.map((r: string) => r.toLowerCase());
    if (!rolesLower.some(r => ['superadmin', 'admin', 'manager'].includes(r))) return null;
    return { user };
}

// GET /api/admin/credential-verification?status=pending
// Returns all worker credentials with the requested status
export async function GET(request: NextRequest) {
    const admin = await verifyAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "pending";

    const { data, error } = await db
        .from('worker_certifications')
        .select(`
            id,
            worker_id,
            custom_name,
            expiration_date,
            document_url,
            credential_type,
            cert_number,
            issuing_org,
            issue_date,
            verification_status,
            admin_note,
            verified_at,
            created_at,
            system_certifications(id, name, credential_type),
            users!worker_certifications_worker_id_fkey(full_name, email)
        `)
        .eq('verification_status', status)
        .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const normalized = (data || []).map((c: any) => ({
        id: c.id,
        worker_id: c.worker_id,
        worker_name: c.users?.full_name || 'Unknown Worker',
        worker_email: c.users?.email || '',
        name: c.system_certifications?.name || c.custom_name || 'Unnamed',
        credential_type: c.system_certifications?.credential_type || c.credential_type || 'training_cert',
        is_system: !!c.system_certifications,
        cert_number: c.cert_number,
        issuing_org: c.issuing_org,
        issue_date: c.issue_date,
        expiration_date: c.expiration_date,
        document_url: c.document_url,
        verification_status: c.verification_status,
        admin_note: c.admin_note,
        verified_at: c.verified_at,
        created_at: c.created_at,
    }));

    return NextResponse.json({ credentials: normalized });
}

// PATCH /api/admin/credential-verification
// Body: { id: string, action: 'approve' | 'reject', note?: string }
export async function PATCH(request: NextRequest) {
    const admin = await verifyAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await createAdminClient();
    const body = await request.json();
    const { id, action, note } = body;

    if (!id || !['approve', 'reject'].includes(action)) {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const updatePayload: any = {
        verification_status: action === 'approve' ? 'approved' : 'rejected',
        verified_at: new Date().toISOString(),
        verified_by: admin.user.id,
        admin_note: note || null,
    };

    // Keep legacy boolean in sync
    if (action === 'approve') updatePayload.verified = true;

    const { error } = await db
        .from('worker_certifications')
        .update(updatePayload)
        .eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
}
