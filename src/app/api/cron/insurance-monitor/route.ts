import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { sendInsuranceExpiredEmail, sendInsuranceWarningEmail } from '@/lib/services/mail';

export async function GET(request: Request) {
    const supabaseAdmin = await createAdminClient();
    // 1. Verify cron secret (only Vercel cron should trigger this)
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.VERCEL_CRON_SECRET;
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return new NextResponse('Unauthorized', { status: 401 });
    }

    try {
        console.log("[Insurance Cron] Starting Daily Insurance Monitor");

        // --- HARD STOP (EXPIRING TODAY OR ALREADY EXPIRED) ---
        // Find active policies that expire today or earlier
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const { data: expiredPolicies, error: expiredError } = await supabaseAdmin
            .from('insurance_policies')
            .select('id, company_id, insurance_type, expiration_date')
            .eq('is_active', true)
            .lte('expiration_date', today.toISOString().split('T')[0]);

        if (expiredError) throw expiredError;

        if (expiredPolicies && expiredPolicies.length > 0) {
            console.log(`[Insurance Cron] Found ${expiredPolicies.length} expired policies.`);
            const expiredPolicyIds = expiredPolicies.map(p => p.id);
            const expiredCompanyIds = [...new Set(expiredPolicies.map(p => p.company_id))];

            // 1. Deactivate the expired policies
            await supabaseAdmin
                .from('insurance_policies')
                .update({ is_active: false })
                .in('id', expiredPolicyIds);

            // 2. Find any active bookings for these companies (where they are the lender)
            const { data: affectedBookings, error: bookingError } = await supabaseAdmin
                .from('bookings')
                .select('id, project_id, borrower_company_id, lender_company_id, worker_id, status')
                .in('lender_company_id', expiredCompanyIds)
                .in('status', ['Confirmed', 'Active', 'Payment_Paused_Dispute']);

            if (bookingError) throw bookingError;

            if (affectedBookings && affectedBookings.length > 0) {
                const bookingIds = affectedBookings.map(b => b.id);

                // 3. Update status = Suspended_Insurance
                await supabaseAdmin
                    .from('bookings')
                    .update({ status: 'Suspended_Insurance' })
                    .in('id', bookingIds);

                // 4. Create Critical Notifications
                for (const booking of affectedBookings) {
                    // Notify worker
                    await supabaseAdmin.from('notifications').insert([
                        {
                            user_id: booking.worker_id,
                            type: 'ACTION_REQUIRED',
                            title: 'CRITICAL: Insurance Expired',
                            message: 'Insurance Invalid. Work must stop immediately. Please clock out.',
                            reference_id: booking.id,
                            reference_type: 'Booking',
                            is_read: false
                        }
                    ]);
                }
                
                // 5. Notify admins/managers of affected companies to renew their policy
                const { data: adminMembers } = await supabaseAdmin
                    .from('company_members')
                    .select('user_id, company_id, users(full_name, email)')
                    .in('company_id', expiredCompanyIds)
                    .eq('status', 'Active')
                    .or('roles.cs.{admin},roles.cs.{manager},roles.cs.{superadmin}');

                if (adminMembers && adminMembers.length > 0) {
                    for (const expiredPolicy of expiredPolicies) {
                        const policyLabel = expiredPolicy.insurance_type === 'General_Liability'
                            ? 'General Liability'
                            : "Workers' Compensation";
                        const companyAdmins = adminMembers.filter(m => m.company_id === expiredPolicy.company_id);
                        for (const admin of companyAdmins) {
                            const adminUser = admin.users as any;
                            // In-app notification
                            await supabaseAdmin.from('notifications').insert({
                                user_id: admin.user_id,
                                type: 'ACTION_REQUIRED',
                                title: `Insurance Expired: ${policyLabel}`,
                                message: `Your ${policyLabel} policy expired on ${expiredPolicy.expiration_date}. Please renew it immediately to restore bookings.`,
                                reference_id: expiredPolicy.id,
                                reference_type: 'InsurancePolicy',
                                is_read: false
                            });
                            // Email notification
                            if (adminUser?.email) {
                                await sendInsuranceExpiredEmail({
                                    adminEmail: adminUser.email,
                                    adminName: adminUser.full_name || 'Administrator',
                                    policyLabel,
                                    expirationDate: expiredPolicy.expiration_date,
                                });
                            }
                        }
                    }
                    console.log(`[Insurance Cron] Notified ${adminMembers.length} admin/manager member(s) of expired policies.`);
                }
                console.log(`[Insurance Cron] Suspended ${bookingIds.length} bookings due to hard stop.`);
            }
        }

        // --- WARNINGS (14 DAYS and 7 DAYS) ---
        // notifyWarning: sends warning notifications with idempotency guard (dedup per policy per 2 days)
        const notifyWarning = async (policies: any[], days: number) => {
            if (!policies || policies.length === 0) return;
            const companyIds = [...new Set(policies.map((p: any) => p.company_id))];
            const { data: adminMembers } = await supabaseAdmin
                .from('company_members')
                .select('user_id, company_id, users(full_name, email)')
                .in('company_id', companyIds)
                .eq('status', 'Active')
                .or('roles.cs.{admin},roles.cs.{manager},roles.cs.{superadmin}');

            if (!adminMembers || adminMembers.length === 0) return;

            // Dedupe window: 2 days back to survive a single cron skip
            const dedupeWindow = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

            for (const policy of policies) {
                const policyLabel = policy.insurance_type === 'General_Liability'
                    ? 'General Liability'
                    : "Workers' Compensation";
                const policyExpiry = policy.expiration_date;
                const companyAdmins = adminMembers.filter((m: any) => m.company_id === policy.company_id);

                for (const admin of companyAdmins) {
                    const adminUser = (admin as any).users;

                    // EC-4: Idempotency guard — skip if we already notified this admin about
                    // this policy in the last 2 days (prevents duplicate alerts on cron retries)
                    const { data: existing } = await supabaseAdmin
                        .from('notifications')
                        .select('id')
                        .eq('reference_id', policy.id)
                        .eq('user_id', admin.user_id)
                        .eq('type', 'WARNING')
                        .gte('created_at', dedupeWindow)
                        .maybeSingle();

                    if (existing) continue; // Already notified within dedup window

                    // In-app notification
                    await supabaseAdmin.from('notifications').insert({
                        user_id: admin.user_id,
                        type: 'WARNING',
                        title: `Insurance Expiring in ${days} Days: ${policyLabel}`,
                        message: `Your ${policyLabel} policy expires in ${days} days. Please renew it before it expires to avoid booking suspensions.`,
                        reference_id: policy.id,
                        reference_type: 'InsurancePolicy',
                        is_read: false
                    });
                    // Email notification
                    if (adminUser?.email) {
                        await sendInsuranceWarningEmail({
                            adminEmail: adminUser.email,
                            adminName: adminUser.full_name || 'Administrator',
                            policyLabel,
                            expirationDate: policyExpiry,
                            daysLeft: days,
                        });
                    }
                }
            }
            console.log(`[Insurance Cron] Sent ${days}-day expiry warnings for ${policies.length} policies.`);
        };

        // EC-3: Filter is_self_certified_by_lender=false to skip WC exempt policies (expiry=2099)
        // EC-4: Use a 2-day look-back range (today+N-1 to today+N) so a single missed cron day
        //       still catches the policy on the next run. Idempotency in notifyWarning prevents duplicates.
        const target14Max = new Date(today);
        target14Max.setDate(target14Max.getDate() + 14);
        const target14Min = new Date(today);
        target14Min.setDate(target14Min.getDate() + 13); // 1-day window back

        const { data: warning14Policies } = await supabaseAdmin
            .from('insurance_policies')
            .select('id, company_id, insurance_type, expiration_date')
            .eq('is_active', true)
            .eq('is_self_certified_by_lender', false)               // EC-3: skip exempt
            .gte('expiration_date', target14Min.toISOString().split('T')[0])  // EC-4: range window
            .lte('expiration_date', target14Max.toISOString().split('T')[0]);

        if (warning14Policies?.length) await notifyWarning(warning14Policies, 14);

        const target7Max = new Date(today);
        target7Max.setDate(target7Max.getDate() + 7);
        const target7Min = new Date(today);
        target7Min.setDate(target7Min.getDate() + 6); // 1-day window back

        const { data: warning7Policies } = await supabaseAdmin
            .from('insurance_policies')
            .select('id, company_id, insurance_type, expiration_date')
            .eq('is_active', true)
            .eq('is_self_certified_by_lender', false)               // EC-3: skip exempt
            .gte('expiration_date', target7Min.toISOString().split('T')[0])   // EC-4: range window
            .lte('expiration_date', target7Max.toISOString().split('T')[0]);

        if (warning7Policies?.length) await notifyWarning(warning7Policies, 7);

        await supabaseAdmin.from('system_logs').insert({
            level: 'info',
            service: 'cron_insurance',
            message: `Insurance monitor completed. Suspended ${expiredPolicies ? expiredPolicies.length : 0} policies.`
        });
        return NextResponse.json({ success: true, message: "Insurance monitor completed." });

    } catch (error: any) {
        console.error("[Insurance Cron] Error:", error);
        await supabaseAdmin.from('system_logs').insert({
            level: 'error',
            service: 'cron_insurance',
            message: `Insurance monitor failed: ${error.message}`,
            metadata: { error: error.stack }
        });
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
