# SmartBench Cancellation, Disruption & Reliability Policy

---

## 1. Definitions

| Term | Definition |
|---|---|
| **Listing** | Placing an idle employee on the marketplace so the worker becomes visible to other companies. |
| **Booking** | The act of "purchasing" a worker for one or more days/shifts (consecutive or non-consecutive). |
| **Shift** | One day of a Booking. A Booking can contain multiple Shifts. |
| **Cancellation** | Termination of contract that occurs *prior to* the start time of a Shift, where one party notifies the other. |
| **Disruption** | An event that occurs *after* the start of a Shift that causes it to stop earlier than planned. |
| **Recall** | The contractual mechanism for terminating an Ongoing Booking, used by either party. A Recall is **not** a Cancellation by name, but see Section 6.2 for how it's treated financially. |
| **Business Hours / Business Days** | The Lending Company's configured standard operating hours. A Standard Booking for the next Business Day can be made as long as the request occurs during these hours. |
| **Notification Hours** | An extended daily window (must fully encompass Business Hours) during which the Lending Company actively monitors SmartBench. SLA timers only advance during Notification Hours. |
| **SLA Timer** | The countdown within which a Lender/Worker must approve a Booking. Standard: 60 minutes. Short-Notice/Same-Day: 30 minutes. Pauses outside Notification Hours. *(Note: this pausing behavior does **not** apply to Operational timers like the Pre-Shift Attendance Confirmation or the 4-Hour Contest Window — those run on absolute clock time because they're tied to real-world shift start times.)* |

---

## 2. Platform Fundamentals

1. **Idle Employees Are the Supply.** Companies with idle employees list them on the marketplace; companies needing labor search listings and book workers.
2. **Three-Party Secondment.** A Booking is only finalized once all three parties — Lending Company, Employee, and Borrowing Company — agree to its terms. The Employee therefore also has the ability to cancel a Booking/Shift.
3. **Lending Company Always Pays the Employee.** The Borrowing Company always pays the Lending Company through the platform. The Lending Company is always responsible for paying the employee's statutory hourly pay, regardless of what happens to a Booking. By using the platform, the Lending Company acknowledges this risk.

### 2.1 Why SmartBench's Cancellation Policy Differs From Airbnb/InstaWork/Wonolo
- Lending Companies have real business incentives to cancel (their own scheduling needs) in a way an Airbnb host generally doesn't.
- On worker-marketplace apps like InstaWork, a cancelled shift simply means the worker isn't paid. On SmartBench, a Lending Company is *always* obligated to pay its employee regardless of a cancellation — so a "cancellation" is really a Lender walking away from a commitment to another business, which erodes trust if left unchecked.
- This is why Lending Companies are required to authorize or charge a card to cover potential Late Cancellation Fees (Section 4.4, step 6).

---

## 3. Booking Types

| Type | Description |
|---|---|
| **Fixed Dates** *(standard)* | The Borrowing Company chooses specific dates (consecutive or non-consecutive) to hire the worker for. This is the default type under SmartBench's standard Terms & Conditions. |
| **Ongoing Booking** | An indefinite booking using a Recall instead of a fixed end date. The Borrower sets a start date; the Recall Notice Period determines how much notice is required before the worker is released. Both the Lending Company and the Employee must opt in to this booking type. |
| **Short-Notice / Same-Day Booking** | Companies must explicitly opt in, because the SLA timer accelerates from 60 to 30 minutes. Triggered when: (a) the shift starts on the current calendar day, or (b) the request is made after the Lender's Business Hours have ended, for a shift starting the next Business Day. |

### 3.1 Account Configuration
*(Already implemented — no changes needed to these fields or their options.)*

| Field | Type | Notes |
|---|---|---|
| Minimum Shift Length | `INTEGER` (2–8 hrs) | Shortest billable block the Lending Company accepts. |
| Trial Period | `ENUM` (`None`, `30m`, `1h`, `1.5h`, `2h`, `3h`, `4h`) | Applies only to the first-ever match between a specific Worker and a specific Borrowing Company. |

**Schedule Configuration:** Each Lending Company sets its own Business Days/Hours and Notification Hours.
- Standard Bookings (60-min SLA) are triggered by a request for a shift starting 2+ Business Days out, or a request made *during* Business Hours for the next Business Day.
- The SLA countdown only advances during Notification Hours. A request made outside Notification Hours holds the timer at its max duration until the next Notification Hours window opens.

---

## 4. Financial Mechanics

### 4.1 Lending Company Rate Configuration
Each Lending Company sets, per employee:

| Term | Meaning |
|---|---|
| **Employee Hourly Rate (EHR)** | What the company actually pays the employee. |
| **Employee Labor Burden (ELB)** | The company's labor burden for that employee. |
| **Employee Mark-Up (EMU)** | An optional per-hour markup the company adds. |
| **Employee Lending Rate (ELR)** | `ELR = EHR + ELB + EMU` — what the Lending Company earns per hour by booking this worker. |

### 4.2 Platform Pricing Formulas


| Term | Formula | Meaning |
|---|---|---|
| **Payment Processing Fee (PPF)** | `PPF = 0.03 × ELR` per hour | The ~3% (of ELR) paid to Stripe. |
| **SmartBench Fee (SBF)** | `SBF = 0.27 × ELR` per hour | The ~27% (of ELR) retained by SmartBench. |
| **Total Service Fee (TSF)** | `TSF = PPF + SBF = 0.30 × ELR` per hour | SmartBench's full 30% markup on the base Employee Lending Rate. |
| **Listing Hourly Rate (LHR)** | `LHR = ELR + TSF = ELR × 1.30` | The fully-loaded rate the Borrower is billed per hour. TSF is *inside* this number, not an addition to it. |
| **Shift Hours (SH)** | — | The scheduled length of the shift. |
| **Shift Labor Value (SLV)** | `SLV = SH × LHR` | The full billed value of a shift. |
| **Total Shift Cost (TSC)** | `TSC = SLV` | **Equal to SLV — this is the value used everywhere else in this document** (refunds, cancellation fee bases, etc.). |
| **Total Booking Cost (TBC)** | `TBC = Σ TSC` across every Shift in the Booking | |
| **Stripe Authorization Deadline (SAD)** | Provided by Stripe (`charge.payment_method_details.card.capture_before`) | The deadline by which an authorization must be captured. |

### 4.3 Refund Types

| Term | Formula |
|---|---|
| **Full Shift Refund (FSR)** | 100% of TSC for one shift |
| **Full Booking Refund (FBR)** | 100% of TBC for the whole booking |
| **97% Shift Refund (97SR)** | `TSC − (PPF proportional to that shift)` |
| **97% Booking Refund (97BR)** | `TBC − (PPF for the entire booking)` |
| **Shift Labor Refund (SLR)** | Refund of SLV only, for one shift |
| **Booking Labor Refund (BLR)** | Refund of combined SLV across all shifts in the booking |

### 4.4 Booking Confirmation & Payment Process

1. The Borrower browses workers on the marketplace (basic details only).
2. The Borrower adds a worker to their cart, unlocking full credentials/insurance documentation for the Lending Company and worker.
3. The Borrower pays for the Booking — the full amount for a Fixed Date Booking, or the estimated cost of the first work week for an Ongoing Booking.
   - SmartBench checks whether the last shift of the Booking (or of the current weekly billing cycle, for Ongoing Bookings) ends **at least 12 hours before the SAD**:
     - **≥ 12 hours before SAD:** an Authorization Hold is sufficient until the Booking is consolidated.
     - **< 12 hours before SAD, or after SAD:** the Borrower is told their authorization would expire before the Booking (or billing cycle) ends, and SmartBench will need to charge the card directly after Lending Company and Worker approval.
4. Stripe places an **Authorization Hold**; the Booking enters `Pending` status. While `Pending`, the Borrower may cancel with zero penalty. A rejection by either the Lending Company or Worker, or an expired SLA timer, releases the hold immediately.
5. The Lending Company and Employee must each approve the Booking's details (dates, hours, scope, insurance, etc.) within the SLA window.
6. As the final step of Lending Company approval, the Lender must authorize or charge a card for the **maximum possible Late Cancellation Fee** for the Booking.
   - The same 12-hours-before-SAD test from step 3 applies here: an Authorization Hold is sufficient if it's ≥ 12 hours before SAD; otherwise SmartBench must charge the Lender's card directly to secure the fee.
7. Once all three parties have approved **and** the Lender's card is authorized/charged, the Borrower's Authorization Hold (from step 3) is **captured**. From this timestamp the Booking is `Confirmed`, and Cancellation penalties apply going forward.
8. The Borrower's funds (held or captured) remain secured until the end of the Booking (or current weekly billing cycle for Ongoing Bookings). Funds are **not** released after each individual shift — reconciliation happens at the end of the Booking (or weekly for Ongoing Bookings), assuming no active disputes.

#### 4.4.1 Payment Edge Cases

1. **SAD approaching (6-hour rule).** Whenever a credit card authorization is securing a Booking — **this applies to both the Borrower's authorization and the Lender's Late-Cancellation-Fee authorization** — and the SAD is within 6 hours of expiring, SmartBench recalculates the required charge amount and charges the card.
2. **Stripe Radar interventions.** If Stripe's fraud system (Radar) retroactively cancels an authorization it initially approved, the system must listen for the relevant webhook (`charge.refunded`, or `charge.updated` with a fraud flag) and instantly auto-cancel the upcoming shifts, notifying both parties.
3. **Overages.** If the final reconciled bill exceeds the authorized amount (overtime, disruption fees, etc.), capture the max authorized amount and immediately run a secondary charge for the difference.

### 4.5 Releasing the Lender's "Max Possible Late Cancellation Fee" Hold
After each shift ends and the Borrowing Supervisor approves the daily timesheet, the system recalculates the Lender's Max Possible Late Cancellation Fee. If the cumulative unpaid earnings SmartBench is currently holding for completed shifts in the Booking now exceeds that recalculated max fee:
- If the Lender has an outstanding Authorization Hold, release it.
- If the Lender's card was charged, refund that charge in full.

---

## 5. Core Cancellation Principles

1. **Grace Period.** While a Booking is `Pending` (not yet confirmed by all three parties), only an authorization exists — the Borrower can reverse the Booking with zero fee or penalty. Once confirmed and captured, cancellation fees may apply.
2. **Two-Way Commitment.** A confirmed Booking is an equal commitment between two independent businesses. Cancellation rules apply symmetrically to Borrower and Lender, adjusted only by who's at fault.
3. **The Consequence Framework.** Every cancellation or mid-shift disruption on a confirmed Booking is evaluated on two independent tracks:
   - **Financial Track:** who owes money — from the baseline PPF up to the active Late Cancellation percentage of TSC.
   - **Metric Track:** who loses points on their public Account Health Score (Section 8).
4. **Standard Fault Attribution (full penalties).** Cancelling or disrupting a confirmed Booking for ordinary business reasons (schedule changes, no-shows, walk-offs, dismissal for cause) makes that party fully at fault:
   - *Financial:* pays the applicable fee (minimum PPF, up to the active Late Cancellation tier %).
   - *Metric:* takes the associated Account Health Score deduction (Section 8.2).
5. **Metric-Neutral Attribution (no-fault events).** For uncontrollable events — Verified Weather Cancellations (Sec 9) and Verified On-Site Injuries (Sec 12.3.4) — the system treats the event as outside either company's control:
   - *Financial:* strict "pay-for-hours-worked." The Lending Company faces zero fees and is paid only for actual hours worked. (Because SmartBench doesn't subsidize third-party Stripe fees — with the sole exception of Trial Period Rejections — the Borrower receives a 97% Shift Refund for the unworked hours, absorbing the baseline PPF.)
   - *Metric:* neutral — neither company loses points.
6. **100% No-Fault Attribution (Trial Period Rejection).** The one scenario with truly zero penalties for either party: if the Borrower's Supervisor logs into the shift and rejects the worker within the Trial Period —
   - *Financial:* Borrower gets a Full Booking Refund. SmartBench waives its Service Fee. The Lender receives $0.
   - *Metric:* neutral for both companies.

### 5.1 How Late Cancellation Fees Are Distributed

When a Late Cancellation Fee is charged to the at-fault party, it is **not** paid out in full to the wronged party. Instead, it's split using the *same ratio* that would have divided a normal, completed shift's revenue:
- The portion that would normally have gone to the at-fault party (their ELR-based share) is instead paid to the wronged party as compensation.
- SmartBench keeps its normal fee share (the TSF portion) even on a cancelled shift.

*Example, using the Section 6.1 numbers ($240 fee): SmartBench keeps its usual ~23% cut (~$55), and the wronged party receives the remaining ~77% (~$185) that would otherwise have gone to the at-fault party.*

This same proportional split governs the No-Show payouts in Section 12.1.

---

## 6. Cancellation Tiers, Timing & Recalls

### 6.1 Customizable Cancellation Tiers
SmartBench Admins configure named Cancellation Tiers that Lending Companies choose from to define their own policy. Each tier assigns a Late Cancellation Fee percentage (owed by whichever party is at fault) across five time-to-shift-start windows: `<12h`, `12–24h`, `24–48h`, `48–72h`, `>72h`. **A No-Show always uses the `<12h` percentage.**

Two example tier sets:

| Tier | <12h | 12–24h | 24–48h | 48–72h | >72h |
|---|---|---|---|---|---|
| Level 1 | 50 | 0 | 0 | 0 | 0 |
| Level 2 | 50 | 50 | 0 | 0 | 0 |
| Level 3 | 50 | 50 | 50 | 0 | 0 |
| Level 4 | 50 | 50 | 50 | 50 | 0 |

| Tier | <12h | 12–24h | 24–48h | 48–72h | >72h |
|---|---|---|---|---|---|
| Level 1 | 25 | 0 | 0 | 0 | 0 |
| Level 2 | 50 | 0 | 0 | 0 | 0 |
| Level 3 | 50 | 25 | 0 | 0 | 0 |
| Level 4 | 50 | 50 | 0 | 0 | 0 |
| Level 5 | 50 | 50 | 25 | 0 | 0 |
| Level 6 | 75 | 50 | 50 | 25 | 0 |

**Even where a tier shows 0%, the at-fault party still owes the PPF for that shift.** The fee is calculated **per cancelled shift**, not as one flat rate across the whole booking.

#### 6.1.1 Worked Example
- Current time: 09-21-2026, 8:00pm. `LHR = $40`. Policy = Level 6 (`75/50/50/25/0`).
- Borrower has 4 shifts booked, 8 hours each, 7:00am starts, on 09-22 through 09-25-2026.
- Lending Company cancels all 4 shifts on 09-21-2026 at 8:00pm.

| Shift Date | Window | Fee % |
|---|---|---|
| 09-22-2026 | <12h | 75% |
| 09-23-2026 | 24–48h | 50% |
| 09-24-2026 | 48–72h | 25% |
| 09-25-2026 | >72h | PPF only |

For 09-22-2026: fee base is the full shift cost ($320), so the fee = 75% × $320 = **$240**, split per Section 5.1.

### 6.2 Recalls & Ongoing Bookings

> `Developer Note:` Section 1 defines a Recall as distinct from a Cancellation, but the fee mechanics below tie them together. Confirmed intent: **breaking the Recall Notice Period is financially treated exactly like a Late Cancellation**, using the same tier table — "Recall" describes the mechanism (used for Ongoing Bookings, no fixed end date), not a different financial outcome.

The tier a Lender selects also defines their **Recall Notice Period**: the point in the table where the fee first hits 0% (reading from `>72h` inward) is the minimum notice required to end an Ongoing Booking's shift without penalty. If a Recall gives less notice than this, the same tiered percentage that would apply to a standard Cancellation at that same time-to-shift-start applies to the Recall.

| Tier | <12h | 12–24h | 24–48h | 48–72h | >72h |
|---|---|---|---|---|---|
| Level 1 | 50 | 0 | 0 | 0 | 0 |
| Level 2 | 50 | 50 | 0 | 0 | 0 |
| Level 3 | 50 | 50 | 50 | 0 | 0 |
| Level 4 | 50 | 50 | 50 | 50 | 0 |

### 6.3 Collecting a Late Cancellation Fee Owed by a Lending Company

| Step | Timing | Action |
|---|---|---|
| 1 | Immediately | Charge card on file. |
| 2 | Immediately (if charge fails) | Lender's balance goes negative; invoice emailed to Lender as part of Booking closing. |
| 3 | +72 hours | Retry the charge. |

Accounts are **not** restricted or suspended for a negative balance from this process — the outstanding amount is recouped the next time the Lender books through SmartBench.

---

## 7. Editing a Confirmed Booking

Because construction timelines shift constantly, and because cancelling and rebooking is both wasteful and fee-generating, either party may propose an **edit** instead of a cancellation.

### 7.1 Editing Outside an Active Fee Window
If a shift currently sits in a 0%-fee time window, either party may propose changes to:
1. Shift start time (within worker constraints)
2. Shift duration (within the Lender's Minimum Shift Length)
3. Shift date (within worker availability)
4. Project (within the worker's travel radius)
5. Role, specialty, sector, and project type (within the worker's available options)

The other party sees the request in their account. If approved, the Booking details update and **both parties must re-approve the new agreement** (following the same approval flow as Section 4.4, steps 5–7, including a fresh Lender Late-Cancellation-Fee authorization if the edit changes the fee exposure). If declined, the request returns to the originator as declined, and they may initiate a standard Cancellation instead.

### 7.2 Editing During an Active Fee Window
If the edit is requested while a Late Cancellation Fee is active for that shift, the requesting party must see a modal warning them that:
- If the other party doesn't approve the edit, the original Booking Details remain fully in effect.
- If they subsequently cancel because their edit was rejected, Cancellation Fees apply — and the modal must display the exact potential fee amount.

---

## 8. Ratings & Reliability Architecture

### 8.1 Layer 1: Internal Roster Management (Private)
At the end of every completed Shift (or when approving a daily timesheet), the Borrowing Supervisor/Admin rates the Worker with one of three private actions:

1. **Add to Favorites** — early priority notification whenever this worker becomes idle/listed again.
2. **Neutral (Ok to Book)** — standard performance; worker stays in normal search results.
3. **Block** — worker is permanently blocked from this Borrower; future bookings between the two are automatically blocked.

Workers also give a private "Thumbs Up / Thumbs Down" on jobsite safety at the end of a Booking. Multiple Thumbs Down from different workers triggers an internal SmartBench Admin review of the Borrowing Company.

### 8.2 Layer 2: Algorithmic Account Health Score (Public)
Every company (Lender or Borrower) has a public **Account Health Score**, 0–100, starting at 100.

**Earning points:** +1 point to both Borrower and Lender for every successfully completed, undisputed shift (capped at 100).

**Losing points:**

| Penalty | Event |
|---|---|
| **−5** | Early Cancellation |
| **−15** | Late Cancellation |
| **−15** | Unexcused Early Departure (worker walks off without cause) |
| **−25** | No-Show (worker or Borrower's supervisor fails to show) |
| **−25** | Dismissed For Cause (Lender penalized when their worker is fired mid-shift for safety, insubordination, or intoxication) |


**No-penalty / neutral events:** Trial Period Rejections (Sec 5.6), Verified Weather Cancellations (Sec 9), Verified Injuries (Sec 12.3.4), and mutually agreed Booking Edits (Sec 7).

### 8.3 Score Tiers & Consequences

| Score | Tier | Consequence |
|---|---|---|
| 90–100 | Excellent | Normal operation; top placement in search. |
| 70–89 | Average | Normal operation; standard visibility. |
| 50–69 | Warning | Public badge: *"This company has a recent history of cancellations or disruptions."* |
| Below 50 | Suspended | Account frozen (can't list or book) until the Company Admin completes a mandatory review call with a SmartBench Account Manager. |

---

## 9. Weather-Dependent Bookings

### 9.1 Eligibility & Flagging
A Booking must be flagged **"Weather Dependent" at the moment of creation**. This flag can never be added or changed afterward — it is the primary anti-abuse control.

At creation, the Borrower selects one or more categories from a fixed checklist (none pre-selected; at least one required):
- **Extreme Heat** — feels-like temp above a threshold at shift start
- **Extreme Cold** — feels-like temp below a threshold at shift start
- **Precipitation** — rain/snow/ice, prior to (3hr or 12hr window) or during the shift, or both
- **High Wind** — above a threshold MPH at shift start
- **Flooding / Site Access** — at time of cancellation

Requiring specific, affirmative category selection (rather than a blanket yes/no) discourages reflexively flagging every booking as weather-dependent as a hedge, since the categories chosen should plausibly match the actual job.

Same-Day Bookings can still use the Weather-Dependent flag. The API check happens exactly once, at the moment a cancellation is requested — there's nothing to verify at booking time or continuously.

### 9.2 Pre-Shift Weather Cancellation Flow (Automated First, Manual Fallback)

1. Borrower requests a Weather Cancellation on a flagged Booking.
2. System checks current/forecast conditions against the flagged categories.
3. **Match found:** the 4-Hour Financial Hold (Sec 10) applies. The Lender is notified the Weather API corroborated the claim. If uncontested after 4 hours (or the Lender accepts), it settles as a metric-neutral cancellation: Borrower gets a 97% Shift Refund (covering the PPF), Lender gets $0, SmartBench waives its Service Fee.
4. **No match:** the 4-Hour Financial Hold applies, and the Borrower (the party who'd be penalized) is notified the API did not corroborate the claim.
   - If the Borrower clicks **Accept**, or the window lapses uncontested, it defaults to an At-Fault Cancellation and the Borrower pays the applicable Late Cancellation Fee.
   - If the Borrower clicks **Contest** within 4 hours (uploading photo/video evidence), the Booking freezes and routes to the manual Dispute Workflow.
   - The Lending Company Admin also sees this hold and may voluntarily click **"Accept Weather Claim"** to override the API and grant a no-fault cancellation anyway.

### 9.3 Mid-Shift Weather (Worker Already On Site)
1. The on-site Supervisor clicks **"End Shift Early"**, selects reason **"Weather Conditions,"** describes the condition met, and must take a geo-tagged, timestamped photo (logged to the evidence locker). The condition described must match one of the Booking's flagged categories.
2. The Worker is notified and must confirm the weather condition in-app, then clock out via the Time Clock.
   - **If the Worker agrees:** no-fault stoppage — worker paid for actual hours; Borrower gets a proportional 97% Shift Refund for the unworked remainder (covering the PPF).
   - **If the Worker disagrees (or doesn't respond):** a Weather API check runs for that project location (logged to the evidence locker), both Admins are notified, and it triggers the 4-Hour Financial Hold / Contest Window.

---

## 10. The 4-Hour Financial Hold (Contest Window)

**Core Principle:** to avoid "fee ping-pong" from excessive Stripe transactions on edge cases, the system separates **Operational Cancellation** (releasing the worker/supervisor immediately) from **Financial Settlement** (Stripe captures, refunds, or penalty charges).

### 10.1 The Logic
1. **Operational Cancel:** instantly end the shift in the database; notify both parties it's over.
2. **Financial Hold:** freeze the pending transaction — no captures, refunds, or penalty charges yet.
3. **Contest Timer:** start a 4-hour countdown; notify the Admin of the "penalized" company (the one losing money or paying a fee).
4. **Resolution:**
   - **Accept:** fast-track settlement — process the Stripe transaction immediately.
   - **Contest:** freeze the transaction indefinitely and route to the manual Dispute Workflow / Evidence Locker.
   - **Timer expires:** assume agreement — auto-execute the default financial penalty/refund via Stripe.

### 10.2 Triggers That Require the 4-Hour Hold
- **Pre-shift or contested Weather Claims** (Sec 9): applies even when the Weather API confirms or denies the claim, so the other party has time to provide evidence. Also applies to mid-shift weather claims the Worker disagrees with or doesn't respond to.
- **No-Show Claims** (Sec 12.1): applies even when the system database confirms the accused party never clocked in — this protects against tech edge cases (dead phone, no signal, but physically on-site).
- **Early Dismissal "For Cause" & Unverified Walk-offs** (Sec 12.3): applies whenever a Borrower dismisses a worker for a rule violation and requests a refund, or a Supervisor claims a worker walked off without using the app.

### 10.3 Triggers for Immediate Settlement (Bypass the Hold)
Only for deterministic, system-proven events:
- **Pre-Shift Confirmation Timeout** (Sec 11.1): the 60-minute confirmation timer running out is absolute proof of non-response.
- **Standard Cancellations:** a user explicitly clicks "Cancel Booking" and accepts the Late Cancellation Fee warning modal.
- **Trial Period Rejection** (Sec 5.6): standard no-fault rejection within the guaranteed trial window.
- **Mutually Acknowledged Mid-Shift Stoppages** (Secs 9.3, 12.3.1): both the on-site Supervisor and Worker explicitly agree via the app — since both parties on the ground agree, it settles instantly.

---

## 11. Pre-Shift Worker Attendance Confirmation

To give the Borrowing Company added assurance, SmartBench requires attendance confirmation ahead of every shift.

### 11.1 Standard Flow
Either the Lending Company Admin **or** the Worker confirming is sufficient — one response covers both.

1. **18 hours before shift start:** email + in-app notification sent to both the Lending Company Admin and the Worker, requesting confirmation.
2. **90 minutes before shift start (no response yet):** robo-call to both; if no answer, follow with an SMS.
3. **60 minutes before shift start (still no response):** the Shift auto-cancels. The Borrowing Company Admin and assigned Supervisor are notified by SMS, email, and in-app notification.

**Negative responses:** If the Worker actively declines, that response is always routed to the Lending Company Admin *first* (as long as 60+ minutes remain before shift start) — even if it only gives the Admin a five-minute heads-up. The Admin then has until 60 minutes before shift start to offer a replacement worker. If no replacement is offered/accepted before the timer runs out, the Shift auto-cancels.

### 11.2 Exceptions

1. **Short lead time.** If a shift starts less than 24 hours after the Booking was confirmed by all three parties, this confirmation flow is skipped entirely.
2. **Consecutive-day shifts, same Booking, same Borrower.** When a Worker clocks out of a shift and their next shift (same Booking, same Borrowing Company, next day) is already scheduled, they're immediately asked in-app whether they plan to return — shown the date, start time, and end time of that next shift.
   - **"Yes":** nothing changes.
   - **"No":** the Worker enters a reason; the Lending Company Admin is notified in-app and by email.
     - This is *not* the standard 60-minute window — a **strict 4-hour accelerated timer** starts the moment the Worker selects "No" (or until 60 minutes before the next shift's start, whichever comes first).
     - Within that window, the Admin must either cancel the Booking (facing a possible Late Cancellation Fee) or propose a replacement worker.
     - If the Admin does nothing, the shift auto-cancels and the appropriate cancellation time window applies. If the Admin proposes a replacement, the Borrowing Company Admin sees a notification, explanation, and the replacement worker's profile.

---

## 12. Mid-Shift & On-Site Disruptions

To create verifiable evidence-locker proof of on-site presence (not to track hours), the Supervisor must clock into the shift on arrival — providing a photo and GPS coordinates, exactly like the Worker. **Unlike the Worker, the Supervisor may clock in before the shift's official start time.** After either party clocks in, they can see whether the other is also clocked in and on-site.

### 12.1 No-Shows
A No-Show can only be claimed **30 minutes after shift start** at the earliest. Financially, a No-Show is treated like a `<12h` Late Cancellation. For the metrics track, it carries the stricter dedicated No-Show penalty (Sec 8.2), to deter no-shows the way InstaWork/Wonolo-style platforms do.

#### 12.1.1 Supervisor No-Show
1. Worker clocks in on time. If they don't see the Supervisor on site, they get a **"Supervisor Not Found"** button — clicking it SMS's and in-app-notifies the Borrowing Company Admin and the Supervisor, and shows the Worker the Supervisor's name, photo, and phone number.
2. At/after 30 minutes past shift start, the Worker sees a **"Supervisor No-Show"** button. Clicking it checks whether any Supervisor has clocked in; if not, the Supervisor is marked No-Show and the Worker may leave.
3. **4-hour Contest Window:** the Borrower is notified immediately of the determination and possible fee. If uncontested/acknowledged, the Borrower is billed for the shift at the `<12h` rate (split between the Lending Company and SmartBench, per Section 5.1); any remaining balance from what was already collected is returned to the Borrower.

#### 12.1.2 Worker No-Show
1. Supervisor clocks in on arrival (documents arrival order only).
2. After clocking in and after shift start, the Supervisor gets a **"Worker Not Found"** button — clicking it SMS's and in-app-notifies the Lending Company Admin and the Worker.
3. At/after 30 minutes, the Supervisor sees a **"Worker No-Show"** button. Clicking it checks whether the Worker has clocked in; if not, the Worker is marked No-Show.
4. **4-hour Contest Window:** the Lender is notified immediately of the determination and possible fee. If uncontested/acknowledged, the Borrower receives a 100% Full Shift Refund, and SmartBench captures the Lender's existing authorization (or retains the required portion of their upfront charge) to cover the `<12h` penalty — split between the Borrower and SmartBench, per Section 5.1.

### 12.2 Trial Period Rejection (Quality Dismissal, First Match Only)
If the Borrower's Supervisor rejects the Worker within the configured Trial window: Borrower gets a 100% refund, SmartBench waives its Service Fee, Lender receives $0. Neutral — no metric penalty for either party.

**Anti-abuse safeguard:** the Supervisor clock-in requirement (photo + GPS, can clock in before shift start — see Section 12 intro) exists specifically to prevent a Supervisor who isn't actually on-site from using the Trial Period as a loophole.

### 12.3 Other Reasons for Ending a Shift Early
Once a shift has started (worker clocked in), it can end early for several reasons. SmartBench applies a symmetrical policy based on the Lender's active `<12h` Late Cancellation percentage to value the unworked time:

**`Scheduled Hours − Actual Hours Worked = Unworked Hours`**, and the financial penalty for those Unworked Hours always uses the active `<12h` percentage.

#### 12.3.1 Borrower Sends Worker Home Early — Convenience / Job Finished
- **Scenario:** the work finished early, or the Borrower over-booked and no longer needs the full shift.
- **Action:** Supervisor clicks **"End Shift Early"** → reason **"Convenience"**; Worker also clocks out via "End Shift Early" with a reason.
- **Financial (instant):** Borrower pays 100% for Actual Hours Worked, plus the `<12h` percentage of the Unworked Hours.
  - *Example:* 8-hour shift, `<12h` policy = 50%, worker sent home after 5 hours → Borrower pays for 5 + (50% × 3) = **6.5 billed hours**.
- **Metrics:** neutral for both parties.

#### 12.3.2 Borrower Sends Worker Home Early — For Cause
- **Scenario:** dismissal for severe incompetence, safety violations, insubordination, or intoxication.
- **Action:** Supervisor clicks **"End Shift Early"** → reason **"Dismissed For Cause"**; Worker also clocks out via "End Shift Early" with a required typed reason and/or photo.
- **Financial (4-Hour Hold):**
  - **If uncontested/upheld:** Borrower pays for Actual Hours Worked, minus a Lender-owed penalty equal to the `<12h` percentage of Unworked Hours. *(If this occurs during the Trial Period window, the Borrower instead gets a Full Booking Refund and pays $0 total.)*
  - **If contested:** routes to the Dispute Workflow / Evidence Locker.
- **Metrics:** if upheld, a heavy penalty to the Worker's and Lending Company's reliability score.

#### 12.3.3 Worker Leaves Early — Convenience or Unverified Illness
- **Scenario:** the worker leaves before the shift ends, leaving the Borrower short-handed.
- **Action:** Worker clocks out via "End Shift Early" with a reason, **or** the Supervisor selects **"Worker Walked Off"** if the worker left without using the app at all.
- **Financial (4-Hour Hold):** because the Lender broke the time commitment, the penalty reverses — Borrower pays for Actual Hours Worked, **minus** a Lender-owed penalty (the `<12h` percentage of Unworked Hours).
  - *Example:* 8-hour shift, 50% policy, worker walks off after 2 hours → Borrower owes 2 hours worked; Lender owes a penalty of (50% × 6 unworked hours = 3 hours) — netting to the Lender owing the Borrower 1 hour of pay (deducted from the Lender's ledger).
  - This always triggers the 4-Hour Contest Window, in case "Worker Walked Off" was clicked in error.
- **Metrics:** heavy penalty to the Worker and Lending Company.

#### 12.3.4 Worker Leaves Early — Verified On-Site Injury
- **Scenario:** the worker is injured and must leave for medical attention.
- **Action:** Supervisor or Worker clicks "End Shift Early" → reason **"Injury / Safety Incident."**
- **Financial:** worker paid for actual hours worked. For unworked hours, Borrower receives a proportional 97% Shift Refund (they cover the baseline PPF); Lender receives $0 for the unworked portion and faces zero penalties.
- **Metrics:** neutral — no reliability penalty for either party.

---

## 13. Billing Logic
The SmartBench work week runs **Monday–Sunday**.

- **Fixed Date Bookings (multiple shifts):** reconciled and settled at the **end of the entire Booking** — once all shifts conclude, net variance across all hours is calculated and a single adjustment is executed.
- **Ongoing Bookings:** paid **Wednesday** for the upcoming week. Also reconciled **weekly** — after the final scheduled shift of the week, net variance is calculated and a single adjustment executed.

---

## 14. Dispute & Contest Windows
Two distinct 4-hour timers, doing two different jobs:

| Timer | Trigger | Purpose |
|---|---|---|
| Supervisor Timesheet Auto-Approval | Worker submits a timesheet | Confirms hours worked are correct |
| 4-Hour Financial Hold (Contest Window) | A subjective cancellation/disruption event (No-Show, For Cause Dismissal, Weather Cancellation, Unverified Walk-off) | Pauses financial settlement so the penalized party can accept or contest |

**Resolution:** the two companies negotiate directly in an in-app chat. SmartBench supplies evidence (GPS, timestamps, photos, active weather alerts) but does not adjudicate. A Super Admin executes the agreed split once both sides agree.

---

## 15. Cancellation & Disruption Reason Codes


### 15.1 Cancellation Reasons (prior to scheduled shift start)

**Borrower Cancellation Reasons**
| Code | Evidence Required |
|---|---|
| `weather_related` | Requires selecting a pre-flagged weather category; triggers API check. |
| `project_schedule_change` | Brief text explanation. |
| `jobsite_conditions_or_safety` | Text explanation + optional photo. Use when the site isn't ready or is unsafe. |
| `supervisor_unavailable` | None — Borrower acknowledges fault. |
| `booked_in_error / no_longer_needed` | None — Borrower acknowledges fault. |
| `other` | Mandatory text explanation; routes to Admin review. Prevents Borrowers from being forced into a mismatched code for a genuinely novel reason. |

**Lender Cancellation Reasons**
| Code | Evidence Required |
|---|---|
| `worker_unavailable_or_sick` | Text explanation. Negative hit to Lender metrics. |
| `employment_ended` | Text explanation. Used if the worker quit or was terminated prior to the shift. |
| `transportation_failure` | Text explanation. |
| `booked_in_error / overbooked` | None — Lender acknowledges fault. |
| `worker_safety_concern_with_borrower` | Text explanation. Lets a Lending Company proactively cancel over a safety concern about the *Borrower's* site, rather than requiring the Worker to be the one to flag it (Employee reason codes already have `safety_concern` — this mirrors it on the Lender side). |
| `other` | Mandatory text explanation; routes to Admin review. |

**Employee Cancellation Reasons** *(if the app allows employee-initiated cancellation)*
| Code | Evidence Required |
|---|---|
| `illness_or_injury` | Text explanation. |
| `family_emergency` | Text explanation. |
| `transportation_issue` | Text explanation. |
| `safety_concern` | Text explanation. Flagging a Borrower for safety pre-shift alerts SmartBench Admins. |
| `other` | Mandatory text explanation; routes to Admin review. |

### 15.2 Mid-Shift Disruption Reasons (after scheduled shift start)

**Borrower/Supervisor Ends Shift Early**
| Code | Evidence Required |
|---|---|
| `convenience_job_finished` | Requires worker in-app acknowledgment. Borrower pays for unworked hours per Sec 12.3.1. |
| `dismissed_for_cause` | **Requires** a sub-reason (Insubordination, Safety Violation, Incompetence, Under the Influence) + mandatory text + optional photo. Triggers 4-hour hold. |
| `trial_period_rejection` | Only visible if the shift is currently inside the configured trial window. |
| `weather_conditions` | Requires geo-tagged photo. Worker acknowledgment → instant metric-neutral settlement; disagreement/no response → 4-hour hold. |
| `worker_walked_off` | Used when the worker left without using the app. Triggers 4-hour hold. |
| `jobsite_hazard_or_equipment_failure` | Mandatory text + photo. Covers a genuine gap: a mid-shift stoppage that's nobody's fault and isn't weather (e.g., a mechanical failure, hazmat spill, power/utility outage making the site unsafe or unworkable). Recommend treating this as a **no-fault** event mirroring Weather/Injury (Sec 5.5): Lender paid for actual hours only, Borrower gets a 97% Shift Refund on the unworked remainder, metric-neutral. |
| `other` | Mandatory text explanation; routes to Admin review by default. |

**Worker Ends Shift Early**
| Code | Evidence Required |
|---|---|
| `convenience_leaving_early` | Text explanation. Worker acknowledges fault. |
| `injury_safety_incident` | Mandatory text explanation. Instantly triggers SMS alerts to both Borrower and Lender Admins. |
| `unsafe_working_conditions` | Mandatory photo + text explanation. Triggers 4-hour hold. |
| `supervisor_dismissed_me_without_app` | Used when the Supervisor verbally sends the worker home early but doesn't do it in the app. Triggers 4-hour hold. |
| `other` | Mandatory text explanation; routes to Admin review by default. |


