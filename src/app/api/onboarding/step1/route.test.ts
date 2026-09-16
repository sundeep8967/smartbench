import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

describe('/api/onboarding/step1', () => {
    let mockSupabase: any;

    beforeEach(async () => {
        vi.clearAllMocks();

        mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user_1' } }, error: null }),
            },
            from: vi.fn().mockReturnThis(),
            insert: vi.fn().mockReturnThis(),
            update: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            ilike: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: { id: 'comp_1' }, error: null }),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        const { createAdminClient } = await import('@/lib/supabase/server');
        (createAdminClient as any).mockResolvedValue(mockSupabase);
    });

    it('should return 401 if unauthorized', async () => {
        mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('Auth error') });
        const req = new NextRequest('http://localhost/api/onboarding/step1', { method: 'POST' });
        const res = await POST(req);

        expect(res.status).toBe(401);
    });

    it('should handle company creation failure', async () => {
        const errorMsg = 'DB constraint failed';
        // First check: user has no company
        mockSupabase.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
        // Second check: insertion fails
        mockSupabase.single.mockResolvedValueOnce({ data: null, error: { message: errorMsg } });

        const req = new NextRequest('http://localhost/api/onboarding/step1', {
            method: 'POST',
            body: JSON.stringify({
                companyName: 'Acme',
                address: '123 St',
                city: 'Anytown',
                state: 'NY',
                zipCode: '12345',
                ein: '12-3456789',
                contactPhone: '1234567890'
            }),
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(500);
        expect(json.error).toContain(errorMsg);
    });

    it('should return success and company ID when both steps succeed', async () => {
        const req = new NextRequest('http://localhost/api/onboarding/step1', {
            method: 'POST',
            body: JSON.stringify({
                companyName: 'Acme Corp',
                address: '456 Ave',
                city: 'Othertown',
                state: 'CA',
                zipCode: '90210',
                ein: '98-7654321',
                contactPhone: '0987654321'
            }),
        });

        // 1st insert handles chains: .maybeSingle() for company check
        // 2nd insert handles chains: .insert().select().single() for company creation
        // 3rd insert doesn't chain select/single, just returns { error: null }
        mockSupabase.maybeSingle.mockResolvedValueOnce({ data: null, error: null });

        mockSupabase.insert.mockImplementationOnce(() => ({
            select: () => ({ single: async () => ({ data: { id: 'comp_new_1' }, error: null }) })
        }));

        mockSupabase.insert.mockImplementationOnce(async () => ({ error: null }));

        // Mock auth.updateUser
        mockSupabase.auth.updateUser = vi.fn().mockResolvedValue({ data: {}, error: null });

        // Mock update on users table
        mockSupabase.from.mockImplementation((table: string) => {
            if (table === 'users') {
                return {
                    update: () => ({
                        eq: () => ({
                            select: () => ({
                                single: async () => ({ data: { email: 'test@example.com', full_name: 'Test User' }, error: null })
                            })
                        })
                    })
                };
            }
            return mockSupabase; // Default behavior
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.companyId).toBe('comp_new_1');
    });

    it('should permit creating a company with the same name as an existing company', async () => {
        const req = new NextRequest('http://localhost/api/onboarding/step1', {
            method: 'POST',
            body: JSON.stringify({
                companyName: 'Acme Corp',
                address: '789 Blvd',
                city: 'Austin',
                state: 'TX',
                zipCode: '78701',
                contactPhone: '5551234567'
            }),
        });

        // User has no existing membership
        mockSupabase.maybeSingle.mockResolvedValueOnce({ data: null, error: null });

        mockSupabase.insert.mockImplementationOnce(() => ({
            select: () => ({ single: async () => ({ data: { id: 'comp_duplicate_name' }, error: null }) })
        }));
        mockSupabase.insert.mockImplementationOnce(async () => ({ error: null }));
        mockSupabase.auth.updateUser = vi.fn().mockResolvedValue({ data: {}, error: null });
        mockSupabase.from.mockImplementation((table: string) => {
            if (table === 'users') {
                return {
                    update: () => ({
                        eq: () => ({
                            select: () => ({
                                single: async () => ({ data: { email: 'recreated@example.com', full_name: 'Recreated User' }, error: null })
                            })
                        })
                    })
                };
            }
            return mockSupabase;
        });

        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.companyId).toBe('comp_duplicate_name');
    });
});

