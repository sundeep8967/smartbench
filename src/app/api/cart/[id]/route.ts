import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id: cartItemId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Get Company
    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const roles = (member.roles || []).map(r => r.toLowerCase());
    if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can remove cart items" }, { status: 403 });
    }

    const { error } = await supabase
        .from('cart_items')
        .delete()
        .eq('id', cartItemId)
        .eq('borrower_company_id', member.company_id); // Security: Ensure deleting own item

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id: cartItemId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const roles = (member.roles || []).map(r => r.toLowerCase());
    if (!roles.includes("admin") && !roles.includes("manager") && !roles.includes("superadmin")) {
        return NextResponse.json({ error: "Forbidden: Only admins and managers can modify cart items" }, { status: 403 });
    }

    const body = await request.json();
    const updates: Record<string, any> = {};

    // Allow updating shift time, scheduled dates, and scope fields via PATCH
    if ('shift_start_time' in body) updates.shift_start_time = body.shift_start_time || null;
    if ('shift_end_time' in body) updates.shift_end_time = body.shift_end_time || null;
    if ('selected_dates' in body) {
        updates.selected_dates = Array.isArray(body.selected_dates) ? body.selected_dates : [];
    }
    if ('start_date' in body) updates.start_date = body.start_date;
    if ('end_date' in body) updates.end_date = body.end_date;
    if ('role_title' in body) updates.role_title = body.role_title;
    if ('specialty' in body) updates.specialty = body.specialty;
    if ('sector' in body) updates.sector = body.sector;
    if ('project_type' in body) updates.project_type = body.project_type;
    if ('booking_type' in body) {
        updates.booking_type = body.booking_type === 'long' || body.booking_type === 'Long-Term' ? 'Long-Term' : 'Short-Term';
    }
    if ('hourly_rate' in body && typeof body.hourly_rate === 'number') {
        updates.hourly_rate = body.hourly_rate;
    }
    if ('project_id' in body) {
        updates.project_id = body.project_id || null;
    }
    if ('weather_dependent' in body) {
        updates.weather_dependent = Boolean(body.weather_dependent);
    }
    if ('weather_condition' in body) {
        updates.weather_condition = body.weather_condition || null;
    }

    if (Object.keys(updates).length === 0) {
        return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const { error } = await supabase
        .from('cart_items')
        .update(updates)
        .eq('id', cartItemId)
        .eq('borrower_company_id', member.company_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
}
