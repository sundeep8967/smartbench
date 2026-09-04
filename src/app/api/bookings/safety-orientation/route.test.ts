import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { NextRequest } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

describe('/api/bookings/safety-orientation', () => {
    let mockClient: any;
    let mockAdmin: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'worker_1' } }, error: null }),
            },
        };

        mockAdmin = {
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
                data: { worker_id: 'worker_1', lender_company_id: 'lender_comp_1' },
                error: null,
            }),
            insert: vi.fn().mockResolvedValue({ data: {}, error: null }),
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockAdmin);
    });

    it('returns 401 if unauthenticated', async () => {
        mockClient.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('Auth required') });
        const req = new NextRequest('http://localhost/api/bookings/safety-orientation', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'b_123' }),
        });
        const res = await POST(req);
        expect(res.status).toBe(401);
    });

    it('returns 400 if bookingId is missing', async () => {
        const req = new NextRequest('http://localhost/api/bookings/safety-orientation', {
            method: 'POST',
            body: JSON.stringify({}),
        });
        const res = await POST(req);
        expect(res.status).toBe(400);
    });

    it('logs safety orientation for worker', async () => {
        const req = new NextRequest('http://localhost/api/bookings/safety-orientation', {
            method: 'POST',
            body: JSON.stringify({ bookingId: 'b_123' }),
        });
        const res = await POST(req);
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.success).toBe(true);
        expect(mockAdmin.insert).toHaveBeenCalledWith(
            expect.objectContaining({
                user_id: 'worker_1',
                agreement_type: 'Safety_Orientation_Booking_b_123_Worker',
            })
        );
    });
});
