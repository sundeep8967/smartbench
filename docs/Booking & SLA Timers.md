

### PART 1: The Search Visibility Formula
Tell your developer to use this exact formula to determine if a worker should appear in the marketplace search results for a specific Shift Start Time:

**Earliest Possible Arrival** = `MAX(Search Time, Business Hours Start) + SLA Timer + Same-Day Notice Requirement`

*   **MAX(Search Time, Business Hours Start):** If it is outside of business hours, the clock does not start until the Lending Company opens.
*   **SLA Timer:** Always 30 minutes for Same-Day bookings.
*   **Same-Day Notice Requirement:** The worker’s required commute/prep time.

*If `Earliest Possible Arrival` is $\le$ `Shift Start Time`, show the worker. If it is greater, hide the worker.*

#### Table 1: Standard Same-Day Logic (During Business Hours)
**Assumptions:**
*   Lending Company Business Hours: **7:00 AM – 5:00 PM**
*   SLA Approval Timer: **30 Minutes** (0.5 hours)
*   Worker Same-Day Notice Requirement: **2 Hours**
*   *Total Time Required from Checkout to Arrival: 2.5 Hours*

| Search Time | Shift Start Time | Formula Calculation (Search + SLA + Notice) | Show Worker? |
| :--- | :--- | :--- | :--- |
| **Monday, 7:00 AM** | Monday, 10:00 AM | 7:00 AM + 30m SLA + 2h Notice = **9:30 AM** (Before 10:00) | **YES** |
| **Monday, 7:30 AM** | Monday, 10:00 AM | 7:30 AM + 30m SLA + 2h Notice = **10:00 AM** (Exactly 10:00) | **YES** |
| **Monday, 8:00 AM** | Monday, 10:00 AM | 8:00 AM + 30m SLA + 2h Notice = **10:30 AM** (After 10:00) | **NO** |
| **Monday, 1:00 PM** | Monday, 3:00 PM | 1:00 PM + 30m SLA + 2h Notice = **3:30 PM** (After 3:00) | **NO** |

#### Table 2: Out of Business Hours (Quiet Hours Supremacy)
**Assumptions:**
*   Lending Company Business Hours: **7:00 AM – 5:00 PM** *(Any search before 7:00 AM pauses the 30-min SLA until 7:00 AM).*
*   SLA Approval Timer: **30 Minutes**
*   Worker Same-Day Notice Requirement: **2 Hours**

| Search Time (Pre-Hours) | Shift Start Time | Formula Calculation (SLA starts at 7:00 AM) | Show Worker? |
| :--- | :--- | :--- | :--- |
| **Tuesday, 4:00 AM** | Tuesday, 9:00 AM | **7:00 AM** + 30m SLA + 2h Notice = **9:30 AM** (After 9:00) | **NO** |
| **Tuesday, 5:00 AM** | Tuesday, 9:30 AM | **7:00 AM** + 30m SLA + 2h Notice = **9:30 AM** (Exactly 9:30) | **YES** |
| **Tuesday, 6:30 AM** | Tuesday, 10:00 AM | **7:00 AM** + 30m SLA + 2h Notice = **9:30 AM** (Before 10:00)| **YES** |

*(Developer Note: Notice how searching at 4:00 AM, 5:00 AM, and 6:30 AM all result in the exact same Earliest Possible Arrival of 9:30 AM. This is because the SLA timer is strictly frozen until 7:00 AM).*

---

### PART 2: Fallback Mode & Insurance Drop-Dead Timers

As you noted, **Fallback Mode does not change the initial search visibility or checkout SLA**. The Borrowing Company checks out, and the 30-minute SLA fires for the details (minus the insurance). The Worker’s `Same Day Notice Requirement` timer still starts the moment that 30-minute SLA is approved by all parties.

However, the developer needs to build a **background "Drop-Dead" timer** for the secondary insurance upload. 

*Note on your prompt:* You mentioned "the Lending Company pays a penalty." To clarify for your legal agreements, because the *Borrowing Company* is the one who failed to upload the insurance in time, the **Borrowing Company** is charged the penalty, and that money is paid out to the **Lending Company** to compensate them for reserving the worker.

#### Table 3: Fallback Mode Execution Timeline
**Assumptions for this specific scenario:**
*   Booking checked out at **5:00 AM**. (Assuming 24/7 business hours or immediate approval for this specific example).
*   SLA is approved by Lending Company & Worker at **5:30 AM**.
*   Worker Same-Day Notice Requirement: **30 Minutes**.
*   Requested Shift Start: **9:00 AM**.
*   **Drop-Dead Insurance Deadline:** **8:30 AM** (Shift Start *minus* Worker Notice Requirement).

| Clock Time | System Action / Trigger | User Action |
| :--- | :--- | :--- |
| **5:00 AM** | Checkout & Authorization Hold | Borrowing Company completes checkout in Fallback Mode (insurance deferred). SLA Timer Starts. |
| **5:30 AM** | 1st Stage SLA Approved | Lending Admin & Worker approve the booking details. **Worker Notice Timer begins.** Stripe captures the funds. |
| **5:30 - 8:30 AM** | Pending Insurance Window | Borrowing Company's insurance agent works on getting the COI. Worker prepares for the shift. |
| **8:30 AM** | **DROP-DEAD DEADLINE** | **Scenario A (Success):** Borrowing Company uploads insurance at 8:15 AM. Lending Company approves. Worker commutes (30 mins) and arrives at 9:00 AM.<br><br>**Scenario B (Failure):** It is now 8:30 AM. No insurance is uploaded. The system automatically **cancels the booking**. |
| **8:31 AM** | Penalty Application (If Scenario B) | System releases remaining escrow to the Borrowing Company, BUT retains the `minimum_billable_hours` amount, which is paid directly to the Lending Company as a penalty for the late cancellation. |

### Summary for the Developer:
1. **Search Visibility:** Add `business_hours_start`, `SLA_time`, and `same_day_notice_time` together to figure out if a worker should be shown in the UI. 
2. **SLA Timer:** The SLA timer only covers the booking details (and any available blanket insurance). 
3. **Fallback Mode Job:** If Fallback Mode is used, schedule a background job (cron task) set for `[Shift Start Time] - [same_day_notice_time]`. If the missing insurance is not uploaded and approved by that exact minute, the system auto-cancels the booking and issues the minimum billable hours penalty to the Borrowing Company.

