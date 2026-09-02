import { describe, it, expect, vi } from 'vitest';
import { formatEvidenceNarrative, submitStripeDisputeEvidence, EvidenceLockerData } from './evidence-locker';

describe('Evidence Locker Service', () => {
    const mockEvidenceData: EvidenceLockerData = {
        bookingId: 'book_9921',
        stripePaymentIntentId: 'pi_test_39102931',
        borrowerCompanyName: 'Apex General Contracting LLC',
        borrowerContactEmail: 'billing@apexgc.com',
        borrowerPhone: '(612) 555-0199',
        lenderCompanyName: 'Sundeep Construction LLC',
        dispatchedWorkerName: 'Steve Johnson',
        projectTitle: 'Hennepin Health Medical Center Framing',
        projectAddress: '1000 1st Ave S',
        projectCity: 'Minneapolis',
        projectState: 'MN',
        startDate: '2026-09-02',
        endDate: '2026-09-10',
        hourlyRate: 36.40,
        totalAmount: 232960,
        agreementAcceptedAt: '2026-09-02T11:27:23Z',
        agreementSignerIp: '198.51.100.42',
        agreementSignerUserAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        agreementTermsVersion: 'v3.0',
        statutoryDoctrine: 'Minn. Stat. § 176.061 / Danek v. Meldrum Mfg. Co.',
        statutoryRiderText: 'This Secondment Addendum is executed pursuant to Minn. Stat. § 176.061 and the Minnesota Loaned Servant Doctrine.',
        shifts: [
            {
                id: 'te_1',
                date: '2026-09-02',
                clockIn: '2026-09-02T07:01:14Z',
                clockOut: '2026-09-02T15:32:00Z',
                hoursWorked: 8.5,
                gpsClockIn: { lat: 44.9778, lng: -93.2650, accuracy: 5 },
                gpsClockOut: { lat: 44.9779, lng: -93.2652, accuracy: 4 },
                photoUrl: 'https://storage.smartbench.com/photos/punch_te_1.jpg',
                status: 'Verified',
                approvedAt: '2026-09-02T16:00:00Z',
                tacitConsent: false,
            },
            {
                id: 'te_2',
                date: '2026-09-03',
                clockIn: '2026-09-03T07:00:00Z',
                clockOut: '2026-09-03T15:30:00Z',
                hoursWorked: 8.5,
                status: 'Verified',
                tacitConsent: true,
                approvedAt: '2026-09-03T19:30:00Z',
            }
        ]
    };

    it('formats a comprehensive, legally robust dispute defense document', () => {
        const text = formatEvidenceNarrative(mockEvidenceData);

        // Check key sections
        expect(text).toContain('SMARTBENCH B2B LABOR SECONDMENT EVIDENCE LOCKER');
        expect(text).toContain('Booking Reference ID: book_9921');
        expect(text).toContain('Stripe Payment Intent: pi_test_39102931');
        expect(text).toContain('Borrowing Contractor (Cardholder): Apex General Contracting LLC');
        expect(text).toContain('Lending Contractor (Employer of Record): Sundeep Construction LLC');
        expect(text).toContain('Dispatched Skilled Worker: Steve Johnson');
        expect(text).toContain('Minn. Stat. § 176.061 / Danek v. Meldrum Mfg. Co.');
        expect(text).toContain('198.51.100.42');
        expect(text).toContain('GPS Clock-In Coordinates: Lat 44.9778, Lng -93.265');
        expect(text).toContain('https://storage.smartbench.com/photos/punch_te_1.jpg');
        expect(text).toContain('4-Hour Tacit Consent (Deemed Approved per Agreement §5)');
    });

    it('submits dispute evidence to Stripe API and logs to system_logs', async () => {
        const mockStripe = {
            disputes: {
                update: vi.fn().mockResolvedValue({ id: 'dp_123', status: 'under_review' }),
            }
        };

        const mockSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({
                            data: {
                                id: 'book_9921',
                                stripe_payment_intent_id: 'pi_test_39102931',
                                worker_id: 'usr_steve',
                                start_date: '2026-09-02',
                                end_date: '2026-09-10',
                                total_amount: 232960,
                                hourly_rate: 36.40,
                                borrower_company: { name: 'Apex GC', billing_email: 'billing@apexgc.com' },
                                lender_company: { name: 'Sundeep Construction' },
                                worker: { full_name: 'Steve Johnson' },
                                project: { name: 'Clinic Project', state: 'MN' }
                            },
                            error: null
                        })
                    };
                }
                if (table === 'time_entries') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        gte: vi.fn().mockReturnThis(),
                        order: vi.fn().mockResolvedValue({
                            data: [{ id: 'te_1', clock_in: '2026-09-02T07:00:00Z', clock_out: '2026-09-02T15:30:00Z', status: 'Verified' }],
                            error: null
                        })
                    };
                }
                if (table === 'agreements') {
                    return {
                        select: vi.fn().mockReturnThis(),
                        eq: vi.fn().mockReturnThis(),
                        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
                    };
                }
                if (table === 'system_logs') {
                    return {
                        insert: vi.fn().mockResolvedValue({ error: null })
                    };
                }
                return { select: vi.fn().mockReturnThis() };
            })
        };

        const result = await submitStripeDisputeEvidence(mockStripe, mockSupabase, {
            id: 'dp_123',
            payment_intent: 'pi_test_39102931',
            amount: 232960,
            reason: 'fraudulent'
        });

        expect(result.success).toBe(true);
        expect(result.bookingId).toBe('book_9921');
        expect(mockStripe.disputes.update).toHaveBeenCalledWith('dp_123', expect.objectContaining({
            evidence: expect.objectContaining({
                customer_name: 'Apex GC',
                customer_email_address: 'billing@apexgc.com',
                product_description: expect.stringContaining('Labor Secondment'),
                uncategorized_text: expect.stringContaining('SMARTBENCH B2B LABOR SECONDMENT EVIDENCE LOCKER'),
            }),
            metadata: expect.objectContaining({
                booking_id: 'book_9921',
            })
        }));
    });
});
