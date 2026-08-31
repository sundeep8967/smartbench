# SmartBench Application Implementation Notes

The basis of the legal framework needed for SmartBench to work legally is a three party secondment agreement between the Lending Company (or authorized representative), the Employee, and the Borrowing Company (or authorized representative). 

The terms needed to process a Short-Term booking are included in the master agreement of using the application.
If a company and an employee want to participate in Short Term Booking or Long Term Bookings, then they need to each opt-into Same-Day and Long-Term Bookings and their associated SLA.


----------------------------------------------------------------------------------------------------------


## 1. AGREEMENT ACCEPTANCE MATRIX


**Purpose of this section:** For each of the 8 documents, this tells the developer *who* clicks/signs, *when* in the product flow it happens, *how often* it repeats, and *what data must be captured*. Document short codes used below: **PP** = Privacy Policy · **DPA** = Data Processing Agreement · **CoC** = Code of Conduct & AUP · **WToU** = Worker Terms of Use · **CToU** = Company Terms of Use (Master Secondment Agreement) · **SWO** = Secondment Work Order · **SD** = Same Day Booking SLA · **LT** = Long Term Booking SLA.

### A. Matrix — Which documents get an acceptance checkmark at which point

| # | Trigger Event (where in the product) | Who Accepts | PP | DPA | CoC | WToU | CToU | SWO | SD | LT | Required Variables | Frequency |
|---|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|---|
| 1 | **Company signup / account creation** | Company Admin ("Owner") | ✅ | ✅ | ✅ | | ✅ | | | | None. PP, DPA, CoC & CToU are drafted entirely in generic second-person voice ("the Company") with no named-party insertion point anywhere in the body text of any of the four documents. The Company's identity is captured only in the acceptance audit-log record (§C), never in the rendered document text. | Once per Company (re-presented only if any incorporated doc is materially amended) |
| 2 | **Worker signup / account creation** | Worker | ✅ | | ✅ | ✅ | | | | | None. PP, CoC & WToU are drafted entirely in generic second-person voice ("the Worker") with no named-party insertion point. The Worker's identity is captured only in the acceptance audit-log record (§C). | Once per Worker (re-presented only on material amendment) |
| 3 | Worker's **first dispatch to a new Borrowing Company** | Worker | | | | ✅﹡ | | | | | None in the reaffirmed clause text itself — WToU §2A stays deliberately generic ("*a* Borrower," "*that* Borrower"), consistent with Row 3 being "not a new document, just a re-signature event." **Recommended, UI display only (not a contract-text edit):** `borrowing_company_legal_name` — the specific new Borrower this reaffirmation pertains to, shown on the confirmation screen for evidentiary clarity (strengthens the WI *Seaman* consent-prong record). | Once per Lender→Worker→Borrower relationship (﹡reaffirms WToU §2A Special Employer clause — not a new document, just a re-signature event) |
| 4 | Company enables **"Same-Day" eligibility** (Company Settings) — a confirmation-timing election, applicable regardless of Booking Model (see Notes §12) | A Company Admin (Owner) — any one, where more than one is designated (governs both Lender & Borrower capacity) | | | | | | | ✅ | | None in the SD document text (drafted generically as "the Company"). Optional UI display: `company_legal_name`. Note: the Company's **Business Hours** setting (§6) is a separate, independently-configured setting — it is referenced by the SLA's escalation-ladder logic but is not itself captured as part of this opt-in acceptance event. | Once, until opt-out → opt-back-in, or SLA amendment |
| 5 | Worker enables **"Same-Day" eligibility** (Profile Settings, sets `same_day_notice_time`) | Worker | | | | | | | ✅ | | None in the SD document text (drafted generically as "the Worker"). `same_day_notice_time` is a backend field referenced by name only in the SLA text — its actual numeric value is never echoed back into the rendered document. Optional UI display: `worker_legal_name`. | Once, until opt-out → opt-back-in, or SLA amendment |
| 6 | Company enables **"Long-Term" eligibility** (Company Settings — only available *after* account creation, never at signup) | A Company Admin (Owner) — any one, where more than one is designated | | | | | | | | ✅ | None in the LT document text (drafted generically as "the Company"). Optional UI display: `company_legal_name`. The 40-hour guarantee and 3-business-day recall period are fixed, platform-wide prose constants in the text (not variables). | Once, until opt-out → opt-back-in, or SLA amendment |
| 7 | Worker enables **"Long-Term" eligibility** (Profile Settings — only available *after* account creation) | Worker | | | | | | | | ✅ | None in the LT document text (drafted generically as "the Worker"). Optional UI display: `worker_legal_name`. | Once, until opt-out → opt-back-in, or SLA amendment |
| 8 | **Checkout / payment authorization hold** for a specific booking (places a genuine, uncaptured Stripe authorization hold — see Notes §11) | Borrowing Co. Admin/Manager | | | | | | ✅ | | | Full party + financial detail — the Borrower reviews the itemized rate breakdown at checkout: **`borrowing_company_legal_name`, `lending_company_legal_name`, `dispatched_worker_legal_name`**, `booking_id`, `project_worksite_address`, `project_timezone`, `booking_start_date`/`booking_end_date`, `marketplace_hourly_rate` (the snapped Marketplace Hourly Rate = Employee Hourly Rate + Labor Burden + Markup, each set by the Lending Company Admin (Owner)), `all_inclusive_billing_rate`, `service_fee_percentage`, `initial_transaction_charge`, `overtime_rate_snapshot` (+ daily/weekly thresholds), break/lunch/minimum-billable/trial-period/no-show terms, Borrower signature hash/IP/user agent/timestamp. | Every booking (§15.1 of the Work Order) |
| 9 | **Lending Company Approval** — a single combined action covering both (a) go/no-go on the booking and (b) confirming the Borrower's COI/WC fields match (1 of 2 required Lending Company approvals); completion of this **and** Row 10 is what triggers Stripe **capture** of Row 8's authorization hold (Notes §11) | Lending Co. **a Company Admin (any one, where more than one is designated) or its Designated Company Representative** — see note below | | | | | | ✅ | | | Same full variable set as Row 8 (the Lending Company is accepting the identical booking & rate terms), **plus**: Lending/Borrowing Co. GL & WC insurance PDF links, `aee_coverage_path`, `lending_insurance_approver_role` (Company Admin vs. Designated Company Representative), `lending_approver_is_dispatched_worker` flag, Lending approval signature hash/IP/user agent/timestamp. | Every booking (§15.2) |
| 10 | **Worker Dispatch Acceptance / Decline** for the specific booking (2 of 2 required Lending Company approvals) | Worker (personal capacity) | | | | | | ✅ | | | **Operational-only subset — rate/price/OT/fee variables must NOT appear (Notes §13):** **`borrowing_company_legal_name`, `lending_company_legal_name`, `dispatched_worker_legal_name`**, `booking_id`, `booking_start_date`/`booking_end_date`, `project_worksite_address`, `project_timezone`, `worker_primary_trade_classification`, break/lunch schedule shape. Explicitly *excludes*: `marketplace_hourly_rate`, `employee_hourly_rate`, `labor_burden`, `markup`, `all_inclusive_billing_rate`, `service_fee_percentage`, `overtime_rate_snapshot`, `no_show_fee_hours`, `minimum_billable_hours`, and all insurance-document links (out of scope for this signer). | Every booking (§15.3) — a genuine accept/decline, not just clock-in |
| 11 | **Safety Orientation confirmation** (post-clock-in, paid) | Borrowing Co. on-site Supervisor **and** the Worker (dual confirmation) | | | | | | ✅ | | | `supervisor_name`, **`dispatched_worker_legal_name`**, `project_worksite_address`, `safety_orientation_supervisor_confirmed_timestamp_utc`, `safety_orientation_worker_confirmed_timestamp_utc`. | Every booking (§2.3 / §15.4) — does **not** block or delay clock-in/pay; gates only the start of substantive job tasks |

> **Two Lending Company approvals are always required per booking (Rows 9 + 10), plus the Borrower's approval (Row 8) — three approvals total, one per party to the Secondment.** Row 9 is a **single, atomic action** — the Lending Company does not separately review insurance and then separately decide whether to accept the booking; reviewing the insurance documents and accepting the booking's terms are one combined step, executed by one person in one signature. If that person is unwilling to approve for any reason (insurance doesn't match, terms unacceptable, etc.), they decline or don't act, and the booking is cancelled in its entirety — meaning Row 8's authorization hold is simply cancelled/released (no charge was ever made — see Notes §11), not refunded — and there is no partial acceptance and no separate "insurance-only" reviewer. Row 9 ("Company approval") and Row 10 ("Employee/Worker approval") remain legally and technically independent acts, captured under different identities, **even when the same human performs both.** A Company Admin may designate *any* individual — regardless of RBAC tier (Manager, Field Supervisor, or Field Worker) — as the **Designated Company Representative** (CToU §8.1), with no requirement to first promote that person to a "Manager" role; this is the *only* delegation tier for Row 9 — there is no narrower delegation that authorizes a different person to review insurance separately from the person accepting the booking. **As of Notes §14, a Company may designate more than one Company Admin ("Owner"); each independently and concurrently holds Row 9 authority, in addition to any Designated Company Representative, and any one of them acting is sufficient — no unanimous or sequential action is required.** This delegate (or Company Admin) may be the very Worker being dispatched on a given booking (e.g., a partner who also does field work); in that case the platform must still capture **two separate signature events** for that booking — the Lending Company Approval (Row 9, signed in their Designated Company Representative or Company Admin capacity) and the Dispatch Acceptance (Row 10, signed in their personal Worker capacity) — plus the one-time Dual-Capacity Acknowledgment described in Section B below. **Row 10's Dispatch Acceptance screen must not display the booking's hourly rate or price to the Worker (Notes §13) — only operational details (dates, location, shift times).**
>
> A ✅ in the PP/DPA/CoC columns at rows 1–2 reflects **incorporation by reference**, not a separate signature screen. A single clickwrap checkbox at signup (e.g., *"I agree to the Company Terms of Use, Privacy Policy, Data Processing Agreement, and Code of Conduct"* / *"I agree to the Worker Terms of Use, Privacy Policy, and Code of Conduct"*) is sufficient, provided the checkbox links to all incorporated documents and the acceptance record stores the version/hash of every incorporated document as it existed at that timestamp.
>
> **Variable-insertion note:** Only the Secondment Work Order (Rows 8–11) is a genuinely per-instance, per-booking *generated* document — it is the only one of the eight documents that inserts real party names (Borrowing/Lending Company legal names, the dispatched Worker's legal name) directly into its rendered text, because it is a discrete executed rider naming live parties to one specific transaction, not a mass-market policy. PP, DPA, CoC, WToU, CToU, SD, and LT are all clickwrap documents written entirely in generic second-person voice ("you," "the Company," "the Worker," "a Borrower") with no per-signer name-insertion point anywhere in their body text — signer identity for those seven documents lives exclusively in the acceptance audit-log record (§C), never in the document itself. The one caveat sits in Section B below: two of the CToU's embedded sub-acknowledgments (Designated Company Representative designation, Dual-Capacity Acknowledgment) contain quoted attestation text that already assumes a named individual ("the named individual," "this individual") and therefore *do* require a name variable to render coherently, even though the surrounding CToU master agreement does not.

### B. Related acknowledgments that need their own UI control, but are *not* separate documents

These are one-off checkboxes/confirmations embedded inside an already-accepted document (CToU or the Work Order). They still need dedicated UI and an audit-log row — flagging them separately so they aren't missed during implementation.

| Acknowledgment | Who | When | Lives Inside | Required Variables |
|---|---|---|---|---|
| Designated Company Representative designation (this is the *only* delegation tier — it covers both notification routing and the single Row 9 Lending Company Approval; there is no separate "insurance-only" delegation) | A Company Admin (any one, where more than one is designated per Notes §14) | The moment a Company Admin names an individual (any RBAC tier — Manager, Field Supervisor, or Field Worker) to receive all company-level notification/approval authority, including the Lending Company Approval, and the accompanying Power-of-Attorney-style vicarious-responsibility acknowledgment | CToU §8.1 | **`designee_name`** — required. The quoted PoA-style acknowledgment text reads "...authorize *the named individual* as your Company's authorized representative..." — this has no antecedent unless the actual designee's name is inserted into (or displayed directly alongside) the quoted text. |
| **Dual-Capacity Acknowledgment** (only if the Designated Company Representative, or a Company Admin, is also, or may become, a dispatched Worker) | The designating Company Admin, or the individual's own Company Admin account | The moment a Company Admin designates a Worker as Designated Company Representative, or the moment a Company Admin is added to the Worker roster | CToU §8.1.1 | **`designee_name`** (same individual as above) — required. The quoted text reads "By designating *this individual*..." — same resolution problem; the sentence is meaningless as static text without the actual name inserted. |
| Designated-representative one-time notice (clarifying the scope of authority they hold, including insurance review and booking accept/decline) | Designated Company Representative | First time that individual acts in this capacity | CToU §8.1 | Indeterminate — no attestation script is currently drafted for this notice (unlike the two rows above, its content is only described procedurally, not quoted). At minimum will likely need `company_legal_name` and `designee_name` once the notice copy is written — flag for the drafting pass. |
| Secondary-role Workers' Comp classification attestation | A Company Admin only, non-delegable — never satisfied by a Designated Company Representative (any one Company Admin, where more than one is designated) | The moment a secondary role/specialty is added to a Worker's profile | CToU §14 / carried into SWO §10 at booking time | **`worker_name` (or Worker ID) and `secondary_role_specialty`** — required by the trigger mechanics (this is inherently a per-Worker, per-role event; an attestation is meaningless in the abstract), though CToU §14.3 does not yet contain a quoted attestation script confirming the exact insertion point — flag for the drafting pass. |

### C. Data to capture for every acceptance record (schema guidance)

| Mechanism | Used For | Fields to Log |
|---|---|---|
| Clickwrap checkbox at signup | Rows 1–2 | User ID, document name(s) + version/hash, timestamp (UTC), IP address |
| Settings-toggle opt-in | Rows 4–7 | User ID, typed name, timestamp (UTC), IP address, document version/hash |
| Per-booking digital signature | Rows 8–10 | Signer role, **"same individual as dispatched Worker?" flag** (Row 9 only), signature hash (SHA-256), IP address, user agent, timestamp (UTC) — see Secondment Work Order §15 for the exact field set per role |
| Post-clock-in dual confirmation | Row 11 | Supervisor name + timestamp (UTC), Worker name + timestamp (UTC) — recorded separately; clock-in timestamp itself is captured independently and is never blocked by this confirmation |

All per-booking timers/timestamps are recorded in **UTC** (DST-immune), consistent with `legal.md`'s Wednesday Rule and 4-hour auto-approval mechanics.


### D. Implementation Notes

Please make a new screen for SUPER ADMIN named "Agreements". I should be able to click into each agreement or related acknowedgement named above, and change the text myself. 
I should also have access to the use of variables on the right agreements.




----------------------------------------------------------------------------------------------------------




## 2. Business Hours / Quiet Hours & SLA Timers
- Company-level "Business Hours" setting pauses same-day/standard SLA response-timer clocks outside those hours. The UI must clearly communicate to a Borrower attempting an after-hours booking that the Lender's SLA clock will not start until the Lender's business hours open, and present the actual SLA approval time. 




----------------------------------------------------------------------------------------------------------




## 3. Worker Approval
Here is how the checkout process needs to work when booking a worker:
1) In Marketplace, private detils are not shown
2) During Checkout, the Borrowing Contractor gets to see the private details (company name, worker name, insurance, licenses, certificates, etc)
3) After having access to the private details, the Borrowing Contractor has to approve them.
4) At this point, the transaction should be authorized by Stripe
5) Next, the Lending Contractor and the Employee each need to authorize this Booking.
	a) Lending Contractor: There are two things the Lending Contractor will be looking at, and must approve. Though, it is really just one approval when it comes to the application.
		1) The Borrowing Contractors insurance, licenses, workers comp, etc.
		2) The overall details of the booking like what employee, what days and time etc.
	b) Employee: They just approve the Booking as a whole after seeing the details such as dates, location, shift times, etc. The Employee should not see anything related to the hourly rate or the price of the booking. They just need to provide approval, through the app, that they agree to each booking.
	c) There are instances that two business partners are 50-50 owners, or three are 33-33-33 owners, and they all offer their services in the marketplace. Each of these users should be able to authorize on behalf of the company and authorize on behalf of themselves (2 of the 3 required approvals), as they are involved in the three party agreement. In other words, the authority to accept on behalf of the company should be able to be assigned to multiple users (whomever teh ADMIN sees fit). If one person ends up being the worker, and is also authorized to approve on behalf of the company, then this one user can provide two approval (company, employee)
6) There are two different SLA's for the Lender approval process
	a) Same-Day: The Lender gets 30 minutes to confirm a booking
	b) Short-Term & Long-Term: The Lender gets 60 minutes to confirm the booking.
	c)**IMPORTANT NOTE:** A short-term or long-term booking can combine with the emergency access of the same-day and the requirement would still be 30 minutes due to the rush nature of the same-day booking
7) Upon Approval, the cost of the booking is processed through Stripe and the money is held by Stripe in "escrow".
8) All three parties are notified when the booking is finalized.




----------------------------------------------------------------------------------------------------------




## 4. Delegation of Authority (Company Approval & Notifications)

By default, a booking's **Lending Company Approval** — reviewing the Borrowing Company's private details (company name, insurance, licenses, certificates, etc.) and accepting the booking's terms — must be completed by the Company Admin ("Owner") within a 30-minute or 60-minute SLA (Section [X], Booking Confirmation SLA). This is one combined action, not two: the Admin isn't separately "verifying insurance" and then "accepting the booking" — reviewing the documents and accepting the booking are the same click. This involves a series of push/SMS notifications escalating to phone calls, potentially early in the morning, so most Company Admins will want to delegate this responsibility.

**There is only one delegation tier.** there's exactly one thing to delegate ... company authorization of booking approval. Whoever holds this authority handles both the insurance review and the booking accept/decline, together, every time.

- **Field name:** `company_rep_delegation_id` (replaces both the old `manager_delegation_id` and `delegate_company_verification` concepts — those should be removed).
- **Role-agnostic — this is a key change.** The Company Admin can designate **any** individual associated with the company as the Designated Company Representative — a Manager, a Field Supervisor, or a Field Worker. There is no requirement to promote the person to "Manager" first. Don't gate the delegate-picker UI to only show users flagged as "Manager" — show the full roster (minus the Admin, who already has full authority).
- **What it grants:** all company-level SMS/Push/IVR notification routing, *plus* the single Lending Company Approval authority described above. You cannot delegate one half without the other.

**Multiple Company Admins.** A Company Account can now have more than one Company Admin (e.g., co-owners). Any one of them can independently configure or revoke this delegation, approve a booking directly themselves, or do anything else an Admin can do — no unanimous agreement between Admins is required. If more than one Admin edits the delegation setting, last write wins (no merge UI needed). Every Admin-level action is attributed and logged to the specific individual who performed it.

### Company Settings > Team Members

- When a Company Admin sets `company_rep_delegation_id` to a specific user, the app MUST present a modal with a Power-of-Attorney-style disclaimer before the designation takes effect:

  > *"By enabling this setting, you designate and authorize [Employee Name] as your company's authorized representative to inspect, verify, and accept the counterparty's insurance and compliance documentation, and to accept or decline bookings, on your company's behalf. Your company assumes full legal and vicarious responsibility for any action taken by this representative under this delegation."*

  Require a typed name + timestamp + IP as an e-signature, logged in `user_agreements`.
- This happens **once**, when the setting is enabled — not re-signed at every booking.
- **If the person being designated is also eligible for dispatch as a Worker** (i.e., they could end up approving their own booking on the company's behalf and then personally accepting the dispatch), the app MUST additionally show a **Dual-Capacity Acknowledgment** before the designation takes effect:

  > *"By designating this individual as your Company's Designated Company Representative while they remain eligible for dispatch as a Worker, you acknowledge that this same individual may provide both your Company's booking-acceptance approval and their own personal Dispatch Acceptance on the same booking. You confirm this is a deliberate business decision, and your Company assumes full responsibility for consolidating these two approval roles in one individual."*

  Same e-signature requirements (typed name + timestamp + IP), one-time, logged in `user_agreements`.
- **This same Dual-Capacity flow also triggers the other direction:** if a Company Admin is *themselves* added to the Worker roster (e.g., a working owner), show this same acknowledgment at that point too — you don't need a separate feature for it, just the same trigger condition checked from the other side.

### My Profile page (Employee/Worker)

- The first time a Worker is designated as the Designated Company Representative (or first acts in that capacity), show a one-time acknowledgment: *"Your company has authorized you to review and confirm bookings on their behalf. Please make sure to ask for training and instruction on what to look for at each booking."*
- Every Company Admin continues to receive concurrent notifications even when a Designated Company Representative is delegated — delegation adds a recipient, it doesn't remove the Admin(s) from the loop. Where there's more than one Admin, **all** of them get notified concurrently, in addition to the delegate.

### One important clarification on approval, even without delegation

Even with no delegate configured at all, if a company has more than one Company Admin, **any one of them** can complete the Lending Company Approval — they don't need to coordinate with each other first. Approval authority isn't "the Owner, singular" — it's "any Company Admin, plus optionally a delegate."




----------------------------------------------------------------------------------------------------------




## 5. Insurance & Compliance Verification

### Insurance & Compliance Verification
SmartBench requires that all participating companies maintain three active insurance coverages: 
1. **Commercial General Liability (CGL)**
2. **Workers' Compensation & Employer's Liability**
3. **Commercial Automobile Liability**

### NOTES FROM PETER
On SETTINGS > INSURANCE page, we need to change the way this page works a little. First, The platform also must track Automobile Liability Insurance.
And, one more aspect of this is that all three insurances can be represented on one PDF. This is called an `ACORD 25` document which is an industry standard.

So, on empty state of this screen, instead of seeing two fixed positions for two fixed file uploads, instead we should show just one empty state.

When the user drops a PDF into the application, then the application should ask the user the following question:
"Please choose the insurance policies defined in this PDF."

Then, the user should see three check boxes one each for:
General Liability
Workers Compensation
Automobile Liability

As each box is chosen, more fields should appear related to each category of insurance shown below.
But, if a user uploads one document that contains General Liability and Automobile, the system should show a second upload card for "Workers Compensation". 


### General Compliance Rules
* **3-Day Expiration Block:** A company cannot list a worker in the marketplace or confirm/approve a booking if any of their insurance policies expire within **3 days** (or are already expired).
* **Blanket vs. Fallback System:** By default, companies with **Blanket** endorsements get unrestricted marketplace access. Companies whose carriers do not offer blanket riders operate in **Fallback Mode** (requiring an individual ACORD certificate uploaded per counterparty prior to booking confirmation).

---

### Required Workflow (Settings > Insurance)
On the **SETTINGS > INSURANCE** page:
1. **Empty State:** Display a single central upload drop zone (not separate fixed boxes).
2. **Multi-Policy ACORD 25 Support:** When a user uploads a PDF (e.g., a combined ACORD 25), display the prompt:
   > *"Please choose the insurance policies defined in this PDF."*
   
   Display 3 checkboxes:
   * `[ ] Commercial General Liability`
   * `[ ] Workers' Compensation & Employer's Liability`
   * `[ ] Automobile Liability`
3. **Dynamic Fields:** As each box is checked, the corresponding data entry fields for that policy expand below.
4. **Remaining Policies:** If the uploaded document only covers 1 or 2 of the 3 policies, display a remaining upload card for the unfulfilled policy type(s) until all 3 are satisfied.

---

#### 1. Commercial General Liability (CGL) Fields
* **Insurance Carrier Name:** (Combobox / Searchable Typeahead - Required)
* **Policy Number:** (Text field - Required)
* **Expiration Date:** (Date picker - Required, must be > 3 days in the future to pass)
* **Per Occurrence Limit:** (Currency field - Required, minimum **$1,000,000**)
* **General Aggregate Limit:** (Currency field - Required, minimum **$2,000,000**)
* **Additional Insured (AI) Coverage Type:** (Single Select Radio / Dropdown - Required)
  * `[ ] Blanket Additional Insured` *(ISO CG 20 10 / CG 20 37 or equivalent — Grants Unrestricted Booking)*
  * `[ ] Per-Booking Fallback` *(Carrier requires individual certificates naming each specific counterparty)*
  * `[ ] None / Not Included` *(Validation Error: Cannot participate on platform without AI)*
* **Blanket Waiver of Subrogation:** (Yes/No Toggle - Required: Yes)

---

#### 2. Workers' Compensation & Employer's Liability Fields
* **Insurance Carrier Name:** (Combobox / Searchable Typeahead - Required)
* **Policy Number:** (Text field - Required)
* **Expiration Date:** (Date picker - Required, must be > 3 days in the future to pass)
* **Part 1 (Workers' Compensation):** (Single select: `Statutory Limits` | `Other` - Required: **Statutory Limits**)
* **Part 2 (Employer's Liability Limit):** (Currency field - Required, minimum **$1,000,000**)
* **Part 3 (Other States Coverage):** 
  * Single Select / Toggle: 
    * `[ ] All States (Excluding Monopolistic States)`
    * `[ ] Specific States Only` -> *(Multi-select state dropdown opens; initial release: Minnesota, Wisconsin)*
* **Alternate Employer Endorsement (AEE) Coverage Type:** (Single Select Radio / Dropdown - Required)
  * `[ ] Blanket Alternate Employer Endorsement` *(NCCI WC 00 03 01 A or equivalent — Grants Unrestricted Lending)*
  * `[ ] Per-Booking Fallback` *(Carrier requires individual certificate naming the specific Borrowing Company)*
  * `[ ] None / Not Included` *(Validation Error: Cannot list or lend workers on platform)*
* **Blanket Waiver of Subrogation:** (Yes/No Toggle - Required: Yes)

---

#### 3. Commercial Automobile Liability Fields
* **Insurance Carrier Name:** (Combobox / Searchable Typeahead - Required)
* **Policy Number:** (Text field - Required)
* **Expiration Date:** (Date picker - Required, must be > 3 days in the future to pass)
* **Covered Autos:** (Multi-select checkboxes)
  * `[ ] Any Auto (Symbol 1)`
  * `[ ] All Owned Autos`
  * `[ ] Hired Autos`
  * `[ ] Non-Owned Autos`
  * *Validation Rule:* Must select **"Any Auto"** OR select both **"Hired Autos" AND "Non-Owned Autos"**.
* **Combined Single Limit (CSL):** (Currency field - Required, minimum **$1,000,000**)
* **Additional Insured Included:** (Yes/No Toggle - Required: Yes)
* **Blanket Waiver of Subrogation:** (Yes/No Toggle - Required: Yes)

---

#### ALL INSURANCE CARRIER NAME Fields
* Use a **Combobox / Creatable Typeahead**.
* **Behavior:**
  * Clicking opens a dropdown of Top Commercial Carriers (e.g., Travelers, The Hartford, Liberty Mutual, Chubb, CNA, Zurich, etc.).
  * Typing filters the list dynamically.
  * If a custom/regional carrier is entered (e.g., "Secura"), allow custom text to be saved directly.

##### LIST OF TOP COMMERCIAL CARRIERS
Allstate Ins Group
Amer Family Ins Group
Berkshire Hathaway Ins
Chubb INA Group
Farmers Ins Group
Liberty Mutual Ins Cos
Nationwide P&C Group
Progressive Ins Group
State Farm Group
Travelers Group
USAA Group

##### FULL LIST OF INSURANCE CARRIERS
Acuity, A Mutual Ins Co
AF Group
Alfa Ins Group
Allianz US PC Ins Companies
Allstate Ins Group
Amer Family Ins Group
Amer Intl Group
Amica Mutual Group
AmTrust Group
Arbella Ins Group
Arch Ins Group
Aspen US Ins Group
Assurant P&C Group
AU Hldg Co Group
Auto Club Enterprises Ins Group
Auto Club Group
Auto-Owners Ins Group
BAMR US PC Group
Berkshire Hathaway Ins
Chubb INA Group
Church Mutual Ins Group
Cincinnati Ins Cos
Citizens Property Ins Corporation
CNA Ins Cos
Coaction Specialty Ins Group
Core Specialty Ins Group
COUNTRY Financial PC Group
CSAA Ins Group
CUMIS Ins Society Group
Donegal Ins Group
EMC Ins
Encova Mutual Ins Group
Erie Ins Group
Everest Re US Group
Fairfax Financial (USA) Group
Farm Bureau P&C Group
Farmers Ins Group
FCCI Ins Group
Federated Mutual Group
FM Group
Frankenmuth Ins Group
Grange Ins Pool
Great Amer P & C Ins Group
Greater NY Group
Hanover Ins Group Prop & Cas Cos
Hartford Ins Group
IAT Ins Group
ICW Group
Intact US Ins Group
Kemper PC Companies
Kinsale Ins Co
KY Farm Bureau Group
Liberty Mutual Ins Cos
MAPFRE North America Group
Markel Ins Group
Mercury Casualty Group
Michigan Farm Bureau PC Companies
Munich-Amer Hldg Corp Cos
Nationwide P&C Group
NJM Ins Group
North Carolina Farm Bureau Ins Group
NYCM Ins Group
Old Republic Ins Group
Palisades Group
PartnerRe US Group
Plymouth Rock Cos
Progressive Ins Group
QBE North America Ins Group
RenaissanceRe US Group
RLI Group
Safety Group
SCOR US Group
Selective Ins Group
Sentry Ins Group
Shelter Ins Cos
Skyward Specialty Ins Group
Sompo Hldgs US Group
Southern Farm Bureau Casualty Group
Starr Intl Group
State Compensation Ins Fund
State Farm Group
State Ins Fund WC Fund
Swiss Reins Group
Texas Farm Bureau Ins Group
Texas Mutual Ins Co
The Doctors Co Ins Group
TN Farmers Ins Cos
Tokio Marine US PC Group
Travelers Group
Trupanion Ins Group
United Fire & Cas Group
Universal Ins Hldgs Group
USAA Group
Utica Natl Ins Group
W. R. Berkley Ins Group
West Bend Ins Group
Western Natl Ins Group
Westfield Group
XL America Companies
Zurich Ins US PC Group




---

### Platform Logic: Blanket vs. Fallback Status Engine

The system must assign an account compliance badge based on the selections above:

| User Configuration | Platform Account Status | Marketplace / Booking Behavior |
| :--- | :--- | :--- |
| **Blanket AEE (WC)** AND **Blanket AI (CGL)** | **`Verified - Unrestricted`** | Can list workers openly and execute bookings immediately without extra paperwork steps. |
| **Per-Booking Fallback** selected on either WC (AEE) or CGL (AI) | **`Verified - Restricted (Fallback Mode)`** | Can create worker listings, but bookings are placed in a **"Pending Certificate"** state until a project-specific ACORD COI is uploaded. |
| **"None"** selected or policy within 3 days of expiration | **`Action Required / Suspended`** | Worker listings are hidden from marketplace; cannot initiate or accept bookings. |

---

### Booking & Approval Workflow with Fallback Trigger

1. 	**When Blanket Coverage is in place (Default Path):**
	* Lender and Borrower match -> Secondment Work Order is generated -> Standard mutual approval -> Booking confirmed.

2. 	**When Fallback Mode is triggered (Fallback Path):**
	* If a Borrowing Company with **Fallback Mode** wants to book a worker from "Lending Company ABC", they will need to call their insurance provider and request an endorsement that specifically mentions "Lending Company ABC" on the document. If the insurance agent is efficient, they can send it within 5-10 minutes. But, we do need to plan for Edge Cases.
	* This fallback mode may be a problem for Same-Day bookings, as they require SLA approval within 30 minutes. Even a standard short-term booking that requires a 1 hour SLA approval, it can still take longer than an hour to get this document. This may be true for all Lenders and Borrowers who do not have blanket coverage.
	* Therefore, I think we should introduce one more setting for the COMPANY SETTINGS > POLICIES page. The UI field name of this new variable would be: `Allow Borrowing Companies that do not have blanket insurance coverage additional time to get their insurance documents after checkout, but before the start of the Booking.`
		* If answer = YES, then the booking can be approved faster and allow time for new insurance documents. (this would be the encouraged answer to the user using tooltip)
		* If answer - NO, then this particular company is saying that they only want to work with other contractors who have blanket coverage. (this will work good when there are a lot of users, but it may cut the number of search results in half)
		* There will also be scenarios that the Lending Company and Borrowing Company are both on fallback mode and will each have to upload an insurance document after the Stripe transaction charges the credit card.
	* There must be a strict rule in place that the Lending Company and Borrowing Company each need to upload their updated documents and will each need to approve the other parties documents prior to the worker being able to use the timeclock to clock into the booking (start the booking).
	* If a Lending Company with **Fallback Mode** accepts a booking request with Borrower XYZ, and the payment has been made through Stripe:
     1. The booking status changes to: **`Pending [Commercial General Liability, Workers Compensation, Commercial Automobile Liability] Insurance Certificate`**.
     2. The Lender dashboard displays a prompt: 
        > *"In order to proceed with this booking, please have your insurance agent issue an ACORD 25 Certificate naming **[Borrowing Company Legal Name, Address]** as an [Alternate Employer and/or Additional Insured] and upload it here."* The actual requirements that appear should be based on the settings of the other party. For example, one Company may have blanket covereg on 2 of the 3 types of insurance. So, This message must be accurate to the actual requirement.
     3. An upload modal appears on the Booking Detail screen: `[Upload Per-Booking Certificate (PDF)]`.
     4. Once uploaded, the Borrower reviews and approves the specific COI along with the Work Order.
     5. The booking status advances to **`Confirmed`**.
	* There needs to be a workflow designed for the approval of these customized insurance documents, which should also be the last step in the booking being finalized.





----------------------------------------------------------------------------------------------------------





## 6. Hired Role/Specialty
During a Marketplace Search, a potential borrowing company can look for workers based on the following criteria:
1) Role/Specialties
2) Sector: (Commercial, Residential, Industrial)
3) Project Type: [New Construction, Remodeling (Retrofit)]
4) Certifications
and more ...

During the Checkout Process, I need the Borrowing Contractor to identify the following details about the project the worker is being hired for. This is a requirment of the Secondment agreement and defines the scope of work the worker will be used for. Only options the Worker has selected in his MY PROFILE page should be available to be chosen by the Lending Company.
1) Role/Specialty: They must select at lest one Role/Specialty combination. (from employee profile)
2) Sector: They must identify one of the following (Commercial, Residential, Industrial) (from employee profile)
3) Project Type: They must identify one of the following [New Construction, Remodeling (Retrofit)] (from employee profile)

In addition, these three details need to be variables available in the User Agreement that is produced for each booking and must be signed (digitally accepted) by all three parties involved. Refer to teh Agreements section above for more details.





----------------------------------------------------------------------------------------------------------




## 7. Long-Term Bookings & 40-Hour Weekly Pay Guarantee


### Billing (Wednesday Rule)

Every Wednesday at **10:00 AM, Project Timezone**, charge the upcoming week as:

`(40 × Marketplace Hourly Rate) + 30% Service Fee`

`Marketplace Hourly Rate = Employee Hourly Rate + Labor Burden + Markup`  
Each component is set by the Lending Company Admin (Owner).


### 1. The 40-Hour Guarantee Policy (The "Pay Floor")
Your policy is codified primarily in the **Long Term Booking SLA** (Section 6) and the **Secondment Work Order** (Section 7.1). 

* **Pay Floor, Not a Pay Ceiling:** The Borrowing Company is financially obligated to pay for a minimum of 40 hours of labor per week, **regardless of the actual hours of work available or performed**. If the worker works *more* than 40 hours, overtime is billed separately on top of this guarantee.
* **Borrower Inefficiencies Do Not Reduce the Guarantee:** If the worker works only 25 hours in a week because the Borrower had a reduced scope of work, scheduling errors, or a shortage of materials, the Borrower *still pays the full 40-hour flat rate* (SLA Section 6.4).
* **Employee Inefficiencies DO REDUCE the Guarantee:** If the worker is sick and can not attend a shift of a long term booking, there must be a way for the Employee to "Report As Sick" shown next to "Clock In" on the Timeclock page.

### 2. Factors That Can Limit or Reduce the 40-Hour Guarantee
There are exactly three mechanisms in your legal framework that can reduce or terminate this 40-hour financial obligation:

#### A. Excusable Weather Downtime & Acts of God
You have a specific carve-out for weather, but it requires strict compliance from the Borrower:
* **The Rule:** If severe weather or another "Act of God" makes work physically impossible or unsafe, and the Borrowing Company *formally closes the job site*, the 40-hour guarantee can be reduced. 
* **The Reduction:** The guarantee is reduced by **8 hours for each full day** of Weather Delay, or a proportionate number of hours for a partial day.
* **The Requirement:** The Borrower must promptly record a "Weather Delay" through the SmartBench platform. 
* **The Disclaimer:** The SLA explicitly states this exception is *strictly limited* to weather/Acts of God and **does not** apply to delays caused by a shortage of materials, a change in project scope, or any other cause within the Borrowing Company’s control.

#### B. Lender-Initiated Recall Notice
The Lending Company retains a statutory right to recall their Worker at any time by issuing a **Recall Notice** with a minimum of 3 full business days' notice. 
* Once the 3-day notice period ends, the Borrower's 40-hour weekly pay obligation ends going forward.
* If the Borrower has already prepaid for days beyond that recall date via the Wednesday Rule, they receive a 100% refund for those unearned future days.

#### C. General Booking Termination / Contract Buyout
If the Borrowing Company wants to end the Long-Term Booking, they must provide 3 full business days' notice. The Worker finishes out the 3 days, and the 40-hour guarantee applies proportionately through the end of the notice period.


