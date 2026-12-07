import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { formatCancellationTier } from "@/lib/utils/cancellation-tiers";

async function verifySuperAdmin(supabase: Awaited<ReturnType<typeof createClient>>) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false as const, status: 401, error: "Unauthorized" };

    const { data: member } = await (supabase as any)
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('status', 'Active');

    const isSuperAdmin = (member || []).some((m: any) =>
        (m.roles || []).some((r: string) => r.toLowerCase() === 'superadmin')
    );

    if (!isSuperAdmin) {
        return { ok: false as const, status: 403, error: "Forbidden: Superadmin access required" };
    }
    return { ok: true as const };
}

function mapMinNoticeToWindow(minNoticeHours: unknown): string {
    const hrs = Number(minNoticeHours);
    if (hrs >= 72) return 'gt_72h';
    if (hrs >= 48) return '48h_to_72h';
    if (hrs >= 24) return '24h_to_48h';
    return '12h_to_24h';
}

export const dynamic = 'force-dynamic';

const CANONICAL_CANCELLATION_TIERS = [
    {
        id: "tier_level_1",
        name: "Level 1 (Flexible - 25% <12h)",
        level: 1,
        tier_level: 1,
        fee_percent_gt_72h: 0,
        fee_percent_48_72h: 0,
        fee_percent_24_48h: 0,
        fee_percent_12_24h: 0,
        fee_percent_lt_12h: 25,
        min_notice_hours: 12,
        is_active: true,
    },
    {
        id: "tier_level_2",
        name: "Level 2 (Standard - 100% <12h)",
        level: 2,
        tier_level: 2,
        fee_percent_gt_72h: 0,
        fee_percent_48_72h: 0,
        fee_percent_24_48h: 0,
        fee_percent_12_24h: 25,
        fee_percent_lt_12h: 100,
        min_notice_hours: 24,
        is_active: true,
    },
    {
        id: "tier_level_3",
        name: "Level 3 (Moderate - 50% 24–48h)",
        level: 3,
        tier_level: 3,
        fee_percent_gt_72h: 0,
        fee_percent_48_72h: 0,
        fee_percent_24_48h: 50,
        fee_percent_12_24h: 75,
        fee_percent_lt_12h: 100,
        min_notice_hours: 48,
        is_active: true,
    },
    {
        id: "tier_level_4",
        name: "Level 4 (Firm - 25% 48–72h)",
        level: 4,
        tier_level: 4,
        fee_percent_gt_72h: 0,
        fee_percent_48_72h: 25,
        fee_percent_24_48h: 50,
        fee_percent_12_24h: 75,
        fee_percent_lt_12h: 100,
        min_notice_hours: 72,
        is_active: true,
    },
    {
        id: "tier_level_5",
        name: "Level 5 (Strict - 50% 48–72h)",
        level: 5,
        tier_level: 5,
        fee_percent_gt_72h: 0,
        fee_percent_48_72h: 50,
        fee_percent_24_48h: 75,
        fee_percent_12_24h: 100,
        fee_percent_lt_12h: 100,
        min_notice_hours: 72,
        is_active: true,
    },
    {
        id: "tier_level_6",
        name: "Level 6 (Strict 100% all windows)",
        level: 6,
        tier_level: 6,
        fee_percent_gt_72h: 100,
        fee_percent_48_72h: 100,
        fee_percent_24_48h: 100,
        fee_percent_12_24h: 100,
        fee_percent_lt_12h: 100,
        min_notice_hours: 72,
        is_active: true,
    },
];

/**
 * GET /api/cancellation-tiers
 * Lists active named cancellation tiers for lenders to configure their cancellation policy.
 */
export async function GET() {
    try {
        const supabase = await createClient();
        const { data: tiers, error } = await (supabase as any)
            .from('cancellation_tiers')
            .select('*')
            .eq('is_active', true)
            .order('tier_level', { ascending: true });

        if (error || !tiers || tiers.length === 0) {
            // Graceful fallback to canonical tiers if remote table migration is not yet pushed
            return NextResponse.json({ tiers: CANONICAL_CANCELLATION_TIERS });
        }

        const formatted = tiers.map(formatCancellationTier);

        return NextResponse.json({ tiers: formatted });
    } catch {
        return NextResponse.json({ tiers: CANONICAL_CANCELLATION_TIERS });
    }
}

/**
 * PUT /api/cancellation-tiers
 * Allows SuperAdmins to update cancellation tier configuration percentages, name, and recall window.
 */
export async function PUT(req: NextRequest) {
    try {
        const supabase = await createClient();
        const authCheck = await verifySuperAdmin(supabase);
        if (!authCheck.ok) {
            return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
        }

        const adminDb = await createAdminClient();
        const body = await req.json();
        const {
            id,
            name,
            tier_level,
            fee_pct_lt_12h,
            fee_pct_12_24h,
            fee_pct_24_48h,
            fee_pct_48_72h,
            fee_pct_gt_72h,
            min_notice_hours,
            recall_notice_window,
            is_active,
        } = body;

        const hasRealId = typeof id === "string" && id.trim() !== "" && !id.startsWith("tier_level_");
        const parsedTierLevel = tier_level !== undefined && tier_level !== null ? Number(tier_level) : NaN;
        const hasTierLevel = Number.isInteger(parsedTierLevel) && parsedTierLevel > 0;

        if (!hasRealId && !hasTierLevel) {
            return NextResponse.json({ error: "Missing valid tier identifier" }, { status: 400 });
        }

        const updatePayload: any = {
            updated_at: new Date().toISOString(),
        };

        if (name !== undefined) updatePayload.name = name;
        if (fee_pct_lt_12h !== undefined) updatePayload.fee_pct_lt_12h = Number(fee_pct_lt_12h);
        if (fee_pct_12_24h !== undefined) updatePayload.fee_pct_12_24h = Number(fee_pct_12_24h);
        if (fee_pct_24_48h !== undefined) updatePayload.fee_pct_24_48h = Number(fee_pct_24_48h);
        if (fee_pct_48_72h !== undefined) updatePayload.fee_pct_48_72h = Number(fee_pct_48_72h);
        if (fee_pct_gt_72h !== undefined) updatePayload.fee_pct_gt_72h = Number(fee_pct_gt_72h);
        if (recall_notice_window !== undefined) {
            updatePayload.recall_notice_window = recall_notice_window;
        } else if (min_notice_hours !== undefined) {
            updatePayload.recall_notice_window = mapMinNoticeToWindow(min_notice_hours);
        }
        if (is_active !== undefined) updatePayload.is_active = is_active;

        let query = (adminDb as any).from('cancellation_tiers').update(updatePayload);

        if (hasRealId) {
            query = query.eq('id', id);
        } else {
            query = query.eq('tier_level', parsedTierLevel);
        }

        const { data: updated, error } = await query.select().single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, tier: formatCancellationTier(updated) });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Failed to update cancellation tier" }, { status: 500 });
    }
}

/**
 * POST /api/cancellation-tiers
 * Allows SuperAdmins to create a new cancellation tier.
 */
export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const authCheck = await verifySuperAdmin(supabase);
        if (!authCheck.ok) {
            return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
        }

        const adminDb = await createAdminClient();
        const body = await req.json();
        const {
            name,
            fee_pct_lt_12h = 0,
            fee_pct_12_24h = 0,
            fee_pct_24_48h = 0,
            fee_pct_48_72h = 0,
            fee_pct_gt_72h = 0,
            min_notice_hours = 24,
            recall_notice_window,
        } = body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return NextResponse.json({ error: "Tier name is required" }, { status: 400 });
        }

        const { data: existing } = await (adminDb as any)
            .from('cancellation_tiers')
            .select('tier_level')
            .order('tier_level', { ascending: false })
            .limit(1);

        const nextLevel = ((existing?.[0]?.tier_level as number) || 0) + 1;

        const { data: created, error } = await (adminDb as any)
            .from('cancellation_tiers')
            .insert({
                name: name.trim(),
                tier_level: nextLevel,
                fee_pct_lt_12h: Number(fee_pct_lt_12h) || 0,
                fee_pct_12_24h: Number(fee_pct_12_24h) || 0,
                fee_pct_24_48h: Number(fee_pct_24_48h) || 0,
                fee_pct_48_72h: Number(fee_pct_48_72h) || 0,
                fee_pct_gt_72h: Number(fee_pct_gt_72h) || 0,
                recall_notice_window: recall_notice_window || mapMinNoticeToWindow(min_notice_hours),
                is_active: true,
            })
            .select()
            .single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, tier: formatCancellationTier(created) }, { status: 201 });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Failed to create cancellation tier" }, { status: 500 });
    }
}

/**
 * DELETE /api/cancellation-tiers?id=<uuid>
 * Allows SuperAdmins to remove a cancellation tier (soft-deactivates if referenced).
 */
export async function DELETE(req: NextRequest) {
    try {
        const supabase = await createClient();
        const authCheck = await verifySuperAdmin(supabase);
        if (!authCheck.ok) {
            return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
        }

        const id = req.nextUrl.searchParams.get('id');
        if (!id || id.startsWith('tier_level_')) {
            return NextResponse.json({ error: "Valid tier id is required" }, { status: 400 });
        }

        const adminDb = await createAdminClient();
        const { error: deleteErr } = await (adminDb as any)
            .from('cancellation_tiers')
            .delete()
            .eq('id', id);

        if (deleteErr) {
            // If referenced by FK (e.g. existing company or worker policy), deactivate instead of breaking FKs
            const { error: deactivateErr } = await (adminDb as any)
                .from('cancellation_tiers')
                .update({ is_active: false, updated_at: new Date().toISOString() })
                .eq('id', id);

            if (deactivateErr) {
                return NextResponse.json({ error: deactivateErr.message }, { status: 500 });
            }
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Failed to delete cancellation tier" }, { status: 500 });
    }
}

