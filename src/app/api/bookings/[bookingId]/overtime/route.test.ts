import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from './route';
import { POST as respondPOST } from './[requestId]/respond/route';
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

vi.mock('@/lib/services/payout', () => ({
    releasePayoutForTimeEntry: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/lib/stripe', () => ({
    stripe: {
        customers: {
            retrieve: vi.fn(),
        },
        paymentMethods: {
            list: vi.fn(),
        },
        paymentIntents: {
            create: vi.fn(),
            capture: vi.fn(),
        },
    },
}));

describe('Overtime Flow API & Payment Processing', () => {
    let mockClient: any;
    let mockAdminClient: any;

    const mockBookingId = 'booking_ot_123';
    const mockBorrowerCompanyId = 'company_borrower_1';
    const mockLenderCompanyId = 'company_lender_1';
    const mockWorkerId = 'worker_user_99';
    const mockSupervisorId = 'supervisor_user_11';

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('GET /api/bookings/[bookingId]/overtime', () => {
        it('returns 401 if unauthenticated', async () => {
            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
                },
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime');
            const res = await GET(req, { params: Promise.resolve({ bookingId: mockBookingId }) });
            expect(res.status).toBe(401);
        });

        it('returns overtime rules and rates correctly when lender enabled OT', async () => {
            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: { id: mockSupervisorId } } }),
                },
                from: vi.fn((table: string) => {
                    if (table === 'bookings') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            single: vi.fn().mockResolvedValue({
                                data: {
                                    id: mockBookingId,
                                    start_date: '2026-09-01',
                                    end_date: '2026-09-10',
                                    status: 'Active',
                                    worker_id: mockWorkerId,
                                    borrower_company_id: mockBorrowerCompanyId,
                                    lender_company_id: mockLenderCompanyId,
                                    lender_company: {
                                        id: mockLenderCompanyId,
                                        name: 'Lender Corp',
                                        ot_rate_type: 'Custom_Rate',
                                    },
                                },
                                error: null,
                            }),
                        };
                    }
                    if (table === 'worker_rates') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { hourly_rate: 40, overtime_rate: 60 },
                                error: null,
                            }),
                        };
                    }
                    if (table === 'time_entries') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            gte: vi.fn().mockReturnThis(),
                            order: vi.fn().mockReturnThis(),
                            limit: vi.fn().mockReturnThis(),
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: null,
                                error: null,
                            }),
                        };
                    }
                    if (table === 'overtime_requests') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            order: vi.fn().mockResolvedValue({
                                data: [],
                                error: null,
                            }),
                        };
                    }
                    return { select: vi.fn().mockReturnThis() };
                }),
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime');
            const res = await GET(req, { params: Promise.resolve({ bookingId: mockBookingId }) });
            expect(res.status).toBe(200);
            const data = await res.json();
            expect(data.allows_overtime).toBe(true);
            expect(data.hourly_rate).toBe(40);
            expect(data.overtime_rate).toBe(60);
        });
    });

    describe('POST /api/bookings/[bookingId]/overtime (Initiation)', () => {
        it('refuses initiation if lending company has NOT enabled Overtime', async () => {
            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: { id: mockSupervisorId } } }),
                },
            });

            (getTenantContext as any).mockResolvedValue({
                company_id: mockBorrowerCompanyId,
                roles: ['supervisor'],
            });

            (createAdminClient as any).mockResolvedValue({
                from: vi.fn((table: string) => {
                    if (table === 'bookings') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            single: vi.fn().mockResolvedValue({
                                data: {
                                    id: mockBookingId,
                                    start_date: '2026-09-01',
                                    end_date: '2026-09-10',
                                    status: 'Active',
                                    worker_id: mockWorkerId,
                                    borrower_company_id: mockBorrowerCompanyId,
                                    lender_company_id: mockLenderCompanyId,
                                    lender_company: {
                                        id: mockLenderCompanyId,
                                        name: 'Lender Corp',
                                        ot_rate_type: 'Standard',
                                    },
                                },
                                error: null,
                            }),
                        };
                    }
                    return { select: vi.fn().mockReturnThis() };
                }),
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime', {
                method: 'POST',
                body: JSON.stringify({ requested_hours: 2 }),
            });

            const res = await POST(req, { params: Promise.resolve({ bookingId: mockBookingId }) });
            expect(res.status).toBe(400);
            const data = await res.json();
            expect(data.error).toContain('lending company has not enabled Overtime');
        });

        it('creates overtime request with Card_Full_Charge if last or only day', async () => {
            const todayStr = new Date().toISOString().split('T')[0];

            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: { id: mockSupervisorId } } }),
                },
            });

            (getTenantContext as any).mockResolvedValue({
                company_id: mockBorrowerCompanyId,
                company: { name: 'Borrower Corp' },
                roles: ['admin'],
            });

            let insertedRecord: any = null;

            (createAdminClient as any).mockResolvedValue({
                from: vi.fn((table: string) => {
                    if (table === 'bookings') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            single: vi.fn().mockResolvedValue({
                                data: {
                                    id: mockBookingId,
                                    start_date: todayStr,
                                    end_date: todayStr,
                                    status: 'Active',
                                    worker_id: mockWorkerId,
                                    borrower_company_id: mockBorrowerCompanyId,
                                    lender_company_id: mockLenderCompanyId,
                                    borrower_company: { id: mockBorrowerCompanyId, stripe_customer_id: 'cus_123' },
                                    lender_company: { id: mockLenderCompanyId, ot_rate_type: 'Custom_Rate' },
                                },
                                error: null,
                            }),
                        };
                    }
                    if (table === 'worker_rates') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { hourly_rate: 50, overtime_rate: 75 },
                                error: null,
                            }),
                        };
                    }
                    if (table === 'time_entries') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            gte: vi.fn().mockReturnThis(),
                            order: vi.fn().mockReturnThis(),
                            limit: vi.fn().mockReturnThis(),
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: null,
                                error: null,
                            }),
                        };
                    }
                    if (table === 'overtime_requests') {
                        return {
                            insert: vi.fn((record: any) => {
                                insertedRecord = record;
                                return {
                                    select: vi.fn().mockReturnThis(),
                                    single: vi.fn().mockResolvedValue({
                                        data: { id: 'ot_req_1', ...record },
                                        error: null,
                                    }),
                                };
                            }),
                        };
                    }
                    if (table === 'notifications') {
                        return {
                            insert: vi.fn().mockResolvedValue({ data: null, error: null }),
                        };
                    }
                    return { select: vi.fn().mockReturnThis() };
                }),
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime', {
                method: 'POST',
                body: JSON.stringify({ requested_hours: 2, notes: 'Project concrete pour extension' }),
            });

            const res = await POST(req, { params: Promise.resolve({ bookingId: mockBookingId }) });
            expect(res.status).toBe(201);
            expect(insertedRecord).toBeDefined();
            expect(insertedRecord.payment_method_type).toBe('Card_Full_Charge');
            expect(insertedRecord.overtime_rate).toBe(75);
            expect(insertedRecord.total_amount_cents).toBe(15000);
            expect(insertedRecord.status).toBe('Pending_Worker_Approval');
        });

        it('automatically approves today regular timesheet and releases payout when offering overtime', async () => {
            const todayStr = new Date().toISOString().split('T')[0];

            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: { id: mockSupervisorId } } }),
                },
            });

            (getTenantContext as any).mockResolvedValue({
                company_id: mockBorrowerCompanyId,
                company: { name: 'Borrower Corp' },
                roles: ['supervisor'],
            });

            let updatedTimesheetStatus: any = null;
            const { releasePayoutForTimeEntry } = await import('@/lib/services/payout');

            (createAdminClient as any).mockResolvedValue({
                from: vi.fn((table: string) => {
                    if (table === 'bookings') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            single: vi.fn().mockResolvedValue({
                                data: {
                                    id: mockBookingId,
                                    start_date: todayStr,
                                    end_date: '2026-09-10',
                                    status: 'Active',
                                    worker_id: mockWorkerId,
                                    borrower_company_id: mockBorrowerCompanyId,
                                    lender_company_id: mockLenderCompanyId,
                                    borrower_company: { id: mockBorrowerCompanyId, stripe_customer_id: 'cus_123' },
                                    lender_company: { id: mockLenderCompanyId, ot_rate_type: 'Custom_Rate' },
                                },
                                error: null,
                            }),
                        };
                    }
                    if (table === 'worker_rates') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { hourly_rate: 50, overtime_rate: 75 },
                                error: null,
                            }),
                        };
                    }
                    if (table === 'time_entries') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            gte: vi.fn().mockReturnThis(),
                            order: vi.fn().mockReturnThis(),
                            limit: vi.fn().mockReturnThis(),
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: {
                                    id: 'te_regular_shift_1',
                                    status: 'Pending_Verification',
                                    clock_in: `${todayStr}T08:00:00Z`,
                                    clock_out: `${todayStr}T16:00:00Z`,
                                },
                                error: null,
                            }),
                            update: vi.fn((updates: any) => {
                                updatedTimesheetStatus = updates;
                                return {
                                    eq: vi.fn().mockResolvedValue({ data: null, error: null }),
                                };
                            }),
                        };
                    }
                    if (table === 'overtime_requests') {
                        return {
                            insert: vi.fn((record: any) => ({
                                select: vi.fn().mockReturnThis(),
                                single: vi.fn().mockResolvedValue({
                                    data: { id: 'ot_req_2', ...record },
                                    error: null,
                                }),
                            })),
                        };
                    }
                    if (table === 'notifications') {
                        return {
                            insert: vi.fn().mockResolvedValue({ data: null, error: null }),
                        };
                    }
                    return { select: vi.fn().mockReturnThis() };
                }),
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime', {
                method: 'POST',
                body: JSON.stringify({ requested_hours: 2 }),
            });

            const res = await POST(req, { params: Promise.resolve({ bookingId: mockBookingId }) });
            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.timesheet_approved).toBe(true);
            expect(data.timesheet_id).toBe('te_regular_shift_1');
            expect(updatedTimesheetStatus).toBeDefined();
            expect(updatedTimesheetStatus.status).toBe('Verified');
            expect(releasePayoutForTimeEntry).toHaveBeenCalledWith('te_regular_shift_1');
        });
    });

    describe('POST /api/bookings/[bookingId]/overtime/[requestId]/respond (Worker Response & Stripe)', () => {
        it('charges card in full immediately (automatic capture) for Card_Full_Charge upon worker approval', async () => {
            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: { id: mockWorkerId } } }),
                },
            });

            let updatedStatus: any = null;

            (createAdminClient as any).mockResolvedValue({
                from: vi.fn((table: string) => {
                    if (table === 'overtime_requests') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            single: vi.fn().mockResolvedValue({
                                data: {
                                    id: 'ot_req_last_day',
                                    booking_id: mockBookingId,
                                    worker_id: mockWorkerId,
                                    requested_by: mockSupervisorId,
                                    requested_hours: 2,
                                    total_amount_cents: 15000,
                                    payment_method_type: 'Card_Full_Charge',
                                    status: 'Pending_Worker_Approval',
                                    booking: {
                                        id: mockBookingId,
                                        borrower_company: {
                                            id: mockBorrowerCompanyId,
                                            stripe_customer_id: 'cus_borrower_stripe_999',
                                        },
                                    },
                                },
                                error: null,
                            }),
                            update: vi.fn((updates: any) => {
                                updatedStatus = updates;
                                return {
                                    eq: vi.fn().mockReturnThis(),
                                    select: vi.fn().mockReturnThis(),
                                    single: vi.fn().mockResolvedValue({
                                        data: { id: 'ot_req_last_day', ...updates },
                                        error: null,
                                    }),
                                };
                            }),
                        };
                    }
                    if (table === 'notifications') {
                        return {
                            insert: vi.fn().mockResolvedValue({ data: null, error: null }),
                        };
                    }
                    return { select: vi.fn().mockReturnThis() };
                }),
            });

            (stripe.customers.retrieve as any).mockResolvedValue({
                invoice_settings: { default_payment_method: 'pm_card_valid' },
            });

            (stripe.paymentIntents.create as any).mockResolvedValue({
                id: 'pi_full_charge_123',
                status: 'succeeded',
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime/ot_req_last_day/respond', {
                method: 'POST',
                body: JSON.stringify({ action: 'approve' }),
            });

            const res = await respondPOST(req, {
                params: Promise.resolve({ bookingId: mockBookingId, requestId: 'ot_req_last_day' }),
            });

            expect(res.status).toBe(200);
            expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    amount: 15000,
                    capture_method: 'automatic',
                    confirm: true,
                })
            );
            expect(updatedStatus.payment_status).toBe('Captured');
            expect(updatedStatus.status).toBe('Approved');
        });

        it('authorizes hold (manual capture) for Escrow_Authorization upon worker approval', async () => {
            (createClient as any).mockResolvedValue({
                auth: {
                    getUser: vi.fn().mockResolvedValue({ data: { user: { id: mockWorkerId } } }),
                },
            });

            let updatedStatus: any = null;

            (createAdminClient as any).mockResolvedValue({
                from: vi.fn((table: string) => {
                    if (table === 'overtime_requests') {
                        return {
                            select: vi.fn().mockReturnThis(),
                            eq: vi.fn().mockReturnThis(),
                            single: vi.fn().mockResolvedValue({
                                data: {
                                    id: 'ot_req_future_escrow',
                                    booking_id: mockBookingId,
                                    worker_id: mockWorkerId,
                                    requested_by: mockSupervisorId,
                                    requested_hours: 3,
                                    total_amount_cents: 22500,
                                    payment_method_type: 'Escrow_Authorization',
                                    status: 'Pending_Worker_Approval',
                                    booking: {
                                        id: mockBookingId,
                                        borrower_company: {
                                            id: mockBorrowerCompanyId,
                                            stripe_customer_id: 'cus_borrower_stripe_999',
                                        },
                                    },
                                },
                                error: null,
                            }),
                            update: vi.fn((updates: any) => {
                                updatedStatus = updates;
                                return {
                                    eq: vi.fn().mockReturnThis(),
                                    select: vi.fn().mockReturnThis(),
                                    single: vi.fn().mockResolvedValue({
                                        data: { id: 'ot_req_future_escrow', ...updates },
                                        error: null,
                                    }),
                                };
                            }),
                        };
                    }
                    if (table === 'notifications') {
                        return {
                            insert: vi.fn().mockResolvedValue({ data: null, error: null }),
                        };
                    }
                    return { select: vi.fn().mockReturnThis() };
                }),
            });

            (stripe.customers.retrieve as any).mockResolvedValue({
                invoice_settings: { default_payment_method: 'pm_card_valid' },
            });

            (stripe.paymentIntents.create as any).mockResolvedValue({
                id: 'pi_escrow_hold_456',
                status: 'requires_capture',
            });

            const req = new NextRequest('http://localhost/api/bookings/' + mockBookingId + '/overtime/ot_req_future_escrow/respond', {
                method: 'POST',
                body: JSON.stringify({ action: 'approve' }),
            });

            const res = await respondPOST(req, {
                params: Promise.resolve({ bookingId: mockBookingId, requestId: 'ot_req_future_escrow' }),
            });

            expect(res.status).toBe(200);
            expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    amount: 22500,
                    capture_method: 'manual',
                    confirm: true,
                })
            );
            expect(updatedStatus.payment_status).toBe('Authorized');
            expect(updatedStatus.status).toBe('Approved');
        });
    });
});
