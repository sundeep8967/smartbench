/**
 * SmartBench Cancellation, Disruption & Reliability Policy Service
 * 
 * Implements:
 * 1. Financial Mechanics (§4):
 *    - EHR, ELB, EMU, ELR = EHR + ELB + EMU
 *    - PPF = 0.03 * ELR, SBF = 0.27 * ELR, TSF = 0.30 * ELR
 *    - LHR = ELR * 1.30 (inside LHR)
 *    - SLV = SH * LHR, TSC = SLV, TBC = sum(TSC)
 *    - Refund types: FSR, FBR, 97SR (TSC - PPF), 97BR (TBC - PPF), SLR, BLR
 *    - Fee Split (§5.1): Wronged party receives (ELR / LHR) ~77%, SmartBench retains (TSF / LHR) ~23%
 * 
 * 2. Cancellation Tiers & Timing (§6):
 *    - 5 windows: <12h, 12-24h, 24-48h, 48-72h, >72h
 *    - No-shows evaluated as <12h percentage
 *    - Recall minimum notice derivation (first 0% from >72h inward)
 * 
 * 3. Mid-Shift Disruptions (§12.3):
 *    - Unworked Hours = Scheduled Hours - Actual Hours Worked
 *    - Convenience (Borrower): pays 100% actual + <12h% of unworked hours
 *    - Cause (Borrower fires Worker): pays actual - Lender penalty (<12h% unworked), or $0 if inside Trial Period
 *    - Walk-off (Worker walks): Borrower pays actual - Lender penalty (<12h% unworked)
 *    - Weather / Verified Injury: strict pay-for-hours-worked, Borrower receives 97% Shift Refund for unworked hours
 * 
 * 4. Account Health Score (§8):
 *    - Base 100, clamped [0, 100]
 *    - +1 for undisputed shift
 *    - -5 Early Cancellation
 *    - -15 Late Cancellation / Unexcused Early Departure
 *    - -25 No-Show / Dismissed For Cause
 *    - Tiers: Excellent (90-100), Average (70-89), Warning (50-69), Suspended (<50)
 * 
 * 5. Reason Codes & Evidence Gating (§15)
 */

export interface CancellationTierConfig {
    name: string;
    tier_level: number;
    fee_pct_lt_12h: number;   // e.g. 50 or 75
    fee_pct_12_24h: number;   // e.g. 0, 25, or 50
    fee_pct_24_48h: number;   // e.g. 0, 25, or 50
    fee_pct_48_72h: number;   // e.g. 0 or 25
    fee_pct_gt_72h: number;   // typically 0
}

export type TimeWindow = 'lt_12h' | '12_24h' | '24_48h' | '48_72h' | 'gt_72h';

export interface RateBreakdown {
    employeeHourlyRate: number;      // EHR
    employeeLaborBurden: number;     // ELB
    employeeMarkUp: number;          // EMU
    employeeLendingRate: number;     // ELR = EHR + ELB + EMU
    paymentProcessingFee: number;    // PPF = 0.03 * ELR
    smartbenchFee: number;           // SBF = 0.27 * ELR
    totalServiceFee: number;         // TSF = 0.30 * ELR
    listingHourlyRate: number;       // LHR = ELR * 1.30
}

export interface ShiftPricing {
    shiftHours: number;
    rates: RateBreakdown;
    shiftLaborValue: number;         // SLV = SH * LHR
    totalShiftCost: number;          // TSC = SLV
    paymentProcessingFeeTotal: number; // PPF * SH
    smartbenchFeeTotal: number;      // SBF * SH
    lenderShareTotal: number;        // ELR * SH
}

export type AccountHealthPenalty = 'Completed_Shift' | 'Early_Cancellation' | 'Late_Cancellation' | 'Unexcused_Departure' | 'No_Show' | 'Dismissed_For_Cause' | 'Neutral';

export const HEALTH_SCORE_DELTAS: Record<AccountHealthPenalty, number> = {
    Completed_Shift: 1,
    Early_Cancellation: -5,
    Late_Cancellation: -15,
    Unexcused_Departure: -15,
    No_Show: -25,
    Dismissed_For_Cause: -25,
    Neutral: 0,
};

export type HealthScoreTier = 'Excellent' | 'Average' | 'Warning' | 'Suspended';

export function getHealthScoreTier(score: number): HealthScoreTier {
    if (score >= 90) return 'Excellent';
    if (score >= 70) return 'Average';
    if (score >= 50) return 'Warning';
    return 'Suspended';
}

export function applyHealthScoreDelta(currentScore: number, event: AccountHealthPenalty): { newScore: number; delta: number } {
    const delta = HEALTH_SCORE_DELTAS[event] || 0;
    const newScore = Math.max(0, Math.min(100, currentScore + delta));
    return { newScore, delta };
}

/**
 * Compute Platform Pricing from Lender's rate inputs (§4.1 & §4.2)
 */
export function computeRates(ehr: number, elb: number = 0, emu: number = 0): RateBreakdown {
    const elr = ehr + elb + emu;
    const ppf = Math.round(0.03 * elr * 100) / 100;
    const sbf = Math.round(0.27 * elr * 100) / 100;
    const tsf = Math.round((ppf + sbf) * 100) / 100; // 0.30 * ELR
    const lhr = Math.round((elr + tsf) * 100) / 100; // ELR * 1.30

    return {
        employeeHourlyRate: ehr,
        employeeLaborBurden: elb,
        employeeMarkUp: emu,
        employeeLendingRate: elr,
        paymentProcessingFee: ppf,
        smartbenchFee: sbf,
        totalServiceFee: tsf,
        listingHourlyRate: lhr,
    };
}

/**
 * Compute Total Shift Cost (TSC) and fee breakdowns
 */
export function computeShiftPricing(rates: RateBreakdown, shiftHours: number): ShiftPricing {
    const slv = Math.round(shiftHours * rates.listingHourlyRate * 100) / 100;
    const ppfTotal = Math.round(shiftHours * rates.paymentProcessingFee * 100) / 100;
    const sbfTotal = Math.round(shiftHours * rates.smartbenchFee * 100) / 100;
    const lenderShareTotal = Math.round(shiftHours * rates.employeeLendingRate * 100) / 100;

    return {
        shiftHours,
        rates,
        shiftLaborValue: slv,
        totalShiftCost: slv,
        paymentProcessingFeeTotal: ppfTotal,
        smartbenchFeeTotal: sbfTotal,
        lenderShareTotal,
    };
}

/**
 * Determine Time Window from hours until shift start (§6.1)
 */
export function getTimeWindow(hoursUntilStart: number): TimeWindow {
    if (hoursUntilStart < 12) return 'lt_12h';
    if (hoursUntilStart < 24) return '12_24h';
    if (hoursUntilStart < 48) return '24_48h';
    if (hoursUntilStart < 72) return '48_72h';
    return 'gt_72h';
}

/**
 * Get active fee percentage for a given tier and time window
 */
export function getTierFeePercentage(tier: CancellationTierConfig, window: TimeWindow): number {
    switch (window) {
        case 'lt_12h': return tier.fee_pct_lt_12h;
        case '12_24h': return tier.fee_pct_12_24h;
        case '24_48h': return tier.fee_pct_24_48h;
        case '48_72h': return tier.fee_pct_48_72h;
        case 'gt_72h': return tier.fee_pct_gt_72h;
    }
}

/**
 * Derive Recall Notice Window from a Cancellation Tier (§6.2)
 * The tier a Lender selects also defines their Recall Notice Period:
 * the point in the table where the fee first hits 0% (reading from >72h inward)
 * is the minimum notice required to end an Ongoing Booking's shift without penalty.
 *
 * For example:
 * Level 1 (25 / 0 / 0 / 0 / 0): fee is 0% all the way up to 12-24h window (requires 12h notice).
 * Level 6 (75 / 50 / 50 / 25 / 0): fee is only 0% at >72h (requires 72h+ notice).
 */
export function deriveRecallNoticeWindow(tier: CancellationTierConfig): TimeWindow {
    // Reading from >72h inward:
    if (tier.fee_pct_gt_72h > 0) return 'gt_72h'; // Fee even >72h
    if (tier.fee_pct_48_72h > 0) return 'gt_72h'; // 0% only at >72h
    if (tier.fee_pct_24_48h > 0) return '48_72h'; // 0% reached at 48-72h
    if (tier.fee_pct_12_24h > 0) return '24_48h'; // 0% reached at 24-48h
    if (tier.fee_pct_lt_12h > 0) return '12_24h'; // 0% reached at 12-24h
    return 'lt_12h'; // 0% everywhere
}

/**
 * Split a Late Cancellation Fee between Wronged Party and SmartBench (§5.1)
 * - Wronged party receives the portion that would normally have gone to the at-fault party (ELR share: ~77%)
 * - SmartBench retains its normal fee cut (TSF share: ~23%)
 */
export function splitLateCancellationFee(
    feeAmount: number,
    rates: RateBreakdown
): { wrongedPartyPayout: number; platformRetained: number } {
    if (feeAmount <= 0) {
        return { wrongedPartyPayout: 0, platformRetained: 0 };
    }
    const lhr = rates.listingHourlyRate > 0 ? rates.listingHourlyRate : 1;
    const elrRatio = rates.employeeLendingRate / lhr;
    const tsfRatio = rates.totalServiceFee / lhr;

    const wrongedPartyPayout = Math.round(feeAmount * elrRatio * 100) / 100;
    const platformRetained = Math.round(feeAmount * tsfRatio * 100) / 100;

    return { wrongedPartyPayout, platformRetained };
}

/**
 * Calculate financial outcome for pre-shift cancellation (§6.1)
 */
export interface CancellationSettlement {
    shiftPricing: ShiftPricing;
    timeWindow: TimeWindow;
    feePercentage: number;
    feeBase: number;
    totalFeeOwed: number;
    wrongedPartyCompensation: number;
    platformRetainedFee: number;
    borrowerRefundAmount: number;
    isAtFault: boolean;
    healthPenalty: AccountHealthPenalty;
}

export function calculateCancellationSettlement(params: {
    rates: RateBreakdown;
    shiftHours: number;
    hoursUntilStart: number;
    tier: CancellationTierConfig;
    fault: 'borrower' | 'lender' | 'no_fault';
    isTrialPeriodRejection?: boolean;
    isWeatherClaim?: boolean;
    isInjury?: boolean;
}): CancellationSettlement {
    const { rates, shiftHours, hoursUntilStart, tier, fault, isTrialPeriodRejection, isWeatherClaim, isInjury } = params;
    const pricing = computeShiftPricing(rates, shiftHours);
    const window = getTimeWindow(hoursUntilStart);
    const tierPct = getTierFeePercentage(tier, window);

    // 100% No-Fault: Trial Period Rejection (§5.6)
    if (isTrialPeriodRejection) {
        return {
            shiftPricing: pricing,
            timeWindow: window,
            feePercentage: 0,
            feeBase: pricing.totalShiftCost,
            totalFeeOwed: 0,
            wrongedPartyCompensation: 0,
            platformRetainedFee: 0,
            borrowerRefundAmount: pricing.totalShiftCost, // Full Booking/Shift Refund (100%)
            isAtFault: false,
            healthPenalty: 'Neutral',
        };
    }

    // Metric-Neutral No-Fault: Weather (§9) or On-Site Injury (§12.3.4)
    if (fault === 'no_fault' || isWeatherClaim || isInjury) {
        // 97% Shift Refund for Borrower (absorbs PPF ~3%), Lender gets $0 for unworked, SmartBench waives fee
        const refund97 = Math.max(0, pricing.totalShiftCost - pricing.paymentProcessingFeeTotal);
        return {
            shiftPricing: pricing,
            timeWindow: window,
            feePercentage: 0,
            feeBase: pricing.totalShiftCost,
            totalFeeOwed: pricing.paymentProcessingFeeTotal,
            wrongedPartyCompensation: 0,
            platformRetainedFee: 0,
            borrowerRefundAmount: Math.round(refund97 * 100) / 100,
            isAtFault: false,
            healthPenalty: 'Neutral',
        };
    }

    // Standard Fault Cancellation
    const isAtFault = fault === 'borrower' || fault === 'lender';
    let feePct = tierPct;
    let feeBase = pricing.totalShiftCost;
    let totalFeeOwed = 0;

    if (feePct > 0) {
        totalFeeOwed = Math.round((feePct / 100) * feeBase * 100) / 100;
    } else {
        // Even where a tier shows 0%, the at-fault party still owes the PPF for that shift (§6.1)
        totalFeeOwed = pricing.paymentProcessingFeeTotal;
    }

    const { wrongedPartyPayout, platformRetained } = splitLateCancellationFee(totalFeeOwed, rates);

    let borrowerRefund = 0;
    if (fault === 'lender') {
        // Lender at fault -> Borrower gets 100% full refund
        borrowerRefund = pricing.totalShiftCost;
    } else {
        // Borrower at fault -> Borrower refunded remaining balance after fee
        borrowerRefund = Math.max(0, Math.round((pricing.totalShiftCost - totalFeeOwed) * 100) / 100);
    }

    const healthPenalty: AccountHealthPenalty = feePct > 0 ? 'Late_Cancellation' : 'Early_Cancellation';

    return {
        shiftPricing: pricing,
        timeWindow: window,
        feePercentage: feePct,
        feeBase,
        totalFeeOwed,
        wrongedPartyCompensation: wrongedPartyPayout,
        platformRetainedFee: platformRetained,
        borrowerRefundAmount: borrowerRefund,
        isAtFault: true,
        healthPenalty,
    };
}

/**
 * Mid-Shift Disruptions & Unworked Hours Settlement (§12.3)
 */
export type DisruptionType = 
    | 'convenience_job_finished'          // §12.3.1: Borrower sends home early -> pays 100% actual + <12h% unworked
    | 'dismissed_for_cause'               // §12.3.2: Borrower fires worker -> pays actual - Lender penalty (<12h% unworked)
    | 'trial_period_rejection'            // §12.2: Within trial window -> 100% refund, $0 lender
    | 'weather_conditions'                // §12.3.4 & §9.3: Pay actual worked, 97% refund on unworked
    | 'worker_walked_off'                 // §12.3.3: Worker leaves early -> pays actual - Lender penalty (<12h% unworked)
    | 'injury_safety_incident'            // §12.3.4: Worker injured -> pay actual worked, 97% refund on unworked
    | 'jobsite_hazard_equipment_failure'; // §15.2: No-fault site hazard -> pay actual worked, 97% refund on unworked

export interface MidShiftDisruptionSettlement {
    scheduledHours: number;
    actualHoursWorked: number;
    unworkedHours: number;
    lt12hFeePercentage: number;
    billedHoursToBorrower: number;
    totalAmountOwedByBorrower: number;
    lenderPayoutAmount: number;
    lenderPenaltyAmount: number;
    borrowerRefundAmount: number;
    requiresFourHourHold: boolean;
    healthPenaltyBorrower: AccountHealthPenalty;
    healthPenaltyLender: AccountHealthPenalty;
}

export function calculateMidShiftDisruption(params: {
    rates: RateBreakdown;
    scheduledHours: number;
    actualHoursWorked: number;
    tier: CancellationTierConfig;
    type: DisruptionType;
    workerAgreed?: boolean;
}): MidShiftDisruptionSettlement {
    const { rates, scheduledHours, actualHoursWorked, tier, type, workerAgreed = false } = params;
    const unworkedHours = Math.max(0, scheduledHours - actualHoursWorked);
    const lt12hPct = tier.fee_pct_lt_12h; // always uses active <12h percentage (§12.3)
    const lhr = rates.listingHourlyRate;
    const elr = rates.employeeLendingRate;
    const fullShiftCost = Math.round(scheduledHours * lhr * 100) / 100;

    let billedHours = actualHoursWorked;
    let borrowerAmount = 0;
    let lenderPayout = 0;
    let lenderPenalty = 0;
    let borrowerRefund = 0;
    let requiresFourHourHold = false;
    let healthBorrower: AccountHealthPenalty = 'Neutral';
    let healthLender: AccountHealthPenalty = 'Neutral';

    switch (type) {
        case 'convenience_job_finished': {
            // §12.3.1: Borrower pays 100% for actual + <12h% of unworked hours. Instant settlement if worker acknowledges.
            billedHours = actualHoursWorked + ((lt12hPct / 100) * unworkedHours);
            borrowerAmount = Math.round(billedHours * lhr * 100) / 100;
            lenderPayout = Math.round(billedHours * elr * 100) / 100;
            borrowerRefund = Math.max(0, Math.round((fullShiftCost - borrowerAmount) * 100) / 100);
            requiresFourHourHold = !workerAgreed;
            healthBorrower = 'Neutral';
            healthLender = 'Neutral';
            break;
        }

        case 'trial_period_rejection': {
            // §12.2: 100% Full Refund, SmartBench waives fee, Lender receives $0
            billedHours = 0;
            borrowerAmount = 0;
            lenderPayout = 0;
            borrowerRefund = fullShiftCost;
            requiresFourHourHold = false;
            healthBorrower = 'Neutral';
            healthLender = 'Neutral';
            break;
        }

        case 'dismissed_for_cause': {
            // §12.3.2: Borrower pays actual hours minus Lender penalty (<12h% of unworked)
            const actualCost = Math.round(actualHoursWorked * lhr * 100) / 100;
            lenderPenalty = Math.round((lt12hPct / 100) * unworkedHours * lhr * 100) / 100;
            borrowerAmount = Math.max(0, Math.round((actualCost - lenderPenalty) * 100) / 100);
            lenderPayout = Math.max(0, Math.round((actualHoursWorked * elr - lenderPenalty) * 100) / 100);
            borrowerRefund = Math.max(0, Math.round((fullShiftCost - borrowerAmount) * 100) / 100);
            requiresFourHourHold = true; // §10.2: Triggers 4-hour hold
            healthBorrower = 'Neutral';
            healthLender = 'Dismissed_For_Cause';
            break;
        }

        case 'worker_walked_off': {
            // §12.3.3: Worker walks off -> Borrower pays actual - Lender penalty (<12h% unworked)
            const actualCost = Math.round(actualHoursWorked * lhr * 100) / 100;
            lenderPenalty = Math.round((lt12hPct / 100) * unworkedHours * lhr * 100) / 100;
            borrowerAmount = Math.max(0, Math.round((actualCost - lenderPenalty) * 100) / 100);
            lenderPayout = Math.max(0, Math.round((actualHoursWorked * elr - lenderPenalty) * 100) / 100);
            borrowerRefund = Math.max(0, Math.round((fullShiftCost - borrowerAmount) * 100) / 100);
            requiresFourHourHold = true; // Always triggers 4-hour hold in case clicked in error
            healthBorrower = 'Neutral';
            healthLender = 'Unexcused_Departure';
            break;
        }

        case 'weather_conditions':
        case 'injury_safety_incident':
        case 'jobsite_hazard_equipment_failure': {
            // §12.3.4 & §9.3 & §15.2: Strict pay-for-hours-worked. Borrower gets 97% refund on unworked hours (absorbing PPF)
            borrowerAmount = Math.round(actualHoursWorked * lhr * 100) / 100;
            lenderPayout = Math.round(actualHoursWorked * elr * 100) / 100;
            const unworkedValue = Math.round(unworkedHours * lhr * 100) / 100;
            const ppfOnUnworked = Math.round(unworkedHours * rates.paymentProcessingFee * 100) / 100;
            borrowerRefund = Math.max(0, Math.round((unworkedValue - ppfOnUnworked) * 100) / 100);
            requiresFourHourHold = type === 'weather_conditions' ? !workerAgreed : false;
            healthBorrower = 'Neutral';
            healthLender = 'Neutral';
            break;
        }
    }

    return {
        scheduledHours,
        actualHoursWorked,
        unworkedHours,
        lt12hFeePercentage: lt12hPct,
        billedHoursToBorrower: billedHours,
        totalAmountOwedByBorrower: borrowerAmount,
        lenderPayoutAmount: lenderPayout,
        lenderPenaltyAmount: lenderPenalty,
        borrowerRefundAmount: borrowerRefund,
        requiresFourHourHold,
        healthPenaltyBorrower: healthBorrower,
        healthPenaltyLender: healthLender,
    };
}

/**
 * Validate Reason Codes & Evidence Gating (§15)
 */
export const VALID_REASONS = {
    borrower_cancellation: [
        'weather_related',
        'project_schedule_change',
        'jobsite_conditions_or_safety',
        'supervisor_unavailable',
        'booked_in_error',
        'no_longer_needed',
        'other',
    ],
    lender_cancellation: [
        'worker_unavailable_or_sick',
        'employment_ended',
        'transportation_failure',
        'booked_in_error',
        'overbooked',
        'worker_safety_concern_with_borrower',
        'other',
    ],
    employee_cancellation: [
        'illness_or_injury',
        'family_emergency',
        'transportation_issue',
        'safety_concern',
        'other',
    ],
    supervisor_disruption: [
        'convenience_job_finished',
        'dismissed_for_cause',
        'trial_period_rejection',
        'weather_conditions',
        'worker_walked_off',
        'jobsite_hazard_or_equipment_failure',
        'other',
    ],
    worker_disruption: [
        'convenience_leaving_early',
        'injury_safety_incident',
        'unsafe_working_conditions',
        'supervisor_dismissed_me_without_app',
        'other',
    ],
};

export function validateCancellationReason(
    role: 'borrower' | 'lender' | 'employee',
    reasonCode: string,
    evidence?: { text?: string; photoUrl?: string; weatherCategory?: string; causeSubReason?: string }
): { valid: boolean; error?: string } {
    const allowed = role === 'borrower'
        ? VALID_REASONS.borrower_cancellation
        : role === 'lender'
            ? VALID_REASONS.lender_cancellation
            : VALID_REASONS.employee_cancellation;

    if (!allowed.includes(reasonCode)) {
        return { valid: false, error: `Invalid reason code '${reasonCode}' for role '${role}'` };
    }

    if (reasonCode === 'weather_related' && !evidence?.weatherCategory) {
        return { valid: false, error: "Weather cancellation requires selecting a pre-flagged weather category" };
    }

    if (reasonCode === 'other' && (!evidence?.text || evidence.text.trim().length < 5)) {
        return { valid: false, error: "Reason 'other' requires a detailed text explanation" };
    }

    return { valid: true };
}
