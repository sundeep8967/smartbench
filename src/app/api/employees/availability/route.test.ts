import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST, GET, DELETE } from './route';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('Worker Availability API (/api/employees/availability)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('allows an admin to save availability dates for a worker with Pending_Review without throwing an approval or marketplace error', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const mockSingle = vi.fn().mockResolvedValue({
            data: {
                id: 'avail_1',
                worker_id: 'worker_pending',
                company_id: 'comp_1',
                available_dates: ['2028-08-10', '2028-08-11'],
                is_active: false,
            },
            error: null,
        });

        const mockUpsert = vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
                single: mockSingle,
            }),
        });

        const mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
            from: vi.fn((table: string) => {
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { recall_notice_days: 3 },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockReturnValue({
                                    maybeSingle: vi.fn().mockResolvedValue({
                                        data: { company_id: 'comp_1' },
                                        error: null,
                                    }),
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_availability') {
                    return {
                        upsert: mockUpsert,
                    };
                }
                return {};
            }),
        };

        const mockAdminSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'users') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { user_state: 'Pending_Review' },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                return {};
            }),
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        (createAdminClient as any).mockResolvedValue(mockAdminSupabase);

        const req = new NextRequest('http://localhost/api/employees/availability', {
            method: 'POST',
            body: JSON.stringify({
                worker_id: 'worker_pending',
                available_dates: ['2028-08-10', '2028-08-11'],
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.success).toBe(true);

        // Verify that because the worker is Pending_Review, is_active is set to false (NOT published to marketplace automatically)
        // and minimum_shift_length_hours is not overwritten when omitted from the request body
        expect(mockUpsert).toHaveBeenCalledWith(
            expect.objectContaining({
                worker_id: 'worker_pending',
                company_id: 'comp_1',
                available_dates: ['2028-08-10', '2028-08-11'],
                is_active: false,
            }),
            expect.anything()
        );
        const upsertPayload = mockUpsert.mock.calls[0][0];
        expect(upsertPayload).not.toHaveProperty('minimum_shift_length_hours');
    });

    it('sets is_active = true on availability when the worker has already been Listed by an administrator', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const mockUpsert = vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                    data: {
                        id: 'avail_2',
                        worker_id: 'worker_listed',
                        company_id: 'comp_1',
                        available_dates: ['2028-08-10'],
                        is_active: true,
                    },
                    error: null,
                }),
            }),
        });

        const mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
            from: vi.fn((table: string) => {
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { recall_notice_days: 3 },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockReturnValue({
                                    maybeSingle: vi.fn().mockResolvedValue({
                                        data: { company_id: 'comp_1' },
                                        error: null,
                                    }),
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_availability') {
                    return { upsert: mockUpsert };
                }
                return {};
            }),
        };

        const mockAdminSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'users') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { user_state: 'Listed' },
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                return {};
            }),
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        (createAdminClient as any).mockResolvedValue(mockAdminSupabase);

        const req = new NextRequest('http://localhost/api/employees/availability', {
            method: 'POST',
            body: JSON.stringify({
                worker_id: 'worker_listed',
                available_dates: ['2028-08-10'],
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(200);

        // When user_state === 'Listed', is_active is maintained as true
        expect(mockUpsert).toHaveBeenCalledWith(
            expect.objectContaining({
                worker_id: 'worker_listed',
                is_active: true,
            }),
            expect.anything()
        );
    });

    it('GET loads availability records even when is_active is false so the admin can view and edit saved dates', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const mockOrder = vi.fn().mockResolvedValue({
            data: [{ id: 'avail_1', worker_id: 'worker_pending', is_active: false, available_dates: ['2028-08-10'] }],
            error: null,
        });

        const mockAdminSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'worker_availability') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                order: mockOrder,
                            }),
                        }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({ data: { recall_notice_days: 3 }, error: null }),
                            }),
                        }),
                    };
                }
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                in: vi.fn().mockResolvedValue({ data: [], error: null }),
                            }),
                        }),
                    };
                }
                return {};
            }),
        };

        (createClient as any).mockResolvedValue({
            auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }) },
        });
        (createAdminClient as any).mockResolvedValue(mockAdminSupabase);

        const req = new NextRequest('http://localhost/api/employees/availability?worker_id=worker_pending');
        const res = await GET(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.availability).toHaveLength(1);
        expect(data.availability[0].available_dates).toEqual(['2028-08-10']);
    });
});
