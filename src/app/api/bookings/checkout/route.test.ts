import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import Stripe from 'stripe';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('stripe', () => {
    return {
        default: class {
            paymentIntents = {
                create: vi.fn().mockResolvedValue({ id: 'pi_test_123' }),
            };
        },
    };
});

vi.mock('@/lib/services/mail', () => ({
    sendBookingApprovalRequestEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('/api/bookings/checkout', () => {
    let mockClient: any;
    let mockAdmin: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'borrower_user_1' } }, error: null }),
            },
            from: vi.fn((table: string) => {
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockReturnValue({
                                    maybeSingle: vi.fn().mockResolvedValue({
                                        data: {
                                            company_id: 'comp_borrower_1',
                                            roles: ['admin'],
                                            company: { name: 'Acme Builders', ot_rate_type: '1.5x' },
                                        },
                                        error: null,
                                    }),
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'cart_items') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({
                                data: [{
                                    id: 'cart_item_1',
                                    worker_id: 'worker_1',
                                    hourly_rate: 50,
                                    start_date: '2029-09-01',
                                    end_date: '2029-09-05',
                                }],
                                error: null,
                            }),
                        }),
                        delete: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ error: null }),
                        }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                single: vi.fn().mockResolvedValue({
                                    data: { stripe_customer_id: 'cus_test_borrower' },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                return mockClient;
            }),
        };

        mockAdmin = {
            from: vi.fn((table: string) => {
                if (table === 'worker_availability') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({
                                    data: [{
                                        worker_id: 'worker_1',
                                        company_id: 'comp_lender_1',
                                        available_dates: ['2029-09-01', '2029-09-02', '2029-09-03', '2029-09-04', '2029-09-05'],
                                        is_active: true,
                                    }],
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'insurance_policies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({
                                    data: [
                                        { company_id: 'comp_lender_1', insurance_type: 'General_Liability', expiration_date: '2029-12-31' },
                                        { company_id: 'comp_lender_1', insurance_type: 'Workers_Compensation', is_self_certified_by_lender: true, expiration_date: '2029-12-31' },
                                        { company_id: 'comp_lender_1', insurance_type: 'Automobile_Liability', expiration_date: '2029-12-31' },
                                        { company_id: 'comp_borrower_1', insurance_type: 'General_Liability', expiration_date: '2029-12-31' },
                                        { company_id: 'comp_borrower_1', insurance_type: 'Workers_Compensation', is_self_certified_by_lender: true, expiration_date: '2029-12-31' },
                                        { company_id: 'comp_borrower_1', insurance_type: 'Automobile_Liability', expiration_date: '2029-12-31' },
                                    ],
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'users') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'borrower_user_1', full_name: 'John Borrower', mobile_number: '6125551234', is_onboarded: true },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'projects') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'proj_1', name: 'Downtown Remodel', lat: 44.9778, lng: -93.2650, zip: '55401' },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockResolvedValue({
                                data: [{
                                    id: 'comp_lender_1',
                                    timezone: 'America/Chicago',
                                    business_hours_start: '05:00',
                                    business_hours_end: '16:00',
                                    quiet_hours_start: '20:00',
                                    quiet_hours_end: '05:00',
                                    company_rep_delegation_id: null,
                                    minimum_shift_length_hours: 8,
                                    same_day_opt_in: true,
                                }],
                                error: null,
                            }),
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: {
                                        id: 'comp_borrower_1',
                                        name: 'Acme Builders',
                                        address: '100 Main St',
                                        city: 'Minneapolis',
                                        state: 'MN',
                                        zip_code: '55401',
                                        contact_phone: '6125559876',
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_profiles') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockResolvedValue({
                                data: [{
                                    user_id: 'worker_1',
                                    same_day_notice_hours: 1.5,
                                    same_day_opt_in: true,
                                    lat: 44.9778,
                                    lng: -93.2650,
                                    home_zip_code: '55401',
                                    travel_radius_miles: 50,
                                }],
                                error: null,
                            }),
                        }),
                    };
                }
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                in: vi.fn().mockReturnValue({
                                    lt: vi.fn().mockReturnValue({
                                        gt: vi.fn().mockReturnValue({
                                            limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                                        }),
                                    }),
                                }),
                            }),
                        }),
                        insert: vi.fn().mockReturnValue({
                            select: vi.fn().mockResolvedValue({
                                data: [{
                                    id: 'booking_new_1',
                                    lender_company_id: 'comp_lender_1',
                                    worker_id: 'worker_1',
                                    sla_type: 'STANDARD_PLANNED',
                                    sla_deadline_at: '2029-09-01T10:00:00Z',
                                    start_date: '2029-09-01',
                                }],
                                error: null,
                            }),
                        }),
                    };
                }
                if (table === 'user_agreements' || table === 'notifications') {
                    return {
                        insert: vi.fn().mockResolvedValue({ data: {}, error: null }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({
                                    data: [{ user_id: 'admin_lender_1', users: { email: 'admin@lender.com', full_name: 'Lender Admin' } }],
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                return mockAdmin;
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    it('returns 400 if paymentMethodId is missing', async () => {
        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({}),
        });
        const res = await POST(req);
        expect(res.status).toBe(400);
    });

    it('processes checkout and puts funds in escrow successfully', async () => {
        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
                sector: 'Commercial',
                projectType: 'New Construction',
                roleTitle: 'Journeyman Electrician',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.success).toBe(true);
        expect(json.count).toBe(1);
    });

    it('blocks workers and supervisors from checking out with 403 Forbidden', async () => {
        mockClient.from = vi.fn((table: string) => {
            if (table === 'company_members') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: {
                                        company_id: 'comp_borrower_1',
                                        roles: ['worker'],
                                        company: { name: 'Acme Builders', ot_rate_type: '1.5x' },
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                };
            }
            return mockClient;
        });

        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(403);
        expect(json.error).toContain('Forbidden');
    });

    it('blocks checkout with 400 when same-day booking start time is earlier than earliest allowable arrival', async () => {
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());

        const originalFrom = mockAdmin.from;
        mockAdmin.from = vi.fn((table: string) => {
            if (table === 'worker_availability') {
                return {
                    select: vi.fn().mockReturnValue({
                        in: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({
                                data: [{
                                    worker_id: 'worker_1',
                                    company_id: 'comp_lender_1',
                                    available_dates: [todayStr],
                                    is_active: true,
                                }],
                                error: null,
                            }),
                        }),
                    }),
                };
            }
            return originalFrom(table);
        });

        mockClient.from = vi.fn((table: string) => {
            if (table === 'company_members') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: {
                                        company_id: 'comp_borrower_1',
                                        roles: ['admin'],
                                        company: { name: 'Acme Builders', ot_rate_type: '1.5x' },
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                };
            }
            if (table === 'cart_items') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({
                            data: [{
                                id: 'cart_item_same_day_violating',
                                worker_id: 'worker_1',
                                hourly_rate: 45,
                                start_date: todayStr,
                                end_date: todayStr,
                                selected_dates: [todayStr],
                                shift_start_time: '06:00', // Unreasonably early for same-day
                                shift_end_time: '14:00',
                                shift_hours: 8,
                                booking_type: 'Short-Term',
                            }],
                            error: null,
                        }),
                    }),
                };
            }
            return mockClient;
        });

        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.error).toMatch(/Cannot book shift|Same-day booking/);
    });

    it('blocks checkout with 400 when borrower account profile is incomplete', async () => {
        // Mock incomplete borrower profile (missing mobile number)
        const originalFrom = mockAdmin.from;
        mockAdmin.from = vi.fn((table: string) => {
            if (table === 'users') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { id: 'borrower_user_1', full_name: 'John Incomplete', mobile_number: null, is_onboarded: false },
                                error: null,
                            }),
                        }),
                    }),
                };
            }
            return originalFrom(table);
        });

        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.error).toContain('Incomplete Profile');
    });

    it('blocks checkout with 400 when project exceeds worker travel radius', async () => {
        // Mock project far away (Duluth, MN ~150 miles away from Minneapolis)
        const originalFrom = mockAdmin.from;
        mockAdmin.from = vi.fn((table: string) => {
            if (table === 'projects') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { id: 'proj_far', name: 'Duluth Port Job', lat: 46.7867, lng: -92.1005, zip: '55802' },
                                error: null,
                            }),
                        }),
                    }),
                };
            }
            return originalFrom(table);
        });

        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
                projectId: 'proj_far',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.error).toContain('exceeds the worker\'s maximum travel radius');
    });

    it('blocks checkout with 400 when an abandoned cart item contains dates in the past', async () => {
        const originalClientFrom = mockClient.from;
        mockClient.from = vi.fn((table: string) => {
            if (table === 'cart_items') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({
                            data: [{
                                id: 'cart_item_past',
                                worker_id: 'worker_1',
                                hourly_rate: 50,
                                start_date: '2020-01-01',
                                end_date: '2020-01-02',
                                selected_dates: ['2020-01-01', '2020-01-02'],
                            }],
                            error: null,
                        }),
                    }),
                };
            }
            return originalClientFrom(table);
        });

        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.error).toContain('is in the past');
    });

    it('blocks checkout with 400 when worker is already booked by another company (conflict check)', async () => {
        const originalAdminFrom = mockAdmin.from;
        mockAdmin.from = vi.fn((table: string) => {
            if (table === 'bookings') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            in: vi.fn().mockReturnValue({
                                lt: vi.fn().mockReturnValue({
                                    gt: vi.fn().mockReturnValue({
                                        limit: vi.fn().mockResolvedValue({
                                            data: [{
                                                id: 'existing_bkg_1',
                                                start_date: '2029-09-01T00:00:00Z',
                                                end_date: '2029-09-05T00:00:00Z',
                                                status: 'Confirmed',
                                            }],
                                            error: null,
                                        }),
                                    }),
                                }),
                            }),
                        }),
                    }),
                };
            }
            return originalAdminFrom(table);
        });

        const req = new NextRequest('http://localhost/api/bookings/checkout', {
            method: 'POST',
            body: JSON.stringify({
                paymentMethodId: 'pm_card_visa',
                bookingType: 'Short-Term',
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.error).toContain('Worker was already reserved by another party');
    });
});
