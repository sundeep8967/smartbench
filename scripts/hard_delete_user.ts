import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import Stripe from 'stripe';

dotenv.config({ path: '.env.local' });

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
    apiVersion: '2026-02-25.clover',
});

// Usage: npx ts-node scripts/hard_delete_user.ts <user_id>
async function hardDelete() {
    const userId = process.argv[2];
    if (!userId) {
        console.error("Please provide a user_id: npx ts-node scripts/hard_delete_user.ts <user_id>");
        process.exit(1);
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
        console.error("Missing SUPABASE credentials in .env.local");
        process.exit(1);
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

    try {
        console.log(`Starting hard delete for user ${userId}...`);

        // 1. Delete company if sole member and Stripe account
        const { data: memberData } = await supabaseAdmin
            .from('company_members')
            .select('company_id')
            .eq('user_id', userId)
            .maybeSingle();

        if (memberData?.company_id) {
            const companyId = memberData.company_id;
            const { count } = await supabaseAdmin
                .from('company_members')
                .select('*', { count: 'exact', head: true })
                .eq('company_id', companyId);

            if (count === 1) {
                const { data: company } = await supabaseAdmin
                    .from('companies')
                    .select('stripe_account_id')
                    .eq('id', companyId)
                    .single();

                if (company?.stripe_account_id) {
                    console.log(`Deleting Stripe Connect Account: ${company.stripe_account_id}`);
                    try {
                        await stripe.accounts.del(company.stripe_account_id);
                    } catch (stripeError: any) {
                        console.error('Stripe account deletion failed (continuing):', stripeError.message);
                    }
                }

                console.log(`Deleting Company: ${companyId}`);
                await supabaseAdmin.from('companies').delete().eq('id', companyId);
            }
        }

        // 2. Nullify FK references
        console.log('Nullifying References...');
        await supabaseAdmin.from('bookings').update({ primary_site_contact_id: null }).eq('primary_site_contact_id', userId);
        await supabaseAdmin.from('bookings').update({ cancelled_by: null }).eq('cancelled_by', userId);
        await supabaseAdmin.from('company_invitations').update({ invited_by: null }).eq('invited_by', userId);

        // 3. Delete related
        console.log('Deleting notifications and time entries...');
        await supabaseAdmin.from('notifications').delete().eq('user_id', userId);
        await supabaseAdmin.from('time_entries').delete().eq('user_id', userId);

        // 4. Delete Auth User and Public User
        console.log('Deleting from public.users...');
        const { error: publicErr } = await supabaseAdmin.from('users').delete().eq('id', userId);
        if (publicErr) throw publicErr;

        console.log('Deleting from auth.users...');
        const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
        if (authErr) throw authErr;

        console.log(`✅ User ${userId} hard deleted successfully.`);
        process.exit(0);
    } catch (e: any) {
        console.error('Error during hard delete:', e.message);
        process.exit(1);
    }
}

hardDelete();
