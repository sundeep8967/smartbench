import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { getTenantContext } from '@/lib/auth/get-tenant-context';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('/api/cart', () => {
    let mockSupabase: any;

    beforeEach(() => {
        vi.clearAllMocks();
        (getTenantContext as any).mockResolvedValue({ company_id: 'comp_1', roles: ['Admin'] });

        const mockChain: any = {
            select: vi.fn().mockReturnThis(),
            insert: vi.fn().mockReturnThis(),
            update: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: { company_id: 'comp_1', roles: ['Admin'] } }),
            maybeSingle: vi.fn().mockResolvedValue({
                data: {
                    company_id: 'comp_1',
                    roles: ['Admin'],
                    companies: { id: 'comp_2', is_banned: false },
                    is_banned: false,
                    user_state: 'Profile_Complete',
                    hourly_rate: 50,
                }
            }),
            then: (resolve: any) => resolve({ data: [{ company_id: 'comp_1', roles: ['Admin'] }], error: null }),
        };

        const insuranceChain: any = {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockImplementation(() => insuranceChain),
            then: (resolve: any) => resolve({
                data: [
                    { insurance_type: 'General_Liability', expiration_date: '2029-12-31', is_active: true },
                    { insurance_type: 'Workers_Compensation', expiration_date: '2029-12-31', is_active: true },
                    { insurance_type: 'Automobile_Liability', expiration_date: '2029-12-31', is_active: true },
                ],
                error: null,
            }),
        };

        const nullSingleChain: any = {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            then: (resolve: any) => resolve({ data: [], error: null }),
        };

        mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user_1' } } }),
            },
            from: vi.fn().mockImplementation((table: string) => {
                if (table === 'insurance_policies') return insuranceChain;
                if (table === 'worker_profiles' || table === 'worker_availability') return nullSingleChain;
                return mockChain;
            }),
            select: mockChain.select,
            insert: mockChain.insert,
            update: mockChain.update,
            eq: mockChain.eq,
            in: mockChain.in,
            order: mockChain.order,
            single: mockChain.single,
            maybeSingle: mockChain.maybeSingle,
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        (createAdminClient as any).mockResolvedValue(mockSupabase);
    });

    describe('GET', () => {
        it('should return 401 if unauthorized', async () => {
            mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null } });
            const req = new NextRequest('http://localhost/api/cart');
            const res = await GET(req);

            expect(res.status).toBe(401);
        });

        it('should return 403 if no active company', async () => {
            (getTenantContext as any).mockResolvedValueOnce(null);

            const req = new NextRequest('http://localhost/api/cart');
            const res = await GET(req);

            expect(res.status).toBe(403);
        });

        it('should return 403 if user is not admin or manager', async () => {
            (getTenantContext as any).mockResolvedValueOnce({ company_id: 'comp_1', roles: ['worker'] });

            const req = new NextRequest('http://localhost/api/cart');
            const res = await GET(req);

            expect(res.status).toBe(403);
            const json = await res.json();
            expect(json.error).toContain('Forbidden');
        });

        it('should return cart items on success', async () => {
            const mockCartItems = [{ id: 'item_1', worker_id: 'w1' }];
            mockSupabase.order.mockResolvedValueOnce({ data: mockCartItems, error: null });

            const req = new NextRequest('http://localhost/api/cart');
            const res = await GET(req);
            const json = await res.json();

            expect(res.status).toBe(200);
            expect(json[0].id).toBe('item_1');
            expect(json[0].employee_id).toBe('w1');
        });
    });

    describe('POST', () => {
        it('should return 400 if missing required fields', async () => {
            const req = new NextRequest('http://localhost/api/cart', {
                method: 'POST',
                body: JSON.stringify({ work_order_id: 'wo_1' }), // Missing worker_id, start_date, end_date
            });
            const res = await POST(req);

            expect(res.status).toBe(400);
        });

        it('should insert cart item on success', async () => {
            const req = new NextRequest('http://localhost/api/cart', {
                method: 'POST',
                body: JSON.stringify({
                    employee_id: 'w_1',
                    hourly_rate: 20,
                    start_date: '2026-01-01',
                    end_date: '2026-01-31'
                }),
            });

            const mockInsertedData = { id: 'new_item_1' };
            mockSupabase.maybeSingle
                .mockResolvedValueOnce({ data: { id: 'w_1', is_banned: false, user_state: 'Profile_Complete' } }) // For workerCheck
                .mockResolvedValueOnce({ data: { company_id: 'comp_2', status: 'Active', companies: { id: 'comp_2', is_banned: false } } }) // For memberCheck
                .mockResolvedValueOnce({ data: { hourly_rate: 50 } }) // For workerRateCheck
                .mockResolvedValueOnce({ data: null }) // For workerProfile
                .mockResolvedValueOnce({ data: null }) // For workerAvail
                .mockResolvedValueOnce({ data: { id: 'comp_2', same_day_opt_in: true } }) // For lenderComp
                .mockResolvedValueOnce({ data: null }) // For existing check
                .mockResolvedValueOnce({ data: mockInsertedData, error: null }); // For insert query

            const res = await POST(req);
            const json = await res.json();

            expect(res.status).toBe(200);
            expect(mockSupabase.insert).toHaveBeenCalled();
        });

        it('should return 409 if unique violation occurs', async () => {
            const req = new NextRequest('http://localhost/api/cart', {
                method: 'POST',
                body: JSON.stringify({
                    employee_id: 'w_1',
                    hourly_rate: 20,
                    start_date: '2026-01-01',
                    end_date: '2026-01-31'
                }),
            });

            mockSupabase.maybeSingle
                .mockResolvedValueOnce({ data: { id: 'w_1', is_banned: false, user_state: 'Profile_Complete' } }) // For workerCheck
                .mockResolvedValueOnce({ data: { company_id: 'comp_2', status: 'Active', companies: { id: 'comp_2', is_banned: false } } }) // For memberCheck
                .mockResolvedValueOnce({ data: { hourly_rate: 50 } }) // For workerRateCheck
                .mockResolvedValueOnce({ data: { id: 'existing_item_1' } }); // For existing check

            const res = await POST(req);
            expect(res.status).toBe(409);
        });

        it('should return 403 on POST if user is not admin or manager', async () => {
            (getTenantContext as any).mockResolvedValueOnce({ company_id: 'comp_1', roles: ['supervisor'] });

            const req = new NextRequest('http://localhost/api/cart', {
                method: 'POST',
                body: JSON.stringify({
                    employee_id: 'w_1',
                    start_date: '2026-01-01',
                    end_date: '2026-01-31'
                }),
            });

            const res = await POST(req);
            expect(res.status).toBe(403);
            const json = await res.json();
            expect(json.error).toContain('Forbidden');
        });

        it('should return 400 if lending company no longer exists or is inactive', async () => {
            const req = new NextRequest('http://localhost/api/cart', {
                method: 'POST',
                body: JSON.stringify({
                    employee_id: 'w_deleted_comp',
                    hourly_rate: 65,
                    start_date: '2026-09-20',
                    end_date: '2026-09-25'
                }),
            });

            mockSupabase.maybeSingle
                .mockResolvedValueOnce({ data: { id: 'w_deleted_comp', is_banned: false, user_state: 'Profile_Complete' } }) // For workerCheck
                .mockResolvedValueOnce({ data: null }); // memberCheck fails (company inactive or deleted)

            const res = await POST(req);
            expect(res.status).toBe(400);
            const json = await res.json();
            expect(json.error).toBe("The lending company supplying this worker no longer exists or is inactive");
        });

        it('should return 400 if worker is banned or not listed', async () => {
            const req = new NextRequest('http://localhost/api/cart', {
                method: 'POST',
                body: JSON.stringify({
                    employee_id: 'w_banned',
                    hourly_rate: 65,
                    start_date: '2026-09-20',
                    end_date: '2026-09-25'
                }),
            });

            mockSupabase.maybeSingle
                .mockResolvedValueOnce({ data: { id: 'w_banned', is_banned: true } }); // workerCheck shows banned

            const res = await POST(req);
            expect(res.status).toBe(400);
            const json = await res.json();
            expect(json.error).toBe("This worker is no longer listed or active on SmartBench");
        });
    });
});
