

# DEVELOPER SPECIFICATION & ARCHITECTURE BRIEF (v2.4 — MVP RELEASE)
**Product:** SmartBench Labor-Sharing Marketplace  
**Pilot Jurisdictions:** Minnesota (MN) & Wisconsin (WI) $\rightarrow$ National Expansion  
**Core Framework:** Decoupled SLA & Duration Taxonomy Engine, Bilateral Statutory Secondment, Administrative COI Verification Delegation, 1-Week Minimum Long-Term Placement, Stripe Connect Milestone Settlement, & Three-Strike Governance  

---

## 1. Executive Summary & Architecture Philosophy

SmartBench operates as a technology intermediary facilitating a **Three-Party Secondment Framework** (Lending Contractor $\leftrightarrow$ Borrowing Contractor $\leftrightarrow$ Dispatched Worker).

```
                            ┌────────────────────────┐
                            │       SMARTBENCH       │
                            │   Technology Platform  │
                            └───────────┬────────────┘
                                        │ (Platform Terms & Clickwrap MSA)
         ┌──────────────────────────────┴──────────────────────────────┐
         ▼                                                             ▼
┌──────────────────┐      MN / WI Secondment Addendum          ┌──────────────────┐
│ LENDING COMPANY  │ ◄───────────────────────────────────────► │ BORROWING COMPANY│
│ (W-2 Employer)   │                                           │ (Host Employer)  │
└────────┬─────────┘                                           └────────┬─────────┘
         │                                                              │
         │ (Employment & Delegated COI       (On-Site Direction &       │
         │  Verification Authority)           Supervision)              │
         └──────────────────────► ┌───────────┐ ◄───────────────────────┘
                                  │ DISPATCHED│
                                  │  WORKER   │
                                  └───────────┘
```

### 1.1 Non-Delegable Lending Owner Warranties & Controls
* **Skill & License Attestation:** The Lending Owner warrants that all listed workers hold valid trade credentials, licenses, and safety training.
* **Pre-Authorized Placements & Recall Rights:** The Lending Owner directly authorizes all placement terms (Same-Day and/or Long-Term) at the company and worker profile level. The Lending Owner retains a **statutory 3-business-day recall right** to recall a worker from any continuous placement at any time.

### 1.2 Administrative COI & WC Delegation (`delegate_insurance_verification = TRUE`)
* **Legal & Operational Scope:** Delegating insurance verification does **not** empower an employee to decide company placement policy or make unauthorized commercial commitments. The Lending Owner has *already* pre-authorized the worker's availability for Same-Day and/or Long-Term bookings via profile opt-in flags (`long_term_opt_in = TRUE`).
* **Administrative "Sniff Test":** Delegation strictly authorizes the employee to execute the routine administrative task of visually verifying that four insurance data fields match active platform records (Policy Active, General Liability limits, Statutory Workers' Comp coverage, and Blanket Alternate Employer Endorsement).
* **Owner Discretion:** If an owner prefers to handle this administrative check directly, they simply set `delegate_insurance_verification = FALSE`. All verification prompts then route exclusively to the owner/manager portal.

### 1.3 Statutory Secondment Protections
* **Minnesota (Minn. Stat. § 176.061 / *Danek v. Meldrum Mfg.*):** Dual-employment acknowledgment and mutual waiver of non-contractual third-party contribution/indemnification claims (*Lambertson v. Cincinnati Corp.*).
* **Wisconsin (Wis. Stat. § 102.29(7) / *Seaman* 4-Prong Doctrine):** Explicit establishment of borrowed-employee tort immunity via digital secondment addendum.

---

## 2. Decoupled Taxonomy Engine (Urgency vs. Duration)

SmartBench decouples **Dispatch Urgency (When do they start?)** from **Engagement Duration (How long is the booking?)**. 

```
                              ┌──────────────────────────────────────────────┐
                              │            MARKETPLACE TAXONOMY              │
                              └──────────────────────┬───────────────────────┘
                                                     │
                 ┌───────────────────────────────────┴───────────────────────────────────┐
                 ▼                                                                       ▼
    [ DISPATCH URGENCY / SLA ]                                              [ ENGAGEMENT DURATION ]
    ├─────────────────────────────────────────┐                             ├─────────────────────────────────────────┐
    │ • STANDARD_PLANNED                      │                             │ • SINGLE_DAY                            │
    │   - Booked before 4:00 PM cutoff date   │                             │   - 1 individual shift                  │
    │   - 2-Hour Review SLA                   │                             │ • SHORT_TERM_FIXED                      │
    │ • SAME_DAY_EMERGENCY                    │                             │   - 2 to 7 defined calendar shifts      │
    │   - Same-calendar-day or post-4:00 PM   │                             │ • LONG_TERM_CONTINUOUS (MVP Standard)   │
    │   - 30-Minute IVR Escalation SLA        │                             │   - Min 1 full-time week (40h baseline) │
    │   - Notice buffer applied to Day 1      │                             │   - Wednesday billing cron cycle        │
    └─────────────────────────────────────────┘                             │   - 3-business-day recall           │
                                                                            └─────────────────────────────────────────┘
```

### 2.1 The Two-Dimensional Booking Matrix

| Dispatch Urgency $\rightarrow$<br>Duration Tier $\downarrow$ | `STANDARD_PLANNED`<br>(Booked before 4:00 PM for future date) | `SAME_DAY_EMERGENCY`<br>(Booked $\le 4\text{ PM}$ for today, or $>4\text{ PM}$ for tomorrow AM) |
| :--- | :--- | :--- |
| **`SINGLE_DAY`** (1 Shift) | • 2-Hour Review SLA<br>• Upfront Single Shift Charge | • **30-Minute IVR SLA**<br>• `same_day_notice_time` commute buffer applied<br>• 1 Strike on timeout |
| **`SHORT_TERM_FIXED`** (2–7 Days) | • 2-Hour Review SLA<br>• Full Block Captured Upfront | • **30-Minute IVR SLA for Day 1 Start**<br>• Day 1 uses commute buffer; Days 2+ snap to normal schedule<br>• Atomic acceptance binds entire 2–7 day block |
| **`LONG_TERM_CONTINUOUS`** (Min. 1 Week / Ongoing 40h/wk) | • 2-Hour Review SLA<br>• Week 1 Captured Upfront<br>• Transitions to Wednesday Billing Cron<br>• 3-Day Owner Recall Rights | • **30-Minute IVR SLA for Day 1 Start**<br>• Day 1 starts with commute buffer; Days 2+ snap to standard schedule<br>• Week 1 captured upfront; transitions to Wednesday billing cron<br>• 3-Day Owner Recall Rights |

---

### 2.2 Shift Matching, Availability Windows, & Minimum Billable Hours
The marketplace search engine applies three scheduling filters:

1. **Shift Time Window Filter:** The borrower filters search results by their required job site hours (e.g., 07:00 AM – 03:30 PM). The search engine matches workers whose profile working window (`profile_shift_start_time` to `profile_shift_end_time`) accommodates the job site requirements.
2. **Minimum Billable Hours Preference:** The lending contractor establishes a `minimum_billable_hours` rule per booking (e.g., 4 hours or 8 hours). Any shift requested below this threshold is billed at the minimum billable floor.
3. **Commute Buffer Realignment:** On `SAME_DAY_EMERGENCY` bookings:
   $$\text{Day 1 Shift Start} = \max(\text{Scheduled Start Time},\, \text{Accepted At} + \text{same\_day\_notice\_time})$$
   Days 2+ automatically snap to the standard shift start time.

---

### 2.3 Long-Term Placement: 1-Week Minimum & Calendar Transparency

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ LONG-TERM BASELINE & CONFLICT TRANSPARENCY                                             │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 1. Minimum Commitment: Every Long-Term booking commits to an initial baseline of one   │
│    full-time work week (40 hours, Monday–Friday).                                      │
│ 2. Transparent Conflict Badging: If a worker is opted into Long-Term but has an        │
│    existing single-day booking within that first week or future weeks, the worker      │
│    STILL APPEARS in search results.                                                    │
│ 3. Pre-Booked Alerts: The worker's card displays: "⚠️ Pre-Booked on: [Date(s)]".      │
│ 4. Billing Adjustment: The system captures the 40-hour baseline minus pre-booked shift  │
│    hours, allowing the placement to begin immediately without double-billing.          │
│ 5. Ongoing Renewal: After Week 1, the booking automatically rolls over weekly via the  │
│    Wednesday billing cron until canceled via the 3-business-day recall.                │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Financial Architecture: Stripe Connect Milestone Settlement

SmartBench operates a **Milestone-Based Daily Settlement Ledger** using Stripe Connect (Separate Charges & Transfers). **No escrow terminology is used.**

```
                          ┌────────────────────────────────────────────────────────┐
                          │         STRIPE CONNECT SETTLEMENT ARCHITECTURE         │
                          └───────────────────────────┬────────────────────────────┘
                                                      │
             1. Borrower Checkout (Single Day / Short Block / Initial 1-Week Long-Term)
                                                      ▼
                          ┌────────────────────────────────────────────────────────┐
                          │             STRIPE PLATFORM BALANCE CUSTODY            │
                          │     (Funds held securely by Stripe Payments Co.)       │
                          └───────────────────────────┬────────────────────────────┘
                                                      │
                       2. Daily Shift Concludes ──► 4-Hour Auto-Approval Window
                                                      │
                       ┌──────────────────────────────┴────────────────────────────┐
                       ▼                                                           ▼
       [Supervisor Approves Shift]                                 [4 Hours Elapse Without Action]
                       │                                                           │
                       └──────────────────────────────┬────────────────────────────┘
                                                      │
                                   3. Backend executes stripe.transfers.create()
                                                      ▼
                          ┌────────────────────────────────────────────────────────┐
                          │             LENDER STRIPE CONNECTED ACCOUNT            │
                          │          (Daily payout auto-deposited to bank)         │
                          └────────────────────────────────────────────────────────┘
```

### 3.1 Long-Term Billing Lifecycle
* **Week 1 (Initial Placement):** Borrower is charged at checkout for the first 40-hour baseline (less any pre-booked blackout days). Funds enter Stripe platform balance custody.
* **Daily Milestone Disbursement:** After each completed shift, the supervisor has a 4-hour review window. Once approved (or upon timeout), `stripe.transfers.create` disburses that day's pay to the Lender's Connected Account.
* **Week 2+ (Automated Wednesday Cron):** Every Wednesday at 12:00 PM local time, the backend cron captures the next week's 40-hour block for active continuous placements.
* **Recall / Termination:** If either party exercises their 3-business-day recall, upcoming non-dispatched shifts beyond the notice period are refunded.

---

## 4. Same-Day SLA & Escalation Engine

```
T=0m ─────────────────────────► T=10m ────────────────────────► T=20m ────────────────────────► T=30m
[Push + SMS]                    [IVR Call: Worker/Owner]        [Simultaneous IVR Calls]        [AUTO-CANCEL]
• Actionable alerts sent        • Automated call placed         • Final SMS to both:            • Stripe charge refunded
• COI review modal              • Informational SMS sent          "5 min warning"               • Strike logged to Lender
  unlocked in UI                                                                                • Worker set Unavailable
```

### 4.1 SLA Rules & Quiet Hours Compliance
* **Business Hours:** 5:00 AM to 4:00 PM local Job Site Time.
* **Quiet Hours:** Automated IVR calls and SMS are suspended during company-configured quiet hours (`quiet_hours_start` to `quiet_hours_end`).
* **SLA Actions:**
  * **$T=0\text{ min}$:** Push notification + SMS dispatched to Owner and Worker (if delegated).
  * **$T=10\text{ min}$:** Automated IVR call placed.
  * **$T=20\text{ min}$:** Simultaneous IVR call placed to Owner and Worker.
  * **$T=30\text{ min}$:** SLA breach triggers automated cancellation, 100% refund, increments `penalty_strikes_count`, and marks `employees.is_available_today = FALSE`.

---

## 5. Governance & Three-Strike Framework

```
                               ┌───────────────────────────────┐
                               │   SAME-DAY TIMEOUT OCCURS     │
                               └──────────────┬────────────────┘
                                              │
                                              ▼
                               ┌───────────────────────────────┐
                               │    Increment Company Strike   │
                               │    penalty_strikes_count += 1 │
                               └──────────────┬────────────────┘
                                              │
                      ┌───────────────────────┴───────────────────────┐
                      ▼                                               ▼
          [ Strikes < 3 ]                                     [ Strikes ≥ 3 ]
          • Warning notification sent                         • Flagged for ADMIN REVIEW in Portal
          • Line item auto-refunded                           • Admin evaluates circumstance
          • Worker unavailable for today                      • Optional manual suspension / reset
```

* **Single Occurrence Rule:** An SLA timeout increments `penalty_strikes_count` by exactly 1, whether the request was for 1 day, a 4-day block, or an immediate Long-Term start.
* **Strike Threshold ($\ge 3$ Strikes):** Upon reaching 3 strikes, `admin_review_flag` is set to `TRUE` for operations review.

---

## 6. Complete PostgreSQL Database Schema (DDL)

```sql
-- ============================================================================
-- SMARTBENCH DATABASE SCHEMA (v2.4 — MVP RELEASE)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ENUMS
CREATE TYPE dispatch_urgency_enum AS ENUM (
    'STANDARD_PLANNED',      -- Booked before 4:00 PM cutoff (2-hr SLA)
    'SAME_DAY_EMERGENCY'     -- Same-day or post-4:00 PM (30-min IVR SLA)
);

CREATE TYPE duration_tier_enum AS ENUM (
    'SINGLE_DAY',            -- 1 isolated shift
    'SHORT_TERM_FIXED',      -- 2 to 7 defined calendar shifts
    'LONG_TERM_CONTINUOUS'   -- Ongoing full-time (Min 1 week / 40h baseline)
);

CREATE TYPE booking_status_enum AS ENUM (
    'PENDING_VERIFICATION',
    'CONFIRMED_FUNDS_CAPTURED',
    'ACTIVE_DISPATCHED',
    'COMPLETED_APPROVED',
    'AUTO_CANCELED_TIMEOUT',
    'DISPUTED'
);

CREATE TYPE disbursement_status_enum AS ENUM (
    'PENDING_SHIFT_COMPLETION',
    'IN_REVIEW_WINDOW',
    'APPROVED',
    'DISBURSED',
    'DISPUTED'
);

-- 2. COMPANIES TABLE
CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name VARCHAR(255) NOT NULL,
    same_day_opt_in BOOLEAN DEFAULT FALSE,
    long_term_opt_in BOOLEAN DEFAULT FALSE,
    delegate_insurance_verification BOOLEAN DEFAULT FALSE, -- Authorizes worker COI/WC sniff-test
    delegation_poa_signed_at TIMESTAMP WITH TIME ZONE NULL,
    minimum_billable_hours NUMERIC(3, 1) DEFAULT 4.0,     -- Owner billing preference floor
    stripe_customer_id VARCHAR(255),
    stripe_connect_account_id VARCHAR(255),
    emergency_dispatch_phone VARCHAR(20),
    quiet_hours_start TIME DEFAULT '21:00:00',
    quiet_hours_end TIME DEFAULT '05:00:00',
    timezone VARCHAR(50) DEFAULT 'America/Chicago',
    penalty_strikes_count INT DEFAULT 0,
    admin_review_flag BOOLEAN DEFAULT FALSE,
    same_day_suspended BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. EMPLOYEES TABLE
CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    direct_contact_phone VARCHAR(20) NOT NULL,
    same_day_opt_in BOOLEAN DEFAULT FALSE,
    long_term_opt_in BOOLEAN DEFAULT FALSE,
    same_day_notice_time NUMERIC(3, 1) DEFAULT 1.5, -- Commute buffer in hours
    profile_shift_start_time TIME DEFAULT '07:00:00', -- Working hours availability window
    profile_shift_end_time TIME DEFAULT '15:30:00',
    is_available_today BOOLEAN DEFAULT TRUE,
    primary_ncci_code VARCHAR(10) DEFAULT '5183',
    owner_qualification_attested_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. INSURANCE DOCUMENTS & ENDORSEMENTS
CREATE TABLE insurance_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    policy_number VARCHAR(100) NOT NULL,
    general_aggregate_limit NUMERIC(12, 2) NOT NULL,
    each_occurrence_limit NUMERIC(12, 2) NOT NULL,
    workers_comp_limit NUMERIC(12, 2) NOT NULL,
    has_blanket_aee BOOLEAN DEFAULT FALSE,
    has_blanket_additional_insured BOOLEAN DEFAULT FALSE,
    covers_mn_and_wi BOOLEAN DEFAULT TRUE,
    expiration_date DATE NOT NULL,
    document_pdf_url TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT check_valid_expiration CHECK (expiration_date > CURRENT_DATE)
);

-- 5. BOOKING LINE ITEMS TABLE
CREATE TABLE booking_line_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id UUID NOT NULL,
    borrower_company_id UUID NOT NULL REFERENCES companies(id),
    lender_company_id UUID NOT NULL REFERENCES companies(id),
    employee_id UUID NOT NULL REFERENCES employees(id),
    
    -- Decoupled Taxonomy
    dispatch_urgency dispatch_urgency_enum NOT NULL DEFAULT 'STANDARD_PLANNED',
    duration_tier duration_tier_enum NOT NULL DEFAULT 'SINGLE_DAY',
    scheduled_start_date DATE NOT NULL,
    scheduled_end_date DATE NULL, -- NULL for ongoing continuous long-term
    
    -- Baseline & Minimums
    minimum_week_hours_committed NUMERIC(4, 1) DEFAULT 40.0,
    total_committed_days INT DEFAULT 1,
    
    -- Helper Flags
    is_immediate_long_term BOOLEAN GENERATED ALWAYS AS (
        dispatch_urgency = 'SAME_DAY_EMERGENCY' AND duration_tier = 'LONG_TERM_CONTINUOUS'
    ) STORED,
    is_same_day_multiday BOOLEAN GENERATED ALWAYS AS (
        dispatch_urgency = 'SAME_DAY_EMERGENCY' AND duration_tier = 'SHORT_TERM_FIXED'
    ) STORED,

    status booking_status_enum DEFAULT 'PENDING_VERIFICATION',
    
    -- SLA Engine Timing
    requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sla_clock_started_at TIMESTAMP WITH TIME ZONE,
    sla_expires_at TIMESTAMP WITH TIME ZONE,
    approved_at TIMESTAMP WITH TIME ZONE,
    
    -- Administrative Verification Audit Trail
    statutory_jurisdiction VARCHAR(2) NOT NULL DEFAULT 'MN',
    secondment_addendum_signed_at TIMESTAMP WITH TIME ZONE,
    verified_by_user_id UUID,
    verified_by_employee BOOLEAN DEFAULT FALSE,
    verification_metadata JSONB DEFAULT '{
      "policy_active_confirmed": false,
      "gl_limits_confirmed": false,
      "wc_statutory_confirmed": false,
      "blanket_aee_confirmed": false,
      "verified_by_ip": null,
      "verified_by_user_agent": null,
      "verified_by_role": null
    }'::jsonb,
    
    -- Financials (Stripe Connect)
    stripe_payment_intent_id VARCHAR(255),
    total_settlement_amount NUMERIC(10, 2) NOT NULL,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. SHIFT DISBURSEMENTS (DAILY MILESTONE SETTLEMENT LEDGER)
CREATE TABLE shift_disbursements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_line_item_id UUID NOT NULL REFERENCES booking_line_items(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id),
    shift_date DATE NOT NULL,
    billable_hours NUMERIC(4, 2) NOT NULL DEFAULT 8.0,
    hourly_rate NUMERIC(10, 2) NOT NULL,
    daily_amount NUMERIC(10, 2) NOT NULL,
    scheduled_shift_start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    scheduled_shift_end_at TIMESTAMP WITH TIME ZONE NOT NULL,
    auto_approval_expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status disbursement_status_enum DEFAULT 'PENDING_SHIFT_COMPLETION',
    stripe_transfer_id VARCHAR(255),
    disbursed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. CALENDAR CONFLICT QUERY FUNCTION
CREATE OR REPLACE FUNCTION get_worker_calendar_conflicts(
    p_employee_id UUID,
    p_start_date DATE,
    p_end_date DATE
) RETURNS TABLE (conflicting_date DATE) AS $$
BEGIN
    RETURN QUERY
    SELECT DISTINCT sd.shift_date
    FROM shift_disbursements sd
    WHERE sd.employee_id = p_employee_id
      AND sd.shift_date BETWEEN p_start_date AND COALESCE(p_end_date, p_start_date + INTERVAL '60 days')
      AND sd.status IN ('PENDING_SHIFT_COMPLETION', 'IN_REVIEW_WINDOW', 'APPROVED', 'DISBURSED')
    ORDER BY sd.shift_date ASC;
END;
$$ LANGUAGE plpgsql;
```

---

## 7. State Machine & Verification Logic

```typescript
// Backend State Transition: /api/v1/bookings/verify
export async function verifyBookingLineItem(
  lineItemId: string,
  userId: string,
  verificationData: ChecklistVerificationDto
) {
  return await prisma.$transaction(async (tx) => {
    // 1. Acquire pessimistic row lock
    const booking = await tx.$queryRaw`
      SELECT * FROM booking_line_items 
      WHERE id = ${lineItemId}::uuid 
      FOR UPDATE
    `;

    if (booking.status !== 'PENDING_VERIFICATION') {
      throw new ConflictException('Booking is no longer pending verification.');
    }

    if (new Date() > new Date(booking.sla_expires_at)) {
      throw new GoneException('SLA review window has expired.');
    }

    // 2. Validate Authority (Lending Owner OR Authorized COI-Check Employee)
    const employee = await tx.employees.findUnique({ where: { id: booking.employee_id } });
    const company = await tx.companies.findUnique({ where: { id: booking.lender_company_id } });

    const isEmployee = employee.id === userId;
    if (isEmployee && !company.delegate_insurance_verification) {
      throw new UnauthorizedException('Worker is not delegated to perform administrative COI checks.');
    }

    // 3. Mark Confirmed & Transition State
    await tx.booking_line_items.update({
      where: { id: lineItemId },
      data: {
        status: 'ACTIVE_DISPATCHED',
        approved_at: new Date(),
        verified_by_user_id: userId,
        verified_by_employee: isEmployee,
        verification_metadata: verificationData,
        secondment_addendum_signed_at: new Date()
      }
    });

    // 4. Generate daily shift disbursements for initial commitment (accommodating existing booked days)
    await generateShiftDisbursements(tx, booking);

    return { success: true, bookingId: lineItemId };
  });
}
```

---

## 8. Statutory Secondment Addenda (MN & WI)

### 8.1 Minnesota Statutory Rider
> *"This Secondment Addendum is executed pursuant to Minn. Stat. § 176.061 and the Minnesota Loaned Servant Doctrine (Danek v. Meldrum Mfg. Co.). Borrowing Company and Lending Company agree that the Dispatched Worker is in a dual-employment status. To the fullest extent permitted by law, Lending Company and Borrowing Company mutually waive any non-contractual third-party contribution or indemnity claims arising out of employee injury (expressly waiving non-contractual claims under Lambertson v. Cincinnati Corp.). Continuous placements are subject to a 3-business-day recall."*

### 8.2 Wisconsin Statutory Rider
> *"This Secondment Addendum is executed pursuant to Wis. Stat. § 102.29(7). The parties expressly agree that: (1) the Dispatched Worker has consented to work for the Borrowing Company; (2) the Dispatched Worker has entered upon the work of the Borrowing Company; (3) the Borrowing Company possesses the exclusive right to direct and control the details of the work; and (4) the work performed is primarily for the benefit of the Borrowing Company. Continuous placements are subject to a 3-business-day recall."*

---

## 9. UI/UX Interface Requirements

### 9.1 Search Results Card: Calendar Conflict & Availability View

```
┌─────────────────────────────────────────────────────────────────┐
│ 👤 Marcus Vance — Journeyman Electrician                        │
│ Lending Contractor: Apex Electric LLC (St. Paul, MN)            │
├─────────────────────────────────────────────────────────────────┤
│ Available Modes: [⚡ Same-Day Emergency] [📅 Long-Term Placement]│
│ Work Window: 07:00 AM - 03:30 PM | Notice Buffer: 1.5 Hours     │
│ Minimum Billable Floor: 4.0 Hours                               │
├─────────────────────────────────────────────────────────────────┤
│ ⚠️ SCHEDULE COMMITMENT NOTICE:                                  │
│ Marcus is available for continuous long-term placement (40h/wk).│
│ He is pre-booked on the following dates:                        │
│   • Thursday, Oct 14, 2026                                      │
│   • Thursday, Oct 21, 2026                                      │
│ (The 40-hour baseline will automatically accommodate these days)│
├─────────────────────────────────────────────────────────────────┤
│ [ SELECT WORKER & PROCEED TO CHECKOUT ]                         │
└─────────────────────────────────────────────────────────────────┘
```

### 9.2 Verification Modal: Administrative COI & WC Check

```
┌─────────────────────────────────────────────────────────────────┐
│ 🚨 URGENT SAME-DAY START: LONG-TERM PLACEMENT                   │
├─────────────────────────────────────────────────────────────────┤
│ Host Employer: Benchmark Builders LLC                           │
│ Duration: Ongoing Full-Time (Min. 40h/wk baseline)              │
│ Day 1 Start: Today (1.5-hr Commute Buffer Applied)              │
│ Recall Protection: 3-Business-Day Owner Recall Active           │
├─────────────────────────────────────────────────────────────────┤
│ ADMINISTRATIVE INSURANCE VERIFICATION:                          │
│ [✔] 1. Policy Status: ACTIVE (Expires: 11/30/2027)              │
│ [✔] 2. General Liability: $2,000,000 / $1,000,000 Occur         │
│ [✔] 3. Workers' Comp: Statutory Limits (MN & WI Covered)        │
│ [✔] 4. Blanket Alternate Employer Endorsement (AEE): ATTACHED   │
├─────────────────────────────────────────────────────────────────┤
│ [ View Uploaded ACORD 25 & Policy PDF ]                         │
│                                                                 │
│ [X] I confirm that I have reviewed the insurance fields above   │
│     and approve this dispatch under pre-authorized terms.       │
│                                                                 │
│ [ VERIFY & ACCEPT DISPATCH (T-22:45 Remaining) ]                │
└─────────────────────────────────────────────────────────────────┘
```

---

## 10. Edge-Case Matrix

| Scenario / Edge Case | System Response & Technical Handling |
| :--- | :--- |
| **Worker accepts booking under administrative delegation** | Valid. Worker completes the 4-field insurance check. The dispatch executes under terms pre-authorized by the owner. |
| **Owner disables administrative delegation** | Owner sets `delegate_insurance_verification = FALSE`. All verification prompts route exclusively to the owner/manager portal. |
| **Worker is booked Long-Term but has pre-booked days in Week 1** | Allowed. Search UI highlights pre-booked dates; the system captures the initial 40h block minus the pre-booked shift hours, avoiding double-billing. |
| **Urgent 4-Day booking times out at $T=30\text{m}$** | Atomic rollback. All 4 days are canceled, the Stripe charge is 100% refunded, 1 strike is incremented to the Lender, and worker is marked `is_available_today = FALSE`. |
| **Borrower requests a 2-hour emergency task** | System validates against the Lender's `minimum_billable_hours` (e.g., 4 hours) and bills the 4-hour floor. |
| **Emergency start commute buffer pushes Day 1 past normal start** | System dynamically calculates `Day 1 Shift Start = Accepted Time + same_day_notice_time`. Days 2+ snap to the standard profile schedule. |
| **Lender accumulates 3 Same-Day SLA strikes** | System sets `admin_review_flag = TRUE` and alerts SmartBench operations inside Admin Console for operational review. |




