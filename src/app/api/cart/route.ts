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
            employee_profile:worker_profiles(*)
        `)
        .eq('borrower_company_id', member.company_id)
        .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (cartItems && cartItems.length > 0) {
        const employeeIds = cartItems.map(item => item.worker_id);

        // Fetch worker names separately (join on users via FK silently fails due to RLS)
        const { data: workerUsers } = await supabase
            .from('users')
            .select('id, full_name')
            .in('id', employeeIds);

        const namesMap = new Map((workerUsers || []).map(u => [u.id, u.full_name]));

        const { data: currentRates } = await supabase
            .from('worker_rates')
            .select('worker_id, hourly_rate')
            .in('worker_id', employeeIds);

        const ratesMap = new Map((currentRates || []).map(r => [r.worker_id, r.hourly_rate]));

        for (const item of cartItems) {
            const currentRate = ratesMap.get(item.worker_id);
            if (currentRate !== undefined && currentRate !== item.hourly_rate) {
                item.hourly_rate = currentRate;
                supabase.from('cart_items')
                    .update({ hourly_rate: currentRate })
                    .eq('id', item.id)
                    .then();
            }}
        const { data: certsData } = await supabase
            .from('worker_certifications')
            .select(`
                id,
                worker_id,
                custom_name,
                document_url,
                expiration_date,
                system_certification_id,
                system_certifications(id, name)
            `)
            .in('worker_id', employeeIds);

        const certsMap = new Map<string, any[]>();
        (certsData || []).forEach((c: any) => {
            const arr = certsMap.get(c.worker_id) || [];
            arr.push({
                id: c.id,
                name: c.system_certifications?.name || c.custom_name || 'Unnamed',
                document_url: c.document_url,
                expiration_date: c.expiration_date,
            });
            certsMap.set(c.worker_id, arr);
        });

        // Map for frontend consistency
        const responseData = cartItems.map(item => ({
            ...item,
            employee_id: item.worker_id,
            employee_profile: item.employee_profile,
            certifications: certsMap.get(item.worker_id) || [],
            employee_user: {
                full_name: namesMap.get(item.worker_id) || null,
            }
        }));

        return NextResponse.json(responseData);
    }

    // Map for frontend consistency
    const responseData = (cartItems || []).map(item => ({
        ...item,
        employee_id: item.worker_id,
        employee_profile: item.employee_profile,
        employee_user: { full_name: null }
    }));

    return NextResponse.json(responseData);
}

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { employee_id, hourly_rate, start_date, end_date, shift_start_time, shift_end_time } = body;

    // Get Company
    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Validate inputs
    if (!employee_id || !start_date || !end_date) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Check for existing duplicate to prevent "Same person two times in cart"
    const { data: existing } = await supabase
        .from('cart_items')
        .select('id')
        .eq('borrower_company_id', member.company_id)
        .eq('worker_id', employee_id)
        .maybeSingle();

    if (existing) {
        return NextResponse.json({ error: "Employee is already in cart" }, { status: 409 });
    }

    // Insert
    const { data, error } = await supabase
        .from('cart_items')
        .insert({
            borrower_company_id: member.company_id,
            worker_id: employee_id,
            hourly_rate,
            start_date,
            end_date,
            ...(shift_start_time ? { shift_start_time } : {}),
            ...(shift_end_time ? { shift_end_time } : {}),
        })
        .select()
        .maybeSingle();

    if (error) {
        if (error.code === '23505') { // Unique violation
            return NextResponse.json({ error: "Employee is already in cart" }, { status: 409 });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
}
