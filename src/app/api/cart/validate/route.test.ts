import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

describe('/api/cart/validate', () => {
    let mockSupabase: any;
    let mockAdminSupabase: any;
    let cartItemsData: any[];
    let workerUsersData: any[];
    let workerProfilesData: any[];
    let membershipsData: any[];

    beforeEach(() => {
        vi.clearAllMocks();

        cartItemsData = [{ id: 'cart_1', worker_id: 'w_1' }];
        workerUsersData = [{ id: 'w_1', full_name: 'Heather W.', is_banned: false, user_state: 'Profile_Complete' }];
        workerProfilesData = [{ user_id: 'w_1' }];
        membershipsData = [{ user_id: 'w_1', company_id: 'lender_1', status: 'Active', companies: { id: 'lender_1', name: 'Apex Coatings', is_banned: false } }];

        mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'borrower_user_1' } } }),
            },
            from: vi.fn((table: string) => {
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: { company_id: 'borrower_comp_1', roles: ['Admin'] } }),
                    };
                }
                if (table === 'cart_items') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockResolvedValue({ data: cartItemsData, error: null }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                };
            }),
        };

        mockAdminSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'users') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        in: vi.fn().mockResolvedValue({ data: workerUsersData }),
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { id: 'borrower_user_1', full_name: 'Borrower Test', mobile_number: '6125551234', is_onboarded: true },
                                error: null,
                            }),
                        }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        in: vi.fn().mockResolvedValue({ data: [{ id: 'lender_1', timezone: 'America/Chicago' }] }),
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({
                                data: { id: 'borrower_comp_1', name: 'Borrower Co', address: '123 Main St', contact_phone: '6125559876' },
                                error: null,
                            }),
                        }),
                    };
                }
                if (table === 'worker_profiles') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        in: vi.fn().mockResolvedValue({ data: workerProfilesData }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        in: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockResolvedValue({ data: membershipsData }),
                        update: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ data: null, error: null }),
                        }),
                    };
                }
                if (table === 'worker_rates') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        in: vi.fn().mockResolvedValue({ data: [{ worker_id: 'w_1', company_id: 'lender_1', hourly_rate: 55 }] }),
                    };
                }
                if (table === 'insurance_policies') {
                    const policies = [
                        { insurance_type: 'General_Liability', expiration_date: '2029-12-31' },
                        { insurance_type: 'Workers_Compensation', expiration_date: '2029-12-31', is_self_certified_by_lender: true },
                        { insurance_type: 'Automobile_Liability', expiration_date: '2029-12-31' },
                    ];
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ data: policies, error: null }),
                        }),
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    in: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    update: vi.fn().mockReturnValue({
                        eq: vi.fn().mockResolvedValue({ data: null, error: null }),
                    }),
                };
            }),
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        (createAdminClient as any).mockResolvedValue(mockAdminSupabase);
    });

    it('should return 401 if not authenticated', async () => {
        mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null } });
        const req = new NextRequest('http://localhost/api/cart/validate');
        const res = await GET(req);
        expect(res.status).toBe(401);
    });

    it('should return valid: true when all workers and lending companies exist', async () => {
        const req = new NextRequest('http://localhost/api/cart/validate');
        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.valid).toBe(true);
        expect(json.invalidItems).toHaveLength(0);
    });

    it('should detect when lending company has been deleted or is inactive', async () => {
        membershipsData = []; // Lending company deleted!

        const req = new NextRequest('http://localhost/api/cart/validate');
        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.valid).toBe(false);
        expect(json.invalidItems).toHaveLength(1);
        expect(json.invalidItems[0].reason).toContain('lending company');
    });

    it('should detect when worker is banned or deleted', async () => {
        workerUsersData = []; // Worker deleted!

        const req = new NextRequest('http://localhost/api/cart/validate');
        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.valid).toBe(false);
        expect(json.invalidItems).toHaveLength(1);
        expect(json.invalidItems[0].reason).toContain('no longer listed');
    });

    it('should return 400 when borrower user profile is incomplete (missing phone)', async () => {
        // Mock borrower user with missing mobile number
        const originalFrom = mockAdminSupabase.from;
        mockAdminSupabase.from = vi.fn((table: string) => {
            if (table === 'users') {
                return {
                    select: vi.fn().mockReturnThis(),
                    in: vi.fn().mockResolvedValue({ data: workerUsersData }),
                    eq: vi.fn().mockReturnValue({
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: { id: 'borrower_user_1', full_name: 'Heather Admin', mobile_number: null, is_onboarded: false },
                            error: null,
                        }),
                    }),
                };
            }
            return originalFrom(table);
        });

        const req = new NextRequest('http://localhost/api/cart/validate');
        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.valid).toBe(false);
        expect(json.complianceBlocked).toBe(true);
        expect(json.error).toContain('personal profile is incomplete');
    });

    it('should return 400 when borrower company profile is incomplete (missing address and phone)', async () => {
        // Mock borrower company with missing address & phone
        const originalFrom = mockAdminSupabase.from;
        mockAdminSupabase.from = vi.fn((table: string) => {
            if (table === 'companies') {
                return {
                    select: vi.fn().mockReturnThis(),
                    in: vi.fn().mockResolvedValue({ data: [] }),
                    eq: vi.fn().mockReturnValue({
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: { id: 'borrower_comp_1', name: 'Unsetup LLC', address: '', contact_phone: '' },
                            error: null,
                        }),
                    }),
                };
            }
            return originalFrom(table);
        });

        const req = new NextRequest('http://localhost/api/cart/validate');
        const res = await GET(req);
        const json = await res.json();

        expect(res.status).toBe(400);
        expect(json.valid).toBe(false);
        expect(json.complianceBlocked).toBe(true);
        expect(json.error).toContain('company profile is incomplete');
    });
});
