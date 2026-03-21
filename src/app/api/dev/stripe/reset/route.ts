import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { createClient, createAdminClient } from '@/lib/supabase/server';

/**
 * DEV ONLY: Resets the company's Stripe account status.
 * This deletes the stripe_account_id from the database and 
 * attempts to delete the test Connect account from Stripe.
 */
export async function POST(req: Request) {
    if (process.env.NODE_ENV !== 'development') {
        return NextResponse.json({ error: 'This operation is only available in development mode.' }, { status: 403 });
    }

    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // 1. Get user's company membership
        const { data: memberRecord, error: memberError } = await supabase
            .from('company_members')
            .select('company_id, roles')
            .eq('user_id', user.id)
            .eq('status', 'Active')
            .maybeSingle();

        if (memberError || !memberRecord?.company_id) {
            return NextResponse.json({ error: 'No active company found.' }, { status: 404 });
        }

        const supabaseAdmin = await createAdminClient();

        // 2. Get the current stripe_account_id
        const { data: company, error: companyError } = await supabase
            .from('companies')
            .select('stripe_account_id')
            .eq('id', memberRecord.company_id)
            .single();

        if (companyError || !company) {
            throw new Error(`Database error fetching company: ${companyError?.message}`);
        }

        const stripeAccountId = company.stripe_account_id;

        // 3. Clear stripe_account_id in DB
        const { error: updateError } = await supabaseAdmin
            .from('companies')
            .update({ stripe_account_id: null } as any)
            .eq('id', memberRecord.company_id);

        if (updateError) {
            throw new Error(`Failed to clear Stripe ID: ${updateError.message}`);
        }

        // 4. Attempt to delete account from Stripe (if it existed)
        let stripeDeleted = false;
        if (stripeAccountId) {
            try {
                // Only works for custom/express Connect accounts in test mode or with specific permissions
                await stripe.accounts.del(stripeAccountId);
                stripeDeleted = true;
            } catch (err) {
                console.warn('Failed to delete Stripe account (expected for Standard accounts):', err);
                // We keep going since the DB is cleared, allowing a new connection
            }
        }

        return NextResponse.json({
            success: true,
            message: 'Stripe connection reset locally.',
            stripe_account_deleted: stripeDeleted
        });

    } catch (error: any) {
        console.error('Developer Reset Stripe error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
