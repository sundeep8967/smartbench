/**
 * Cascade-deletes a list of bookings and all associated child records
 * (Stripe pending holds, dispute messages, time entries, agreements,
 * incident reports, account health ledger entries, overtime requests, shifts).
 */
export async function cascadeDeleteBookings(
    adminDb: any,
    bookingIds: string[],
    logPrefix = "[cascadeDeleteBookings]"
): Promise<{ deletedCount: number; deletedTimeEntriesCount: number }> {
    const uniqueIds = Array.from(new Set((bookingIds || []).filter(Boolean)));
    if (uniqueIds.length === 0) {
        return { deletedCount: 0, deletedTimeEntriesCount: 0 };
    }

    const CHUNK_SIZE = 100;
    let deletedTimeEntriesCount = 0;

    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);

        // Best-effort Stripe cancellation for uncaptured holds
        if (process.env.STRIPE_SECRET_KEY) {
            try {
                const { stripe } = await import("@/lib/stripe");
                const { data: pBookings } = await adminDb
                    .from("bookings")
                    .select("stripe_payment_intent_id, status")
                    .in("id", chunk);

                for (const pb of pBookings || []) {
                    if (
                        pb.stripe_payment_intent_id &&
                        ["pending", "confirmed", "active"].includes(String(pb.status || "").toLowerCase())
                    ) {
                        const pi = await stripe.paymentIntents.retrieve(pb.stripe_payment_intent_id).catch(() => null);
                        if (pi && ["requires_payment_method", "requires_confirmation", "requires_action", "requires_capture"].includes(pi.status)) {
                            await stripe.paymentIntents.cancel(pb.stripe_payment_intent_id).catch(() => {});
                        }
                    }
                }
            } catch (stripeErr) {
                console.warn(`${logPrefix} Stripe release error (non-fatal):`, stripeErr);
            }
        }

        // 1. Delete dispute messages and time entries tied to these bookings
        const { data: timeEntries, error: teFetchErr } = await adminDb
            .from("time_entries")
            .select("id")
            .in("booking_id", chunk);

        if (teFetchErr) {
            throw new Error(`Failed to fetch time entries: ${teFetchErr.message}`);
        }

        const teIds = (timeEntries || []).map((t: any) => t.id).filter(Boolean);
        if (teIds.length > 0) {
            for (let j = 0; j < teIds.length; j += CHUNK_SIZE) {
                const teChunk = teIds.slice(j, j + CHUNK_SIZE);
                const { error: dispErr } = await adminDb
                    .from("dispute_messages")
                    .delete()
                    .in("time_entry_id", teChunk);
                if (dispErr) throw new Error(`Failed to delete dispute messages: ${dispErr.message}`);

                const { error: teDelErr } = await adminDb
                    .from("time_entries")
                    .delete()
                    .in("id", teChunk);
                if (teDelErr) throw new Error(`Failed to delete time entries: ${teDelErr.message}`);
            }
            deletedTimeEntriesCount += teIds.length;
        }

        // 2. Delete direct booking child dependencies
        const childResults = await Promise.all([
            adminDb.from("user_agreements").delete().in("booking_id", chunk),
            adminDb.from("incident_reports").delete().in("booking_id", chunk),
            adminDb.from("account_health_ledger").delete().in("booking_id", chunk),
            adminDb.from("overtime_requests").delete().in("booking_id", chunk),
            adminDb.from("booking_shifts").delete().in("booking_id", chunk),
        ]);

        for (const res of childResults) {
            if (res?.error) {
                throw new Error(`Failed to delete booking dependencies: ${res.error.message}`);
            }
        }

        // 3. Delete the bookings themselves
        const { error: delBookingsErr } = await adminDb
            .from("bookings")
            .delete()
            .in("id", chunk);

        if (delBookingsErr) {
            console.error(`${logPrefix} Error deleting bookings:`, delBookingsErr);
            throw new Error(`Failed to cascade delete bookings: ${delBookingsErr.message}`);
        }
    }

    return { deletedCount: uniqueIds.length, deletedTimeEntriesCount };
}
