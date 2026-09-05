import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

// Mock dependencies
vi.mock('@supabase/supabase-js', () => ({
    createClient: vi.fn(),
}));

vi.mock('stripe', () => {
    return {
        default: class MockStripe {
            refunds = {
                create: vi.fn().mockResolvedValue({ id: 'ref_mock' }),
            };
        }
    };
});

describe('GET /api/cron/fallback-insurance-deadline', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        vi.clearAllMocks();
        process.env = {
            ...originalEnv,
            VERCEL_CRON_SECRET: 'test_secret',
            NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co',
            SUPABASE_SERVICE_ROLE_KEY: 'test_service_key',
            STRIPE_SECRET_KEY: 'sk_test_mock',
        };
    });

    it('rejects requests without valid VERCEL_CRON_SECRET authorization', async () => {
        const req = new NextRequest('http://localhost/api/cron/fallback-insurance-deadline', {
            headers: { authorization: 'Bearer wrong_secret' },
        });
        const res = await GET(req);
        expect(res.status).toBe(401);
    });

    it('processes fallback bookings past Drop-Dead Deadline and auto-cancels with penalty and full SmartBench fee retention', async () => {
        const { createClient } = await import('@supabase/supabase-js');

        const mockBookings = [
            {
                id: 'booking_123',
                worker_id: 'worker_abc',
                borrower_company_id: 'borrower_xyz',
                lender_company_id: 'lender_xyz',
                start_date: '2026-01-01',
                end_date: '2026-01-01',
                shift_start_time: '09:00:00',
                marketplace_hourly_rate: 50,
                total_amount: 40000, // $400.00 (in cents)
                service_fee_amount: 12000, // $120.00 (30% SmartBench fee in cents)
                worker_payout_amount: 28000, // $280.00
                acord_fallback_penalty_hours_snapshot: 4,
                stripe_payment_intent_id: 'pi_test123',
                status: 'Confirmed',
                insurance_status: 'Pending_Verification',
                worker: { same_day_notice_hours: 0.5 },
                lender_company: { acord_fallback_penalty_hours: 4, min_billable_hours: 4, stripe_account_id: 'acct_test' }
            }
        ];

        const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
        const mockInsert = vi.fn().mockResolvedValue({ error: null });

        const mockSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({ data: mockBookings, error: null })
                            })
                        }),
                        update: mockUpdate,
                    };
                }
                return { insert: mockInsert };
            })
        };

        (createClient as any).mockReturnValue(mockSupabase);

        const req = new NextRequest('http://localhost/api/cron/fallback-insurance-deadline', {
            headers: { authorization: 'Bearer test_secret' },
        });

        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.success).toBe(true);
        expect(json.checked).toBe(1);
        expect(json.autoCancelled).toBe(1);
        expect(json.penaltiesApplied).toBe(1);

        // Verify penalty calculation:
        // Rate = $50/hr, penalty = 4 hrs ($200.00 labor) + SmartBench fee ($120.00) = $320.00 total penalty
        // Escrow refund = $400.00 - $320.00 = $80.00 (8000 cents)
        expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
            status: 'Cancelled',
            penalty_amount: 320,
        }));
    });

    it('caps penalty hours to never exceed booking duration', async () => {
        const { createClient } = await import('@supabase/supabase-js');

        // Short 2-hour booking with an 8-hour penalty configured
        const mockBookings = [
            {
                id: 'booking_short',
                worker_id: 'worker_abc',
                borrower_company_id: 'borrower_xyz',
                lender_company_id: 'lender_xyz',
                start_date: '2026-01-01',
                end_date: '2026-01-01',
                shift_start_time: '09:00:00',
                marketplace_hourly_rate: 50,
                total_amount: 10000, // $100.00 total escrow (2 hrs * $50)
                service_fee_amount: 3000, // $30.00 SmartBench fee
                worker_payout_amount: 7000, // $70.00 labor
                acord_fallback_penalty_hours_snapshot: 8, // Configured for 8 hrs, but booking is only ~2 hrs labor (7000/5000) = 1 or 2 hrs
                stripe_payment_intent_id: 'pi_test456',
                status: 'Confirmed',
                insurance_status: 'Pending_Verification',
                worker: { same_day_notice_hours: 0.5 },
                lender_company: { acord_fallback_penalty_hours: 8, min_billable_hours: 4, stripe_account_id: 'acct_test' }
            }
        ];

        const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
        const mockInsert = vi.fn().mockResolvedValue({ error: null });

        const mockSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({ data: mockBookings, error: null })
                            })
                        }),
                        update: mockUpdate,
                    };
                }
                return { insert: mockInsert };
            })
        };

        (createClient as any).mockReturnValue(mockSupabase);

        const req = new NextRequest('http://localhost/api/cron/fallback-insurance-deadline', {
            headers: { authorization: 'Bearer test_secret' },
        });

        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.autoCancelled).toBe(1);

        // Effective penalty hours capped at booking hours (10000 - 3000 = 7000 cents labor / 5000 = 1.4 -> 1 hour)
        // Rate $50 * 1 = $50 labor + $30 fee = $80 total penalty
        expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
            status: 'Cancelled',
            penalty_amount: expect.any(Number),
        }));
        const updateArgs = mockUpdate.mock.calls[0][0];
        // Total deduction must never exceed total booking amount ($100)
        expect(updateArgs.penalty_amount).toBeLessThanOrEqual(100);
    });
});
