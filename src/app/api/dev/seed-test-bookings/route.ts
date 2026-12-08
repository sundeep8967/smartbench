import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    if (process.env.NODE_ENV !== 'development') {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    try {
        const adminSupabase = await createAdminClient();

        const activeUserCompanyId = 'f12a6bb8-ab3b-42ad-971c-9b1702eb76f5';
        const otherCompanyId = 'f8db4a49-9d41-4ec7-8a95-f3ee64e61ec3';

        const borrowerCo = { id: activeUserCompanyId, name: "Apex Building Solutions LLC" };
        const lenderCo = { id: otherCompanyId, name: "Sundeep Construction LLC" };

        // 2. Fetch a project
        const { data: projects } = await adminSupabase
            .from('projects')
            .select('id, name, company_id')
            .limit(5);

        let projectId = projects?.[0]?.id;
        if (!projectId) {
            const { data: newProj } = await (adminSupabase
                .from('projects') as any)
                .insert({
                    company_id: borrowerCo.id,
                    name: "Reliability Test Site",
                    address: "100 Test St, Minneapolis, MN",
                })
                .select()
                .single();
            projectId = newProj?.id;
        }

        // 3. Find or Create Worker named "Bhavya"
        let { data: bhavyaWorker } = await adminSupabase
            .from('users')
            .select('id, full_name, email')
            .ilike('full_name', '%Bhavya%')
            .limit(1)
            .maybeSingle();

        if (!bhavyaWorker) {
            // Check if there is an existing worker whose name we can update to Bhavya, or create a new user
            const { data: existingUser } = await adminSupabase
                .from('users')
                .select('id, full_name, email')
                .limit(1)
                .single();

            if (existingUser) {
                await adminSupabase.from('users').update({ full_name: 'Bhavya' }).eq('id', existingUser.id);
                bhavyaWorker = { ...existingUser, full_name: 'Bhavya' };
            } else {
                const newId = crypto.randomUUID();
                const { data: newWorker } = await (adminSupabase
                    .from('users') as any)
                    .insert({
                        id: newId,
                        full_name: "Bhavya",
                        email: "bhavya@smartbench-test.com",
                        user_state: "Active",
                        is_active: true,
                    })
                    .select()
                    .single();
                bhavyaWorker = newWorker;
            }
        }

        const workerId = bhavyaWorker?.id;

        // Current dates
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const tomorrowStr = new Date(now.getTime() + 24 * 3600 * 1000).toISOString().split('T')[0];
        const nextWeekStr = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString().split('T')[0];

        // Shift start time: 2 hours ago today (guaranteed > 30 mins past start for No-Show test)
        const pastStartHour = Math.max(0, now.getHours() - 2);
        const shiftStartPast = `${String(pastStartHour).padStart(2, '0')}:00:00`;
        const shiftEndPast = `${String(Math.min(23, pastStartHour + 8)).padStart(2, '0')}:00:00`;

        // Create test bookings specifically for Bhavya across all scenarios:
        // 1) Pre-Shift Cancellation & Penalty Test (Confirmed future booking)
        // 2) Weather Waiver Pre-Shift Cancellation Test (Confirmed with weather flag)
        // 3) Mid-Shift Disruption / Early Departure Test (Active shift today)
        // 4) Worker No-Show & 4-Hour Contest Hold Test (Active shift started 2h ago, worker not clocked in)
        // 5) Trial Period Rejection Test (Active shift today)

        const testBookingsToInsert = [
            // Scenario 1: Pre-Shift Standard Cancellation Test
            {
                borrower_company_id: borrowerCo.id,
                lender_company_id: lenderCo.id,
                project_id: projectId,
                worker_id: workerId,
                status: 'confirmed',
                start_date: tomorrowStr,
                end_date: nextWeekStr,
                shift_start_time: '08:00:00',
                shift_end_time: '16:00:00',
                payment_type: 'Hourly',
                total_amount: 96000, // $960.00
                service_fee_amount: 4800,
                worker_payout_amount: 86400,
                insurance_status: 'Verified',
            },
            // Scenario 2: Pre-Shift Weather Cancellation Test (Weather Dependent)
            {
                borrower_company_id: borrowerCo.id,
                lender_company_id: lenderCo.id,
                project_id: projectId,
                worker_id: workerId,
                status: 'confirmed',
                start_date: tomorrowStr,
                end_date: tomorrowStr,
                shift_start_time: '07:00:00',
                shift_end_time: '15:00:00',
                payment_type: 'Hourly',
                total_amount: 32000,
                service_fee_amount: 1600,
                worker_payout_amount: 28800,
                insurance_status: 'Verified',
            },
            // Scenario 3: Mid-Shift Disruption / Early Departure (Active today)
            {
                borrower_company_id: borrowerCo.id,
                lender_company_id: lenderCo.id,
                project_id: projectId,
                worker_id: workerId,
                status: 'active',
                start_date: todayStr,
                end_date: tomorrowStr,
                shift_start_time: '07:00:00',
                shift_end_time: '15:00:00',
                payment_type: 'Hourly',
                total_amount: 96000,
                service_fee_amount: 4800,
                worker_payout_amount: 86400,
                insurance_status: 'Verified',
            },
            // Scenario 4: Worker No-Show & 4-Hour Contest Hold (Started 2h ago)
            {
                borrower_company_id: borrowerCo.id,
                lender_company_id: lenderCo.id,
                project_id: projectId,
                worker_id: workerId,
                status: 'active',
                start_date: todayStr,
                end_date: todayStr,
                shift_start_time: shiftStartPast,
                shift_end_time: shiftEndPast,
                payment_type: 'Hourly',
                total_amount: 32000, // $320.00
                service_fee_amount: 1600,
                worker_payout_amount: 28800,
                insurance_status: 'Verified',
            },
            // Scenario 5: Trial Period Rejection (Active, early shift)
            {
                borrower_company_id: borrowerCo.id,
                lender_company_id: lenderCo.id,
                project_id: projectId,
                worker_id: workerId,
                status: 'active',
                start_date: todayStr,
                end_date: tomorrowStr,
                shift_start_time: '09:00:00',
                shift_end_time: '17:00:00',
                payment_type: 'Hourly',
                total_amount: 64000,
                service_fee_amount: 3200,
                worker_payout_amount: 57600,
                insurance_status: 'Verified',
            }
        ];

        const { data: created, error: insertErr } = await (adminSupabase
            .from('bookings') as any)
            .insert(testBookingsToInsert)
            .select('id, status, total_amount, start_date, shift_start_time');

        if (insertErr) {
            return NextResponse.json({ error: "Failed to insert test bookings", details: insertErr }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            message: "Test bookings created successfully for worker Bhavya across all scenarios!",
            worker: bhavyaWorker?.full_name || "Bhavya",
            borrowerCompany: borrowerCo.name,
            lenderCompany: lenderCo.name,
            createdBookings: created
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
