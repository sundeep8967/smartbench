import { describe, it, expect } from 'vitest';
import {
    computeRates,
    computeShiftPricing,
    getTimeWindow,
    getTierFeePercentage,
    deriveRecallNoticeWindow,
    splitLateCancellationFee,
    calculateCancellationSettlement,
    calculateMidShiftDisruption,
    applyHealthScoreDelta,
    getHealthScoreTier,
    CancellationTierConfig,
} from './cancellation-policy';

describe('SmartBench Cancellation & Disruption Policy Engine', () => {
    // Standard Level 6 Tier from Spec §6.1: 75/50/50/25/0
    const level6Tier: CancellationTierConfig = {
        name: 'Level 6',
        tier_level: 6,
        fee_pct_lt_12h: 75,
        fee_pct_12_24h: 50,
        fee_pct_24_48h: 50,
        fee_pct_48_72h: 25,
        fee_pct_gt_72h: 0,
    };

    // Standard Level 1 Tier: 25/0/0/0/0
    const level1Tier: CancellationTierConfig = {
        name: 'Level 1',
        tier_level: 1,
        fee_pct_lt_12h: 25,
        fee_pct_12_24h: 0,
        fee_pct_24_48h: 0,
        fee_pct_48_72h: 0,
        fee_pct_gt_72h: 0,
    };

    describe('Platform Pricing Formulas (§4)', () => {
        it('calculates EHR, ELR, PPF, SBF, TSF and LHR accurately', () => {
            // Suppose EHR = $30, ELB = $5, EMU = $5 -> ELR = $40/hr
            const rates = computeRates(30, 5, 5);
            expect(rates.employeeLendingRate).toBe(40);
            expect(rates.paymentProcessingFee).toBe(1.20); // 3% of 40
            expect(rates.smartbenchFee).toBe(10.80);        // 27% of 40
            expect(rates.totalServiceFee).toBe(12.00);      // 30% of 40
            expect(rates.listingHourlyRate).toBe(52.00);    // 40 * 1.30 = 52.00
        });

        it('computes total shift cost (TSC = SLV = SH * LHR)', () => {
            const rates = computeRates(30, 0, 0); // ELR = 30
            // LHR = 30 * 1.30 = 39.00
            const pricing = computeShiftPricing(rates, 8);
            expect(pricing.totalShiftCost).toBe(312.00); // 8 * 39 = 312
            expect(pricing.shiftLaborValue).toBe(312.00);
        });
    });

    describe('Recall Notice Window Derivation (§6.2)', () => {
        it('derives correct recall notice window where fee first hits 0%', () => {
            // Level 1: fee hits 0% starting at 12-24h window
            expect(deriveRecallNoticeWindow(level1Tier)).toBe('12_24h');
            // Level 6: fee hits 0% only at >72h window
            expect(deriveRecallNoticeWindow(level6Tier)).toBe('gt_72h');
        });
    });

    describe('Late Cancellation Fee Distribution Split (§5.1)', () => {
        it('splits fee according to ELR vs TSF proportions (~77% wronged party, ~23% SmartBench)', () => {
            const rates = computeRates(30, 0, 0); // ELR = 30, TSF = 9, LHR = 39
            const { wrongedPartyPayout, platformRetained } = splitLateCancellationFee(240, rates);
            // ELR / LHR = 30 / 39 = 76.923% -> 240 * 30/39 = 184.62
            // TSF / LHR = 9 / 39 = 23.076% -> 240 * 9/39 = 55.38
            expect(wrongedPartyPayout).toBe(184.62);
            expect(platformRetained).toBe(55.38);
            expect(wrongedPartyPayout + platformRetained).toBe(240);
        });
    });

    describe('Pre-Shift Cancellation Tiers Worked Example (§6.1.1)', () => {
        // Spec Example: LHR = $40, Level 6 tier (75/50/50/25/0)
        // 4 shifts booked, 8 hours each ($320/shift)
        // Shift 1: <12h -> 75% fee
        // Shift 2: 24-48h -> 50% fee
        // Shift 3: 48-72h -> 25% fee
        // Shift 4: >72h -> PPF only
        const rates = {
            employeeHourlyRate: 30.77,
            employeeLaborBurden: 0,
            employeeMarkUp: 0,
            employeeLendingRate: 30.77,
            paymentProcessingFee: 0.92,
            smartbenchFee: 8.31,
            totalServiceFee: 9.23,
            listingHourlyRate: 40.00,
        };

        it('calculates Shift 1 (<12h): 75% fee = $240', () => {
            const res = calculateCancellationSettlement({
                rates,
                shiftHours: 8,
                hoursUntilStart: 10, // <12h
                tier: level6Tier,
                fault: 'lender',
            });

            expect(res.timeWindow).toBe('lt_12h');
            expect(res.feePercentage).toBe(75);
            expect(res.feeBase).toBe(320);
            expect(res.totalFeeOwed).toBe(240);
            expect(res.borrowerRefundAmount).toBe(320); // Lender at fault -> 100% refund
            expect(res.healthPenalty).toBe('Late_Cancellation');
        });

        it('calculates Shift 2 (24-48h): 50% fee = $160', () => {
            const res = calculateCancellationSettlement({
                rates,
                shiftHours: 8,
                hoursUntilStart: 36, // 24-48h
                tier: level6Tier,
                fault: 'borrower',
            });

            expect(res.timeWindow).toBe('24_48h');
            expect(res.feePercentage).toBe(50);
            expect(res.totalFeeOwed).toBe(160);
            expect(res.borrowerRefundAmount).toBe(160); // 320 - 160
            expect(res.healthPenalty).toBe('Late_Cancellation');
        });

        it('calculates Shift 3 (48-72h): 25% fee = $80', () => {
            const res = calculateCancellationSettlement({
                rates,
                shiftHours: 8,
                hoursUntilStart: 50, // 48-72h
                tier: level6Tier,
                fault: 'borrower',
            });

            expect(res.timeWindow).toBe('48_72h');
            expect(res.feePercentage).toBe(25);
            expect(res.totalFeeOwed).toBe(80);
            expect(res.borrowerRefundAmount).toBe(240); // 320 - 80
        });

        it('calculates Shift 4 (>72h): 0% tier owes baseline PPF only (§6.1)', () => {
            const res = calculateCancellationSettlement({
                rates,
                shiftHours: 8,
                hoursUntilStart: 80, // >72h
                tier: level6Tier,
                fault: 'borrower',
            });

            expect(res.timeWindow).toBe('gt_72h');
            expect(res.feePercentage).toBe(0);
            // 8 hrs * $0.92 PPF = $7.36
            expect(res.totalFeeOwed).toBe(7.36);
            expect(res.healthPenalty).toBe('Early_Cancellation');
        });
    });

    describe('Special Attributions (§5.5, §5.6, §9, §12.3.4)', () => {
        const rates = computeRates(30, 0, 0); // LHR = 39

        it('Trial Period Rejection: 100% full refund, $0 fees, metric-neutral (§5.6)', () => {
            const res = calculateCancellationSettlement({
                rates,
                shiftHours: 8,
                hoursUntilStart: 1,
                tier: level6Tier,
                fault: 'no_fault',
                isTrialPeriodRejection: true,
            });

            expect(res.borrowerRefundAmount).toBe(312); // Full shift refund
            expect(res.totalFeeOwed).toBe(0);
            expect(res.healthPenalty).toBe('Neutral');
        });

        it('Verified Weather Cancellation: 97% Shift Refund for borrower (absorbs PPF) (§5.5 & §9)', () => {
            const res = calculateCancellationSettlement({
                rates,
                shiftHours: 8,
                hoursUntilStart: 2,
                tier: level6Tier,
                fault: 'no_fault',
                isWeatherClaim: true,
            });

            // Total: $312. PPF total: 8 * 0.90 = $7.20. 97SR: 312 - 7.20 = 304.80
            expect(res.totalFeeOwed).toBe(7.20);
            expect(res.borrowerRefundAmount).toBe(304.80);
            expect(res.healthPenalty).toBe('Neutral');
        });
    });

    describe('Mid-Shift Disruptions & Unworked Hours (§12.3)', () => {
        const rates = computeRates(30, 0, 0); // ELR = 30, LHR = 39
        // 8-hour shift, 50% <12h tier policy

        it('Convenience (§12.3.1): sent home after 5 hours -> pays 5 + (50% * 3) = 6.5 billed hours', () => {
            const res = calculateMidShiftDisruption({
                rates,
                scheduledHours: 8,
                actualHoursWorked: 5,
                tier: level2Tier(),
                type: 'convenience_job_finished',
                workerAgreed: true,
            });

            expect(res.unworkedHours).toBe(3);
            expect(res.billedHoursToBorrower).toBe(6.5);
            expect(res.totalAmountOwedByBorrower).toBe(6.5 * 39); // $253.50
            expect(res.requiresFourHourHold).toBe(false);
            expect(res.healthPenaltyBorrower).toBe('Neutral');
        });

        it('Dismissed For Cause (§12.3.2): Borrower pays actual minus Lender penalty (<12h% unworked), 4-hour hold', () => {
            const res = calculateMidShiftDisruption({
                rates,
                scheduledHours: 8,
                actualHoursWorked: 2,
                tier: level2Tier(),
                type: 'dismissed_for_cause',
            });

            // 6 unworked hours. Penalty = 50% * 6 * 39 = $117.
            // Actual cost = 2 * 39 = $78.
            // Borrower pays max(0, 78 - 117) = $0.
            expect(res.unworkedHours).toBe(6);
            expect(res.lenderPenaltyAmount).toBe(117);
            expect(res.totalAmountOwedByBorrower).toBe(0);
            expect(res.requiresFourHourHold).toBe(true);
            expect(res.healthPenaltyLender).toBe('Dismissed_For_Cause');
        });

        it('Worker Walk-Off (§12.3.3): 8-hr shift, walks off after 2 hours -> Borrower pays actual - Lender penalty', () => {
            const res = calculateMidShiftDisruption({
                rates,
                scheduledHours: 8,
                actualHoursWorked: 2,
                tier: level2Tier(),
                type: 'worker_walked_off',
            });

            expect(res.requiresFourHourHold).toBe(true);
            expect(res.healthPenaltyLender).toBe('Unexcused_Departure');
        });
    });

    describe('Account Health Scoring (§8)', () => {
        it('applies standard health score additions and penalties clamped [0, 100]', () => {
            // Initial 100
            expect(applyHealthScoreDelta(100, 'Completed_Shift').newScore).toBe(100); // capped at 100
            expect(applyHealthScoreDelta(95, 'Completed_Shift').newScore).toBe(96);
            expect(applyHealthScoreDelta(100, 'Early_Cancellation').newScore).toBe(95);
            expect(applyHealthScoreDelta(100, 'Late_Cancellation').newScore).toBe(85);
            expect(applyHealthScoreDelta(100, 'No_Show').newScore).toBe(75);
            expect(applyHealthScoreDelta(20, 'No_Show').newScore).toBe(0); // clamped at 0
        });

        it('classifies public score tiers correctly', () => {
            expect(getHealthScoreTier(100)).toBe('Excellent');
            expect(getHealthScoreTier(90)).toBe('Excellent');
            expect(getHealthScoreTier(85)).toBe('Average');
            expect(getHealthScoreTier(70)).toBe('Average');
            expect(getHealthScoreTier(65)).toBe('Warning');
            expect(getHealthScoreTier(50)).toBe('Warning');
            expect(getHealthScoreTier(45)).toBe('Suspended');
        });
    });

    function level2Tier(): CancellationTierConfig {
        return {
            name: 'Level 2',
            tier_level: 2,
            fee_pct_lt_12h: 50,
            fee_pct_12_24h: 50,
            fee_pct_24_48h: 0,
            fee_pct_48_72h: 0,
            fee_pct_gt_72h: 0,
        };
    }
});
