import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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

        const formatted = tiers.map((t: any) => {
            // Derive recall notice hours from recall_notice_window or fee percentages
            let minHours = 12;
            if (t.recall_notice_window === 'gt_72h' || t.fee_pct_gt_72h > 0 || t.fee_pct_48_72h > 0) {
                minHours = 72;
            } else if (t.recall_notice_window === '48h_to_72h' || t.fee_pct_24_48h > 0) {
                minHours = 48;
            } else if (t.recall_notice_window === '24h_to_48h' || t.fee_pct_12_24h > 0) {
                minHours = 24;
            } else if (t.recall_notice_window === '12h_to_24h' || t.fee_pct_lt_12h > 0) {
                minHours = 12;
            }

            // Exact format requested
            const tierNum = t.tier_level ?? t.level;
            const customNames: Record<number, string> = {
                1: "Level 1: Flexible (25% <12h) (Min Notice: 12h)",
                2: "Level 2: Standard (50% <12h) (Min Notice: 12h)",
                3: "Level 3: Moderate (50% <24h, 25% 24–48h) (Min Notice: 24h)",
                4: "Level 4: Firm (50% <24h) (Min Notice: 48h)",
                5: "Level 5: Strict (50% <24h, 25% 24–48h) (Min Notice: 72h)",
                6: "Level 6: Very Strict (75% <12h, 50% 12–48h) (Min Notice: 72h)",
            };

            const displayName = customNames[tierNum] || t.name;

            return {
                ...t,
                name: displayName,
                level: tierNum,
                min_notice_hours: t.min_notice_hours ?? minHours,
                // Normalized fee percentages for UI
                fee_percent_lt_12h: t.fee_pct_lt_12h,
                fee_percent_12_24h: t.fee_pct_12_24h,
                fee_percent_24_48h: t.fee_pct_24_48h,
                fee_percent_48_72h: t.fee_pct_48_72h,
                fee_percent_gt_72h: t.fee_pct_gt_72h,
            };
        });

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
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Verify SuperAdmin status
        const { data: member } = await (supabase as any)
            .from('company_members')
            .select('roles')
            .eq('user_id', user.id)
            .eq('status', 'Active');

        const isSuperAdmin = (member || []).some((m: any) =>
            (m.roles || []).some((r: string) => r.toLowerCase() === 'superadmin')
        );

        if (!isSuperAdmin) {
            return NextResponse.json({ error: "Forbidden: Superadmin access required" }, { status: 403 });
        }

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

        if (!id && tier_level === undefined) {
            return NextResponse.json({ error: "Missing tier identifier" }, { status: 400 });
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
        if (min_notice_hours !== undefined) updatePayload.min_notice_hours = Number(min_notice_hours);
        if (recall_notice_window !== undefined) updatePayload.recall_notice_window = recall_notice_window;
        if (is_active !== undefined) updatePayload.is_active = is_active;

        let query = (supabase as any).from('cancellation_tiers').update(updatePayload);

        if (id && !id.startsWith('tier_level_')) {
            query = query.eq('id', id);
        } else if (tier_level !== undefined) {
            query = query.eq('tier_level', tier_level);
        }

        const { data: updated, error } = await query.select().single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, tier: updated });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Failed to update cancellation tier" }, { status: 500 });
    }
}

