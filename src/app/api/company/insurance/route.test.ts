import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

describe('POST /api/company/insurance', () => {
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

        const req = new NextRequest('http://localhost/api/company/insurance', {
            method: 'POST',
            body: JSON.stringify({}),
        });

        const res = await POST(req);
        expect(res.status).toBe(401);
    });

    it('returns 400 when required fields are missing', async () => {
        const { createClient } = await import('@/lib/supabase/server');
        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user_1' } }, error: null }),
            },
        });

        const req = new NextRequest('http://localhost/api/company/insurance', {
            method: 'POST',
            body: JSON.stringify({ company_id: 'comp_1' }),
        });

        const res = await POST(req);
        expect(res.status).toBe(400);
        const data = await res.json();
        expect(data.error).toBe('Missing required fields');
    });

    it('returns 403 when user is not an active Admin/Manager of the company', async () => {
        const { createClient } = await import('@/lib/supabase/server');
        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user_1' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: { roles: ['worker'], status: 'Active' },
                                error: null,
                            }),
                        }),
                    }),
                }),
            }),
        });

        const req = new NextRequest('http://localhost/api/company/insurance', {
            method: 'POST',
            body: JSON.stringify({
                company_id: 'comp_1',
                insurance_type: 'General_Liability',
                expiration_date: '2027-01-01',
                document_path: 'insurance/test.pdf',
                is_self_certified: true,
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
    });

    it('successfully saves policy and deactivates previous active policy for Admin', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        
        (createClient as any).mockResolvedValue({
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user_admin' } }, error: null }),
            },
            from: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: { roles: ['admin'], status: 'Active' },
                                error: null,
                            }),
                        }),
                    }),
                }),
            }),
        });

        const updateMock = vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockResolvedValue({ error: null }),
                }),
            }),
        });

        const insertMock = vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                    data: {
                        id: 'policy_new_1',
                        company_id: 'comp_1',
                        insurance_type: 'General_Liability',
                        expiration_date: '2027-01-01',
                        document_url: 'insurance/test.pdf',
                        is_active: true,
                        is_self_certified_by_lender: true,
                    },
                    error: null,
                }),
            }),
        });

        (createAdminClient as any).mockResolvedValue({
            from: vi.fn().mockImplementation((table: string) => {
                if (table === 'insurance_policies') {
                    return {
                        update: updateMock,
                        insert: insertMock,
                    };
                }
                return {};
            }),
        });

        const req = new NextRequest('http://localhost/api/company/insurance', {
            method: 'POST',
            body: JSON.stringify({
                company_id: 'comp_1',
                insurance_type: 'General_Liability',
                expiration_date: '2027-01-01',
                document_path: 'insurance/test.pdf',
                is_self_certified: true,
            }),
        });

        const res = await POST(req);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.success).toBe(true);
        expect(json.policy.id).toBe('policy_new_1');
    });
});
