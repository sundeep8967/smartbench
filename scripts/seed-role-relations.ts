import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import Papa from 'papaparse';

const envPath = path.join(process.cwd(), '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
const env: Record<string, string> = {};
envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
        const idx = trimmed.indexOf('=');
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        env[key] = val;
    }
});

const supabaseUrl = env['NEXT_PUBLIC_SUPABASE_URL'] || process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = env['SUPABASE_SERVICE_ROLE_KEY'] || process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminSupabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
    console.log('Fetching existing tables...');
    const [{ data: trades }, { data: roles }, { data: certs }, { data: existingSpecs }] = await Promise.all([
        adminSupabase.from('trades').select('id, name'),
        adminSupabase.from('roles').select('id, name, trade_id'),
        adminSupabase.from('system_certifications').select('id, name, credential_type'),
        adminSupabase.from('specialties').select('id, name, role_id')
    ]);

    const tradeMap = new Map((trades || []).map((t: any) => [t.name.trim().toLowerCase(), t.id]));
    const roleMap = new Map((roles || []).map((r: any) => [`${r.trade_id}-${r.name.trim().toLowerCase()}`, r.id]));
    const certMap = new Map((certs || []).map((c: any) => [c.name.trim().toLowerCase(), c]));

    const existingSpecSet = new Set((existingSpecs || []).map((s: any) => `${s.role_id}-${s.name.trim().toLowerCase()}`));

    const csvContent = fs.readFileSync('Trades-Roles-Specialties.csv', 'utf-8');
    const parsed = Papa.parse(csvContent, { header: true, skipEmptyLines: false });
    const rows = parsed.data as any[];

    console.log(`Parsed ${rows.length} CSV rows. Building bulk insert arrays...`);

    const newSpecialties: any[] = [];
    const newCertifications: any[] = [];

    let currentTradeId: string | null = null;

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

        if (!roleId) continue;

        // Specialties
        if (specField && specField.toUpperCase() !== 'NA') {
            const specList = specField.split(/[,|]/).map((s: string) => s.trim()).filter(Boolean);
            for (const sName of specList) {
                const sKey = `${roleId}-${sName.toLowerCase()}`;
                if (!existingSpecSet.has(sKey)) {
                    existingSpecSet.add(sKey);
                    newSpecialties.push({
                        name: sName,
                        trade_id: currentTradeId,
                        role_id: roleId
                    });
                }
            }
        }

        // Certifications
        if (certField && certField.toUpperCase() !== 'NA') {
            const certList = certField.split(/[,|]/).map((c: string) => c.trim()).filter(Boolean);
            for (const cName of certList) {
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

                const existingGlobal = certMap.get(cName.toLowerCase());

                newCertifications.push({
                    name: cName,
                    trade_id: currentTradeId,
                    role_id: roleId,
                    credential_type: existingGlobal?.credential_type || credType
                });
            }
        }
    }

    console.log(`Inserting ${newSpecialties.length} specialties and ${newCertifications.length} role certifications in batches...`);

    // Batch insert specialties (50 at a time)
    for (let i = 0; i < newSpecialties.length; i += 50) {
        const batch = newSpecialties.slice(i, i + 50);
        const { error } = await adminSupabase.from('specialties').insert(batch);
        if (error) console.error('Error inserting specialties batch:', error.message);
    }

    // Batch insert certifications (50 at a time)
    for (let i = 0; i < newCertifications.length; i += 50) {
        const batch = newCertifications.slice(i, i + 50);
        const { error } = await adminSupabase.from('system_certifications').insert(batch);
        if (error) console.error('Error inserting certifications batch:', error.message);
    }

    console.log('✅ All role specialties and certifications mapped successfully!');
}

main().catch(console.error);
