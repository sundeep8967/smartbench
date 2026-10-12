import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as endShiftPOST } from './end-shift/route';
import { POST as noShowPOST } from '../no-show/route';
import { POST as contestPOST } from '../contest/route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { getTenantContext } from '@/lib/auth/get-tenant-context';
import { stripe } from '@/lib/stripe';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

vi.mock('@/lib/stripe', () => ({
    stripe: {
        refunds: {
            create: vi.fn().mockResolvedValue({ id: 're_mock_123' }),
        },
    },
}));

describe('Disruptions, No-Shows & 4-Hour Contest Windows E2E Integration', () => {
    let mockClient: any;
    let mockAdmin: any;

    const testBooking = {
        id: 'booking_disrupt_1',
        borrower_company_id: 'borrower_co_1',
        lender_company_id: 'lender_co_1',
        worker_id: 'worker_user_1',
        status: 'Active',
        total_amount: 32000, // $320
        worker_payout_amount: 24000,
        shift_start_time: '07:00:00',
        stripe_payment_intent_id: 'pi_test_disrupt',
        cancellation_tier_snapshot: {
            name: 'Level 2',
            tier_level: 2,
            fee_pct_lt_12h: 50,
            fee_pct_12_24h: 50,
            fee_pct_24_48h: 0,
            fee_pct_48_72h: 0,
            fee_pct_gt_72h: 0,
        },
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
        };

        (createClient as any).mockResolvedValue(mockClient);
        (getTenantContext as any).mockResolvedValue({
            company_id: 'borrower_co_1',
            roles: ['admin'],
            status: 'Active',
        });

        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        single: vi.fn().mockResolvedValue({ data: { ...testBooking }, error: null }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'time_entries') {
                    const mockBuilder: any = {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        is: vi.fn().mockReturnThis(),
                        gte: vi.fn().mockResolvedValue({ data: [], error: null }),
                        update: vi.fn().mockReturnThis(),
                    };
                    mockBuilder.update = vi.fn(() => mockBuilder);
                    return mockBuilder;
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: { account_health_score: 100 },
                            error: null,
                        }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'account_health_ledger') {
                    return {
                        insert: vi.fn().mockResolvedValue({ error: null }),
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

        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    describe('POST /api/bookings/[bookingId]/disruptions/end-shift (§12.3)', () => {
        it('settles instantly when worker agrees to convenience early departure', async () => {
            const req = new NextRequest('http://localhost/api/bookings/booking_disrupt_1/disruptions/end-shift', {
                method: 'POST',
                body: JSON.stringify({
                    reason_code: 'convenience_job_finished',
                    scheduled_hours: 8,
                    actual_hours_worked: 5,
                    worker_agreed: true,
                }),
            });

            const res = await endShiftPOST(req, { params: Promise.resolve({ bookingId: 'booking_disrupt_1' }) });
            const json = await res.json();

            expect(res.status).toBe(200);
            expect(json.success).toBe(true);
            expect(json.requires_four_hour_hold).toBe(false);
            expect(json.settlement.billedHoursToBorrower).toBe(6.5); // 5 + 50% of 3
        });

        it('activates 4-Hour Hold when dismissed for cause (§12.3.2)', async () => {
            const req = new NextRequest('http://localhost/api/bookings/booking_disrupt_1/disruptions/end-shift', {
                method: 'POST',
                body: JSON.stringify({
                    reason_code: 'dismissed_for_cause',
                    cause_sub_reason: 'Insubordination',
                    scheduled_hours: 8,
                    actual_hours_worked: 2,
                }),
            });

            const res = await endShiftPOST(req, { params: Promise.resolve({ bookingId: 'booking_disrupt_1' }) });
            const json = await res.json();

            expect(res.status).toBe(200);
            expect(json.success).toBe(true);
            expect(json.requires_four_hour_hold).toBe(true);
            expect(json.contest_deadline_at).toBeDefined();
        });
    });

    describe('POST /api/bookings/[bookingId]/no-show (§12.1)', () => {
        it('enforces 30-minute eligibility gate after shift start', async () => {
            // Mock shift starting in the future or 10 min ago
            const now = new Date();
            const futureShiftBooking = {
                ...testBooking,
                shift_start_time: new Date(now.getTime() + 10 * 60 * 1000).toTimeString().slice(0, 8),
            };

            mockAdmin.from = vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        single: vi.fn().mockResolvedValue({ data: futureShiftBooking, error: null }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    gte: vi.fn().mockResolvedValue({ data: [], error: null }),
                };
            });

            const req = new NextRequest('http://localhost/api/bookings/booking_disrupt_1/no-show', {
                method: 'POST',
                body: JSON.stringify({ type: 'worker_no_show' }),
            });

            const res = await noShowPOST(req, { params: Promise.resolve({ bookingId: 'booking_disrupt_1' }) });
            const json = await res.json();

            expect(res.status).toBe(400);
            expect(json.error).toContain('30 minutes after shift start');
        });
    });

    describe('POST /api/bookings/[bookingId]/contest (§10.1 & §14)', () => {
        it('fast-tracks settlement and docks 25 health points when accepted', async () => {
            const contestedBooking = {
                ...testBooking,
                disruption_status: 'Pending_Contest',
                contest_details: {
                    claim_type: 'worker_no_show',
                    accused_party: 'lender',
                    settlement: { borrowerRefundAmount: 320 },
                },
            };

            mockAdmin.from = vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        single: vi.fn().mockResolvedValue({ data: contestedBooking, error: null }),
                        update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: { account_health_score: 100 }, error: null }),
                        update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
                    };
                }
                return {
                    insert: vi.fn().mockResolvedValue({ error: null }),
                    update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
                };
            });

            const req = new NextRequest('http://localhost/api/bookings/booking_disrupt_1/contest', {
                method: 'POST',
                body: JSON.stringify({ action: 'accept' }),
            });

            const res = await contestPOST(req, { params: Promise.resolve({ bookingId: 'booking_disrupt_1' }) });
            expect(res).toBeDefined();
            const json = await res!.json();

            expect(res!.status).toBe(200);
            expect(json.success).toBe(true);
            expect(json.status).toBe('Settled');
        });

        it('freezes transaction and routes to Disputed when contested', async () => {
            const contestedBooking = {
                ...testBooking,
                disruption_status: 'Pending_Contest',
                contest_details: { claim_type: 'worker_no_show' },
            };

            mockAdmin.from = vi.fn((table: string) => ({
                select: vi.fn().mockReturnThis(),
                eq: vi.fn().mockReturnThis(),
                single: vi.fn().mockResolvedValue({ data: contestedBooking, error: null }),
                update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            }));

            const req = new NextRequest('http://localhost/api/bookings/booking_disrupt_1/contest', {
                method: 'POST',
                body: JSON.stringify({
                    action: 'contest',
                    evidence_notes: 'Worker arrived at trailer, phone dead',
                }),
            });

            const res = await contestPOST(req, { params: Promise.resolve({ bookingId: 'booking_disrupt_1' }) });
            expect(res).toBeDefined();
            const json = await res!.json();

            expect(res!.status).toBe(200);
            expect(json.success).toBe(true);
            expect(json.status).toBe('Disputed');
            expect(json.message).toContain('Evidence Locker');

        });
    });
});
