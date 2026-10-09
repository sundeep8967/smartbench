import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Read environment config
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

async function seedSupervisorTestData() {
    console.log('=== SEEDING SUPERVISOR & TIMESHEET TEST DATA ===');

    const steveUserId = 'f268b88e-195f-43fa-9af1-abc5c382b017';   // Steve Johnson (Worker: hello.smartbench@gmail.com)
    const paulHUserId = '1d47abda-e359-4dbf-98bb-31dd07aca065';   // Paul H. (Supervisor: 1ms19cs057@gmail.com)
    const peterCoId = '3a44ce38-781b-48fe-b286-8a254ee42dc6';     // Peter Construction (Lender)
    const piotrCoId = '4983a48a-6ee4-4086-8339-95a8b65d8182';     // Piotr Construction LLC (Borrower)
    const wegierProjectId = 'bad1f390-b291-4a44-9dd4-fcbccd53a15c'; // Wegier Kitchen project

    // NOTE: Sundeep (sundeep8967@gmail.com) is NOT touched. Remains Admin in Peter Construction.

    // 1. Ensure Paul H. is a supervisor and admin for Piotr Construction LLC
    console.log('1. Setting Paul H. (1ms19cs057@gmail.com) as supervisor for Piotr Construction LLC...');
    await adminSupabase.from('company_members').upsert({
        user_id: paulHUserId,
        company_id: piotrCoId,
        roles: ['supervisor', 'admin'],
        status: 'Active'
    });

    // 2. Ensure Steve Johnson is active worker in Peter Construction
    console.log('2. Ensuring Steve Johnson (hello.smartbench@gmail.com) is active worker in Peter Construction...');
    await adminSupabase.from('company_members').upsert({
        user_id: steveUserId,
        company_id: peterCoId,
        roles: ['worker'],
        status: 'Active'
    });

    // 3. Ensure Project "Wegier Kitchen" belongs to Piotr Construction LLC
    console.log('3. Updating Wegier Kitchen project...');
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

    // Dates for active booking (today)
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const fourDaysAgoStr = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // 4. Create Active Booking #5a9c1eae
    console.log('4. Creating Active Booking #5a9c1eae...');
    const bookingId = '5a9c1eae-b291-4a44-9dd4-fcbccd53a15c';
    
    // Clear existing time entries and agreements for clean slate
    await adminSupabase.from('time_entries').delete().eq('booking_id', bookingId);
    await adminSupabase.from('user_agreements').delete().eq('booking_id', bookingId);
    await adminSupabase.from('bookings').delete().eq('id', bookingId);

    const { error: bErr } = await adminSupabase.from('bookings').insert({
        id: bookingId,
        project_id: wegierProjectId,
        borrower_company_id: piotrCoId,
        lender_company_id: peterCoId,
        worker_id: steveUserId,
        booking_type: 'Short-Term',
        start_date: fourDaysAgoStr,
        end_date: todayStr,
        shift_start_time: '07:00:00',
        shift_end_time: '15:30:00',
        status: 'Confirmed',
        payment_type: 'Credit Card',
        currency_code: 'USD',
        total_amount: 64000, // $640.00
        service_fee_amount: 6400,
        worker_payout_amount: 57600,
        marketplace_hourly_rate: 40,
        hired_role: 'Finish Carpenter',
        insurance_status: 'verified',
        safety_orientation_confirmed: true
    });

    if (bErr) {
        console.error('Booking Insert Error:', bErr);
    } else {
        console.log('✓ Booking 5a9c1eae created as Confirmed (Active) with Steve Johnson');
    }

    // 5. Create Time Entries
    console.log('5. Creating Time Entries for testing...');
    
    // 5a. Completed shift from yesterday -> Pending supervisor verification
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    const pendingTimeEntryId = '11111111-2222-3333-4444-555555555555';
    
    const { error: te1Err } = await adminSupabase.from('time_entries').insert({
        id: pendingTimeEntryId,
        booking_id: bookingId,
        user_id: steveUserId,
        project_id: wegierProjectId,
        company_id: peterCoId,
        clock_in: `${yesterdayStr}T07:00:00Z`,
        clock_out: `${yesterdayStr}T15:30:00Z`,
        total_break_minutes: 30,
        status: 'Pending',
        gps_clock_in: { lat: 46.7294, lng: -94.6858 }
    });
    if (te1Err) console.error('Time entry 1 error:', te1Err);
    else console.log('✓ Seeded Yesterday Pending Timesheet (Steve Johnson, 8h)');

    // 5b. Currently Active Clocked-In Shift for Today (so supervisor sees Steve on-site right now)
    const activeTimeEntryId = '22222222-3333-4444-5555-666666666666';
    const clockInToday = new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(); // clocked in 3.5 hrs ago
    
    const { error: te2Err } = await adminSupabase.from('time_entries').insert({
        id: activeTimeEntryId,
        booking_id: bookingId,
        user_id: steveUserId,
        project_id: wegierProjectId,
        company_id: peterCoId,
        clock_in: clockInToday,
        clock_out: null,
        total_break_minutes: 0,
        status: 'Pending',
        gps_clock_in: { lat: 46.7294, lng: -94.6858 }
    });
    if (te2Err) console.error('Time entry 2 error:', te2Err);
    else console.log('✓ Seeded Today Active Shift (Steve Johnson, Clocked In 3.5 hrs ago)');

    console.log('\n=== TEST DATA READY ===');
    console.log('Supervisor Account to Test With:');
    console.log('- Email: 1ms19cs057@gmail.com (Paul H.)');
    console.log('- Company: Piotr Construction LLC');
    console.log('- Roles: supervisor, admin');
    console.log('\nDispatched Worker:');
    console.log('- Email: hello.smartbench@gmail.com (Steve Johnson)');
    console.log('- Home Company: Peter Construction');
    console.log('- Roles: worker');
    console.log('\nAdmin Account (UNTOUCHED):');
    console.log('- Email: sundeep8967@gmail.com (sundeep 8967)');
    console.log('- Roles: admin');
}

seedSupervisorTestData().catch(err => {
    console.error('Fatal error seeding test data:', err);
    process.exit(1);
});
