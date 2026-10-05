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

        const formatted = tiers.map((t: any) => ({
            ...t,
            level: t.tier_level ?? t.level,
        }));

        return NextResponse.json({ tiers: formatted });
    } catch {
        return NextResponse.json({ tiers: CANONICAL_CANCELLATION_TIERS });
    }
}

