import { SupabaseClient } from '@supabase/supabase-js';

export interface HealthLedgerEntry {
    company_id: string;
    booking_id?: string | null;
    user_id?: string | null;
    event_type: string;
    score_delta: number;
    score_before: number;
    score_after: number;
    reason?: string | null;
}

/**
 * Inserts an audit entry into account_health_ledger safely across environments.
 * Handles schema differences between environments where `change_amount` may exist with a NOT NULL constraint.
 */
export async function insertHealthLedgerEntry(
    supabase: SupabaseClient<any, any, any>,
    entry: HealthLedgerEntry
) {
    const payload: any = {
        company_id: entry.company_id,
        booking_id: entry.booking_id || null,
        user_id: entry.user_id || null,
        event_type: entry.event_type,
        score_delta: entry.score_delta,
        score_before: entry.score_before,
        score_after: entry.score_after,
        reason: entry.reason || null,
    };

    let result = await (supabase as any).from('account_health_ledger').insert(payload);

    // If Prod database has legacy `change_amount` NOT NULL column, retry with change_amount included
    if (result.error && typeof result.error.message === 'string' && result.error.message.includes('change_amount')) {
        result = await (supabase as any).from('account_health_ledger').insert({
            ...payload,
            change_amount: entry.score_delta,
        });
    }

    return result;
}
