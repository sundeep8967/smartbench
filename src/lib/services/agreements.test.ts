import { describe, it, expect } from 'vitest';
import {
    getStatutoryRider,
    compileSecondmentWorkOrder,
    MINNESOTA_STATUTORY_RIDER,
    WISCONSIN_STATUTORY_RIDER,
} from './agreements';

describe('Secondment Framework & Statutory Riders (Spec Section 1 & 8)', () => {
    it('returns Minnesota statutory rider (Minn. Stat. § 176.061 / Danek) for MN', () => {
        const mn = getStatutoryRider('MN');
        expect(mn.stateCode).toBe('MN');
        expect(mn.riderText).toBe(MINNESOTA_STATUTORY_RIDER);
        expect(mn.riderText).toContain('Danek v. Meldrum Mfg. Co.');
        expect(mn.riderText).toContain('Lambertson v. Cincinnati Corp.');
        expect(mn.riderText).toContain('3-business-day recall');

        const mnFull = getStatutoryRider('Minnesota');
        expect(mnFull.stateCode).toBe('MN');
    });

    it('returns Wisconsin statutory rider (Wis. Stat. § 102.29(7) / Seaman 4-Prong) for WI', () => {
        const wi = getStatutoryRider('WI');
        expect(wi.stateCode).toBe('WI');
        expect(wi.riderText).toBe(WISCONSIN_STATUTORY_RIDER);
        expect(wi.riderText).toContain('Wis. Stat. § 102.29(7)');
        expect(wi.riderText).toContain('(1) the Dispatched Worker has consented');
        expect(wi.riderText).toContain('(2) the Dispatched Worker has entered upon');
        expect(wi.riderText).toContain('(3) the Borrowing Company possesses the exclusive right to direct and control');
        expect(wi.riderText).toContain('(4) the work performed is primarily for the benefit');
        expect(wi.riderText).toContain('3-business-day recall');

        const wiFull = getStatutoryRider('Wisconsin');
        expect(wiFull.stateCode).toBe('WI');
    });

    it('compiles Secondment Work Order for Borrower with full financial breakdown', () => {
        const swo = compileSecondmentWorkOrder({
            role: 'BORROWER',
            bookingId: 'b-12345678-abcd',
            borrowingCompanyLegalName: 'BuildRight Construction LLC',
            lendingCompanyLegalName: 'Apex Framing Co',
            dispatchedWorkerLegalName: 'John Carpenter',
            projectWorksiteAddress: '100 Main St, Minneapolis, MN 55401',
            projectState: 'MN',
            bookingStartDate: '2026-09-01',
            bookingEndDate: '2026-09-05',
            jobTitle: 'Framing Carpenter Lead',
            marketplaceHourlyRate: 50.00,
            allInclusiveBillingRate: 65.00,
            serviceFeePercentage: 30,
            minimumBillableHours: 8,
        });

        expect(swo.statutoryAddendum.stateCode).toBe('MN');
        expect(swo.financialDetails.isRedacted).toBe(false);
        expect(swo.financialDetails.marketplaceHourlyRate).toBe('$50.00/hr');
        expect(swo.financialDetails.allInclusiveBillingRate).toBe('$65.00/hr');
        expect(swo.markdownText).toContain('$50.00/hr');
        expect(swo.markdownText).toContain('Danek v. Meldrum Mfg. Co.');
    });

    it('compiles Secondment Work Order for Worker with REDACTED operational subset (NO rate/price/markup)', () => {
        const workerSwo = compileSecondmentWorkOrder({
            role: 'WORKER',
            bookingId: 'b-12345678-abcd',
            borrowingCompanyLegalName: 'BuildRight Construction LLC',
            lendingCompanyLegalName: 'Apex Framing Co',
            dispatchedWorkerLegalName: 'John Carpenter',
            projectWorksiteAddress: '400 State St, Madison, WI 53703',
            projectState: 'WI',
            bookingStartDate: '2026-09-01',
            bookingEndDate: '2026-09-05',
            jobTitle: 'Journeyman Electrician',
            marketplaceHourlyRate: 75.00,
            allInclusiveBillingRate: 97.50,
            serviceFeePercentage: 30,
        });

        expect(workerSwo.statutoryAddendum.stateCode).toBe('WI');
        expect(workerSwo.financialDetails.isRedacted).toBe(true);
        expect(workerSwo.financialDetails.marketplaceHourlyRate).toBeUndefined();
        expect(workerSwo.markdownText).not.toContain('$75.00');
        expect(workerSwo.markdownText).not.toContain('$97.50');
        expect(workerSwo.markdownText).toContain('Wis. Stat. § 102.29(7)');
        expect(workerSwo.markdownText).toContain('COMPENSATION NOTICE');
        expect(workerSwo.markdownText).toContain('Commercial billing rates between employers are confidential and excluded from this dispatch order');
    });
});
