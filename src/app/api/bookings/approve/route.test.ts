import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import Stripe from 'stripe';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

const { mockCapture } = vi.hoisted(() => ({
    mockCapture: vi.fn(),
}));

vi.mock('stripe', () => {
    return {
        default: vi.fn().mockImplementation(function() {
            return {
                paymentIntents: {
                    capture: mockCapture,
                    cancel: vi.fn(),
                },
            };
        }),
    };
});

describe('POST /api/bookings/approve - Stripe Multi-Booking Partial Capture Test', () => {
    let mockClient: any;
    let mockAdmin: any;

    const bookingId = 'booking-1';
    const testUser = { id: 'lender-admin-1', email: 'admin@apex.com' };
    const lenderCoId = 'lender-apex';

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: testUser },
                    error: null,
                }),
            },
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        single: vi.fn().mockResolvedValue({
                            data: {
                                id: bookingId,
                                lender_company_id: lenderCoId,
                                borrower_company_id: 'borrower-co',
                                worker_id: 'worker-1',
                                status: 'Pending',
                                total_amount: 260000, // in cents ($2,600.00)
                                stripe_payment_intent_id: 'pi_hold_multi_123',
                                lender_company: {
                                    id: lenderCoId,
                                    timezone: 'America/Chicago',
                                    business_hours_start: '07:00:00',
                                    business_hours_end: '17:00:00',
                                },
                            },
                            error: null,
                        }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: {
                                id: 'member-1',
                                roles: ['admin'],
                                status: 'Active',
                            },
                        }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                };
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);

        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'insurance_policies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        data: [
                            { insurance_type: 'General Liability', expiration_date: '2028-01-01', is_self_certified_by_lender: false },
                            { insurance_type: 'Workers Compensation', expiration_date: '2028-01-01', is_self_certified_by_lender: true },
                            { insurance_type: 'Automobile Liability', expiration_date: '2028-01-01', is_self_certified_by_lender: false },
                        ],
                    };
                }
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn((col: string, val: string) => {
                            if (col === 'stripe_payment_intent_id') {
                                return {
                                    data: [
                                        { id: 'booking-1', status: 'Pending', total_amount: 260000 },
                                        { id: 'booking-2', status: 'Pending', total_amount: 340000 },
                                    ],
                                };
                            }
                            return {
                                eq: vi.fn().mockReturnThis(),
                                in: vi.fn().mockReturnThis(),
                                neq: vi.fn().mockReturnThis(),
                                limit: vi.fn().mockResolvedValue({ data: [] }),
                            };
                        }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'user_agreements' || table === 'audit_logs' || table === 'notifications') {
                    return {
                        insert: vi.fn().mockResolvedValue({ error: null }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Apex Coatings LLC' } }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        data: [{ user_id: 'borrower-user-1', roles: ['admin'] }],
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                };
            }),
        };

        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    it('executes a partial capture for the approved booking when sibling bookings are still pending', async () => {
        const req = new NextRequest('http://localhost:3000/api/bookings/approve', {
            method: 'POST',
            body: JSON.stringify({
                bookingId: 'booking-1',
                signatureRole: 'LENDER_ADMIN',
            }),
        });

        const res = await POST(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);

        // Verify partial capture with amount_to_capture = 260000 cents ($2,600.00)
        expect(mockCapture).toHaveBeenCalledTimes(1);
        expect(mockCapture).toHaveBeenCalledWith('pi_hold_multi_123', {
            amount_to_capture: 260000,
        });
    });

    it('blocks approval and cancels booking when the SLA window has expired', async () => {
        // Mock booking with an expired SLA deadline (10 minutes ago)
        mockClient.from = vi.fn((table: string) => {
            if (table === 'bookings') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    single: vi.fn().mockResolvedValue({
                        data: {
                            id: 'booking-expired-1',
                            lender_company_id: lenderCoId,
                            borrower_company_id: 'borrower-co',
                            worker_id: 'worker-1',
                            status: 'Pending',
                            sla_deadline_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
                            stripe_payment_intent_id: 'pi_hold_expired_123',
                            lender_company: {
                                id: lenderCoId,
                                timezone: 'America/Chicago',
                            },
                        },
                        error: null,
                    }),
                };
            }
            if (table === 'company_members') {
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({
                        data: {
                            id: 'member-1',
                            roles: ['admin'],
                            status: 'Active',
                        },
                    }),
                };
            }
            return {
                select: vi.fn().mockReturnThis(),
                eq: vi.fn().mockReturnThis(),
                maybeSingle: vi.fn().mockResolvedValue({ data: null }),
            };
        });

        const req = new NextRequest('http://localhost:3000/api/bookings/approve', {
            method: 'POST',
            body: JSON.stringify({
                bookingId: 'booking-expired-1',
                signatureRole: 'LENDER_ADMIN',
            }),
        });

        const res = await POST(req);
        const data = await res.json();

        expect(res.status).toBe(400);
        expect(data.error).toContain('SLA approval deadline');
        expect(data.error).toContain('expired');
        // Ensure no Stripe capture occurred
        expect(mockCapture).not.toHaveBeenCalled();
    });
});
