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

    return { user };
}

/** Split a cell value by pipe (|), comma (,), semicolon (;), or newline (\n), trimming whitespace and ignoring empty entries. */
function splitDelimited(raw: string | undefined): string[] {
    if (!raw) return [];
    // If it contains pipe, prioritize pipe; else split by comma/semicolon/newline
    const delimiter = raw.includes("|") ? "|" : raw.includes(";") ? ";" : raw.includes("\n") ? "\n" : ",";
    return raw.split(delimiter).map((s) => s.trim()).filter(Boolean);
}

export async function POST(request: NextRequest) {
    const admin = await verifySuperAdmin();
    if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const adminSupabase = await createAdminClient();
    const body = await request.json();
    const { data, mapping, credTierMap = {} } = body;

    if (!Array.isArray(data)) {
        return NextResponse.json({ error: "Invalid data format" }, { status: 400 });
    }

    let insertedTrades = 0;
    let insertedRoles = 0;
    let insertedSpecialties = 0;
    let insertedCerts = 0;
    let linkedRoleCerts = 0;
    let requiredCount = 0;
    let optionalCount = 0;

    // ── Pre-load existing rows for deduplication (in-memory maps keyed by normalized name) ──
    const [
        { data: existingTrades },
        { data: existingRoles },
        { data: existingSpecs },
        { data: existingCerts },
        { data: existingLinks },
    ] = await Promise.all([
        adminSupabase.from('trades').select('id, name'),
        adminSupabase.from('roles').select('id, name, trade_id'),
        adminSupabase.from('specialties').select('id, name, role_id, trade_id'),
        adminSupabase.from('system_certifications').select('id, name'),
        adminSupabase.from('role_certifications').select('role_id, system_certification_id'),
    ]);

    // Maps for O(1) lookups
    const tradesMap  = new Map<string, string>((existingTrades || []).map((t: any) => [t.name.toLowerCase(), t.id]));
    const rolesMap   = new Map<string, string>((existingRoles  || []).map((r: any) => [`${r.trade_id}::${r.name.toLowerCase()}`, r.id]));
    const specsMap   = new Map<string, string>((existingSpecs  || []).map((s: any) => [`${s.role_id}::${s.name.toLowerCase()}`, s.id]));
    // system_certifications has a UNIQUE(name) constraint — key by name alone
    const certsMap   = new Map<string, string>((existingCerts  || []).map((c: any) => [c.name.toLowerCase(), c.id]));
    // role_certifications has UNIQUE(role_id, system_certification_id)
    const linksSet   = new Set<string>((existingLinks || []).map((l: any) => `${l.role_id}::${l.system_certification_id}`));

    for (const row of data) {
        // ── 1. Trade ────────────────────────────────────────────────────────────
        const tradeName = mapping.trade ? row[mapping.trade]?.trim() : null;
        let tradeId: string | null = null;
        if (tradeName) {
            const tKey = tradeName.toLowerCase();
            if (tradesMap.has(tKey)) {
                tradeId = tradesMap.get(tKey)!;
            } else {
                const { data: newTrade } = await adminSupabase
                    .from('trades').insert({ name: tradeName }).select('id').single();
                if (newTrade) {
                    tradeId = newTrade.id;
                    tradesMap.set(tKey, tradeId);
                    insertedTrades++;
                }
            }
        }

        // ── 2. Role ─────────────────────────────────────────────────────────────
        const roleName = mapping.role ? row[mapping.role]?.trim() : null;
        let roleId: string | null = null;
        if (roleName && tradeId) {
            const rKey = `${tradeId}::${roleName.toLowerCase()}`;
            if (rolesMap.has(rKey)) {
                roleId = rolesMap.get(rKey)!;
            } else {
                const { data: newRole } = await adminSupabase
                    .from('roles').insert({ name: roleName, trade_id: tradeId }).select('id').single();
                if (newRole) {
                    roleId = newRole.id;
                    rolesMap.set(rKey, roleId);
                    insertedRoles++;
                }
            }
        }

        // ── 3. Specialties ─────────────────────────────────────────────────────
        // Each specialty is inserted as role-specific (role_id + trade_id).
        if (roleId && tradeId && mapping.specialty) {
            const specNames = splitDelimited(row[mapping.specialty]);
            for (const specName of specNames) {
                const sKey = `${roleId}::${specName.toLowerCase()}`;
                if (!specsMap.has(sKey)) {
                    const { data: newSpec } = await adminSupabase
                        .from('specialties')
                        .insert({ name: specName, trade_id: tradeId, role_id: roleId })
                        .select('id')
                        .single();
                    if (newSpec) {
                        specsMap.set(sKey, newSpec.id);
                        insertedSpecialties++;
                    }
                }
            }
        }

        // ── 4. Credentials — one pass per credential type ───────────────────────
        // We upsert the global catalog entry (system_certifications) with the correct
        // credential_type, then link it to the role.
        const CRED_COLUMNS: Array<{ key: string; type: string }> = [
            { key: 'license',       type: 'license' },
            { key: 'trade_cert',    type: 'trade_cert' },
            { key: 'training_cert', type: 'training_cert' },
            { key: 'equipment',     type: 'equipment' },
            { key: 'designation',   type: 'designation' },
        ];

        for (const { key, type } of CRED_COLUMNS) {
            const colHeader = (mapping as any)[key];
            if (!colHeader) continue;

            const certNames = splitDelimited(row[colHeader]);
            for (const certName of certNames) {
                const cKey = certName.toLowerCase();

                // 4a. Ensure the global catalog entry exists with the correct type
                let certId: string | null = certsMap.get(cKey) || null;
                if (!certId) {
                    const { data: newCert } = await adminSupabase
                        .from('system_certifications')
                        .insert({ name: certName, credential_type: type })
                        .select('id')
                        .single();
                    if (newCert) {
                        certId = newCert.id;
                        certsMap.set(cKey, certId);
                        insertedCerts++;
                    }
                }

                // 4b. Create or update the role → cert link if roleId is present
                if (certId && roleId) {
                    const lKey = `${roleId}::${certId}`;
                    const isNew = !linksSet.has(lKey);

                    // Look up role-specific compound key first, then fallback to global certName, then default to 'optional'
                    const specificKey = `${(tradeName || '').toLowerCase()}::${(roleName || '').toLowerCase()}::${certName.toLowerCase()}`;
                    const rawTier = (credTierMap as Record<string, string>)[specificKey]
                        || (credTierMap as Record<string, string>)[certName.toLowerCase()]
                        || 'optional';
                    const tier = (rawTier === 'required' || rawTier === 'regulatory') ? 'required' : 'optional';

                    const { error: linkErr } = await adminSupabase
                        .from('role_certifications')
                        .upsert(
                            { role_id: roleId, system_certification_id: certId, tier } as any,
                            { onConflict: 'role_id,system_certification_id' }
                        );
                    if (!linkErr) {
                        linksSet.add(lKey);
                        if (isNew) linkedRoleCerts++;
                        if (tier === 'required') requiredCount++;
                        else optionalCount++;
                    }
                }
            }
        }
    }

    return NextResponse.json({
        insertedTrades,
        insertedRoles,
        insertedSpecialties,
        insertedCerts,
        linkedRoleCerts,
        requiredCount,
        optionalCount,
        tierColumnFound: Object.keys(credTierMap).length > 0,
    });
}
