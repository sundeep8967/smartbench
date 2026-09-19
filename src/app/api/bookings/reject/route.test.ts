import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

const { mockCancel } = vi.hoisted(() => ({
    mockCancel: vi.fn(),
}));

vi.mock('stripe', () => {
    return {
        default: vi.fn().mockImplementation(function() {
            return {
                paymentIntents: {
                    cancel: mockCancel,
                    capture: vi.fn(),
                },
            };
        }),
    };
});

describe('POST /api/bookings/reject - Multi-Booking Escrow Safe Cancellation Test', () => {
    let mockClient: any;
    let mockAdmin: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: { id: 'lender-admin-2' } },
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
                                id: 'booking-to-reject',
                                status: 'Pending',
                                lender_company_id: 'lender-co-2',
                                borrower_company_id: 'borrower-co',
                                stripe_payment_intent_id: 'pi_shared_hold_456',
                            },
                            error: null,
                        }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        single: vi.fn().mockResolvedValue({
                            data: {
                                roles: ['admin'],
                                status: 'Active',
                            },
                            error: null,
                        }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    single: vi.fn().mockResolvedValue({ data: null, error: null }),
                };
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);
    });

    it('preserves the PaymentIntent hold when other active/pending sibling bookings exist', async () => {
        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        neq: vi.fn().mockResolvedValue({
                            data: [
                                { id: 'sibling-booking-active', status: 'Pending' },
                            ],
                            error: null,
                        }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'audit_logs' || table === 'notifications') {
                    return {
                        insert: vi.fn().mockResolvedValue({ error: null }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'VoltCraft Electric Inc' } }),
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

        const req = new NextRequest('http://localhost:3000/api/bookings/reject', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'booking-to-reject' }),
        });

        const res = await POST(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);

        // Verification: PaymentIntent must NOT be cancelled because a sibling booking is pending
        expect(mockCancel).not.toHaveBeenCalled();
    });

    it('cancels the PaymentIntent when NO other active sibling bookings remain', async () => {
        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        neq: vi.fn().mockResolvedValue({
                            data: [], // No siblings remain
                            error: null,
                        }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'audit_logs' || table === 'notifications') {
                    return {
                        insert: vi.fn().mockResolvedValue({ error: null }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'VoltCraft Electric Inc' } }),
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

        const req = new NextRequest('http://localhost:3000/api/bookings/reject', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'booking-to-reject' }),
        });

        const res = await POST(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);

        // Verification: PaymentIntent MUST be cancelled since this was the only/last booking
        expect(mockCancel).toHaveBeenCalledTimes(1);
        expect(mockCancel).toHaveBeenCalledWith('pi_shared_hold_456');
    });
});
