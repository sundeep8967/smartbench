import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { DELETE } from './route';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('Unlist Employee API (DELETE /api/employees/list)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('unlists worker by deactivating availability and reverting user_state to Profile_Complete without setting company_members to Inactive', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const mockAvailabilityUpdate = vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null }),
            }),
        });

        const mockUsersUpdate = vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
        });

        const mockCompanyMembersUpdate = vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null }),
            }),
        });

        const mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
            from: vi.fn((table: string) => {
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockReturnValue({
                                    maybeSingle: vi.fn().mockResolvedValue({
                                        data: { id: 'member_worker_1' },
                                        error: null,
                                    }),
                                }),
                            }),
                        }),
                        update: mockCompanyMembersUpdate,
                    };
                }
                if (table === 'worker_availability') {
                    return {
                        update: mockAvailabilityUpdate,
                    };
                }
                if (table === 'users') {
                    return {
                        update: mockUsersUpdate,
                    };
                }
                return {};
            }),
        };

        const mockAdminSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'worker_availability') {
                    return {
                        update: mockAvailabilityUpdate,
                    };
                }
                if (table === 'users') {
                    return {
                        update: mockUsersUpdate,
                    };
                }
                return {};
            }),
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        (createAdminClient as any).mockResolvedValue(mockAdminSupabase);

        const req = new NextRequest('http://localhost/api/employees/list', {
            method: 'DELETE',
            body: JSON.stringify({
                workerId: 'worker_1',
            }),
        });

        const res = await DELETE(req);
        expect(res.status).toBe(200);

        // 1. Worker availability deactivated
        expect(mockAvailabilityUpdate).toHaveBeenCalledWith({ is_active: false });

        // 2. User state reverted to Profile_Complete
        expect(mockUsersUpdate).toHaveBeenCalledWith(
            expect.objectContaining({ user_state: 'Profile_Complete' })
        );

        // 3. CRITICAL: company_members must NOT be updated to Inactive
        expect(mockCompanyMembersUpdate).not.toHaveBeenCalled();
    });
});

