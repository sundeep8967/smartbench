import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // 1. Get borrower company
        const { data: member } = await supabase
            .from('company_members')
            .select('company_id')
            .eq('user_id', user.id)
            .eq('status', 'Active')
            .maybeSingle();

        if (!member) {
            return NextResponse.json({ error: "No active company" }, { status: 403 });
        }

        const { data: company } = await supabase
            .from('companies')
            .select('stripe_customer_id')
            .eq('id', member.company_id)
            .single();

        if (!company?.stripe_customer_id) {
            return NextResponse.json({ paymentMethods: [] });
        }

        // 2. Fetch saved payment methods
        const paymentMethods = await stripe.paymentMethods.list({
            customer: company.stripe_customer_id,
            type: 'card',
        });

        // 3. Format the response
        const formattedMethods = paymentMethods.data.map(pm => ({
            id: pm.id,
            brand: pm.card?.brand,
            last4: pm.card?.last4,
            exp_month: pm.card?.exp_month,
            exp_year: pm.card?.exp_year,
        }));

        return NextResponse.json({ paymentMethods: formattedMethods });

    } catch (error: any) {
        console.error("Failed to fetch payment methods:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
