import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './[bookingId]/route';
import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getTenantContext } from '@/lib/auth/get-tenant-context';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('/api/receipts/[bookingId]', () => {
    let mockClient: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({
                    data: { user: { id: 'usr_borrower' } },
                    error: null,
                }),
            },
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({ data: [], error: null }),
            maybeSingle: vi.fn().mockResolvedValue({
                data: {
                    id: 'book_receipt_123',
                    borrower_company_id: 'comp_borrower',
                    lender_company_id: 'comp_lender',
                    status: 'Confirmed',
                    total_amount: 144000, // $1,440.00
                    service_fee_amount: 33230,
                    worker_payout_amount: 110770,
                    all_inclusive_billing_rate: 65,
                    marketplace_hourly_rate: 50,
                    start_date: '2026-09-05',
                    end_date: '2026-09-08',
                    created_at: '2026-09-02T10:00:00Z',
                    stripe_payment_intent_id: 'pi_receipt_test_999',
                    borrower_company: {
                        id: 'comp_borrower',
                        name: 'Northern Ridge Builders',
                        billing_email: 'ap@northernridge.com',
                        state: 'MN',
                    },
                    lender_company: {
                        id: 'comp_lender',
                        name: 'Sundeep Framing Contractors',
                        billing_email: 'payouts@sundeep.com',
                        state: 'MN',
                    },
                    worker: {
                        id: 'usr_worker',
                        full_name: 'John Carpenter',
                    },
                    project: {
                        name: 'Eden Prairie Civic Center',
                        address: '8000 Flying Cloud Dr',
                        city: 'Eden Prairie',
                        state: 'MN',
                    }
                },
                error: null,
            }),
        };

        (createClient as any).mockResolvedValue(mockClient);
    });

    it('generates a tax-compliant Borrower Secondment Invoice when viewed by Borrower', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_borrower',
            roles: ['Admin'],
        });

        const req = new NextRequest('http://localhost/api/receipts/book_receipt_123');
        const res = await GET(req, { params: Promise.resolve({ bookingId: 'book_receipt_123' }) });
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.receiptType).toBe('BORROWER_INVOICE');
        expect(json.viewerRole).toBe('BORROWER');
        expect(json.receiptNumber).toBe('INV-SB-BOOK_REC');
        expect(json.borrower.name).toBe('Northern Ridge Builders');
        expect(json.lender.name).toBe('Sundeep Framing Contractors');
        expect(json.financials.totalPaidAmount).toBe('1440.00');
        expect(json.financials.taxAmount).toBe('0.00');
        expect(json.statutoryFramework.doctrine).toContain('Minn. Stat. § 176.061');
    });

    it('generates a Lender Settlement Remittance Advice when viewed by Lender', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_lender',
            roles: ['Admin'],
        });

        const req = new NextRequest('http://localhost/api/receipts/book_receipt_123');
        const res = await GET(req, { params: Promise.resolve({ bookingId: 'book_receipt_123' }) });
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.receiptType).toBe('LENDER_REMITTANCE');
        expect(json.viewerRole).toBe('LENDER');
        expect(json.receiptNumber).toBe('REM-SB-BOOK_REC');
        expect(json.financials.lenderNetPayout).toBe('1107.70');
    });

    it('denies access if user is neither borrower nor lender nor superadmin', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_unrelated_stranger',
            roles: ['Admin'],
        });

        const req = new NextRequest('http://localhost/api/receipts/book_receipt_123');
        const res = await GET(req, { params: Promise.resolve({ bookingId: 'book_receipt_123' }) });
        expect(res.status).toBe(403);
    });

    it('includes approved overtime requests as dedicated line items and updates total invoice amount', async () => {
        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_borrower',
            roles: ['Admin'],
        });

        mockClient.in.mockResolvedValueOnce({
            data: [
                {
                    id: 'ot_req_test_1',
                    shift_date: '2026-09-06',
                    requested_hours: 2,
                    overtime_rate: 75,
                    total_amount_cents: 15000, // $150.00
                    service_fee_amount_cents: 4500, // $45.00 (30%)
                    worker_payout_amount_cents: 10500, // $105.00 (70%)
                    payment_status: 'Captured',
                    status: 'Approved',
                }
            ],
            error: null,
        });

        const req = new NextRequest('http://localhost/api/receipts/book_receipt_123');
        const res = await GET(req, { params: Promise.resolve({ bookingId: 'book_receipt_123' }) });
        const json = await res.json();

        expect(res.status).toBe(200);
        expect(json.overtimeLineItems).toHaveLength(1);
        expect(json.overtimeLineItems[0].hours).toBe(2);
        expect(json.overtimeLineItems[0].rate).toBe('75.00');
        expect(json.overtimeLineItems[0].totalAmount).toBe('150.00');
        // Combined total: regular $1440.00 + overtime $150.00 = $1590.00
        expect(json.financials.regularLaborAmount).toBe('1440.00');
        expect(json.financials.overtimeLaborAmount).toBe('150.00');
        expect(json.financials.totalPaidAmount).toBe('1590.00');
    });
});
