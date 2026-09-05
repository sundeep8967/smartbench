import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST, DELETE, PATCH } from './route';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { getTenantContext } from '@/lib/auth/get-tenant-context';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('/api/upload/insurance RBAC', () => {
    let mockClient: any;
    let mockAdmin: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: { id: 'supervisor_1' } },
                    error: null,
                }),
            },
        };

        mockAdmin = {
            from: vi.fn(),
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    it('blocks supervisor from uploading insurance with 403 Forbidden', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['supervisor'],
        });

        const formData = new FormData();
        formData.append('insurance_type', 'General_Liability');
        formData.append('expiration_date', '2026-12-31');

        const req = new NextRequest('http://localhost/api/upload/insurance', {
            method: 'POST',
            body: formData,
        });

        const res = await POST(req);
        expect(res.status).toBe(403);
        const json = await res.json();
        expect(json.error).toContain('Only managers and admins');
    });

    it('blocks supervisor from deleting insurance with 403 Forbidden', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['supervisor'],
        });

        const req = new NextRequest('http://localhost/api/upload/insurance?id=pol_123', {
            method: 'DELETE',
        });

        const res = await DELETE(req);
        expect(res.status).toBe(403);
        const json = await res.json();
        expect(json.error).toContain('Only managers and admins');
    });

    it('blocks supervisor from editing insurance with 403 Forbidden', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['supervisor'],
        });

        const req = new NextRequest('http://localhost/api/upload/insurance', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ policy_id: 'pol_123', policy_number: 'NEW123' }),
        });

        const res = await PATCH(req);
        expect(res.status).toBe(403);
        const json = await res.json();
        expect(json.error).toContain('Only managers and admins');
    });
});
