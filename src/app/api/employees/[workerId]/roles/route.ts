import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

// GET /api/employees/[workerId]/roles — get worker's primary and secondary roles
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ workerId: string }> }
) {
    const { workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Get the worker's roles with trade, role, and specialties
    const { data: workerRoles, error } = await adminSupabase
        .from('worker_roles')
        .select(`
            id,
            role_type,
            years_of_experience,
            average_rating,
            review_count,
            trade_id,
            role_id,
            trades(id, name),
            roles(id, name)
        `)
        .eq('worker_id', workerId)
        .order('role_type');

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Get specialties for each worker role
    const roleIds = (workerRoles || []).map(r => r.id);
    let roleSpecialties: any[] = [];
    if (roleIds.length > 0) {
        const { data: specs } = await adminSupabase
            .from('worker_role_specialties')
            .select(`
                worker_role_id,
                specialty_id,
                specialties(id, name)
            `)
            .in('worker_role_id', roleIds);
        roleSpecialties = specs || [];
    }

    // Merge specialties into roles
    const rolesWithSpecialties = (workerRoles || []).map(role => ({
        ...role,
        specialties: roleSpecialties
            .filter(s => s.worker_role_id === role.id)
            .map(s => s.specialties || { id: s.specialty_id, name: "" })
    }));

    const primaryRole = rolesWithSpecialties.find(r => r.role_type === 'primary') || null;
    const secondaryRoles = rolesWithSpecialties.filter(r => r.role_type === 'secondary');

    return NextResponse.json({ primaryRole, secondaryRoles });
}

// POST /api/employees/[workerId]/roles — add or update a worker role
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ workerId: string }> }
) {
    const { workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // If editing another worker, verify company membership access
    if (user.id !== workerId) {
        const requesterMember = await getTenantContext(supabase, user.id);

        if (!requesterMember) return NextResponse.json({ error: "No active company" }, { status: 403 });

        const { data: workerMember } = await adminSupabase
            .from('company_members')
            .select('company_id')
            .eq('user_id', workerId)
            .eq('company_id', requesterMember.company_id)
            .maybeSingle();

        if (!workerMember) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
    }

    const body = await request.json();
    const { action, role_type, trade_id, role_id, years_of_experience, specialty_ids, worker_role_id } = body;

    if (action === "add") {
        // If adding a primary role, check if one already exists
        if (role_type === 'primary') {
            const { data: existing } = await adminSupabase
                .from('worker_roles')
                .select('id')
                .eq('worker_id', workerId)
                .eq('role_type', 'primary')
                .maybeSingle();

            if (existing) {
                // Update existing primary role
                const { error: updateError } = await adminSupabase
                    .from('worker_roles')
                    .update({
                        trade_id,
                        role_id,
                        years_of_experience: years_of_experience || 0,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', existing.id);

                if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });

                // Update specialties
                await adminSupabase.from('worker_role_specialties').delete().eq('worker_role_id', existing.id);
                if (specialty_ids && specialty_ids.length > 0) {
                    await adminSupabase.from('worker_role_specialties').insert(
                        specialty_ids.map((sid: string) => ({ worker_role_id: existing.id, specialty_id: sid }))
                    );
                }

                return NextResponse.json({ success: true, id: existing.id });
            }
        }

        // Insert new role
        const { data: newRole, error: insertError } = await adminSupabase
            .from('worker_roles')
            .insert({
                worker_id: workerId,
                trade_id,
                role_id,
                role_type: role_type || 'secondary',
                years_of_experience: years_of_experience || 0
            })
            .select()
            .single();

        if (insertError) return NextResponse.json({ error: insertError.message }, { status: 400 });

        // Add specialties
        if (specialty_ids && specialty_ids.length > 0) {
            await adminSupabase.from('worker_role_specialties').insert(
                specialty_ids.map((sid: string) => ({ worker_role_id: newRole.id, specialty_id: sid }))
            );
        }

        // Section B Acknowledgment: Secondary-role Workers' Comp classification attestation (CToU §14)
        if (role_type === 'secondary' || !role_type) {
            const ipAddress = request.headers.get("x-forwarded-for")?.split(',')[0].trim() || "unknown";
            const userAgent = request.headers.get("user-agent") || "unknown";
            await adminSupabase.from('user_agreements').insert({
                user_id: user.id,
                agreement_type: `CToU_Secondary_Role_WC_Attestation_Worker_${workerId}_Role_${role_id}`,
                ip_address: ipAddress,
                user_agent: userAgent,
            });
        }

        return NextResponse.json({ success: true, id: newRole.id });
    }

    if (action === "update") {
        const { error } = await adminSupabase
            .from('worker_roles')
            .update({
                trade_id,
                role_id,
                years_of_experience: years_of_experience || 0,
                updated_at: new Date().toISOString()
            })
            .eq('id', worker_role_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });

        // Update specialties
        await adminSupabase.from('worker_role_specialties').delete().eq('worker_role_id', worker_role_id);
        if (specialty_ids && specialty_ids.length > 0) {
            await adminSupabase.from('worker_role_specialties').insert(
                specialty_ids.map((sid: string) => ({ worker_role_id: worker_role_id, specialty_id: sid }))
            );
        }

        return NextResponse.json({ success: true });
    }

    if (action === "delete") {
        const { error } = await adminSupabase
            .from('worker_roles')
            .delete()
            .eq('id', worker_role_id);

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
