

# DEVELOPER SPECIFICATION & ARCHITECTURE BRIEF (v3.0 — FINAL RELEASE)
**Product:** SmartBench Labor-Sharing Marketplace  
**Pilot Jurisdictions:** Minnesota (MN) & Wisconsin (WI) $\rightarrow$ National Expansion  
**Core Framework:** Decoupled SLA & Duration Taxonomy, Custom Business Hours, Bilateral Statutory Secondment, Administrative COI Delegation (Manager & Employee), Stripe Connect Milestone Settlement, Gamified Reliability, & Three-Strike Governance.

---

## 1. Executive Summary & Legal Architecture

SmartBench operates as a technology intermediary facilitating a **Three-Party Secondment Framework** (Lending Contractor $\leftrightarrow$ Borrowing Contractor $\leftrightarrow$ Dispatched Worker). Because the employee is actively entering into a three-party agreement, they are inherently tied to the dispatch notification lifecycle.

```text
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

### 1.1 Non-Delegable Lending Owner Warranties
* **Skill Attestation:** The Lending Owner warrants that listed workers hold valid credentials.
* **Worker Comp Attestation:** The Lending Owner warrants that listed workers are covered to perform all roles and specialties applied to each employee. For example, if a Finish Carpenter can also paint, they can list Painter as a secondary role. This must also mean that this is a covered activity under the lenders workers comp policy.
* **Recall Rights:** The Lending Owner retains a **statutory 3-business-day recall right** to recall a worker from any continuous Long-Term placement at any time.

### 1.2 Administrative COI & WC Delegation Hierarchy
By agreeing to join the platform, each company agrees to strict SLAs (1 hour for Standard; 0.5 hours for Same-Day) to verify and finalize bookings. **After a Borrower makes payment for a worker**, the Lending Contractor must approve the Borrower's insurance credentials (COI, Workers Comp, AEE, policy limits) before the booking is finalized. 

To prevent bottlenecks, the platform supports a strict delegation hierarchy for notifications and approvals:

1. **Manager Delegation (`manager_delegation_id`):** 
   The Company Owner can assign any user to handle all platform notifications and approvals. When active, the system bypasses the Owner entirely and uses the Manager's profile phone number/device for all company-level SMS, Push, and IVR escalations.
2. **Employee Administrative Delegation (`delegate_employee_insurance_verification = TRUE`):**
   The Owner (or Manager) can delegate the COI approval to the Dispatched Worker. This does *not* empower the employee to make commercial commitments; they simply execute the administrative task of confirming four fields match uploaded PDFs to prevent fraud: **(1) Policy Active, (2) General Liability limits, (3) Statutory Workers' Comp coverage, and (4) Blanket Alternate Employer Endorsement (AEE).**
   * *Crucial Note:* Even if the Employee is delegated to approve, the Owner/Manager *still* receives all concurrent notifications. This ensures the company leadership is aware of the business transaction and can help "hunt down" the employee if they aren't responding. (The Owner/Manager also retains backend admin privileges to approve the booking on the employee's behalf if needed).

### 1.3 Statutory Secondment Protections (Digital Addendum)
Upon verification, a digital addendum is executed based on the job site state:
* **Minnesota (Minn. Stat. § 176.061 / *Danek v. Meldrum Mfg.*):** Acknowledges dual-employment and mutually waives non-contractual third-party contribution/indemnification claims (*Lambertson v. Cincinnati Corp.*).
* **Wisconsin (Wis. Stat. § 102.29(7)):** Explicitly establishes borrowed-employee tort immunity via the *Seaman* 4-Prong Doctrine.

---

## 2. Core Platform Configurations & Settings

**A. COMPANY SETTINGS (Lender Admin)**
* `business_hours_start` & `business_hours_end`: Defines the SLA operating window. **This setting is absolute and overrules employee delegation.**
* `timezone`: Critical for accurate SLA tracking and after-hours cutoff logic.
* `same_day_opt_in` & `long_term_opt_in`: Platform-level availability toggles.
* `manager_delegation_id`: (Optional) Foreign key. If set, routes all company-level SMS/IVR to this Manager's profile phone instead of the Owner.
* `delegate_employee_insurance_verification`: Authorizes the dispatched worker to perform the administrative COI check.
* `minimum_billable_hours`: Billing floor for short shifts (e.g., 4.0 hours).

**B. EMPLOYEE PROFILE SETTINGS (Worker)**
* `same_day_opt_in` & `long_term_opt_in`: Worker-level availability toggles.
* `same_day_notice_time`: Required commute buffer (e.g., 1.5 hours).
* `profile_shift_start_time` & `profile_shift_end_time`: Worker schedule constraints (e.g., 07:00 AM – 03:30 PM).
* `direct_contact_phone`: Receives dispatch SMS and simultaneous IVR calls.

**C. PWA PUSH NOTIFICATION ARCHITECTURE**
* The application will serve as a PWA leveraging the Web Push API.
* *Developer Note for Apple Devices:* To receive Push Notifications on iOS (16.4+), the user *must* tap "Add to Home Screen". SMS and IVR phone calls act as the built-in failsafe layer for users who miss or cannot receive PWA pushes.

---

## 3. Marketplace Taxonomy & SLA Routing Engines

Urgency (SLA) is decoupled from Duration (Short-Term Fixed vs. Long-Term Continuous). Because the Employee is part of the 3-party agreement, they are *always* notified concurrently with the Company Rep (Owner or Manager), regardless of who holds the final approval button. 

### 3.1 Standard & Same-Day Notification Syncing

**A. STANDARD_PLANNED (1-Hour SLA)**
* **Trigger:** Booked *during* Business Hours for a *future* date.
* **Routing:** 
  * `T=0 min:` Push + SMS sent to **BOTH** Company Rep AND Dispatched Worker.
  * `T+30 min:` Push + SMS sent to **BOTH** Company Rep AND Dispatched Worker.
  * `T+50 min:` Simultaneous IVR calls to **BOTH** Company Rep AND Dispatched Worker.
  * `T+60 min (TIMEOUT):` Auto-Cancels Booking, Logs 1 Strike to the Company.

**B. SAME_DAY_EMERGENCY (30-Minute SLA)**
* **Trigger:** Booked for the *same calendar day*, OR booked *after* `business_hours_end` for the next morning.
* **Routing:**
  * `T=0 min:` Push + SMS sent to **BOTH** Company Rep AND Dispatched Worker.
  * `T+10 min:` Push + SMS sent to **BOTH** Company Rep AND Dispatched Worker.
  * `T+20 min:` Simultaneous IVR calls to **BOTH** Company Rep AND Dispatched Worker.
  * `T+30 min (TIMEOUT):` Auto-Cancels Booking, Logs 1 Strike to the Company.

### 3.2 The Earliest Start Time & Strict Quiet Hours Supremacy
Company Business Hours overrule Employee Shift Hours and Employee Delegation. SLA clocks strictly pause during Quiet Hours.

* **Booking DURING Lender's Business Hours:**
  `Earliest Start Time` = `Current Time` + `SLA Time` + `same_day_notice_time`
* **Booking DURING Lender's Custom Quiet Hours (e.g., 5:00 AM booking for a 7:00 AM open):**
  Even if the Employee is delegated to handle the approval, the SLA clock is paused until 7:00 AM. 
  `Earliest Start Time` = `business_hours_start` (Next Day) + `SLA Time` + `same_day_notice_time`
  *(UI MUST display: "Notice: Lender is currently outside of Business Hours. Their approval window will begin at [Opening Time].")*

*(Note: For multiday jobs, Day 1 utilizes the calculated Earliest Start Time. Days 2+ automatically snap to the worker's standard `profile_shift_start_time`.)*

---

## 4. Gamification vs. Penalty Governance

### 4.1 Public Gamification (Profile Badges)
These metrics are displayed to Borrowers, calculated programmatically.
* **Average Response Time (ART):** Rolling average of the last 10-20 accepted requests in minutes. *(If booked during Quiet Hours, calculate as `Time_Approved - business_hours_start`).*
* **Reliability Score:** `((Total_Requests - Missed_Due_To_Timeout) / Total_Requests) * 100`.

### 4.2 The MVP Penalty System (Three-Strike Rule)
1. **Atomic Rollback:** If an SLA times out (30-min or 60-min), the system 100% refunds the Borrower and marks the worker `is_available = FALSE` for the day. (A 4-day block timeout equals exactly 1 Strike).
2. **Company Accountability:** Even if a Delegated Employee or a Delegated Manager is the individual who missed the notification, exactly **1 Strike is logged against the Lending Company**.
3. **Admin Escalation:** At **3+ Strikes**, the platform flags the account and alerts the SmartBench Admin. Suspensions and strike resets are handled manually by the Admin.

---

## 5. Financial Architecture: Stripe Connect Milestone Ledger

* **Borrower Checkout:** Funds are captured upfront and held securely in **Stripe Platform Balance Custody**.
* **Daily Milestone Disbursement:** After each daily shift concludes, the supervisor has a 4-hour window to approve the shift in the UI. Once approved (or upon timeout), the backend executes `stripe.transfers.create()`, paying out that single day's payload to the Lender's Stripe Connected Account.
* **Long-Term Billing & Calendar Conflict Transparency:** Long-Term continuous bookings capture an initial baseline of one full-time work week (40 hours). If a worker is opted into Long-Term but has pre-booked single days in Week 1 or beyond, they *still appear in search*. The borrowing contractor is visually warned of the conflict dates during checkout and must accommodate them.

---

## 6. UI/UX Interface Requirements

### 6.1 Search Results Card (Calendar Conflict View)
```text
┌─────────────────────────────────────────────────────────────────┐
│ 👤 Marcus Vance — Journeyman Electrician                        │
│ Lending Contractor: Apex Electric LLC (St. Paul, MN)            │
├─────────────────────────────────────────────────────────────────┤
│ Active Listings: [⚡ Same-Day] [📅 Short-Term] [🔄 Long-Term]    │
│ Work Window: 07:00 AM - 03:30 PM | Commute Buffer: 1.5 Hours    │
│ Gamification: 🎯 Reliability: 95% | ⚡ Avg. Response: 12 mins   │
├─────────────────────────────────────────────────────────────────┤
│ ⚠️ SCHEDULE COMMITMENT NOTICE (Long-Term Booking):              │
│ Marcus is available for continuous long-term placement (40h/wk).│
│ He is pre-booked on the following dates:                        │
│   • Thursday, Oct 15, 2026                                      │
│ (The 40-hour baseline will automatically accommodate this day)  │
├─────────────────────────────────────────────────────────────────┤
│ [ SELECT WORKER & PROCEED TO CHECKOUT ]                         │
└─────────────────────────────────────────────────────────────────┘
```

### 6.2 Verification Modal (Administrative COI Check)
*(This modal is presented to whoever holds the approval authority: Owner, Manager, or Employee)*
```text
┌─────────────────────────────────────────────────────────────────┐
│ 🚨 URGENT SAME-DAY START: LONG-TERM PLACEMENT                   │
├─────────────────────────────────────────────────────────────────┤
│ Host Employer: Benchmark Builders LLC                           │
│ Day 1 Start: Today (Commute Buffer Applied: Earliest 10:00 AM)  │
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
│     against the attached PDF and approve this dispatch.         │
│                                                                 │
│ [ VERIFY & ACCEPT DISPATCH (T-22:45 Remaining) ]                │
└─────────────────────────────────────────────────────────────────┘
```

---

## 7. Edge-Case Matrix

| Scenario / Edge Case | System Response & Technical Handling |
| :--- | :--- |
| **Owner delegates authority to a Manager** | System routes all Company-level SMS, Pushes, and IVR calls strictly to the Manager's profile phone number. Owner is bypassed. |
| **Worker accepts booking under administrative delegation** | Valid. Worker completes the 4-field insurance check. (Company Rep was also notified concurrently so they are aware). |
| **Booking made at 5:00 AM (Lender opens at 7:00 AM)** | System applies `SAME_DAY_EMERGENCY` rules. **SLA clock strictly pauses until 7:00 AM.** Earliest Start Time calculates from 7:00 AM. Checkout UI warns Borrower of the delay. |
| **Delegated Employee misses an SLA timeout** | Atomic rollback. Booking is canceled, 100% refunded, **1 Strike is incremented to the Lending Company**, worker marked Unavailable today. |
| **Borrower requests a 2-hour emergency task** | System validates against the Lender's `minimum_billable_hours` (e.g., 4 hours) and bills the 4-hour floor. |
| **Emergency start time pushes Day 1 past normal schedule** | System applies `Earliest Start Time` formula for Day 1. Days 2+ snap back to the worker's standard `profile_shift_start_time`. |
| **Lender accumulates 3 Strikes** | System flags account and alerts SmartBench Admin. Suspensions and resets are handled manually by Admin. |





