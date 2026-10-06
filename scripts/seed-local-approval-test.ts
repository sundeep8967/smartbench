import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// 1. Read environment config
const envPath = path.join(process.cwd(), '.env');
const envContent = fs.readFileSync(envPath, 'utf-8');
const env: Record<string, string> = {};
envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
        const idx = trimmed.indexOf('=');
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        env[key] = val;
    }
});

const adminSupabase = createClient(env['NEXT_PUBLIC_SUPABASE_URL'], env['SUPABASE_SERVICE_ROLE_KEY']);

async function seedLocalApprovalTestData() {
    console.log('=== SEEDING LOCAL APPROVAL TEST DATA ===');

    const heatherId = 'ec6a1a25-4df2-4071-b505-aadac085b801'; // Heather Wegier
    const peterUserId = '3485488e-bc2d-49c7-9a58-3485380fc5f8'; // Peter Wegier
    const sundeepUserId = 'd80065c5-330a-4bee-83e9-1c844aad0b76'; // sundeep 8967
    const paulId = '8d86c332-ee3b-4487-8922-447e995aec19'; // Paul Hello

    const peterCoId = '3a44ce38-781b-48fe-b286-8a254ee42dc6'; // Peter Construction (Lender)
    const piotrCoId = '4983a48a-6ee4-4086-8339-95a8b65d8182'; // Piotr Construction LLC (Borrower)

    // 1. Ensure Company Names
    console.log('1. Setting up companies...');
    await adminSupabase.from('companies').upsert([
        {
            id: peterCoId,
            name: 'Peter Construction',
            timezone: 'America/Chicago',
            business_hours_start: '07:00:00',
            business_hours_end: '17:00:00'
        },
        {
            id: piotrCoId,
            name: 'Piotr Construction LLC',
            timezone: 'America/Chicago',
            business_hours_start: '07:00:00',
            business_hours_end: '17:00:00'
        }
    ]);

    // 2. Ensure Memberships (Grant admin + worker so user can test as both Lender Admin and Dispatched Worker)
    console.log('2. Configuring company memberships...');
    // Heather -> Peter Construction (Worker + Admin for Dual-Capacity testing)
    await adminSupabase.from('company_members').delete().eq('user_id', heatherId);
    await adminSupabase.from('company_members').insert({
        user_id: heatherId,
        company_id: peterCoId,
        roles: ['admin', 'worker'],
        status: 'Active'
    });

    // Peter -> Peter Construction (Admin)
    await adminSupabase.from('company_members').delete().eq('user_id', peterUserId);
    await adminSupabase.from('company_members').insert({
        user_id: peterUserId,
        company_id: peterCoId,
        roles: ['admin', 'superadmin'],
        status: 'Active'
    });

    // Sundeep -> Piotr Construction LLC (Admin) & Peter Construction (Admin for easy local testing)
    await adminSupabase.from('company_members').delete().eq('user_id', sundeepUserId);
    await adminSupabase.from('company_members').insert([
        {
            user_id: sundeepUserId,
            company_id: piotrCoId,
            roles: ['admin', 'superadmin'],
            status: 'Active'
        },
        {
            user_id: sundeepUserId,
            company_id: peterCoId,
            roles: ['admin', 'worker'],
            status: 'Active'
        }
    ]);

    // 3. Ensure "Wegier Kitchen" Project under Piotr Construction LLC
    console.log('3. Setting up "Wegier Kitchen" project...');
    const wegierProjectId = 'bad1f390-b291-4a44-9dd4-fcbccd53a15c';
    await adminSupabase.from('projects').upsert({
        id: wegierProjectId,
        company_id: piotrCoId,
        name: 'Wegier Kitchen',
        address: '17450 Gerdine Path, Lakeville, MN 55044',
        city: 'Lakeville',
        state: 'Minnesota',
        zip: '55044',
        timezone: 'America/Chicago',
        daily_start_time: '07:00:00',
        meeting_location_type: 'Front of House'
    });

    // 4. Create Today's Dates
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const tomorrowStr = new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const slaDeadline10Mins = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const slaDeadline20Mins = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const earliestStartAtIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    // 5. Seed Target Booking 1: Pending Same-Day 4-Hour Shift Booking (#5a9c1eae)
    console.log('4. Seeding Pending Same-Day 4-Hour Booking (#5a9c1eae)...');
    const booking1Id = '5a9c1eae-b291-4a44-9dd4-fcbccd53a15c';
    await adminSupabase.from('user_agreements').delete().eq('booking_id', booking1Id);
    await adminSupabase.from('bookings').delete().eq('id', booking1Id);

    const { error: b1Err } = await adminSupabase.from('bookings').insert({
        id: booking1Id,
        project_id: wegierProjectId,
        borrower_company_id: piotrCoId,
        lender_company_id: peterCoId,
        worker_id: heatherId,
        booking_type: 'Same-Day',
        start_date: todayStr,
        end_date: todayStr,
        shift_start_time: '10:00:00',
        shift_end_time: '14:00:00',
        earliest_start_at: earliestStartAtIso,
        sla_type: 'SAME_DAY_EMERGENCY',
        sla_deadline_at: slaDeadline10Mins,
        status: 'Pending',
        payment_type: 'Credit Card',
        currency_code: 'USD',
        total_amount: 26000, // $260.00
        service_fee_amount: 2600,
        worker_payout_amount: 23400,
        marketplace_hourly_rate: 65,
        hired_role: 'Journeyman Plumber',
        insurance_status: 'verified',
        coi_verified_at: null,
        coi_verified_by_user_id: null
    });
    if (b1Err) console.error('Booking 1 Insert Error:', b1Err);
    else console.log('✓ Booking 1 inserted successfully');

    // 6. Seed Target Booking 2: Pre-Confirmed Booking (#0234f9e8) to verify "✓ Accepted" badge
    console.log('5. Seeding Pre-Confirmed Booking (#0234f9e8)...');
    const booking2Id = '0234f9e8-b291-4a44-9dd4-fcbccd53a15c';
    await adminSupabase.from('user_agreements').delete().eq('booking_id', booking2Id);
    await adminSupabase.from('bookings').delete().eq('id', booking2Id);

    const { error: b2Err } = await adminSupabase.from('bookings').insert({
        id: booking2Id,
        project_id: wegierProjectId,
        borrower_company_id: piotrCoId,
        lender_company_id: peterCoId,
        worker_id: heatherId,
        booking_type: 'Same-Day',
        start_date: todayStr,
        end_date: todayStr,
        shift_start_time: '08:00:00',
        shift_end_time: '12:00:00',
        earliest_start_at: earliestStartAtIso,
        sla_type: 'SAME_DAY_EMERGENCY',
        sla_deadline_at: slaDeadline10Mins,
        status: 'Confirmed',
        payment_type: 'Credit Card',
        currency_code: 'USD',
        total_amount: 26000,
        service_fee_amount: 2600,
        worker_payout_amount: 23400,
        marketplace_hourly_rate: 65,
        hired_role: 'Journeyman Plumber',
        insurance_status: 'verified',
        coi_verified_at: new Date().toISOString(),
        coi_verified_by_user_id: heatherId
    });
    if (b2Err) console.error('Booking 2 Insert Error:', b2Err);
    else console.log('✓ Booking 2 inserted successfully');

    // Insert Row 10 Worker Acceptance for Booking 2
    await adminSupabase.from('user_agreements').insert({
        user_id: heatherId,
        agreement_type: `Legal_Matrix_Row_10_Worker_Acceptance_Booking_${booking2Id}`,
        timestamp: new Date().toISOString(),
        typed_name: 'Heather Wegier',
        signer_role: 'WORKER',
        company_id: peterCoId,
        booking_id: booking2Id,
        document_version: 'v1.0'
    });

    // 7. Seed Target Booking 3: Pending Long-Term Booking (#7b2c9a10) for comparison
    console.log('6. Seeding Comparison Long-Term Booking (#7b2c9a10)...');
    const booking3Id = '7b2c9a10-b291-4a44-9dd4-fcbccd53a15c';
    await adminSupabase.from('user_agreements').delete().eq('booking_id', booking3Id);
    await adminSupabase.from('bookings').delete().eq('id', booking3Id);

    const { error: b3Err } = await adminSupabase.from('bookings').insert({
        id: booking3Id,
        project_id: wegierProjectId,
        borrower_company_id: piotrCoId,
        lender_company_id: peterCoId,
        worker_id: paulId,
        booking_type: 'Long-Term',
        start_date: tomorrowStr,
        end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        shift_start_time: '07:00:00',
        shift_end_time: '15:30:00',
        termination_notice_days: 3,
        sla_type: 'STANDARD',
        sla_deadline_at: slaDeadline20Mins,
        status: 'Pending',
        payment_type: 'Credit Card',
        currency_code: 'USD',
        total_amount: 800000,
        service_fee_amount: 80000,
        worker_payout_amount: 720000,
        marketplace_hourly_rate: 40,
        hired_role: 'Finish Carpenter',
        insurance_status: 'verified',
        coi_verified_at: null,
        coi_verified_by_user_id: null
    });
    if (b3Err) console.error('Booking 3 Insert Error:', b3Err);
    else console.log('✓ Booking 3 inserted successfully');

    console.log('\n=== TEST DATA SEEDED SUCCESSFULLY ===');
    console.log('1. Pending Same-Day 4-hr Booking ID: 5a9c1eae-b291-4a44-9dd4-fcbccd53a15c');
    console.log('2. Confirmed Dual-Capacity Booking ID: 0234f9e8-b291-4a44-9dd4-fcbccd53a15c');
    console.log('3. Long-Term Comparison Booking ID: 7b2c9a10-b291-4a44-9dd4-fcbccd53a15c');
}

seedLocalApprovalTestData().catch(console.error);
