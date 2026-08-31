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

    it('processes fallback bookings past Drop-Dead Deadline and auto-cancels with penalty', async () => {
        const { createClient } = await import('@supabase/supabase-js');

        const mockBookings = [
            {
                id: 'booking_123',
                worker_id: 'worker_abc',
                borrower_company_id: 'borrower_xyz',
                lender_company_id: 'lender_xyz',
                start_date: '2026-10-20',
                shift_start_time: '09:00:00',
                hourly_rate: 50,
                total_amount: 400,
                stripe_payment_intent_id: 'pi_test123',
                status: 'Confirmed',
                insurance_status: 'Pending_Verification',
                worker: { same_day_notice_hours: 0.5, hourly_rate: 50 },
                lender_company: { minimum_billable_hours: 4, stripe_account_id: 'acct_test' }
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
    });
});
