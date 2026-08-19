import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';
import { getTenantContext } from "@/lib/auth/get-tenant-context";

// Customer portal — lets users manage/cancel/update their subscription
export async function POST(request: Request) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Get company and customer ID
        const member = await getTenantContext(supabase, user.id);
        if (!member) return NextResponse.json({ error: 'No active company' }, { status: 403 });

        const { data: company } = await supabase
            .from('companies')
            .select('stripe_customer_id')
            .eq('id', member.company_id)
            .maybeSingle();
        const customerId = company?.stripe_customer_id;

        if (!customerId) {
            return NextResponse.json({ error: 'No Stripe customer found. Please subscribe first.' }, { status: 400 });
        }

        const portalSession = await stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: `${process.env.NEXT_PUBLIC_SITE_URL}/app/settings?tab=subscription`,
        });

        return NextResponse.json({ url: portalSession.url });
    } catch (error: any) {
        console.error('Billing portal error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
