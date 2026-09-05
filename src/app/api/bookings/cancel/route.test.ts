import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { stripe } from '@/lib/stripe';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/stripe', () => ({
    stripe: {
        refunds: {
            create: vi.fn(),
        },
        paymentIntents: {
            cancel: vi.fn(),
        },
    },
}));

describe('POST /api/bookings/cancel - Trial Period Fee Waiver Logic', () => {
    let mockClient: any;
    let mockAdmin: any;

    const baseBooking = {
        id: 'booking_trial_1',
        borrower_company_id: 'borrower_corp',
        lender_company_id: 'lender_corp',
        worker_id: 'worker_456',
        status: 'Confirmed',
        total_amount: 100000, // $1000.00
        service_fee_amount: 30000, // $300.00 (30%)
        stripe_payment_intent_id: 'pi_test_123',
        trial_policy_snapshot: '2_Hours', // 120 minutes
        start_date: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // starts today
    };

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: { id: 'borrower_admin_1' } },
                    error: null,
                }),
            },
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        single: vi.fn().mockResolvedValue({
                            data: { ...baseBooking },
                            error: null,
                        }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: { company_id: 'borrower_corp', roles: ['admin'], status: 'Active' },
                            error: null,
                        }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                };
            }),
        };

        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'time_entries') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        not: vi.fn().mockReturnThis(),
                        order: vi.fn().mockReturnThis(),
                        limit: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({
                            // Worker clocked in 45 minutes ago (within the 2-hour window)
                            data: { clock_in: new Date(Date.now() - 45 * 60 * 1000).toISOString() },
                            error: null,
                        }),
                    };
                }
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        in: vi.fn().mockReturnThis(),
                        neq: vi.fn().mockReturnThis(),
                        limit: vi.fn().mockResolvedValue({
                            // No prior bookings -> First booking
                            data: [],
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
                    update: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({ error: null }),
                    }),
                };
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockAdmin);
        (stripe.refunds.create as any).mockResolvedValue({ id: 're_trial_refund_123' });
    });

    it('waives platform fee and grants 100% full refund when borrower cancels within trial period on first booking', async () => {
        const req = new NextRequest('http://localhost/api/bookings/cancel', {
            method: 'POST',
            body: JSON.stringify({
                booking_id: 'booking_trial_1',
                fault: 'borrower',
                reason: 'Worker skills did not match expectations on site',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.success).toBe(true);
        // Full refund of $1000 (100000 cents), platform fee ($300) waived
        expect(json.refund_amount_cents).toBe(100000);
        expect(json.refund_amount_usd).toBe('1000.00');
        expect(json.reason).toContain('Trial period cancellation');
        expect(json.reason).toContain('platform fee waived');

        // Verify stripe.refunds.create was called with full amount
        expect(stripe.refunds.create).toHaveBeenCalledWith(
            expect.objectContaining({
                payment_intent: 'pi_test_123',
                amount: 100000,
            })
        );
    });

    it('retains service fee when cancellation is outside the trial window (<24h notice)', async () => {
        // Mock worker clocked in 150 minutes ago (exceeding 2 hours / 120 mins)
        mockAdmin.from = vi.fn((table: string) => {
            if (table === 'time_entries') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    not: vi.fn().mockReturnThis(),
                    order: vi.fn().mockReturnThis(),
                    limit: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({
                        data: { clock_in: new Date(Date.now() - 150 * 60 * 1000).toISOString() },
                        error: null,
                    }),
                };
            }
            if (table === 'bookings') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    in: vi.fn().mockReturnThis(),
                    neq: vi.fn().mockReturnThis(),
                    limit: vi.fn().mockResolvedValue({ data: [] }),
                    update: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({ error: null }),
                    }),
                };
            }
            return {
                update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            };
        });

        const req = new NextRequest('http://localhost/api/bookings/cancel', {
            method: 'POST',
            body: JSON.stringify({
                booking_id: 'booking_trial_1',
                fault: 'borrower',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        // Exceeded trial window -> retains $300 fee -> refund is $700 (70000 cents)
        expect(json.refund_amount_cents).toBe(70000);
        expect(json.refund_amount_usd).toBe('700.00');
        expect(json.reason).toContain('service fee retained');
    });

    it('retains service fee if it is NOT the first booking between borrower and worker', async () => {
        // Clock-in is within 2 hours, BUT there is a prior booking
        mockAdmin.from = vi.fn((table: string) => {
            if (table === 'time_entries') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    not: vi.fn().mockReturnThis(),
                    order: vi.fn().mockReturnThis(),
                    limit: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({
                        data: { clock_in: new Date(Date.now() - 30 * 60 * 1000).toISOString() },
                        error: null,
                    }),
                };
            }
            if (table === 'bookings') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    in: vi.fn().mockReturnThis(),
                    neq: vi.fn().mockReturnThis(),
                    limit: vi.fn().mockResolvedValue({
                        // Found a prior completed booking!
                        data: [{ id: 'prior_booking_999' }],
                    }),
                    update: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({ error: null }),
                    }),
                };
            }
            return {
                update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            };
        });

        const req = new NextRequest('http://localhost/api/bookings/cancel', {
            method: 'POST',
            body: JSON.stringify({
                booking_id: 'booking_trial_1',
                fault: 'borrower',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        // Not first booking -> trial waiver does not apply -> service fee retained
        expect(json.refund_amount_cents).toBe(70000);
        expect(json.refund_amount_usd).toBe('700.00');
        expect(json.reason).toContain('service fee retained');
    });

    it('rejects cancellation from worker or supervisor with 403 Forbidden', async () => {
        mockClient.from = vi.fn((table: string) => {
            if (table === 'bookings') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    single: vi.fn().mockResolvedValue({
                        data: { ...baseBooking },
                        error: null,
                    }),
                };
            }
            if (table === 'company_members') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({
                        data: { company_id: 'borrower_corp', roles: ['worker'], status: 'Active' },
                        error: null,
                    }),
                };
            }
            return {
                select: vi.fn().mockReturnThis(),
                eq: vi.fn().mockReturnThis(),
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            };
        });

        const req = new NextRequest('http://localhost/api/bookings/cancel', {
            method: 'POST',
            body: JSON.stringify({
                booking_id: 'booking_trial_1',
                fault: 'borrower',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(403);
        expect(json.error).toContain('Forbidden');
    });
});
