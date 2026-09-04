import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

describe('/api/bookings/weather-delay', () => {
    let mockClient: any;
    let mockAdmin: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'borrower_user_1' } }, error: null }),
            },
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: { company_id: 'borrower_comp_1', roles: ['Admin'] } }),
        };

        mockAdmin = {
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
                data: { id: 'booking_123', borrower_company_id: 'borrower_comp_1', status: 'Active' },
                error: null,
            }),
            insert: vi.fn().mockResolvedValue({ data: {}, error: null }),
            update: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null })
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    it('returns 401 if user is unauthenticated', async () => {
        mockClient.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('Unauthorized') });
        const req = new NextRequest('http://localhost/api/bookings/weather-delay', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'booking_123' }),
        });
        const res = await POST(req);
        expect(res.status).toBe(401);
    });

    it('returns 400 if bookingId is missing', async () => {
        const req = new NextRequest('http://localhost/api/bookings/weather-delay', {
            method: 'POST',
            body: JSON.stringify({ reason: 'Rain' }),
        });
        const res = await POST(req);
        expect(res.status).toBe(400);
    });

    it('returns 403 if booking does not belong to user company', async () => {
        mockAdmin.single.mockResolvedValueOnce({
            data: { id: 'booking_123', borrower_company_id: 'other_comp_999', status: 'Active' },
            error: null,
        });

        const req = new NextRequest('http://localhost/api/bookings/weather-delay', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'booking_123', reason: 'Torrential downpour' }),
        });
        const res = await POST(req);
        expect(res.status).toBe(403);
    });

    it('successfully logs weather delay agreement and audit trail', async () => {
        const req = new NextRequest('http://localhost/api/bookings/weather-delay', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'booking_123', reason: 'Heavy snow storm' }),
        });
        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.success).toBe(true);
        expect(mockAdmin.insert).toHaveBeenCalled();
    });
});
