import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const member = await getTenantContext(supabase, user.id);
    if (!member) {
        return NextResponse.json({ error: "No active company" }, { status: 403 });
    }

    // Fetch cart items for the borrower company
    const { data: cartItems, error: cartError } = await supabase
        .from('cart_items')
        .select('*')
        .eq('borrower_company_id', member.company_id);

    if (cartError) {
        return NextResponse.json({ error: cartError.message }, { status: 500 });
    }

    if (!cartItems || cartItems.length === 0) {
        return NextResponse.json({
            valid: false,
            error: "Cart is empty",
            errors: ["Your cart is empty."],
            invalidItems: [],
        });
    }

    const workerIds = cartItems.map((item: any) => item.worker_id);

    // Use admin client to verify worker and lender company records across tenants
    const adminDb = await createAdminClient();

    // 1. Verify Workers in users and worker_profiles
    const { data: workerUsers } = await adminDb
        .from('users')
        .select('id, full_name, is_banned, user_state')
        .in('id', workerIds);

    const userMap = new Map<string, any>((workerUsers || []).map((u: any) => [u.id, u]));

    const { data: workerProfiles } = await adminDb
        .from('worker_profiles')
        .select('user_id')
        .in('user_id', workerIds);

    const profileSet = new Set<string>((workerProfiles || []).map((p: any) => p.user_id));

    // 2. Verify Lending Company membership and company existence
    const { data: memberships } = await adminDb
        .from('company_members')
        .select('user_id, company_id, status, companies:companies!company_members_company_id_fkey(id, name, is_banned)')
        .in('user_id', workerIds)
        .eq('status', 'Active');

    const memberCompanyMap = new Map<string, any>();
    (memberships || []).forEach((m: any) => {
        if (m.companies) {
            memberCompanyMap.set(m.user_id, m.companies);
        }
    });

    const invalidItems: Array<{
        id: string;
        worker_id: string;
        worker_name: string;
        reason: string;
    }> = [];

    const errors: string[] = [];

    for (const item of cartItems) {
        const u = userMap.get(item.worker_id);
        const workerName = u?.full_name || 'Worker';

        // Check worker exists and is active
        if (!u) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker is no longer listed in SmartBench.`,
            });
            errors.push(`${workerName} is no longer listed on SmartBench.`);
            continue;
        }

        if (u.is_banned) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker account is no longer active.`,
            });
            errors.push(`${workerName} is no longer available for hire.`);
            continue;
        }

        if (!profileSet.has(item.worker_id)) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `Worker profile is no longer listed.`,
            });
            errors.push(`${workerName} is no longer listed in the marketplace.`);
            continue;
        }

        // Check lending company exists and is active
        const company = memberCompanyMap.get(item.worker_id);
        if (!company) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `The lending company that supplies this worker no longer exists or is inactive.`,
            });
            errors.push(`The lending company supplying ${workerName} no longer exists.`);
            continue;
        }

        if (company.is_banned) {
            invalidItems.push({
                id: item.id,
                worker_id: item.worker_id,
                worker_name: workerName,
                reason: `The lending company (${company.name}) is no longer active.`,
            });
            errors.push(`The lending company supplying ${workerName} is no longer active.`);
            continue;
        }
    }

    if (invalidItems.length > 0) {
        return NextResponse.json({
            valid: false,
            errors,
            invalidItems,
        }, { status: 400 });
    }

    return NextResponse.json({
        valid: true,
        count: cartItems.length,
        errors: [],
        invalidItems: [],
    });
}
