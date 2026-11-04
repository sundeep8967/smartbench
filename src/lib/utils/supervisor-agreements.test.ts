import { describe, it, expect } from 'vitest';
import { getSupervisorAgreementTypes } from './supervisor-agreements';

describe('getSupervisorAgreementTypes', () => {
    it('generates consistent primary and windowed agreement types', () => {
        const testDate = new Date('2026-11-03T23:30:00.000Z');
        const types = getSupervisorAgreementTypes(testDate);

        expect(types.primaryDateStr).toBe('2026-11-03');
        expect(types.primaryCheckinType).toBe('Supervisor_Jobsite_Checkin_2026-11-03');
        expect(types.primaryCheckoutType).toBe('Supervisor_Jobsite_Checkout_2026-11-03');

        // Should include both today, yesterday (2026-11-02), and tomorrow (2026-11-04)
        expect(types.allCheckinTypes).toContain('Supervisor_Jobsite_Checkin_2026-11-03');
        expect(types.allCheckinTypes).toContain('Supervisor_Jobsite_Checkin_2026-11-02');
        expect(types.allCheckinTypes).toContain('Supervisor_Jobsite_Checkin_2026-11-04');

        expect(types.allCheckoutTypes).toContain('Supervisor_Jobsite_Checkout_2026-11-03');
        expect(types.allCheckoutTypes).toContain('Supervisor_Jobsite_Checkout_2026-11-02');
        expect(types.allCheckoutTypes).toContain('Supervisor_Jobsite_Checkout_2026-11-04');
    });
});

