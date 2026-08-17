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

const adminSupabase = createClient(env['NEXT_PUBLIC_SUPABASE_URL'], env['SUPABASE_SERVICE_ROLE_KEY']);

async function main() {
    console.log('Fetching trades, roles, and global system_certifications...');
    const [{ data: trades }, { data: roles }, { data: certs }] = await Promise.all([
        adminSupabase.from('trades').select('id, name'),
        adminSupabase.from('roles').select('id, name, trade_id'),
        adminSupabase.from('system_certifications').select('id, name, credential_type')
    ]);

    const tradeMap = new Map((trades || []).map((t: any) => [t.name.trim().toLowerCase(), t.id]));
    const roleMap = new Map((roles || []).map((r: any) => [`${r.trade_id}-${r.name.trim().toLowerCase()}`, r.id]));
    const certMap = new Map((certs || []).map((c: any) => [c.name.trim().toLowerCase(), c.id]));

    const csvContent = fs.readFileSync('Trades-Roles-Specialties.csv', 'utf-8');
    const parsed = Papa.parse(csvContent, { header: true, skipEmptyLines: false });
    const rows = parsed.data as any[];

    console.log(`Processing ${rows.length} CSV rows to map role_certifications...`);

    const roleCertLinks: any[] = [];
    const seenLinks = new Set<string>();

    let currentTradeId: string | null = null;

    for (const row of rows) {
        const tradeField = (row['TRADE'] || '').trim();
        const roleField = (row['ROLE'] || '').trim();
        const certField = (row['CERTIFICATIONS'] || '').trim();

        if (tradeField) {
            currentTradeId = tradeMap.get(tradeField.toLowerCase()) || null;
        }

        if (!currentTradeId || !roleField) continue;

        const roleKey = `${currentTradeId}-${roleField.toLowerCase()}`;
        const roleId = roleMap.get(roleKey);

        if (!roleId) continue;

        if (certField && certField.toUpperCase() !== 'NA') {
            const certList = certField.split(/[,|]/).map((c: string) => c.trim()).filter(Boolean);
            for (const cName of certList) {
                const certId = certMap.get(cName.toLowerCase());
                if (certId) {
                    const linkKey = `${roleId}-${certId}`;
                    if (!seenLinks.has(linkKey)) {
                        seenLinks.add(linkKey);
                        roleCertLinks.push({
                            role_id: roleId,
                            system_certification_id: certId
                        });
                    }
                }
            }
        }
    }

    console.log(`Inserting ${roleCertLinks.length} unique role_certifications relational links...`);

    for (let i = 0; i < roleCertLinks.length; i += 50) {
        const batch = roleCertLinks.slice(i, i + 50);
        const { error } = await adminSupabase.from('role_certifications').upsert(batch, { onConflict: 'role_id,system_certification_id' });
        if (error) console.error('Error inserting batch:', error.message);
    }

    console.log('✅ Successfully mapped all role_certifications relational links!');
}

main().catch(console.error);
