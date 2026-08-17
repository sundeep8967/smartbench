import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import fs from "fs";
import path from "path";
import Papa from "papaparse";

export async function GET() {
    try {
        const result = await mapCatalogRelations();
        return NextResponse.json({ success: true, ...result });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function mapCatalogRelations() {
    const adminSupabase = await createAdminClient();
    const csvPath = path.join(process.cwd(), "Trades-Roles-Specialties.csv");
    const csvContent = fs.readFileSync(csvPath, "utf-8");

    const parsed = Papa.parse(csvContent, { header: true, skipEmptyLines: false });
    const rows = parsed.data as any[];

    console.log(`Processing ${rows.length} CSV rows...`);

    // 1. Fetch current trades, roles, and certs
    const [{ data: trades }, { data: roles }, { data: certs }] = await Promise.all([
        adminSupabase.from('trades').select('id, name'),
        adminSupabase.from('roles').select('id, name, trade_id'),
        adminSupabase.from('system_certifications').select('id, name, credential_type')
    ]);

    const tradeMap = new Map((trades || []).map((t: any) => [t.name.trim().toLowerCase(), t.id]));
    const roleMap = new Map((roles || []).map((r: any) => [`${r.trade_id}-${r.name.trim().toLowerCase()}`, r.id]));
    const certMap = new Map((certs || []).map((c: any) => [c.name.trim().toLowerCase(), c]));

    let currentTradeId: string | null = null;
    let specialtiesCreated = 0;
    let certsCreatedOrUpdated = 0;

    for (const row of rows) {
        const tradeField = (row['TRADE'] || '').trim();
        const roleField = (row['ROLE'] || '').trim();
        const specField = (row['SPECIALTY'] || '').trim();
        const certField = (row['CERTIFICATIONS'] || '').trim();

        if (tradeField) {
            currentTradeId = tradeMap.get(tradeField.toLowerCase()) || null;
        }

        if (!currentTradeId || !roleField) continue;

        const roleKey = `${currentTradeId}-${roleField.toLowerCase()}`;
        const roleId = roleMap.get(roleKey);

        if (!roleId) {
            console.log(`Role not found: ${roleField} in trade ${currentTradeId}`);
            continue;
        }

        // Process Specialties
        if (specField && specField.toUpperCase() !== 'NA') {
            const specList = specField.split(/[,|]/).map((s: string) => s.trim()).filter(Boolean);
            for (const sName of specList) {
                // Check if already exists for this role
                const { data: existing } = await adminSupabase
                    .from('specialties')
                    .select('id')
                    .eq('role_id', roleId)
                    .ilike('name', sName)
                    .maybeSingle();

                if (!existing) {
                    await adminSupabase.from('specialties').insert({
                        name: sName,
                        trade_id: currentTradeId,
                        role_id: roleId,
                    });
                    specialtiesCreated++;
                }
            }
        }

        // Process Certifications
        if (certField && certField.toUpperCase() !== 'NA') {
            const certList = certField.split(/[,|]/).map((c: string) => c.trim()).filter(Boolean);
            for (const cName of certList) {
                // Determine credential type
                let credType = 'training_cert';
                const lower = cName.toLowerCase();
                if (lower.includes('license') || lower.includes('registration') || lower.includes('journeyworker') || lower.includes('journeyman') || lower.includes('master')) {
                    credType = 'license';
                } else if (lower.includes('nccco') || lower.includes('epa 608') || lower.includes('aws') || lower.includes('aci') || lower.includes('nwfa') || lower.includes('nate')) {
                    credType = 'trade_cert';
                } else if (lower.includes('competent person') || lower.includes('authorized employee') || lower.includes('supervisor')) {
                    credType = 'designation';
                } else if (lower.includes('skid steer') || lower.includes('excavator') || lower.includes('operator')) {
                    credType = 'equipment';
                }

                // Check if cert exists in global system_certifications
                const existingGlobal = certMap.get(cName.toLowerCase());

                // Check if cert is already mapped to this role
                const { data: existingRoleCert } = await adminSupabase
                    .from('system_certifications')
                    .select('id')
                    .eq('role_id', roleId)
                    .ilike('name', cName)
                    .maybeSingle();

                if (!existingRoleCert) {
                    await adminSupabase.from('system_certifications').insert({
                        name: cName,
                        trade_id: currentTradeId,
                        role_id: roleId,
                        credential_type: existingGlobal?.credential_type || credType
                    });
                    certsCreatedOrUpdated++;
                }
            }
        }
    }

    console.log(`Done! Created ${specialtiesCreated} specialties, ${certsCreatedOrUpdated} role certifications.`);
    return { specialtiesCreated, certsCreatedOrUpdated };
}
