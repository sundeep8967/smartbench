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
        workerUsersData = [{ id: 'w_1', full_name: 'Heather W.', is_banned: false }];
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
                    };
                }
                return {
                    select: vi.fn().mockReturnThis(),
                    in: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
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
});
