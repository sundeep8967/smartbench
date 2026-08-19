import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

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

export async function POST(request: NextRequest) {
    const admin = await verifySuperAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const adminSupabase = await createAdminClient();
    const body = await request.json();
    const { data, mapping } = body;

    if (!Array.isArray(data)) {
        return NextResponse.json({ error: "Invalid data format" }, { status: 400 });
    }

    let insertedTrades = 0;
    let insertedRoles = 0;
    let insertedSpecialties = 0;
    let insertedCerts = 0;

    // Fetch existing data for deduplication
    const [{ data: existingTrades }, { data: existingRoles }, { data: existingSpecs }, { data: existingCerts }] = await Promise.all([
        adminSupabase.from('trades').select('id, name'),
        adminSupabase.from('roles').select('id, name, trade_id'),
        adminSupabase.from('specialties').select('id, name, role_id, trade_id'),
        adminSupabase.from('system_certifications').select('id, name, role_id, trade_id')
    ]);

    const tradesMap = new Map((existingTrades || []).map((t: any) => [t.name.toLowerCase(), t.id]));
    const rolesMap = new Map((existingRoles || []).map((r: any) => [`${r.trade_id}-${r.name.toLowerCase()}`, r.id]));
    const specsMap = new Map((existingSpecs || []).map((s: any) => [`${s.role_id}-${s.name.toLowerCase()}`, s.id]));
    const certsMap = new Map((existingCerts || []).map((c: any) => [`${c.role_id}-${c.name.toLowerCase()}`, c.id]));

    for (const row of data) {
        // 1. Trade
        const tradeName = mapping.trade ? row[mapping.trade]?.trim() : null;
        let tradeId = null;
        if (tradeName) {
            const tKey = tradeName.toLowerCase();
            if (tradesMap.has(tKey)) {
                tradeId = tradesMap.get(tKey);
            } else {
                const { data: newTrade } = await adminSupabase.from('trades').insert({ name: tradeName }).select().single();
                if (newTrade) {
                    tradeId = newTrade.id;
                    tradesMap.set(tKey, tradeId);
                    insertedTrades++;
                }
            }
        }

        // 2. Role
        const roleName = mapping.role ? row[mapping.role]?.trim() : null;
        let roleId = null;
        if (roleName && tradeId) {
            const rKey = `${tradeId}-${roleName.toLowerCase()}`;
            if (rolesMap.has(rKey)) {
                roleId = rolesMap.get(rKey);
            } else {
                const { data: newRole } = await adminSupabase.from('roles').insert({ name: roleName, trade_id: tradeId }).select().single();
                if (newRole) {
                    roleId = newRole.id;
                    rolesMap.set(rKey, roleId);
                    insertedRoles++;
                }
            }
        }

        // 3. Specialty
        const specName = mapping.specialty ? row[mapping.specialty]?.trim() : null;
        if (specName && tradeId && roleId) {
            const sKey = `${roleId}-${specName.toLowerCase()}`;
            if (!specsMap.has(sKey)) {
                const { data: newSpec } = await adminSupabase.from('specialties').insert({ name: specName, trade_id: tradeId, role_id: roleId }).select().single();
                if (newSpec) {
                    specsMap.set(sKey, newSpec.id);
                    insertedSpecialties++;
                }
            }
        }

        // 4. Certification
        const certName = mapping.certification ? row[mapping.certification]?.trim() : null;
        if (certName && tradeId && roleId) {
            const cKey = `${roleId}-${certName.toLowerCase()}`;
            if (!certsMap.has(cKey)) {
                const { data: newCert } = await adminSupabase.from('system_certifications').insert({ name: certName, trade_id: tradeId, role_id: roleId }).select().single();
                if (newCert) {
                    certsMap.set(cKey, newCert.id);
                    insertedCerts++;
                }
            }
        }
    }

    return NextResponse.json({ insertedTrades, insertedRoles, insertedSpecialties, insertedCerts });
}
