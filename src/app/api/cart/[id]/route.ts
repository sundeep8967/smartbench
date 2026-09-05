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

    // Only allow updating shift time fields via PATCH
    if ('shift_start_time' in body) updates.shift_start_time = body.shift_start_time || null;
    if ('shift_end_time' in body) updates.shift_end_time = body.shift_end_time || null;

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
