import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST, DELETE } from './route';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { getTenantContext } from '@/lib/auth/get-tenant-context';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('/api/upload/company-logo', () => {
    let mockClient: any;
    let mockAdmin: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: { id: 'user_123' } },
                    error: null,
                }),
            },
        };

        mockAdmin = {
            storage: {
                from: vi.fn().mockReturnValue({
                    upload: vi.fn().mockResolvedValue({ error: null }),
                    getPublicUrl: vi.fn().mockReturnValue({
                        data: { publicUrl: 'https://example.com/storage/company_logos/companies/comp_1/logo.png' },
                    }),
                }),
            },
            from: vi.fn().mockReturnValue({
                update: vi.fn().mockReturnValue({
                    eq: vi.fn().mockResolvedValue({ error: null }),
                }),
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    it('returns 401 if user is not authenticated', async () => {
        mockClient.auth.getUser.mockResolvedValue({
            data: { user: null },
            error: new Error('Not logged in'),
        });

        const req = new NextRequest('http://localhost/api/upload/company-logo', {
            method: 'POST',
        });

        const res = await POST(req);
        expect(res.status).toBe(401);
        const json = await res.json();
        expect(json.error).toBe('Unauthorized');
    });

    it('returns 403 if user role is not admin or manager', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['worker'],
        });

        const file = new File(['fake-image'], 'logo.png', { type: 'image/png' });
        const formData = new FormData();
        formData.append('file', file);

        const req = new NextRequest('http://localhost/api/upload/company-logo', {
            method: 'POST',
            body: formData,
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
        const json = await res.json();
        expect(json.error).toContain('Forbidden');
    });

    it('successfully uploads company logo for admin/manager', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
        });

        const file = new File(['fake-image'], 'logo.png', { type: 'image/png' });
        const formData = new FormData();
        formData.append('file', file);

        const req = new NextRequest('http://localhost/api/upload/company-logo', {
            method: 'POST',
        });
        vi.spyOn(req, 'formData').mockResolvedValue(formData);

        const res = await POST(req);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.success).toBe(true);
        expect(json.url).toContain('https://example.com/storage/company_logos');
    });

    it('rejects invalid file types with 400', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
        });

        const file = new File(['fake-text'], 'logo.txt', { type: 'text/plain' });
        const formData = new FormData();
        formData.append('file', file);

        const req = new NextRequest('http://localhost/api/upload/company-logo', {
            method: 'POST',
        });
        vi.spyOn(req, 'formData').mockResolvedValue(formData);

        const res = await POST(req);
        expect(res.status).toBe(400);
        const json = await res.json();
        expect(json.error).toContain('Invalid file type');
    });

    it('successfully deletes company logo for admin/manager', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
        });

        const req = new NextRequest('http://localhost/api/upload/company-logo', {
            method: 'DELETE',
        });

        const res = await DELETE(req);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.success).toBe(true);
    });
});
