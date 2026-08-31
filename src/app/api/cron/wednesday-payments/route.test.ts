import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from './route';
import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendEmail } from '@/lib/services/mail';

vi.mock('@supabase/supabase-js', () => ({
    createClient: vi.fn(),
}));

vi.mock('@/lib/services/mail', () => ({
    sendEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('/api/cron/wednesday-payments', () => {
    let mockAdminDb: any;
    const originalEnv = process.env;

    beforeEach(() => {
        vi.clearAllMocks();
        process.env = { ...originalEnv, VERCEL_CRON_SECRET: 'test_cron_secret' };

        mockAdminDb = {
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            gte: vi.fn().mockReturnThis(),
            lte: vi.fn().mockReturnThis(),
            like: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            insert: vi.fn().mockResolvedValue({ data: {}, error: null }),
            update: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null })
            }),
        };

        (createClient as any).mockReturnValue(mockAdminDb);
    });

    afterEach(() => {
        process.env = originalEnv;
        vi.useRealTimers();
    });

    it('returns 401 if cron secret header is missing or invalid', async () => {
        const req = new NextRequest('http://localhost/api/cron/wednesday-payments', {
            headers: { authorization: 'Bearer invalid_secret' }
        });
        const res = await GET(req);
        expect(res.status).toBe(401);
    });

    it('skips processing if today is not Wednesday', async () => {
        // Set date to a Tuesday (2026-08-25 is Tuesday, UTC day = 2)
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-08-25T12:00:00Z'));

        const req = new NextRequest('http://localhost/api/cron/wednesday-payments', {
            headers: { authorization: 'Bearer test_cron_secret' }
        });
        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.message).toContain('Not Wednesday — skipped');
    });

    it('processes weekly pay floor on Wednesday', async () => {
        // Set date to Wednesday (2026-08-26 is Wednesday, UTC day = 3)
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-08-26T08:00:00Z'));

        // Mock active long-term bookings
        mockAdminDb.from.mockImplementation((table: string) => {
            if (table === 'bookings') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({
                            data: [{
                                id: 'booking_1',
                                worker_id: 'worker_1',
                                borrower_company_id: 'comp_borrower_1',
                                total_amount: 0,
                                borrower_company: { name: 'Acme Borrowing', billing_email: 'billing@acme.com' },
                                worker: { full_name: 'John Carpenter' },
                                project: { name: 'Downtown Tower' },
                            }],
                            error: null,
                        })
                    }),
                    update: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({ error: null })
                    }),
                };
            }
            if (table === 'system_settings') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({ data: { value: false }, error: null })
                        })
                    })
                };
            }
            if (table === 'worker_rates') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({ data: { hourly_rate: 50 }, error: null })
                        })
                    })
                };
            }
            if (table === 'time_entries') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                in: vi.fn().mockReturnValue({
                                    gte: vi.fn().mockReturnValue({
                                        lte: vi.fn().mockResolvedValue({ data: [], error: null })
                                    })
                                })
                            })
                        })
                    })
                };
            }
            if (table === 'user_agreements') {
                return {
                    select: vi.fn().mockReturnValue({
                        like: vi.fn().mockReturnValue({
                            gte: vi.fn().mockReturnValue({
                                lte: vi.fn().mockResolvedValue({ data: [], error: null })
                            })
                        })
                    })
                };
            }
            return mockAdminDb;
        });

        const req = new NextRequest('http://localhost/api/cron/wednesday-payments', {
            headers: { authorization: 'Bearer test_cron_secret' }
        });

        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.processed).toBe(1);
        expect(json.emails_sent).toBe(1);
        expect(sendEmail).toHaveBeenCalledWith(
            expect.objectContaining({
                to: 'billing@acme.com',
                subject: expect.stringContaining('SmartBench Weekly Invoice'),
            })
        );
    });
});
