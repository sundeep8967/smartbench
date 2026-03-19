import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Company
    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const { data: cartItems, error } = await supabase
        .from('cart_items')
        .select(`
            *,
            worker_profile:worker_profiles(*),
            worker_user:users!cart_items_worker_id_fkey(
                full_name,
                company_members!inner(
                    companies(name)
                )
            )
        `)
        .eq('borrower_company_id', member.company_id)
        .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (cartItems && cartItems.length > 0) {
        const workerIds = cartItems.map(item => item.worker_id);
        const { data: currentRates } = await supabase
            .from('worker_rates')
            .select('worker_id, hourly_rate')
            .in('worker_id', workerIds);

        const ratesMap = new Map((currentRates || []).map(r => [r.worker_id, r.hourly_rate]));

        for (const item of cartItems) {
            const currentRate = ratesMap.get(item.worker_id);
            if (currentRate !== undefined && currentRate !== item.hourly_rate) {
                item.hourly_rate = currentRate;
                // Update DB silently in background to keep checkout accurate
                supabase.from('cart_items')
                    .update({ hourly_rate: currentRate })
                    .eq('id', item.id)
                    .then();
            }
        }
    }

    return NextResponse.json(cartItems);
}

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { worker_id, hourly_rate, start_date, end_date } = body;

    // Get Company
    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Validate inputs
    if (!worker_id || !start_date || !end_date) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Insert
    const { data, error } = await supabase
        .from('cart_items')
        .insert({
            borrower_company_id: member.company_id,
            worker_id,
            hourly_rate,
            start_date,
            end_date
        })
        .select()
        .maybeSingle();

    if (error) {
        if (error.code === '23505') { // Unique violation
            return NextResponse.json({ error: "Worker is already in cart" }, { status: 409 });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
}
