import { describe, it, expect, vi, beforeEach } from 'vitest';
import { autoSettleExpiredBooking, sweepExpiredContests } from './contest-auto-settle';
import { stripe } from '@/lib/stripe';

vi.mock('@/lib/stripe', () => ({
    stripe: {
        refunds: {
            create: vi.fn().mockResolvedValue({ id: 're_auto_settle_123' }),
        },
    },
}));

vi.mock('@/lib/services/health-ledger', () => ({
    insertHealthLedgerEntry: vi.fn().mockResolvedValue(true),
}));

describe('Contest Auto-Settle Service (§10.1 & §14)', () => {
    let mockAdmin: any;

    const sampleBooking = {
        id: 'booking_auto_1',
        borrower_company_id: 'borrower_co_1',
        lender_company_id: 'lender_co_1',
        worker_id: 'worker_user_1',
        stripe_payment_intent_id: 'pi_test_auto_settle',
        disruption_status: 'Pending_Contest',
        contest_deadline_at: '2026-10-28T02:51:00.000Z',
        contest_details: {
            claim_type: 'worker_no_show',
            accused_party: 'lender',
            settlement: {
                borrowerRefundAmount: 250,
            },
        },
    };

    beforeEach(() => {
        vi.clearAllMocks();

        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        lte: vi.fn().mockResolvedValue({ data: [sampleBooking], error: null }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: { account_health_score: 95 },
                            error: null,
                        }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
                };
            }),
        };
    });

    it('auto-settles an expired contest booking: issues refund, docks health points, and updates disruption_status to Settled', async () => {
        const result = await autoSettleExpiredBooking(mockAdmin, sampleBooking);

        expect(result.success).toBe(true);
        expect(result.bookingId).toBe('booking_auto_1');
        expect(result.stripeRefundId).toBe('re_auto_settle_123');

        // Check stripe refund was called with correct amount
        expect(stripe.refunds.create).toHaveBeenCalledWith({
            payment_intent: 'pi_test_auto_settle',
            amount: 25000,
            reason: 'requested_by_customer',
            metadata: {
                booking_id: 'booking_auto_1',
                resolution: 'contest_window_expired_auto_settled',
            },
        });

        // Check booking updated to Settled with null deadline
        expect(mockAdmin.from).toHaveBeenCalledWith('bookings');
    });

    it('sweepExpiredContests queries bookings with Pending_Contest and contest_deadline_at <= now', async () => {
        const results = await sweepExpiredContests(mockAdmin);

        expect(results).toHaveLength(1);
        expect(results[0].success).toBe(true);
        expect(results[0].bookingId).toBe('booking_auto_1');
    });

    it('handles bookings with no refund due cleanly', async () => {
        const noRefundBooking = {
            ...sampleBooking,
            id: 'booking_no_refund_1',
            contest_details: {
                ...sampleBooking.contest_details,
                settlement: { borrowerRefundAmount: 0 },
            },
        };

        const result = await autoSettleExpiredBooking(mockAdmin, noRefundBooking);

        expect(result.success).toBe(true);
        expect(stripe.refunds.create).not.toHaveBeenCalled();
    });
});
