import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

// Verify the requesting user is a SuperAdmin
async function verifySuperAdmin() {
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
    if (!rolesLower.includes('superadmin') && !rolesLower.includes('admin')) return null;

    return { user, companyMember: memberData?.[0] };
}

// GET /api/admin/trades — fetch all trades with their roles and specialties
export async function GET() {
    const admin = await verifySuperAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const adminSupabase = await createAdminClient();

    const { data: trades, error: tradesErr } = await adminSupabase
        .from('trades')
        .select('*')
        .order('is_favorite', { ascending: false })
        .order('display_order', { ascending: true, nullsFirst: false })
        .order('name', { ascending: true });

    if (tradesErr) return NextResponse.json({ error: tradesErr.message }, { status: 500 });

    const { data: roles, error: rolesErr } = await adminSupabase
        .from('roles')
        .select('*')
        .order('display_order', { ascending: true, nullsFirst: false });

    if (rolesErr) return NextResponse.json({ error: rolesErr.message }, { status: 500 });

    const { data: specialties, error: specErr } = await adminSupabase
        .from('specialties')
        .select('*')
        .order('display_order', { ascending: true, nullsFirst: false });

    if (specErr) return NextResponse.json({ error: specErr.message }, { status: 500 });

    const { data: certifications, error: certErr } = await adminSupabase
        .from('system_certifications')
        .select('*')
        .order('display_order', { ascending: true, nullsFirst: false })
        .order('name', { ascending: true });

    if (certErr) return NextResponse.json({ error: certErr.message }, { status: 500 });

    const { data: roleCertLinks, error: linkErr } = await adminSupabase
        .from('role_certifications')
        .select('id, role_id, system_certification_id, tier');

    if (linkErr) console.error("Error fetching role_certifications:", linkErr.message);

    return NextResponse.json({ 
        trades, 
        roles, 
        specialties, 
        certifications,
        roleCertLinks: roleCertLinks || []
    });
}

// POST /api/admin/trades — create or update trades, roles, specialties, certifications
export async function POST(request: NextRequest) {
    const admin = await verifySuperAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const adminSupabase = await createAdminClient();
    const body = await request.json();
    const { action, type, data } = body;

    // action: "create" | "update" | "delete" | "reorder" | "toggle_favorite"
    // type: "trade" | "role" | "specialty" | "certification"

    if (action === "create") {
        if (type === "trade") {
            const { data: result, error } = await adminSupabase
                .from('trades')
                .insert({ name: data.name, display_order: data.display_order || 0 })
                .select()
                .single();
            if (error) return NextResponse.json({ error: error.message }, { status: 400 });
            return NextResponse.json({ trade: result });
        }

        if (type === "role") {
            const { data: result, error } = await adminSupabase
                .from('roles')
                .insert({ trade_id: data.trade_id, name: data.name, display_order: data.display_order || 0 })
                .select()
                .single();
            if (error) return NextResponse.json({ error: error.message }, { status: 400 });
            return NextResponse.json({ role: result });
        }

        if (type === "specialty") {
            const { data: result, error } = await adminSupabase
                .from('specialties')
                .insert({ trade_id: data.trade_id, role_id: data.role_id, name: data.name })
                .select()
                .single();
            if (error) return NextResponse.json({ error: error.message }, { status: 400 });
            return NextResponse.json({ specialty: result });
        }

        if (type === "certification") {
            // 1. Upsert or find global certification
            const { data: existingCert } = await adminSupabase
                .from('system_certifications')
                .select('id')
                .ilike('name', data.name)
                .maybeSingle();

            let certId = existingCert?.id;

            if (!certId) {
                const { data: newCert, error } = await adminSupabase
                    .from('system_certifications')
                    .insert({ 
                        name: data.name,
                        credential_type: data.credential_type || 'training_cert'
                    })
                    .select()
                    .single();
                if (error) return NextResponse.json({ error: error.message }, { status: 400 });
                certId = newCert.id;
            }

            // 2. If role_id provided, create relational link in role_certifications
            if (data.role_id && certId) {
                await adminSupabase
                    .from('role_certifications')
                    .upsert({
                        role_id: data.role_id,
                        system_certification_id: certId,
                        tier: data.tier || 'optional',
                    } as any, { onConflict: 'role_id,system_certification_id' });
            }

            return NextResponse.json({ certification: { id: certId, name: data.name } });
        }
    }

    if (action === "unlink_role_certification") {
        const { error } = await adminSupabase
            .from('role_certifications')
            .delete()
            .eq('role_id', data.role_id)
            .eq('system_certification_id', data.system_certification_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    if (action === "update_tier") {
        // data.id = role_certifications.id, data.tier = new tier value
        const validTiers = ['required', 'optional'];
        if (!validTiers.includes(data.tier)) {
            return NextResponse.json({ error: "Invalid tier value" }, { status: 400 });
        }
        const { error } = await adminSupabase
            .from('role_certifications')
            .update({ tier: data.tier } as any)
            .eq('id', data.id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    if (action === "update") {
        const table = type === "trade" ? "trades"
            : type === "role" ? "roles"
            : type === "specialty" ? "specialties"
            : "system_certifications";

        const { error } = await adminSupabase
            .from(table)
            .update(data)
            .eq('id', data.id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    if (action === "delete") {
        const table = type === "trade" ? "trades"
            : type === "role" ? "roles"
            : type === "specialty" ? "specialties"
            : "system_certifications";

        const { error } = await adminSupabase
            .from(table)
            .update({ is_active: false })
            .eq('id', data.id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    if (action === "toggle_favorite" && type === "trade") {
        const { error } = await adminSupabase
            .from('trades')
            .update({ is_favorite: data.is_favorite } as any)
            .eq('id', data.id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    if (action === "reorder") {
        const table = type === "trade" ? "trades"
            : type === "role" ? "roles" 
            : type === "specialty" ? "specialties" 
            : "system_certifications";
        const itemsToUpdate = data.items; // array of { id, display_order }
        const updates = itemsToUpdate.map((item: any) => 
            adminSupabase.from(table).update({ display_order: item.display_order } as any).eq('id', item.id)
        );
        await Promise.all(updates);
        return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
