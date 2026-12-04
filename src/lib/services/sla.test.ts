import { describe, it, expect } from 'vitest';
import {
    classifyAndComputeSla,
    computeArtMinutes,
    SlaConfig,
    SLA_NOTIF_THRESHOLDS,
} from './sla';

const defaultSlaConfig: SlaConfig = {
    businessHoursStart: '07:00',
    businessHoursEnd: '17:00',
    quietHoursStart: '20:00',
    quietHoursEnd: '05:00',
    timezone: 'America/Chicago',
};

// ============================================================================
// MICRO-TEST SUITE 1: SLA Classification (Standard vs Emergency)
// ============================================================================
describe('Micro-Suite 1: SLA Classification Engine', () => {
    it('1.1: Future booking during daytime business hours -> STANDARD_PLANNED', () => {
        // 2:00 PM Chicago time on 2026-10-15 for 2026-10-20
        const now = new Date('2026-10-15T19:00:00Z');
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-20', now);
        expect(res.slaType).toBe('STANDARD_PLANNED');
    });

    it('1.2: Standard booking receives exactly 60 minutes SLA deadline', () => {
        const now = new Date('2026-10-15T19:00:00Z');
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-20', now);
        const minutes = (res.slaDeadlineAt.getTime() - res.clockStart.getTime()) / 60000;
        expect(minutes).toBe(60);
    });

    it('1.3: Same-calendar-day booking -> SAME_DAY_EMERGENCY', () => {
        const now = new Date('2026-10-15T14:00:00Z'); // 9:00 AM Chicago
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-15', now);
        expect(res.slaType).toBe('SAME_DAY_EMERGENCY');
    });

    it('1.4: Same-day booking receives exactly 30 minutes SLA deadline', () => {
        const now = new Date('2026-10-15T14:00:00Z');
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-15', now);
        const minutes = (res.slaDeadlineAt.getTime() - res.clockStart.getTime()) / 60000;
        expect(minutes).toBe(30);
    });

    it('1.5: Booking made at 5:01 PM (past 5:00 PM business_hours_end) for tomorrow -> SAME_DAY_EMERGENCY', () => {
        // 5:01 PM Chicago on 2026-10-15 (22:01 UTC)
        const now = new Date('2026-10-15T22:01:00Z');
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-16', now);
        expect(res.slaType).toBe('SAME_DAY_EMERGENCY');
    });

    it('1.6: Overnight Business Hours (9:00 PM to 9:00 AM): booking at 11:00 PM for tomorrow is during business hours -> STANDARD_PLANNED', () => {
        const overnightConfig: SlaConfig = {
            businessHoursStart: '21:00',
            businessHoursEnd: '09:00',
            quietHoursStart: '09:00',
            quietHoursEnd: '21:00',
            timezone: 'America/Chicago',
        };
        // 11:00 PM Chicago on 2026-10-15 (04:00 UTC next day)
        const now = new Date('2026-10-16T04:00:00Z');
        const res = classifyAndComputeSla(overnightConfig, '2026-10-16', now);
        expect(res.slaType).toBe('STANDARD_PLANNED');
    });

    it('1.7: Overnight Business Hours (9:00 PM to 9:00 AM): booking at 2:00 PM for tomorrow is outside business hours -> SAME_DAY_EMERGENCY', () => {
        const overnightConfig: SlaConfig = {
            businessHoursStart: '21:00',
            businessHoursEnd: '09:00',
            quietHoursStart: '09:00',
            quietHoursEnd: '21:00',
            timezone: 'America/Chicago',
        };
        // 2:00 PM Chicago on 2026-10-15 (19:00 UTC)
        const now = new Date('2026-10-15T19:00:00Z');
        const res = classifyAndComputeSla(overnightConfig, '2026-10-16', now);
        expect(res.slaType).toBe('SAME_DAY_EMERGENCY');
    });
});

// ============================================================================
// MICRO-TEST SUITE 2: Quiet Hours Pause & Clock Shift
// ============================================================================
describe('Micro-Suite 2: Quiet Hours & Clock Start Calculation', () => {
    it('2.1: Booking during active business hours has clockStart = now', () => {
        const now = new Date('2026-10-15T16:00:00Z'); // 11:00 AM Chicago
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-20', now);
        expect(res.clockStart.toISOString()).toBe(now.toISOString());
    });

    it('2.2: Booking at 4:00 AM Chicago (Quiet Hours) pauses clock until 7:00 AM opening', () => {
        const now = new Date('2026-10-15T09:00:00Z'); // 4:00 AM CDT
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-15', now);
        expect(res.clockStart.getTime()).toBeGreaterThan(now.getTime());
        // 7:00 AM CDT is 12:00 UTC
        expect(res.clockStart.toISOString()).toBe('2026-10-15T12:00:00.000Z');
    });

    it('2.3: Deadline for 4:00 AM booking is computed from shifted clockStart (7:00 AM + 30 min = 7:30 AM)', () => {
        const now = new Date('2026-10-15T09:00:00Z');
        const res = classifyAndComputeSla(defaultSlaConfig, '2026-10-15', now);
        // 7:30 AM CDT is 12:30 UTC
        expect(res.slaDeadlineAt.toISOString()).toBe('2026-10-15T12:30:00.000Z');
    });
});

// ============================================================================
// MICRO-TEST SUITE 3: Quiet-Hours-Aware ART (Average Response Time)
// ============================================================================
describe('Micro-Suite 3: ART Measurement Logic', () => {
    it('3.1: Daytime request created at 10:00 AM, approved at 10:14 AM -> ART is 14 minutes', () => {
        const created = new Date('2026-10-15T15:00:00Z');
        const approved = new Date('2026-10-15T15:14:00Z');
        const art = computeArtMinutes(defaultSlaConfig, created, approved);
        expect(art).toBe(14);
    });

    it('3.2: Overnight request created at 3:00 AM, approved at 7:10 AM -> ART is 10 minutes (discounts 4h quiet window)', () => {
        const created = new Date('2026-10-15T08:00:00Z'); // 3:00 AM CDT
        const approved = new Date('2026-10-15T12:10:00Z'); // 7:10 AM CDT
        const art = computeArtMinutes(defaultSlaConfig, created, approved);
        expect(art).toBeCloseTo(10, 0);
    });

    it('3.3: ART response time cannot be negative if approved simultaneously', () => {
        const created = new Date('2026-10-15T15:00:00Z');
        const approved = new Date('2026-10-15T15:00:00Z');
        const art = computeArtMinutes(defaultSlaConfig, created, approved);
        expect(art).toBe(0);
    });
});

// ============================================================================
// MICRO-TEST SUITE 4: Earliest Start Time Math
// ============================================================================
describe('Micro-Suite 4: Earliest Start Time Math', () => {
    function computeEarliestStart(clockStart: Date, slaType: 'SAME_DAY_EMERGENCY' | 'STANDARD_PLANNED', noticeHours: number): Date {
        const slaMinutes = slaType === 'SAME_DAY_EMERGENCY' ? 30 : 60;
        return new Date(clockStart.getTime() + slaMinutes * 60_000 + noticeHours * 3_600_000);
    }

    it('4.1: Same-Day Emergency with 1.5h commute buffer -> clockStart + 30m + 90m = clockStart + 2h', () => {
        const clockStart = new Date('2026-10-15T12:00:00Z'); // 7:00 AM
        const earliest = computeEarliestStart(clockStart, 'SAME_DAY_EMERGENCY', 1.5);
        expect(earliest.toISOString()).toBe('2026-10-15T14:00:00.000Z'); // 9:00 AM
    });

    it('4.2: Standard Planned with 2.0h commute buffer -> clockStart + 60m + 120m = clockStart + 3h', () => {
        const clockStart = new Date('2026-10-15T14:00:00Z');
        const earliest = computeEarliestStart(clockStart, 'STANDARD_PLANNED', 2.0);
        expect(earliest.toISOString()).toBe('2026-10-15T17:00:00.000Z');
    });

    it('4.3: Custom 0.5h (30 min) commute buffer for close-by worker -> clockStart + 30m + 30m = clockStart + 1h', () => {
        const clockStart = new Date('2026-10-15T12:00:00Z');
        const earliest = computeEarliestStart(clockStart, 'SAME_DAY_EMERGENCY', 0.5);
        expect(earliest.toISOString()).toBe('2026-10-15T13:00:00.000Z'); // 8:00 AM
    });
});

// ============================================================================
// MICRO-TEST SUITE 5: Billing Floor Calculation (minimum_shift_length_hours)
// ============================================================================
describe('Micro-Suite 5: Minimum Shift Billing Floor', () => {
    function computeBillableHours(requestedDailyHours: number, companyFloor: number | null | undefined): number {
        const floor = Number(companyFloor ?? 8);
        return Math.max(requestedDailyHours, floor);
    }

    it('5.1: 2-hour emergency task on 4-hour floor -> bills 4 hours', () => {
        expect(computeBillableHours(2, 4)).toBe(4);
    });

    it('5.2: 6-hour task on 8-hour standard floor -> bills 8 hours', () => {
        expect(computeBillableHours(6, 8)).toBe(8);
    });

    it('5.3: 10-hour task on 8-hour standard floor -> bills 10 hours', () => {
        expect(computeBillableHours(10, 8)).toBe(10);
    });

    it('5.4: Unset/null company floor defaults to 8-hour floor', () => {
        expect(computeBillableHours(3, null)).toBe(8);
    });
});

// ============================================================================
// MICRO-TEST SUITE 6: 3-Day Recall & Business Day Logic
// ============================================================================
describe('Micro-Suite 6: 3-Day Recall & Business Day Logic', () => {
    function calculateRecallStatus(cancelDate: Date, startDate: Date, noticeDays: number = 3) {
        let count = 0;
        const cur = new Date(cancelDate);
        cur.setHours(0, 0, 0, 0);
        const end = new Date(startDate);
        end.setHours(0, 0, 0, 0);
        while (cur < end) {
            cur.setDate(cur.getDate() + 1);
            const day = cur.getDay();
            if (day !== 0 && day !== 6) count++;
        }
        const isWithinWindow = count >= noticeDays;
        return {
            businessDays: count,
            isWithinWindow,
            recordStrike: !isWithinWindow,
            refundPercentage: 100, // Always 100% refund for lender recall
        };
    }

    it('6.1: Wednesday cancellation for Monday start (Thu, Fri, Mon = 3 b-days) -> 0 strikes, 100% refund', () => {
        const res = calculateRecallStatus(new Date('2026-10-14T10:00:00Z'), new Date('2026-10-19T10:00:00Z'), 3);
        expect(res.businessDays).toBe(3);
        expect(res.isWithinWindow).toBe(true);
        expect(res.recordStrike).toBe(false);
        expect(res.refundPercentage).toBe(100);
    });

    it('6.2: Thursday cancellation for Monday start (Fri, Mon = 2 b-days) -> 1 strike recorded, 100% refund', () => {
        const res = calculateRecallStatus(new Date('2026-10-15T10:00:00Z'), new Date('2026-10-19T10:00:00Z'), 3);
        expect(res.businessDays).toBe(2);
        expect(res.isWithinWindow).toBe(false);
        expect(res.recordStrike).toBe(true);
        expect(res.refundPercentage).toBe(100);
    });

    it('6.3: Same-day recall (0 b-days) -> 1 strike recorded, 100% refund', () => {
        const res = calculateRecallStatus(new Date('2026-10-15T10:00:00Z'), new Date('2026-10-15T10:00:00Z'), 3);
        expect(res.businessDays).toBe(0);
        expect(res.isWithinWindow).toBe(false);
        expect(res.recordStrike).toBe(true);
        expect(res.refundPercentage).toBe(100);
    });
});

// ============================================================================
// MICRO-TEST SUITE 7: SLA Escalation Thresholds
// ============================================================================
describe('Micro-Suite 7: SLA Notification Escalations', () => {
    it('7.1: Standard Planned thresholds: T+30 push/SMS, T+50 IVR, T+60 Timeout', () => {
        expect(SLA_NOTIF_THRESHOLDS.STANDARD_PLANNED.notif1).toBe(30);
        expect(SLA_NOTIF_THRESHOLDS.STANDARD_PLANNED.notif2).toBe(50);
        expect(SLA_NOTIF_THRESHOLDS.STANDARD_PLANNED.timeout).toBe(60);
    });

    it('7.2: Same-Day Emergency thresholds: T+10 push/SMS, T+20 IVR, T+30 Timeout', () => {
        expect(SLA_NOTIF_THRESHOLDS.SAME_DAY_EMERGENCY.notif1).toBe(10);
        expect(SLA_NOTIF_THRESHOLDS.SAME_DAY_EMERGENCY.notif2).toBe(20);
        expect(SLA_NOTIF_THRESHOLDS.SAME_DAY_EMERGENCY.timeout).toBe(30);
    });
});

// ============================================================================
// MICRO-TEST SUITE 8: Booking & SLA Timers.md Verification (Tables 1, 2, 3)
// ============================================================================
import { computeEarliestPossibleArrival, computeDropDeadDeadline } from './sla';

describe('Micro-Suite 8: Booking & SLA Timers.md Specifications', () => {
    const tableConfig: SlaConfig = {
        businessHoursStart: '07:00',
        businessHoursEnd: '17:00',
        quietHoursStart: '20:00',
        quietHoursEnd: '05:00',
        timezone: 'America/Chicago',
    };

    // ------------------------------------------------------------------------
    // TABLE 1: Standard Same-Day Logic (During Business Hours)
    // ------------------------------------------------------------------------
    describe('Table 1: Standard Same-Day Logic (During Business Hours)', () => {
        const sameDayNoticeHours = 2.0; // 2 Hours

        it('Row 1: Search at Monday 7:00 AM for 10:00 AM shift -> Earliest Arrival 9:30 AM (Show: YES)', () => {
            // Monday 7:00 AM Chicago (12:00 UTC)
            const searchTime = new Date('2026-10-19T12:00:00Z');
            const arrival = computeEarliestPossibleArrival(tableConfig, sameDayNoticeHours, searchTime);

            // 7:00 AM + 30m SLA + 2h Notice = 9:30 AM (14:30 UTC)
            expect(arrival.toISOString()).toBe('2026-10-19T14:30:00.000Z');

            const shiftStart = new Date('2026-10-19T15:00:00Z'); // 10:00 AM Chicago
            const showWorker = arrival.getTime() <= shiftStart.getTime();
            expect(showWorker).toBe(true);
        });

        it('Row 2: Search at Monday 7:30 AM for 10:00 AM shift -> Earliest Arrival 10:00 AM (Show: YES)', () => {
            // Monday 7:30 AM Chicago (12:30 UTC)
            const searchTime = new Date('2026-10-19T12:30:00Z');
            const arrival = computeEarliestPossibleArrival(tableConfig, sameDayNoticeHours, searchTime);

            // 7:30 AM + 30m SLA + 2h Notice = 10:00 AM (15:00 UTC)
            expect(arrival.toISOString()).toBe('2026-10-19T15:00:00.000Z');

            const shiftStart = new Date('2026-10-19T15:00:00Z'); // 10:00 AM Chicago
            const showWorker = arrival.getTime() <= shiftStart.getTime();
            expect(showWorker).toBe(true);
        });

        it('Row 3: Search at Monday 8:00 AM for 10:00 AM shift -> Earliest Arrival 10:30 AM (Show: NO)', () => {
            // Monday 8:00 AM Chicago (13:00 UTC)
            const searchTime = new Date('2026-10-19T13:00:00Z');
            const arrival = computeEarliestPossibleArrival(tableConfig, sameDayNoticeHours, searchTime);

            // 8:00 AM + 30m SLA + 2h Notice = 10:30 AM (15:30 UTC)
            expect(arrival.toISOString()).toBe('2026-10-19T15:30:00.000Z');

            const shiftStart = new Date('2026-10-19T15:00:00Z'); // 10:00 AM Chicago
            const showWorker = arrival.getTime() <= shiftStart.getTime();
            expect(showWorker).toBe(false);
        });

        it('Row 4: Search at Monday 1:00 PM for 3:00 PM shift -> Earliest Arrival 3:30 PM (Show: NO)', () => {
            // Monday 1:00 PM Chicago (18:00 UTC)
            const searchTime = new Date('2026-10-19T18:00:00Z');
            const arrival = computeEarliestPossibleArrival(tableConfig, sameDayNoticeHours, searchTime);

            // 1:00 PM + 30m SLA + 2h Notice = 3:30 PM (20:30 UTC)
            expect(arrival.toISOString()).toBe('2026-10-19T20:30:00.000Z');

            const shiftStart = new Date('2026-10-19T20:00:00Z'); // 3:00 PM Chicago
            const showWorker = arrival.getTime() <= shiftStart.getTime();
            expect(showWorker).toBe(false);
        });
    });

    // ------------------------------------------------------------------------
    // TABLE 2: Out of Business Hours (Quiet Hours Supremacy)
    // ------------------------------------------------------------------------
    describe('Table 2: Out of Business Hours (Quiet Hours Supremacy)', () => {
        const sameDayNoticeHours = 2.0; // 2 Hours

        it('Row 1: Search at Tuesday 4:00 AM (in Quiet Hours 8 PM-5 AM) -> SLA starts 5:00 AM -> Earliest Arrival 7:30 AM', () => {
            // Tuesday 4:00 AM Chicago (09:00 UTC)
            const searchTime = new Date('2026-10-20T09:00:00Z');
            const arrival = computeEarliestPossibleArrival(tableConfig, sameDayNoticeHours, searchTime);

            // Quiet hours end 5:00 AM + 30m SLA + 2h Notice = 7:30 AM (12:30 UTC)
            expect(arrival.toISOString()).toBe('2026-10-20T12:30:00.000Z');

            const shiftStart = new Date('2026-10-20T14:00:00Z'); // 9:00 AM Chicago
            expect(arrival.getTime() <= shiftStart.getTime()).toBe(true);
        });

        it('Row 2: Search at Tuesday 5:00 AM (Notification Hours active) -> Earliest Arrival 7:30 AM', () => {
            // Tuesday 5:00 AM Chicago (10:00 UTC)
            const searchTime = new Date('2026-10-20T10:00:00Z');
            const arrival = computeEarliestPossibleArrival(tableConfig, sameDayNoticeHours, searchTime);

            // 5:00 AM + 30m SLA + 2h Notice = 7:30 AM (12:30 UTC)
            expect(arrival.toISOString()).toBe('2026-10-20T12:30:00.000Z');
        });

        it('Row 3: Scenario A — Business 6AM-8PM, Notifications 12AM-11:30PM, Search 8:25 PM w/ 30m notice -> 9:25 PM same day', () => {
            const scenarioAConfig: SlaConfig = {
                businessHoursStart: '06:00',
                businessHoursEnd: '20:00',
                quietHoursStart: '23:30',
                quietHoursEnd: '00:00',
                timezone: 'America/Chicago',
            };
            // Dec 1, 2026 8:25 PM CST (UTC-6 -> 2026-12-02T02:25:00Z)
            const searchTime = new Date('2026-12-02T02:25:00Z');
            const arrival = computeEarliestPossibleArrival(scenarioAConfig, 0.5, searchTime);

            // 8:25 PM + 30m SLA (8:55 PM, finishes inside 12AM-11:30PM) + 30m notice = 9:25 PM CST (03:25 UTC)
            expect(arrival.toISOString()).toBe('2026-12-02T03:25:00.000Z');
        });

        it('Row 4: SLA spilling past Notification End (11:15 PM w/ 11:30 PM end) pauses until 12:00 AM and finishes at 12:45 AM w/ 30m notice', () => {
            const scenarioAConfig: SlaConfig = {
                businessHoursStart: '06:00',
                businessHoursEnd: '20:00',
                quietHoursStart: '23:30',
                quietHoursEnd: '00:00',
                timezone: 'America/Chicago',
            };
            // Dec 1, 2026 11:15 PM CST (05:15 UTC Dec 2)
            const searchTime = new Date('2026-12-02T05:15:00Z');
            const arrival = computeEarliestPossibleArrival(scenarioAConfig, 0.5, searchTime);

            // 15m active (11:15-11:30), pauses 11:30-12:00, remaining 15m (12:00-12:15) + 30m notice = 12:45 AM CST (06:45 UTC)
            expect(arrival.toISOString()).toBe('2026-12-02T06:45:00.000Z');
        });
    });

    // ------------------------------------------------------------------------
    // TABLE 3: Fallback Mode & Insurance Drop-Dead Timers
    // ------------------------------------------------------------------------
    describe('Table 3: Fallback Mode & Insurance Drop-Dead Timers', () => {
        it('Computes exact Drop-Dead Deadline = Shift Start - Worker Notice Requirement', () => {
            // Requested Shift Start: 9:00 AM Chicago (14:00 UTC)
            const shiftStart = new Date('2026-10-20T14:00:00Z');
            const sameDayNoticeHours = 0.5; // 30 minutes

            const deadline = computeDropDeadDeadline(shiftStart, sameDayNoticeHours);

            // 9:00 AM - 30 mins = 8:30 AM Chicago (13:30 UTC)
            expect(deadline.toISOString()).toBe('2026-10-20T13:30:00.000Z');
        });
    });
});
