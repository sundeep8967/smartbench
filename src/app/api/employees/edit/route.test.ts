import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('POST /api/employees/edit RBAC', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 403 when a manager attempts to modify hourly lending rates', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'mgr_1' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'worker_member_1', roles: ['worker'] },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['manager'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/employees/edit', {
            method: 'POST',
            body: JSON.stringify({
                workerId: 'worker_1',
                hourly_rate: 75.0,
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
        const data = await res.json();
        expect(data.error).toContain('Only company admins can modify marketplace lending rates');
    });

    it('permits an admin to modify hourly lending rates', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'worker_member_1', roles: ['worker'] },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        });

        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockReturnValue({
                upsert: vi.fn().mockResolvedValue({ error: null }),
            }),
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/employees/edit', {
            method: 'POST',
            body: JSON.stringify({
                workerId: 'worker_1',
                hourly_rate: 75.0,
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.success).toBe(true);
    });

    it('returns 403 when a worker attempts to edit another worker profile', async () => {
        const { createClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'worker_user_1' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'worker_member_2', roles: ['worker'] },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['worker'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/employees/edit', {
            method: 'POST',
            body: JSON.stringify({
                workerId: 'worker_user_2',
                home_zip_code: '55401',
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
        const data = await res.json();
        expect(data.error).toContain('Only admins and managers can edit other employee profiles');
    });

    it('returns 403 when a manager attempts to modify member roles', async () => {
        const { createClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'mgr_1' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'worker_member_1', roles: ['worker'] },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['manager'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/employees/edit', {
            method: 'POST',
            body: JSON.stringify({
                workerId: 'worker_1',
                role: 'admin',
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
        const data = await res.json();
        expect(data.error).toContain('Only company admins can modify member roles');
    });

    it('returns 400 when an admin attempts to approve a profile missing English proficiency', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { id: 'worker_member_1', roles: ['worker'] },
                                    error: null,
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        });

        (createAdminClient as any).mockReturnValue({
            from: vi.fn().mockImplementation((table: string) => {
                if (table === 'users') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { full_name: 'John Doe', mobile_number: '555-123-4567' },
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_profiles') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({
                                    data: { home_zip_code: '55401', home_city: 'Minneapolis', languages: [] },
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_roles') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockReturnValue({
                                    maybeSingle: vi.fn().mockResolvedValue({
                                        data: { id: 'wr_1', trade_id: 't_1', role_id: 'r_1' },
                                    }),
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_certifications') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({
                                data: [{ id: 'cert_1' }],
                                error: null,
                            }),
                        }),
                    };
                }
                return {
                    update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
                    insert: vi.fn().mockResolvedValue({ error: null }),
                };
            }),
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/employees/edit', {
            method: 'POST',
            body: JSON.stringify({
                workerId: 'worker_1',
                approve: true,
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(400);
        const data = await res.json();
        expect(data.error).toContain('English Proficiency');
    });
});

