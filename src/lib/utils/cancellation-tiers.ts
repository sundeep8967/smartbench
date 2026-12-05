/**
 * Normalizes a raw `cancellation_tiers` row (from Supabase) into the canonical UI shape
 * (`min_notice_hours`, `fee_percent_*`, and display `name`).
 */
export function formatCancellationTier(t: any) {
    let minHours = 12;
    if (t.recall_notice_window === 'gt_72h' || Number(t.fee_pct_gt_72h) > 0 || Number(t.fee_pct_48_72h) > 0) {
        minHours = 72;
    } else if (t.recall_notice_window === '48h_to_72h' || Number(t.fee_pct_24_48h) > 0) {
        minHours = 48;
    } else if (t.recall_notice_window === '24h_to_48h' || Number(t.fee_pct_12_24h) > 0) {
        minHours = 24;
    } else if (t.recall_notice_window === '12h_to_24h' || Number(t.fee_pct_lt_12h) > 0) {
        minHours = 12;
    }

    const tierNum = t.tier_level ?? t.level;
    const customNames: Record<number, string> = {
        1: "Level 1: Flexible (25% <12h) (Min Notice: 12h)",
        2: "Level 2: Standard (50% <12h) (Min Notice: 12h)",
        3: "Level 3: Moderate (50% <24h, 25% 24–48h) (Min Notice: 24h)",
        4: "Level 4: Firm (50% <24h) (Min Notice: 48h)",
        5: "Level 5: Strict (50% <24h, 25% 24–48h) (Min Notice: 72h)",
        6: "Level 6: Very Strict (75% <12h, 50% 12–48h) (Min Notice: 72h)",
    };

    const isDefaultSeedName = !t.name || t.name === `Level ${tierNum}`;
    const displayName = isDefaultSeedName ? (customNames[tierNum] || t.name) : t.name;

    return {
        ...t,
        name: displayName,
        level: tierNum,
        min_notice_hours: t.min_notice_hours ?? minHours,
        fee_percent_lt_12h: Number(t.fee_percent_lt_12h ?? t.fee_pct_lt_12h ?? 0),
        fee_percent_12_24h: Number(t.fee_percent_12_24h ?? t.fee_pct_12_24h ?? 0),
        fee_percent_24_48h: Number(t.fee_percent_24_48h ?? t.fee_pct_24_48h ?? 0),
        fee_percent_48_72h: Number(t.fee_percent_48_72h ?? t.fee_pct_48_72h ?? 0),
        fee_percent_gt_72h: Number(t.fee_percent_gt_72h ?? t.fee_pct_gt_72h ?? 0),
    };
}
