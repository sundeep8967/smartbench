import { createHash } from "crypto";

/**
 * SmartBench Statutory Framework & Agreement Services (v3.0)
 * 
 * Implements:
 * 1. Three-Party Secondment Framework (Lender, Borrower, Dispatched Worker)
 * 2. Minnesota Statutory Addendum (Minn. Stat. § 176.061 / Danek v. Meldrum Mfg. / Lambertson waiver)
 * 3. Wisconsin Statutory Addendum (Wis. Stat. § 102.29(7) / Seaman 4-Prong Doctrine)
 * 4. Secondment Work Order (SWO) compilation for Borrower, Lender Admin, and Worker (Redacted Operational Subset)
 * 5. Agreement Acceptance logging & verification
 */

export const MINNESOTA_STATUTORY_RIDER = `This Secondment Addendum is executed pursuant to Minn. Stat. § 176.061 and the Minnesota Loaned Servant Doctrine (Danek v. Meldrum Mfg. Co.). Borrowing Company and Lending Company agree that the Dispatched Worker is in a dual-employment status. To the fullest extent permitted by law, Lending Company and Borrowing Company mutually waive any non-contractual third-party contribution or indemnity claims arising out of employee injury (expressly waiving non-contractual claims under Lambertson v. Cincinnati Corp.). Continuous placements are subject to a 3-business-day recall.`;

export const WISCONSIN_STATUTORY_RIDER = `This Secondment Addendum is executed pursuant to Wis. Stat. § 102.29(7). The parties expressly agree that: (1) the Dispatched Worker has consented to work for the Borrowing Company; (2) the Dispatched Worker has entered upon the work of the Borrowing Company; (3) the Borrowing Company possesses the exclusive right to direct and control the details of the work; and (4) the work performed is primarily for the benefit of the Borrowing Company. Continuous placements are subject to a 3-business-day recall.`;

export const DEFAULT_SECONDMENT_RIDER = `This Secondment Addendum is executed pursuant to applicable state commercial and labor laws governing loaned personnel and secondment agreements. Lending Company and Borrowing Company agree that the Dispatched Worker performs work under the host supervision of the Borrowing Company. Continuous placements are subject to a 3-business-day recall.`;

export type JurisdictionState = 'MN' | 'WI' | 'Minnesota' | 'Wisconsin' | string;

export function getStatutoryRider(state?: string | null): { riderText: string; stateCode: 'MN' | 'WI' | 'DEFAULT'; doctrine: string } {
    const s = (state || '').trim().toUpperCase();
    if (s === 'MN' || s === 'MINNESOTA') {
        return {
            riderText: MINNESOTA_STATUTORY_RIDER,
            stateCode: 'MN',
            doctrine: 'Minn. Stat. § 176.061 / Danek v. Meldrum Mfg. Co.',
        };
    }
    if (s === 'WI' || s === 'WISCONSIN') {
        return {
            riderText: WISCONSIN_STATUTORY_RIDER,
            stateCode: 'WI',
            doctrine: 'Wis. Stat. § 102.29(7) / Seaman 4-Prong Doctrine',
        };
    }
    return {
        riderText: DEFAULT_SECONDMENT_RIDER,
        stateCode: 'DEFAULT',
        doctrine: 'Standard Secondment Doctrine',
    };
}

export interface SWOCompilationParams {
    role: 'BORROWER' | 'LENDER_ADMIN' | 'WORKER';
    bookingId: string;
    borrowingCompanyLegalName: string;
    lendingCompanyLegalName: string;
    dispatchedWorkerLegalName: string;
    projectWorksiteAddress: string;
    projectCity?: string;
    projectState?: string;
    projectZip?: string;
    projectTimezone?: string;
    bookingStartDate: string;
    bookingEndDate: string;
    jobTitle?: string;
    roleSpecialty?: string;
    sector?: string;
    projectType?: string;
    requiredAttire?: string;
    dailyStartTime?: string;
    meetingInstructions?: string;
    // Financial variables (Omitted for WORKER role per Legal.md §1 Matrix Row 10 & §7)
    marketplaceHourlyRate?: number; // In dollars
    allInclusiveBillingRate?: number; // In dollars
    serviceFeePercentage?: number; // e.g. 30
    initialTransactionCharge?: number; // In dollars
    workerPayoutRate?: number; // In dollars
    overtimeRateSnapshot?: {
        ot_rate_type?: string;
        ot_rule_daily?: boolean;
        ot_rule_weekend?: boolean;
        ot_rule_weekly?: boolean;
    };
    minimumBillableHours?: number;
    // Insurance / Compliance
    borrowerCoId?: string;
    lenderCoId?: string;
    lendingInsuranceApproverRole?: 'Company Admin' | 'Designated Company Representative';
    lendingApproverIsDispatchedWorker?: boolean;
}

export interface CompiledSWO {
    bookingId: string;
    role: 'BORROWER' | 'LENDER_ADMIN' | 'WORKER';
    title: string;
    statutoryAddendum: {
        stateCode: 'MN' | 'WI' | 'DEFAULT';
        doctrine: string;
        riderText: string;
    };
    parties: {
        borrowingCompany: string;
        lendingCompany: string;
        dispatchedWorker: string;
    };
    operationalDetails: {
        worksiteAddress: string;
        startDate: string;
        endDate: string;
        jobTitle: string;
        sector?: string;
        projectType?: string;
        requiredAttire?: string;
        dailyStartTime?: string;
        meetingInstructions?: string;
        timezone: string;
    };
    financialDetails: {
        isRedacted: boolean;
        marketplaceHourlyRate?: string;
        allInclusiveBillingRate?: string;
        serviceFeePercentage?: string;
        initialTransactionCharge?: string;
        overtimeRules?: string;
        minimumBillableHours?: number;
    };
    complianceDetails: {
        isDualCapacitySigner?: boolean;
        approverRole?: string;
        requiresSafetyOrientation: boolean;
    };
    markdownText: string;
}

export function compileSecondmentWorkOrder(params: SWOCompilationParams): CompiledSWO {
    const statutory = getStatutoryRider(params.projectState);
    const isWorker = params.role === 'WORKER';

    const operational = {
        worksiteAddress: params.projectWorksiteAddress || 'Project Site',
        startDate: params.bookingStartDate,
        endDate: params.bookingEndDate,
        jobTitle: params.jobTitle || params.roleSpecialty || 'Skilled Craftsman',
        sector: params.sector || 'Commercial',
        projectType: params.projectType || 'General',
        requiredAttire: params.requiredAttire || 'Standard PPE & Work Boots',
        dailyStartTime: params.dailyStartTime || '07:00 AM',
        meetingInstructions: params.meetingInstructions || 'Report to on-site superintendent upon arrival.',
        timezone: params.projectTimezone || 'America/Chicago',
    };

    const financial = isWorker ? {
        isRedacted: true,
    } : {
        isRedacted: false,
        marketplaceHourlyRate: params.marketplaceHourlyRate !== undefined ? `$${params.marketplaceHourlyRate.toFixed(2)}/hr` : undefined,
        allInclusiveBillingRate: params.allInclusiveBillingRate !== undefined ? `$${params.allInclusiveBillingRate.toFixed(2)}/hr` : undefined,
        serviceFeePercentage: params.serviceFeePercentage !== undefined ? `${params.serviceFeePercentage}%` : '30%',
        initialTransactionCharge: params.initialTransactionCharge !== undefined ? `$${params.initialTransactionCharge.toFixed(2)}` : undefined,
        overtimeRules: params.overtimeRateSnapshot ? `${params.overtimeRateSnapshot.ot_rate_type || '1.5x'} (Daily: ${params.overtimeRateSnapshot.ot_rule_daily ? 'Yes' : 'No'}, Weekly: ${params.overtimeRateSnapshot.ot_rule_weekly !== false ? 'Yes' : 'No'})` : 'Standard FLSA 1.5x after 40h/wk',
        minimumBillableHours: params.minimumBillableHours || 4,
    };

    // Render markdown document
    let md = `# SECONDMENT WORK ORDER (SWO) — #${params.bookingId.slice(0, 8)}\n\n`;
    md += `**Master Secondment Agreement Rider** | **Governing Framework: Three-Party Secondment**\n\n`;

    md += `## 1. PARTIES\n`;
    md += `- **Host / Borrowing Employer:** ${params.borrowingCompanyLegalName}\n`;
    md += `- **Primary / Lending Employer (W-2):** ${params.lendingCompanyLegalName}\n`;
    md += `- **Dispatched Employee:** ${params.dispatchedWorkerLegalName}\n\n`;

    md += `## 2. OPERATIONAL & WORKSITE SPECIFICATIONS\n`;
    md += `- **Jobsite Address:** ${operational.worksiteAddress}\n`;
    md += `- **Term:** ${operational.startDate} to ${operational.endDate} (${operational.timezone})\n`;
    md += `- **Trade Classification & Role:** ${operational.jobTitle}\n`;
    md += `- **Sector & Project Type:** ${operational.sector} (${operational.projectType})\n`;
    md += `- **Daily Start Time:** ${operational.dailyStartTime}\n`;
    md += `- **Required Attire / PPE:** ${operational.requiredAttire}\n`;
    md += `- **Site Instructions:** ${operational.meetingInstructions}\n\n`;

    if (!isWorker) {
        md += `## 3. COMMERCIAL & BILLING TERMS\n`;
        md += `- **Marketplace Hourly Rate:** ${financial.marketplaceHourlyRate || 'N/A'}\n`;
        md += `- **All-Inclusive Billing Rate:** ${financial.allInclusiveBillingRate || 'N/A'}\n`;
        md += `- **SmartBench Service Fee:** ${financial.serviceFeePercentage}\n`;
        md += `- **Overtime Rules Snapshot:** ${financial.overtimeRules}\n`;
        md += `- **Minimum Billable Floor:** ${financial.minimumBillableHours} Hours/Shift\n\n`;
    } else {
        md += `## 3. COMPENSATION NOTICE\n`;
        md += `*Dispatched Worker is compensated directly by Lending Employer (${params.lendingCompanyLegalName}) pursuant to their standard W-2 employment agreement and applicable wage laws. Commercial billing rates between employers are confidential and excluded from this dispatch order.*\n\n`;
    }

    md += `## 4. STATUTORY SECONDMENT ADDENDUM (${statutory.stateCode})\n`;
    md += `**Statutory Authority:** ${statutory.doctrine}\n\n`;
    md += `> "${statutory.riderText}"\n\n`;

    md += `## 5. SAFETY & SUPERVISION GATES\n`;
    md += `1. **Host Supervision:** Borrowing Company maintains on-site direction and safety control.\n`;
    md += `2. **Mandatory Safety Orientation:** Prior to commencing substantive job tasks on Day 1, Borrowing Company Supervisor and Dispatched Worker must complete the paid on-site Safety Orientation confirmation.\n`;

    return {
        bookingId: params.bookingId,
        role: params.role,
        title: `Secondment Work Order — #${params.bookingId.slice(0, 8)}`,
        statutoryAddendum: statutory,
        parties: {
            borrowingCompany: params.borrowingCompanyLegalName,
            lendingCompany: params.lendingCompanyLegalName,
            dispatchedWorker: params.dispatchedWorkerLegalName,
        },
        operationalDetails: operational,
        financialDetails: financial,
        complianceDetails: {
            isDualCapacitySigner: params.lendingApproverIsDispatchedWorker,
            approverRole: params.lendingInsuranceApproverRole,
            requiresSafetyOrientation: true,
        },
        markdownText: md,
    };
}

export const DEFAULT_SAME_DAY_SLA_TEXT = `SAME-DAY BOOKING SERVICE LEVEL AGREEMENT (SLA)

1. Purpose & Scope:
This Same-Day Booking Service Level Agreement ("SLA") sets forth the operational readiness and response obligations for participation in the SmartBench Same-Day Dispatch Marketplace.

2. Rapid Response Window:
Upon submission of a same-day booking request, the Lending Company and designated representatives agree to review and respond within the mandatory thirty (30) minute response window. Response timers adhere strictly to configured operating business hours and quiet hour thresholds.

3. Worker Dispatch Readiness & Notice:
Workers opting into same-day eligibility agree to honor their configured Notice Requirement buffer. Once a booking is confirmed by both employer and worker, the worker must proceed promptly to the designated jobsite to arrive on or before the scheduled shift start time.

4. Host Supervision & Secondment Rider:
All same-day dispatch operations are executed under the Three-Party Secondment Framework. The Borrowing Company provides host supervision, jobsite safety oversight, and direction of work.

5. Reliability Commitment:
Late cancellations or unexcused no-shows undermine marketplace trust and may result in reliability score deductions or suspension from same-day dispatch eligibility per platform policy.`;

export const DEFAULT_LONG_TERM_SLA_TEXT = `LONG-TERM BOOKING SERVICE LEVEL AGREEMENT (SLA)

1. Purpose & Scope:
This Long-Term Booking Service Level Agreement ("SLA") sets forth the operational readiness, multi-week continuous placement terms, and mutual recall rights governing participation in long-term worker secondments on SmartBench.

2. Placement Duration & Terms:
Long-term bookings apply to continuous secondments exceeding one (1) week in duration. Seconded personnel remain in active placement until formally released by the Borrowing Company or recalled by the Lending Company in accordance with the terms herein.

3. Mandatory Three (3) Business Day Recall Right:
All long-term placements are subject to an irrevocable recall right of not less than three (3) business days. The Lending Company retains the absolute right to recall its seconded worker from placement by providing at least three (3) business days' prior written notice (or the company's higher configured recall notice period). The Borrowing Company agrees to cooperate in transitioning and releasing the worker at the conclusion of the notice period.

4. Host Supervision & Statutory Secondment Rider:
The Borrowing Company maintains operational direction, worksite control, and safety supervision throughout the active placement pursuant to the Three-Party Secondment Framework and applicable statutory riders (including Minn. Stat. § 176.061 / Wis. Stat. § 102.29(7)).

5. Payment & Invoicing Floor:
Invoicing, service fees, and payroll floor commitments proceed continuously on standard weekly cycles throughout the placement until the effective date of release or completed recall.`;

export function computeSignatureHash(payload: {
    userId: string;
    agreementType: string;
    documentVersion: string;
    typedName: string;
    timestamp: string;
}): string {
    const raw = `${payload.userId}:${payload.agreementType}:${payload.documentVersion}:${payload.typedName.trim()}:${payload.timestamp}`;
    return createHash("sha256").update(raw, "utf8").digest("hex");
}

/**
 * Computes a SHA-256 fingerprint of the exact agreement body text shown to the user.
 * This is the "WHAT" element of the clickwrap forensic audit trail — proving in court
 * exactly which version of the legal text the signer saw and accepted.
 */
export function computeDocumentHash(bodyText: string): string {
    return createHash("sha256").update(bodyText.trim(), "utf8").digest("hex");
}
