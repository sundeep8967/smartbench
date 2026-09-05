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

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
}));

describe('POST /api/company/policies RBAC', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns 401 when user is not authenticated', async () => {
        const { createClient } = await import('@/lib/supabase/server');
        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: new Error('Unauthorized') }),
            },
        });

        const req = new NextRequest('http://localhost/api/company/policies', {
            method: 'POST',
            body: JSON.stringify({}),
        });

        const res = await POST(req);
        expect(res.status).toBe(401);
    });

    it('returns 403 when a manager attempts to modify company policies', async () => {
        const { createClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'mgr_1' } }, error: null }),
            },
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['manager'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/company/policies', {
            method: 'POST',
            body: JSON.stringify({
                break_policy_type: 'Paid',
                lunch_policy_type: 'Unpaid',
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
        const data = await res.json();
        expect(data.error).toContain('Only company admins can modify company policies');
    });

    it('permits an admin to modify company policies', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
        });

        const mockUpdate = vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
        });

        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockReturnValue({
                update: mockUpdate,
            }),
        });

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const req = new NextRequest('http://localhost/api/company/policies', {
            method: 'POST',
            body: JSON.stringify({
                break_policy_type: 'Paid',
                lunch_policy_type: 'Unpaid',
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.success).toBe(true);
    });
});
