import { SupabaseClient } from "@supabase/supabase-js";
import { releasePayoutForTimeEntry } from "@/lib/services/payout";

export interface AutoApproveSweepResult {
    id: string;
    status: "auto_approved" | "update_failed" | "auto_approved_payout_failed";
    payout_cents?: number;
    transfer_id?: string | null;
    error?: string;
}

/**
 * Sweeps all time entries where auto_approval_at <= NOW() and status is Pending/Pending_Verification,
 * automatically approving them and releasing payouts.
 *
 * Can be optionally scoped to a list of booking IDs (e.g. For current company) or run globally.
 */
export async function sweepExpiredTimesheets(
    adminSupabase: SupabaseClient,
    options?: { bookingIds?: string[] }
): Promise<AutoApproveSweepResult[]> {
    const now = new Date().toISOString();

    let query = adminSupabase
        .from("time_entries")
        .select("id, user_id, company_id, auto_approval_at, status")
        .in("status", ["Pending", "Pending_Verification"])
        .lte("auto_approval_at", now)
        .eq("payout_released", false)
        .not("clock_out", "is", null);

    if (options?.bookingIds && options.bookingIds.length > 0) {
        query = query.in("booking_id", options.bookingIds);
    }

    const { data: pendingEntries, error: fetchError } = await query;

    if (fetchError || !pendingEntries || pendingEntries.length === 0) {
        return [];
    }

    const results: AutoApproveSweepResult[] = [];

    for (const entry of pendingEntries) {
        // Update status to Verified (auto-approved by system)
        const { error: updateError } = await adminSupabase
            .from("time_entries")
            .update({
                status: "Verified",
                verified_at: now,
                updated_at: now,
            })
            .eq("id", entry.id)
            .in("status", ["Pending", "Pending_Verification"]);

        if (updateError) {
            console.error(`[Auto-Approve] Update failed for time entry ${entry.id}:`, updateError);
            results.push({ id: entry.id, status: "update_failed", error: updateError.message });
            continue;
        }

        // Release payout via Stripe escrow transfer
        try {
            const payoutResult = await releasePayoutForTimeEntry(entry.id);
            if (payoutResult.success) {
                results.push({
                    id: entry.id,
                    status: "auto_approved",
                    payout_cents: payoutResult.payoutAmountCents,
                    transfer_id: payoutResult.transferId,
                });
            } else {
                console.error(`[Auto-Approve] Time entry ${entry.id} verified but payout failed:`, payoutResult.error);
                results.push({
                    id: entry.id,
                    status: "auto_approved_payout_failed",
                    error: payoutResult.error,
                });
            }
        } catch (payoutErr: any) {
            console.error(`[Auto-Approve] Unexpected payout exception for ${entry.id}:`, payoutErr);
            results.push({
                id: entry.id,
                status: "auto_approved_payout_failed",
                error: payoutErr.message,
            });
        }
    }

    return results;
}
