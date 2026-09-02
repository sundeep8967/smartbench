

# SMARTBENCH DEVELOPER SPECIFICATION BRIEF (v3.0 — FINAL RELEASE)

**Product:** SmartBench (B2B Construction Labor-Sharing Marketplace)
**Pilot Jurisdictions:** Minnesota (MN) & Wisconsin (WI) $\rightarrow$ National Expansion

---

## 0. NOTES FROM PETER

### 📸 Platform Screenshot — Dashboard

![SmartBench Dashboard — showing Active Bookings, Pending Actions, Total Hours, Total Value, Stripe Balance, and recent bookings table](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/homepage_1788343698218.png)

*Screenshot taken from `http://localhost:3000/app` — SmartBench dashboard showing the three-party platform overview: active bookings, financials, and quick actions.*

---

## 1. SYSTEM ARCHITECTURE & STATUTORY FRAMEWORK

SmartBench operates as a technology intermediary facilitating a **Three-Party Secondment Framework**. Because the employee is actively entering into a three-party agreement, they are inherently tied to the dispatch notification lifecycle.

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

Upon verification, a digital addendum is executed based on the job site state:
*   **Minnesota (Minn. Stat. § 176.061 / *Danek v. Meldrum Mfg.*):** Acknowledges dual-employment and mutually waives non-contractual third-party contribution/indemnification claims (*Lambertson v. Cincinnati Corp.*).
*   **Wisconsin (Wis. Stat. § 102.29(7)):** Explicitly establishes borrowed-employee tort immunity via the *Seaman* 4-Prong Doctrine.

### 📸 Platform Screenshot — Live Checkout: Secondment Work Order & Minnesota Statutory Addendum (Minn. Stat. § 176.061)

![SmartBench Checkout — Step 5 Payment showing Secondment Work Order (SWO) with Minnesota Statutory Addendum, 3-business-day recall, and digital acceptance checkbox](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/checkout_payment_step_1788348443137.png)

*Live screenshot from `http://localhost:3000/app/checkout` (Step 5: Payment) — Showing the dynamic Secondment Work Order (SWO) executing the Minnesota Statutory Addendum (`Minn. Stat. § 176.061` / Danek Loaned Servant Doctrine), 3-day recall clause, and mandatory digital agreement checkbox before Stripe payment authorization.*

### 📸 Platform Screenshot — Super Admin Agreements & Statutory Templates

![SmartBench Super Admin — Agreements Tab showing all 8 statutory agreement templates and policies](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/admin_agreements_tab_1788346355705.png)

*Screenshot taken from `http://localhost:3000/app/admin?tab=agreements` — Central statutory agreements management repository showing versioned templates for Company Terms of Use (Master Secondment Agreement), Worker Terms of Use, Privacy Policy, DPA, Code of Conduct, and Booking SLAs.*

### 1.1 AGREEMENT ACCEPTANCE MATRIX


**Purpose of this section:** For each of the 8 documents, this tells the developer *who* clicks/signs, *when* in the product flow it happens, *how often* it repeats, and *what data must be captured*. Document short codes used below: **PP** = Privacy Policy · **DPA** = Data Processing Agreement · **CoC** = Code of Conduct & AUP · **WToU** = Worker Terms of Use · **CToU** = Company Terms of Use (Master Secondment Agreement) · **SWO** = Secondment Work Order · **SD** = Same Day Booking SLA · **LT** = Long Term Booking SLA.

#### A. Matrix — Which documents get an acceptance checkmark at which point

| # | Trigger Event (where in the product) | Who Accepts | PP | DPA | CoC | WToU | CToU | SWO | SD | LT | Required Variables | Frequency |
|---|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|---|
| 1 | **Company signup / account creation** | Company Admin ("Owner") | ✅ | ✅ | ✅ | | ✅ | | | | None. PP, DPA, CoC & CToU are drafted entirely in generic second-person voice ("the Company") with no named-party insertion point anywhere in the body text of any of the four documents. The Company's identity is captured only in the acceptance audit-log record (§C), never in the rendered document text. | Once per Company (re-presented only if any incorporated doc is materially amended) |
| 2 | **Worker signup / account creation** | Worker | ✅ | | ✅ | ✅ | | | | | None. PP, CoC & WToU are drafted entirely in generic second-person voice ("the Worker") with no named-party insertion point. The Worker's identity is captured only in the acceptance audit-log record (§C). | Once per Worker (re-presented only on material amendment) |
| 3 | Worker's **first dispatch to a new Borrowing Company** | Worker | | | | ✅﹡ | | | | | None in the reaffirmed clause text itself — WToU §2A stays deliberately generic ("*a* Borrower," "*that* Borrower"), consistent with Row 3 being "not a new document, just a re-signature event." **Recommended, UI display only (not a contract-text edit):** `borrowing_company_legal_name` — the specific new Borrower this reaffirmation pertains to, shown on the confirmation screen for evidentiary clarity (strengthens the WI *Seaman* consent-prong record). | Once per Lender→Worker→Borrower relationship (﹡reaffirms WToU §2A Special Employer clause — not a new document, just a re-signature event) |
| 4 | Company enables **"Same-Day" eligibility** (Company Settings) — a confirmation-timing election, applicable regardless of Booking Model (see Section 2.2) | A Company Admin (Owner) — any one, where more than one is designated (governs both Lender & Borrower capacity) | | | | | | | ✅ | | None in the SD document text (drafted generically as "the Company"). Optional UI display: `company_legal_name`. Note: the Company's **Business Hours** setting (§6) is a separate, independently-configured setting — it is referenced by the SLA's escalation-ladder logic but is not itself captured as part of this opt-in acceptance event. | Once, until opt-out → opt-back-in, or SLA amendment |
| 5 | Worker enables **"Same-Day" eligibility** (Profile Settings, sets `same_day_notice_time`) | Worker | | | | | | | ✅ | | None in the SD document text (drafted generically as "the Worker"). `same_day_notice_time` is a backend field referenced by name only in the SLA text — its actual numeric value is never echoed back into the rendered document. Optional UI display: `worker_legal_name`. | Once, until opt-out → opt-back-in, or SLA amendment |
| 6 | Company enables **"Long-Term" eligibility** (Company Settings — only available *after* account creation, never at signup) | A Company Admin (Owner) — any one, where more than one is designated | | | | | | | | ✅ | None in the LT document text (drafted generically as "the Company"). Optional UI display: `company_legal_name`. The 40-hour guarantee and 3-business-day recall period are fixed, platform-wide prose constants in the text (not variables). | Once, until opt-out → opt-back-in, or SLA amendment |
| 7 | Worker enables **"Long-Term" eligibility** (Profile Settings — only available *after* account creation) | Worker | | | | | | | | ✅ | None in the LT document text (drafted generically as "the Worker"). Optional UI display: `worker_legal_name`. | Once, until opt-out → opt-back-in, or SLA amendment |
| 8 | **Checkout / payment authorization hold** for a specific booking (places a genuine, uncaptured Stripe authorization hold — see Section 7) | Borrowing Co. Admin/Manager | | | | | | ✅ | | | Full party + financial detail — the Borrower reviews the itemized rate breakdown at checkout: **`borrowing_company_legal_name`, `lending_company_legal_name`, `dispatched_worker_legal_name`**, `booking_id`, `project_worksite_address`, `project_timezone`, `booking_start_date`/`booking_end_date`, `booking_role_specialty`, `booking_sector`, `booking_project_type`, `marketplace_hourly_rate` (where Marketplace Hourly Rate = Employee Hourly Rate + Labor Burden + Markup, set by the Lending Company Admin), `all_inclusive_billing_rate` (which equals the Marketplace Hourly Rate + the 30% SmartBench Service Fee), `service_fee_percentage`, `initial_transaction_charge`, `overtime_rate_snapshot` (+ daily/weekly thresholds), break/lunch/minimum-billable/trial-period/no-show terms, Borrower signature hash/IP/user agent/timestamp. | Every booking (§15.1 of the Work Order) |
| 9 | **Lending Company Approval** — a single combined action covering both (a) go/no-go on the booking and (b) confirming the Borrower's COI/WC fields match (1 of 2 required Lending Company approvals); completion of this **and** Row 10 is what triggers Stripe **capture** of Row 8's authorization hold (see Section 7) | Lending Co. **a Company Admin (any one, where more than one is designated) or its Designated Company Representative** — see note below | | | | | | ✅ | | | Same full variable set as Row 8 (the Lending Company is accepting the identical booking & rate terms), **plus**: Lending/Borrowing Co. GL, WC, & Auto Liability insurance PDF links, `aee_coverage_path`, `lending_insurance_approver_role` (Company Admin vs. Designated Company Representative), `lending_approver_is_dispatched_worker` flag, Lending approval signature hash/IP/user agent/timestamp. | Every booking (§15.2) |
| 10 | **Worker Dispatch Acceptance / Decline** for the specific booking (2 of 2 required Lending Company approvals) | Worker (personal capacity) | | | | | | ✅ | | | **Operational-only subset — rate/price/OT/fee variables must NOT appear (see Section 7):** **`borrowing_company_legal_name`, `lending_company_legal_name`, `dispatched_worker_legal_name`**, `booking_id`, `booking_start_date`/`booking_end_date`, `project_worksite_address`, `project_timezone`, `worker_primary_trade_classification`, `booking_role_specialty`, `booking_sector`, `booking_project_type`, break/lunch schedule shape. Explicitly *excludes*: `marketplace_hourly_rate`, `employee_hourly_rate`, `labor_burden`, `markup`, `all_inclusive_billing_rate`, `service_fee_percentage`, `overtime_rate_snapshot`, `no_show_fee_hours`, `minimum_billable_hours`, and all insurance-document links (out of scope for this signer). | Every booking (§15.3) — a genuine accept/decline, not just clock-in |
| 11 | **Safety Orientation confirmation** (post-clock-in, paid) | Borrowing Co. on-site Supervisor **and** the Worker (dual confirmation) | | | | | | ✅ | | | `supervisor_name`, **`dispatched_worker_legal_name`**, `project_worksite_address`, `safety_orientation_supervisor_confirmed_timestamp_utc`, `safety_orientation_worker_confirmed_timestamp_utc`. | Every booking (§2.3 / §15.4) — does **not** block or delay clock-in/pay; gates only the start of substantive job tasks |

> **Two lending-side approvals are always required per booking (Lending Company Approval [Row 9] + Worker Dispatch Acceptance [Row 10]), plus the Borrower's approval (Row 8) — three approvals total, one per party to the Secondment.** By default, Row 9 is a single, atomic action — reviewing the insurance documents and accepting the booking's terms are one combined step, executed by one person in one signature. If that person is unwilling to approve for any reason, they decline or don't act, and the booking is cancelled in its entirety. Exception: If the Borrowing Company utilizes the Fallback Mode Grace Period (Section 7.4), a two-stage approval applies. The initial SLA approval accepts the booking terms and any currently available insurance, and a secondary, insurance-specific approval workflow is triggered later to verify the deferred document prior to clock-in. Row 9 ("Company approval") and Row 10 ("Employee/Worker approval") remain legally and technically independent acts, captured under different identities, **even when the same human performs both.** A Company Admin may designate *any* individual — regardless of RBAC tier (Manager, Field Supervisor, or Field Worker) — as the **Designated Company Representative** (CToU §8.1), with no requirement to first promote that person to a "Manager" role; this is the *only* delegation tier for Row 9 — there is no narrower delegation that authorizes a different person to review insurance separately from the person accepting the booking. **As per Section 3, a Company may designate more than one Company Admin ("Owner"); each independently and concurrently holds Row 9 authority, in addition to any Designated Company Representative, and any one of them acting is sufficient — no unanimous or sequential action is required.** This delegate (or Company Admin) may be the very Worker being dispatched on a given booking (e.g., a partner who also does field work); in that case the platform must still capture **two separate signature events** for that booking — the Lending Company Approval (Row 9, signed in their Designated Company Representative or Company Admin capacity) and the Dispatch Acceptance (Row 10, signed in their personal Worker capacity) — plus the one-time Dual-Capacity Acknowledgment described in Section B below. **Row 10's Dispatch Acceptance screen must not display the booking's hourly rate or price to the Worker (see Section 7) — only operational details (dates, location, shift times).**
>
> A ✅ in the PP/DPA/CoC columns at rows 1–2 reflects **incorporation by reference**, not a separate signature screen. A single clickwrap checkbox at signup (e.g., *"I agree to the Company Terms of Use, Privacy Policy, Data Processing Agreement, and Code of Conduct"* / *"I agree to the Worker Terms of Use, Privacy Policy, and Code of Conduct"*) is sufficient, provided the checkbox links to all incorporated documents and the acceptance record stores the version/hash of every incorporated document as it existed at that timestamp.
>
> **Variable-insertion note:** Only the Secondment Work Order (Rows 8–11) is a genuinely per-instance, per-booking *generated* document — it is the only one of the eight documents that inserts real party names (Borrowing/Lending Company legal names, the dispatched Worker's legal name) directly into its rendered text, because it is a discrete executed rider naming live parties to one specific transaction, not a mass-market policy. PP, DPA, CoC, WToU, CToU, SD, and LT are all clickwrap documents written entirely in generic second-person voice ("you," "the Company," "the Worker," "a Borrower") with no per-signer name-insertion point anywhere in their body text — signer identity for those seven documents lives exclusively in the acceptance audit-log record (§C), never in the document itself. The one caveat sits in Section B below: two of the CToU's embedded sub-acknowledgments (Designated Company Representative designation, Dual-Capacity Acknowledgment) contain quoted attestation text that already assumes a named individual ("the named individual," "this individual") and therefore *do* require a name variable to render coherently, even though the surrounding CToU master agreement does not.

#### B. Related acknowledgments that need their own UI control, but are *not* separate documents

These are one-off checkboxes/confirmations embedded inside an already-accepted document (CToU or the Work Order). They still need dedicated UI and an audit-log row — flagging them separately so they aren't missed during implementation.

| Acknowledgment | Who | When | Lives Inside | Required Variables |
|---|---|---|---|---|
| Designated Company Representative designation (this is the *only* delegation tier — it covers both notification routing and the single Row 9 Lending Company Approval; there is no separate "insurance-only" delegation) | A Company Admin (any one, where more than one is designated per Notes §14) | The moment a Company Admin names an individual (any RBAC tier — Manager, Field Supervisor, or Field Worker) to receive all company-level notification/approval authority, including the Lending Company Approval, and the accompanying Power-of-Attorney-style vicarious-responsibility acknowledgment | CToU §8.1 | **`designee_name`** — required. The quoted PoA-style acknowledgment text reads "...authorize *the named individual* as your Company's authorized representative..." — this has no antecedent unless the actual designee's name is inserted into (or displayed directly alongside) the quoted text. |
| **Dual-Capacity Acknowledgment** (only if the Designated Company Representative, or a Company Admin, is also, or may become, a dispatched Worker) | The designating Company Admin, or the individual's own Company Admin account | The moment a Company Admin designates a Worker as Designated Company Representative, or the moment a Company Admin is added to the Worker roster | CToU §8.1.1 | **`designee_name`** (same individual as above) — required. The quoted text reads "By designating *this individual*..." — same resolution problem; the sentence is meaningless as static text without the actual name inserted. |
| Designated-representative one-time notice (clarifying the scope of authority they hold, including insurance review and booking accept/decline) | Designated Company Representative | First time that individual acts in this capacity | CToU §8.1 | Indeterminate — no attestation script is currently drafted for this notice (unlike the two rows above, its content is only described procedurally, not quoted). At minimum will likely need `company_legal_name` and `designee_name` once the notice copy is written — flag for the drafting pass. |
| Secondary-role Workers' Comp classification attestation | A Company Admin only, non-delegable — never satisfied by a Designated Company Representative (any one Company Admin, where more than one is designated) | The moment a secondary role/specialty is added to a Worker's profile | CToU §14 / carried into SWO §10 at booking time | **`worker_name` (or Worker ID) and `secondary_role_specialty`** — required by the trigger mechanics (this is inherently a per-Worker, per-role event; an attestation is meaningless in the abstract), though CToU §14.3 does not yet contain a quoted attestation script confirming the exact insertion point — flag for the drafting pass. |

#### C. Data to capture for every acceptance record (schema guidance)

| Mechanism | Used For | Fields to Log |
|---|---|---|
| Clickwrap checkbox at signup | Rows 1–2 | User ID, document name(s) + version/hash, timestamp (UTC), IP address |
| Settings-toggle opt-in | Rows 4–7 | User ID, typed name, timestamp (UTC), IP address, document version/hash |
| Per-booking digital signature | Rows 8–10 | Signer role, **"same individual as dispatched Worker?" flag** (Row 9 only), signature hash (SHA-256), IP address, user agent, timestamp (UTC) — see Secondment Work Order §15 for the exact field set per role |
| Post-clock-in dual confirmation | Row 11 | Supervisor name + timestamp (UTC), Worker name + timestamp (UTC) — recorded separately; clock-in timestamp itself is captured independently and is never blocked by this confirmation |

All per-booking timers/timestamps are recorded in **UTC** (DST-immune), consistent with `legal.md`'s Wednesday Rule and 4-hour auto-approval mechanics.


#### D. Implementation Notes

Please make a new screen for SUPER ADMIN named "Agreements". I should be able to click into each agreement or related acknowedgement named above, and change the text myself. 
I should also have access to the use of variables on the right agreements.

### 📸 Platform Screenshot — Super Admin Agreement Editor & Variables

![SmartBench Super Admin — Agreement Editor Modal showing legal text editor, version control, and dynamic variables support](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/agreement_editor_modal_1788346412649.png)

*Screenshot taken from `http://localhost:3000/app/admin?tab=agreements` — Interactive Agreement Editor modal allowing Super Admins to edit document copy, increment version numbers (to avoid mutating past audit records), and insert supported variables (e.g. `{{company_name}}`, `{{owner_name}}`, `{{booking_id}}`).*


---

## 2. CORE PLATFORM CONFIGURATIONS

### 2.1 PWA Push Notification Architecture
The application serves as a PWA leveraging the Web Push API. 
*   *Developer Note for Apple Devices:* To receive Push Notifications on iOS (16.4+), the user *must* tap "Add to Home Screen". SMS and IVR phone calls act as the built-in failsafe layer.

### 2.2 Company Settings (Lender Admin / "Owner")
*   **`business_hours_start` & `business_hours_end`:** Defines the SLA operating window. **This setting is absolute.** It overrules all employee shift hours and delegation. SLA clocks pause strictly outside these hours.
*   **`timezone`:** Critical for accurate SLA tracking and Wednesday Rule billing.
*   **`same_day_opt_in` & `long_term_opt_in`:** Platform-level availability toggles. (Note: "Short-Term" booking is the default baseline state of the marketplace and does not require a separate opt-in toggle or separate SLA document).
*   **`minimum_billable_hours`:** Billing floor for short shifts (e.g., 4.0 hours).
*   **Fallback Mode Grace Period Toggle:** "Allow Borrowing Companies that do not have blanket insurance coverage additional time to get their insurance documents after checkout, but before the start of the Booking." (Yes/No). Note: If utilized, the standard SLA timer still applies to the booking details and any available documents, and a secondary approval workflow is triggered later for the missing document.

### 2.3 Employee Profile Settings (Worker)
*   **`same_day_opt_in` & `long_term_opt_in`:** Worker-level availability toggles.
*   **`same_day_notice_time`:** Required commute buffer (e.g., 1.5 hours).
*   **`profile_shift_start_time` & `profile_shift_end_time`:** Standard schedule preferences.
*   **`direct_contact_phone`:** Receives dispatch SMS and simultaneous IVR calls.

---

## 3. SINGLE-TIER DELEGATION OF AUTHORITY

### 📸 Platform Screenshot — Settings → Team Members

![SmartBench Settings — Team Members tab showing the team roster with role assignment dropdowns, status badges, and the Invite Member button](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/team_members_tab_1788343720834.png)

*Screenshot taken from `http://localhost:3000/app/settings?tab=Team+Members` — Company Admin can view all members, assign roles (Admin, Office Manager, Field Supervisor, Field Worker), and invite new members. The Designated Company Representative is configured from this screen.*

The platform utilizes a **single delegation tier** (`company_rep_delegation_id`). The Company Admin ("Owner") handles notifications, verifies insurance, and accepts bookings. To prevent SLA bottlenecks, they can delegate this full authority.

*   **Role-Agnostic:** The Admin can designate *any* individual(s) (Admin, Manager, Field Supervisor, or Field Worker). 
*   **Multiple Admins:** A company can have multiple Admins. Any one of them can configure delegation, and any one of them can approve a booking directly, even if that authority is delegated. (No unanimous action required; last write wins for settings).
*   **Routing:** Delegation *adds* a recipient; it does not remove the Admin(s). Admins receive all concurrent notifications so they can monitor or intervene. These notifications must be configurable as the Admins may want to not be bothered with these notifications.

### 3.1 UI Prompts & Required Attestations for Delegation
When setting up a delegate in Company Settings > Team Members, specific UI attestations are required:

**1. Power-of-Attorney Attestation (Required for all delegates):**
> *"By enabling this setting, you designate and authorize [Employee Name] as your company's authorized representative to inspect, verify, and accept the counterparty's insurance and compliance documentation, and to accept or decline bookings, on your company's behalf. Your company assumes full legal and vicarious responsibility for any action taken by this representative under this delegation."*
*   **Data Capture:** Typed name + timestamp + IP as e-signature logged in `user_agreements`.

**2. Dual-Capacity Acknowledgment (Triggered ONLY if the delegate is also eligible for dispatch as a Worker, OR if an Admin adds themselves to the Worker roster):**
> *"By designating this individual as your Company's Designated Company Representative while they remain eligible for dispatch as a Worker, you acknowledge that this same individual may provide both your Company's booking-acceptance approval and their own personal Dispatch Acceptance on the same booking. You confirm this is a deliberate business decision, and your Company assumes full responsibility for consolidating these two approval roles in one individual."*
*   **Data Capture:** Typed name + timestamp + IP.

**3. Worker Acknowledgment (Shown on the Worker's Profile the first time they act as a delegate):**
> *"Your company has authorized you to review and confirm bookings on their behalf. Please make sure to ask for training and instruction on what to look for at each booking."*

---

## 4. MARKETPLACE TAXONOMY & DATABASE SEED DATA

### 📸 Platform Screenshot — Employees Page

![SmartBench Employees page showing employee roster with Primary Role, Secondary Roles, Status (Listed/Unlisted), Lending Rate, and Availability management](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/employees_page_1788343744784.png)

*Screenshot taken from `http://localhost:3000/app/employees` — Company Admin view showing all employees with their Primary Role, Secondary Roles, listing status, hourly rate, and controls to manage availability or unlist.*

### 📸 Platform Screenshot — Worker Profile (My Profile)

![SmartBench My Profile page showing General tab with Personal Details, Profile Photo, Full Name, Phone Number, Email Address, and Home Address fields](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/profile_page_1788343770388.png)

*Screenshot taken from `http://localhost:3000/app/profile` — Worker profile with tabs for General, My Job, Credentials, Marketplace Preferences, and Notifications. Workers define their primary/secondary roles, sectors, project types, and SLA preferences here.*

Workers define a **Primary Role** and optional **Secondary Roles**. For every role, they must define the **Sector** (Residential, Commercial, Industrial) and **Project Type** (New Construction, Remodeling/Retrofit).

### 4.1 The 5 Credential Categories
1.  **State & Municipal:** Formal state/city licenses.
2.  **Trade Certifications:** Accredited national/trade bodies.
3.  **Training Certificates:** Safety/operational completion cards (e.g., OSHA).
4.  **Equipment Experience:** Operating seat time.
5.  **Employer Designations:** Jobsite safety authority designations.

### 4.2 Trade / Role / Specialty / Credential Matrix (Phase 1 Seed Data)

**TRADE: CONCRETE**
*   **Role: Concrete Laborer** (Specialties: Skid Steer, Power Buggy, Heavy Demolition, Laser Leveling Assist | Creds: OSHA 10, Silica Awareness, First Aid)
*   **Role: Concrete Finisher** (Specialties: Laser Screed, Power Trowel, Decorative/Stamped, Exposed Aggregate, Superflat, Finished Stairs | Creds: OSHA 10, ACI Finisher, ACI Grade I, Silica Awareness, First Aid)
*   **Role: Concrete Foreman / Lead**
*   **Role: Concrete Polisher & Surface Prep** (Specialties: Mechanical Polishing, Grind & Seal, Chemical Densifying, Surface Prep, Shot Blasting, Concrete Dyes, Joint Caulking | Creds: OSHA 10, Silica Awareness, Respirator Fit, First Aid)
*   **Role: Concrete Coating Installer** (Specialties: Polyurea, Polyaspartic/Urethane, Metallic/Flake Epoxy, Stained Concrete, Quartz, Solid Color, ESD, Overlays, Sealers | Creds: OSHA 10, Silica Awareness, Respirator Fit, First Aid)
*   **Role: Concrete Repair Specialist** (Specialties: Mudjacking, Epoxy Crack Injection, Structural Grouting, Carbon Fiber | Creds: OSHA 10, ACI Repair Tech, ICRI Tech, Silica Awareness, First Aid)

**TRADE: MASONRY**
*   **Role: Mason Tender** (Creds: OSHA 10, Silica Awareness, First Aid)
*   **Role: Mason** (Specialties: Cement, Block, Brick, Stone, Tuckpointing, Restoration, Chimney Repair | Creds: OSHA 10, OSHA 30, IMTEF Cert, Silica Awareness, First Aid)
*   **Role: Mason Foreman / Lead** (Same as Mason | Creds: OSHA 30, IMTEF Lead, Silica Awareness, First Aid)

**TRADE: CARPENTRY**
*   **Role: Framing Carpenter Helper** (Creds: OSHA 10, Fall Protection, First Aid)
*   **Role: Framing Carpenter / Lead** (Specialties: Wood Stud, Pre-Fab, Metal Stud, Post-Frame, SIPs, Timber Frame, Stair Design | Creds: OSHA 10/30, ICC Framing Inspector, Fall Protection, First Aid)
*   **Role: Finish Carpenter Helper** (Creds: OSHA 10, First Aid)
*   **Role: Finish Carpenter / Lead** (Specialties: Pre-Hung Doors, Crown, Wainscoting, Coffered Ceilings, Stair/Railing, Built-Ins | Creds: OSHA 10/30, AWI Cert, First Aid)
*   **Role: Cabinet Installer** (Specialties: Custom, Boxed, Flat-Pack | Creds: KCMA, OSHA 10, First Aid)
*   **Role: Closet Systems Installer** (Specialties: Custom, Wood, Wire | Creds: OSHA 10, First Aid)
*   **Role: Deck Builder** (Specialties: Framing, Decking, Railing | Creds: NADRA, OSHA 10, Fall Protection, First Aid)

**TRADE: HVAC**
*   **Role: HVAC Helper / Apprentice** (Creds: OSHA 10, EPA 608 awareness/in-progress, First Aid)
*   **Role: HVAC Journeyman / Master HVAC** (Specialties: Installer, Service Tech, Refrigeration, Cooking Equipment, Building Automation | Creds: OSHA 10/30, EPA 608, NATE, R-410A/R-32, ASHRAE, ACCA, State Mechanical License, BACnet/DDC, First Aid)

**TRADE: PLUMBING**
*   **Role: Plumber Helper / Apprentice** (Creds: OSHA 10, State Apprentice Reg, First Aid)
*   **Role: Journeyman Plumber / Master Plumber** (Specialties: Residential Service, Sewer & Water, Commercial Service, Pipefitter, Steamfitter, Drain Tech, Medical Gas, Facility Maintenance | Creds: OSHA 10/30, State Plumber License, Backflow Preventer Tester, Medical Gas Installer/Piping, Pipefitter Cert, Green Plumbing Design, First Aid)

**TRADE: ELECTRICAL**
*   **Role: Electrician Helper / Apprentice** (Creds: OSHA 10, State Registration, NFPA 70E Arc Flash, First Aid)
*   **Role: Journeyman Electrician / Master Electrician** (Specialties: Installation, Service, Solar | Creds: OSHA 10/30, State Electrician License, NFPA 70E, NABCEP, Industrial Electrician, Maintenance Tech, Automation/Control Tech, First Aid)

---

## 5. UI/UX: MARKETPLACE WORKER CARDS & MODALS

### 5.1 The 3-Wide Desktop Grid System
Cards use a strictly uniform height CSS Flexbox "Slot" System. Content must never break the layout height.
*   **Truncation:** Overflows use `[+X more]`. 
*   **Secondary Roles Slot:** Fixed slot supports max of two roles before `[+ more]`. If empty, display empty state ("None").
*   **Search Matching:** Matched criteria are pulled to `Index 0` (front-loaded) and highlighted with a `★`. If a match is in a Secondary Role, the Secondary Role swaps into the primary visual space.

**CARD 1: Default State**
```text
┌──────────────────────────────────────────────────────────────────┐
│ [Photo 56]   Marcus D.                                           │
│              Master Plumber • 10 yrs exp                         │
│              📍 Rochester, MN                                     │
├──────────────────────────────────────────────────────────────────┤
│ ⭐ 4.9 (14 reviews)   •   6 Shifts           [📅 View Calendar]   │
├──────────────────────────────────────────────────────────────────┤
│ 🏢 Commercial   •   🏠 Residential   •   🏗️ New Construction      │
├──────────────────────────────────────────────────────────────────┤
│ SPECIALTIES                                                      │
│ [○ Sewer & Water]  [○ Drain Tech]  [+3 more]                     │
├──────────────────────────────────────────────────────────────────┤
│ CREDENTIALS                                                      │
│ [🛡️ MN Master Plumber]  [🛡️ OSHA 30]  [+2 more]                   │
├──────────────────────────────────────────────────────────────────┤
│ SECONDARY ROLES (Fixed Height Slot)                              │
│ ↳ Framing Carpenter (Carpentry) • 1 yr                           │
│ ↳ Concrete Finisher (Concrete) • 2 yrs [+1 more]                 │
├──────────────────────────────────────────────────────────────────┤
│ ✅ Same-Day   •   ⏳ Short-Term   •   ✅ Long-Term         │
├──────────────────────────────────────────────────────────────────┤
│ $65.00 /hr                               ┌──────────────────────┐│
│ All-Inclusive Rate                       │     View Profile     ││
│                                          └──────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

**CARD 2: Search-Filtered State (Matched on Primary Role)**
*Search term matches Primary Role criteria (e.g., Sector: Residential, Credential: OSHA 30).*
```text
┌──────────────────────────────────────────────────────────────────┐
│ [Photo 56]   Marcus D.                                           │
│              Master Plumber • 10 yrs                             │
│              📍 Rochester, MN                                     │
├──────────────────────────────────────────────────────────────────┤
│ ⭐ 4.9 (14 reviews)   •   6 Shifts           [📅 View Calendar]   │
├──────────────────────────────────────────────────────────────────┤
│ ★ Residential (4 yrs) • New Construction (6 yrs)                 │
├──────────────────────────────────────────────────────────────────┤
│ SPECIALTIES                                                      │
│ [○ Sewer & Water]  [○ Drain Tech]  [+3 more]                     │
├──────────────────────────────────────────────────────────────────┤
│ MATCHED CREDENTIALS (Front-Loaded)                               │
│ ★[🛡️ OSHA 30]  [🛡️ MN Master Plumber]  [+2 more]                  │
├──────────────────────────────────────────────────────────────────┤
│ SECONDARY ROLES (Fixed Height Slot)                              │
│ ↳ Framing Carpenter (Carpentry) • 1 yr                           │
│ ↳ Concrete Finisher (Concrete) • 2 yrs [+1 more]                 │
├──────────────────────────────────────────────────────────────────┤
│ ✅ Same-Day   •   <s>⏳ Short-Term</s>   •   ✅ Long-Term         │
├──────────────────────────────────────────────────────────────────┤
│ $65.00 /hr                               ┌──────────────────────┐│
│ All-Inclusive Rate                       │     View Profile     ││
│                                          └──────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

**CARD 3: Search-Filtered State (Matched on Secondary Role)**
*Searcher looks for "Framing Carpenter", causing the Secondary Role to swap into the Primary display slot.*
```text
┌──────────────────────────────────────────────────────────────────┐
│ [Photo 56]   Marcus D.                                           │
│              Framing Carpenter (Secondary)                       │
│              📍 Rochester, MN                                     │
├──────────────────────────────────────────────────────────────────┤
│ ⭐ 4.9 (14 reviews)   •   6 Shifts           [📅 View Calendar]   │
├──────────────────────────────────────────────────────────────────┤
│ ★ Residential (4 yrs)  •   ★ New Construction (6 yrs)            │
├──────────────────────────────────────────────────────────────────┤
│ MATCHED SPECIALTIES (Front-Loaded)                               │
│ ★[○ Wood Stud Framing]  ★[○ Pre-Fab Walls]                       │
├──────────────────────────────────────────────────────────────────┤
│ MATCHED CREDENTIALS (Secondary Role)                             │
│ ★[🛡️ OSHA 10]  [🛡️ Fall Protection]                               │
├──────────────────────────────────────────────────────────────────┤
│ PRIMARY ROLE (Fixed Height Slot)                                 │
│ ↳ Master Plumber (Plumbing) • 10 yrs                             │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│ ✅ Same-Day   •   <s>⏳ Short-Term</s>   •   ✅ Long-Term         │
├──────────────────────────────────────────────────────────────────┤
│ $65.00 /hr                               ┌──────────────────────┐│
│ All-Inclusive Rate                       │     View Profile     ││
│                                          └──────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

### 5.2 Quick Calendar Popover
A lightweight floating popover anchored to the `[📅 View Calendar]` button. Because partial-day bookings block the worker for the entire day, this calendar is **strictly binary** (Available vs. Booked/Off).

```text
                  ┌───────────────────────────────┐
                  │ September 2026            [✕] │
                  ├───────────────────────────────┤
                  │  Mo  Tu  We  Th  Fr  Sa  Su   │
                  │   1   2  [3] [4] [5]  6   7   │
                  │   8   9  10  11  12  13  14   │
                  │  15  16  17  18  19  20  21   │
                  ├───────────────────────────────┤
                  │ ⚪ Available    ✖️ Booked/Off │
                  └───────▲───────────────────────┘
                          │ (Anchored to 📅 icon)
```

### 5.3 Worker Profile Modal (Desktop)
**Split-Pane Modal (1024px+):** Left 60% is for Vetting; Right 40% is the Sticky Booking Rail.

```text
┌────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ 👤 WORKER PROFILE                                                                                      [✕] │
├────────────────────────────────────────────────────────────────────────┬───────────────────────────────────┤
│ [Photo 64]  Marcus D.                                                  │ 💵 BOOK THIS WORKER               │
│             Master Plumber • Rochester, MN                             ├───────────────────────────────────┤
│             ⭐ 4.9 (14 reviews) • 6 completed shifts                    │ Rate: $65.00 / hr (All-Inclusive) │
├────────────────────────────────────────────────────────────────────────┤                                   │
│  [ ROLES & SPECIALTIES ]    [ CREDENTIALS (5) ]    [ REVIEWS ]         │ 1. Select Booking Role:           │
├────────────────────────────────────────────────────────────────────────┤ [ Primary: Master Plumber      ▼] │
│                                                                        │                                   │
│ ⭐ PRIMARY ROLE: Master Plumber (10 Years Exp)                          │ 2. Shift Details:                 │
│ ────────────────────────────────────────────────────────────────────── │ Start Time:    [ 07:00 AM ▼ ]     │
│ • Sectors: Commercial (6 yrs), Residential (4 years)                   │ Shift Length:  [ 8 Hours  ▼ ]     │
│ • Project Types: Remodeling/Retrofit (5 yrs), New Construction (5 yrs) │ *(Options restrict based on min  │
│                                                                        │  billable hours rule)*            │
│ Specialties:                                                           │                                   │
│ [○ Sewer & Water Service]  [○ Drain Technician]  [○ Pipefitter]        │ 3. Select Shift Dates:            │
│ [○ Medical Gas Piping]     [○ Residential Service]                     │ ┌───────────────────────────────┐ │
│                                                                        │ │       SEPTEMBER 2026          │ │
│ ────────────────────────────────────────────────────────────────────── │ │  Mo  Tu  We  Th  Fr  Sa  Su   │ │
│ 🔄 SECONDARY ROLES (1)                                                 │ │   1   2  [3] [4] [5]  6   7   │ │
│ ↳ Framing Carpenter (Carpentry Trade) — 1 Year Exp                     │ └───────────────────────────────┘ │
│                                                                        │ Selected: Sep 3, Sep 4, Sep 5     │
│                                                                        │                                   │
│                                                                        │ 4. Shift & Cost Summary:          │
│                                                                        │ • Selected Shifts: 3 Days         │
│                                                                        │ • Shift Length: 8 Hours/Day       │
│                                                                        │ • Estimated Total: $1,560.00      │
│                                                                        ├───────────────────────────────────┤
│                                                                        │ ┌───────────────────────────────┐ │
│                                                                        │ │    🛒 ADD TO BOOKING CART     │ │
│                                                                        │ └───────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┴───────────────────────────────────┘
```
**Dynamic Booking Constraints:**
*   **Short-Term:** The `Shift Length` dropdown dynamically restricts options based on the Lender's `minimum_billable_hours` (e.g., if set to 6, dropdown shows 6, 7, 8 hours). Total = `(Shift Length * Hourly Rate) * Days`.
*   **Long-Term:** The day-picker calendar is hidden. Replaced by a single `Start Date` picker. UI warns Borrower of any existing pre-booked single days they must accommodate. Total locks to a 40-hour weekly baseline.

### 5.4 Worker Profile Modal (Mobile)
Mobile splits the process to prevent accidental clicks. The profile opens full-screen for Vetting. When the user taps **[ BOOK WORKER ]** in the header, an overlay slides up, trapping the scroll.

```text
┌──────────────────────────────────────┐
│ [← Back to Profile]      [✕ Cancel]  │
├──────────────────────────────────────┤
│ 💵 BOOK MARCUS D.                    │
│ Rate: $65.00 / hr (All-Inclusive)    │
├──────────────────────────────────────┤
│ 1. Select Booking Role:              │
│ [ Primary: Master Plumber          ▼]│
├──────────────────────────────────────┤
│ 2. Shift Details:                    │
│ Start Time:    [ 07:00 AM ▼ ]        │
│ Shift Length:  [ 8 Hours  ▼ ]        │
├──────────────────────────────────────┤
│ 3. Select Shift Dates:               │
│ ┌──────────────────────────────────┐ │
│ │          SEPTEMBER 2026          │ │
│ │  Mo  Tu  We  Th  Fr  Sa  Su      │ │
│ │   1   2  [3] [4] [5]  6   7      │ │
│ └──────────────────────────────────┘ │
│ Selected: Sep 3, Sep 4, Sep 5        │
├──────────────────────────────────────┤
│ 4. Shift & Cost Summary:             │
│ • 3 Days @ 8 Hrs/Day                 │
│ • Estimated Total: $1,560.00         │
├──────────────────────────────────────┤
│ ┌──────────────────────────────────┐ │
│ │     🛒 ADD TO BOOKING CART       │ │
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
```

---

## 6. INSURANCE & COMPLIANCE ENGINE

### 📸 Platform Screenshot — Settings → Insurance

![SmartBench Settings Insurance tab showing three active insurance policies: CGL (Travelers Group, Active & Verified, Blanket AI), Auto Liability (Midwest Mutual, Active & Verified), and Workers Compensation (Active & Verified) with expiration dates and PDF view links](/Users/apple/.gemini/antigravity-ide/brain/da18ddb2-092f-41fb-a9c6-4660c0843786/insurance_tab_1788343793369.png)

*Screenshot taken from `http://localhost:3000/app/settings?tab=Insurance` — All three required coverages are tracked: Commercial General Liability, Commercial Automobile Liability, and Workers' Compensation. Each shows carrier, policy number, expiration, AI coverage type, and PDF link.*


### Insurance & Compliance Verification
SmartBench requires that all participating companies maintain three active insurance coverages: 
1. **Commercial General Liability (CGL)**
2. **Workers' Compensation & Employer's Liability**
3. **Commercial Automobile Liability**

### NOTES FROM PETER - ON `SETTINGS > INSURANCE` PAGE
Wwe need to change the way this page works a little. 
First, The platform also must track Automobile Liability Insurance.
Second, all three insurances can be represented on one PDF. This is called an `ACORD 25` document which is an industry standard.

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
* **Blanket vs. Fallback System:** By default, companies with **Blanket** endorsements get unrestricted marketplace access. Companies whose carriers do not offer blanket riders operate in Fallback Mode (requiring an individual ACORD certificate uploaded per counterparty prior to booking confirmation, unless the Lender has enabled the Fallback Mode Grace Period, which allows the upload to be deferred until prior to the start of the shift).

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

---

## 7. BOOKING CHECKOUT, SLA ROUTING & 3-PARTY APPROVAL

Here is how the checkout process needs to work when booking a worker:
1) In Marketplace, private detils are not shown
2) During Checkout, the Borrowing Contractor gets to see the private details (company name, worker name, insurance, licenses, certificates, etc)
3) After having access to the private details, the Borrowing Contractor has to approve them.
4) At this point, Stripe processes an **Authorization Hold** and notification SLA Engine fires (Notifying Lending Company Admin(s) + Delegate + Worker concurrently).
5) Next, the Lending Contractor and the Employee each need to authorize this Booking.
	a) Lending Contractor: There are two things the Lending Contractor will be looking at and must approve:
		1) The Borrowing Contractor's insurance, licenses, workers comp, etc.
		2) The overall details of the booking like what employee, what days and time, etc.
		*Note:* By default, this is a single, combined approval in the application. However, if the Borrowing Contractor utilizes the "Fallback Mode Grace Period" (deferring an insurance document), this splits into a two-stage approval workflow (approving the booking details first to secure the SLA, and verifying the missing insurance document later before clock-in).
	b) Employee: They just approve the Booking as a whole after seeing the details such as dates, location, shift times, etc. The Employee should not see anything related to the hourly rate or the price of the booking. They just need to provide approval, through the app, that they agree to each booking.
	c) There are instances that two business partners are 50-50 owners, or three are 33-33-33 owners, and they all offer their services in the marketplace. Each of these users should be able to authorize on behalf of the company and authorize on behalf of themselves (2 of the 3 required approvals), as they are involved in the three party agreement. In other words, the authority to accept on behalf of the company should be able to be assigned to multiple users (whomever teh ADMIN sees fit). If one person ends up being the worker, and is also authorized to approve on behalf of the company, then this one user can provide two approval (company, employee)
6) There are two different SLA timers for the lending-side approval process (Note: This timer applies to the combined approvals of BOTH the Lending Contractor AND the Employee. Both must approve before the timer expires, strictly during the Lending Company's active Business Hours):
	a) Same-Day: 30 minutes to confirm the booking.
	b) Short-Term & Long-Term: 60 minutes to confirm the booking.
	c)**IMPORTANT NOTE:** A short-term or long-term booking can combine with the emergency access of the same-day and the requirement would still be 30 minutes due to the rush nature of the same-day booking
7) Upon Approval, the cost of the booking is processed through Stripe and the money is held by Stripe in "escrow".
8) All three parties are notified when the booking is finalized.








### 7.2 Company Approval Verification Modal (Admin / Delegate View)
*This modal adapts the 3-policy logic agreed upon, presented to whoever holds the Company Approval authority.*

```text
┌─────────────────────────────────────────────────────────────────┐
│ 🚨 URGENT SAME-DAY START: LONG-TERM PLACEMENT                   │
├─────────────────────────────────────────────────────────────────┤
│ Host Employer: Benchmark Builders LLC                           │
│ Day 1 Start: Today (Commute Buffer Applied: Earliest 10:00 AM)  │
│ Recall Protection: 3-Business-Day Owner Recall Active           │
├─────────────────────────────────────────────────────────────────┤
│ ADMINISTRATIVE INSURANCE VERIFICATION:                          │
│ [✔] 1. CGL: ACTIVE | $2M Agg / $1M Occur | Blanket AI Included  │
│ [✔] 2. Workers' Comp: ACTIVE | Statutory Limits | Blanket AEE   │
│ [✔] 3. Auto Liability: ACTIVE | $1M CSL | Blanket AI Included   │
├─────────────────────────────────────────────────────────────────┤
│ [ View Uploaded ACORD 25 & Policy PDFs ]                        │
│                                                                 │
│ [X] I confirm that I have reviewed the insurance fields above   │
│     against the attached PDFs and accept this booking's terms.  │
│                                                                 │
│ [ VERIFY & ACCEPT DISPATCH (T-22:45 Remaining) ]                │
└─────────────────────────────────────────────────────────────────┘
```

### 7.3 SLA Timers & Quiet Hours Supremacy
*   **Standard (1-Hour SLA):** Future date during Business Hours.
    *   T=0: Push/SMS $\rightarrow$ T+30: Push/SMS $\rightarrow$ T+50: IVR Calls $\rightarrow$ T+60: Auto-Cancel.
*   **Same-Day Emergency (30-Minute SLA):** Same calendar day, OR after business hours for next morning.
    *   T=0: Push/SMS $\rightarrow$ T+10: Push/SMS $\rightarrow$ T+20: IVR Calls $\rightarrow$ T+30: Auto-Cancel.
*   **Quiet Hours:** If booked at 5:00 AM, but Lender opens at 7:00 AM, the SLA clock strictly pauses until 7:00 AM. `Earliest Start Time = 7:00 AM + SLA Time + same_day_notice_time`.
*   **Penalties:** The SLA timer only stops when both the Company Admin (or delegated authority) AND the Worker have approved the booking. If the SLA times out because either party failed to respond in time, the Borrower is 100% refunded, the worker is marked is_available = FALSE for the day, and 1 Strike is logged to the Lender (even if the Worker was the bottleneck). 3 Strikes = Admin suspension.
*   **Gamification (Worker Profile):** Displays "Average Response Time" (ART) and % Reliability Score based on these SLA responses.

---

### 7.4 Fallback Grace Period & Two-Stage Approval
If a Borrowing Company utilizes the "Fallback Mode Grace Period" and defers an insurance upload, the standard 30/60-minute SLA timer still strictly applies to checkout. The Lending Company and Worker must still approve the booking details (dates, roles, shift times) and any insurance documents that were provided within that SLA window.
Once the Borrowing Company uploads the missing insurance document (which must occur prior to the start of the shift), a **secondary approval workflow** triggers. The Lending Company Admin/Delegate is notified and must explicitly verify and approve this final document before the Worker is permitted to clock in.


## 8. Hired Role/Specialty
During a Marketplace Search, a potential borrowing company can look for workers based on the following criteria:
1) Role/Specialties
2) Sector: (Commercial, Residential, Industrial)
3) Project Type: [New Construction, Remodeling (Retrofit)]
4) Certifications
and more ...

During the Checkout Process, I need the Borrowing Contractor to identify the following details about the project the worker is being hired for. This is a requirement of the Secondment agreement and defines the scope of work the worker will be used for. Only options the Worker has selected in their MY PROFILE page should be available to be chosen by the Borrowing Contractor at checkout. (Developer Note: The Sector and Project Type dropdowns must be added to the Worker Profile Modal UI during checkout, as they are required variables for the executed Work Order).
1) Role/Specialty: They must select at lest one Role/Specialty combination. (from employee profile)
2) Sector: They must identify one of the following (Commercial, Residential, Industrial) (from employee profile)
3) Project Type: They must identify one of the following [New Construction, Remodeling (Retrofit)] (from employee profile)

In addition, these three details need to be variables available in the User Agreement that is produced for each booking and must be signed (digitally accepted) by all three parties involved. Refer to teh Agreements section above for more details.



---

## 9. BILLING & FINANCIAL ARCHITECTURE (Stripe Connect)

Funds are securely captured and held in **Stripe Platform Balance Escrow**. SmartBench executes `stripe.transfers.create()` to pay Lenders based on approved daily timesheets. 

### 9.1 Payout Schedule: Daily Milestones (All Bookings)
At the end of every daily shift, the Borrower supervisor has a 4-hour window to approve the shift via the UI. Once approved (or upon the 4-hour timeout auto-approval), the backend executes a payout for that single day's payload to the Lender's Stripe Connected Account.

### 9.2 The Wednesday Rule (Long-Term Billings)
For continuous Long-Term bookings, the Borrower's card is automatically charged every **Wednesday at 10:00 AM (Project Timezone)** for the *upcoming* work week.
*   **Calculation:** 40 × All-Inclusive Billing Rate.
*   These funds are held in Escrow and paid out to the Lender daily as timesheets clear.

### 9.3 Long-Term Bookings & 40-Hour Guarantee (Pay Floor)

#### Billing (Wednesday Rule)

Every Wednesday at **10:00 AM, Project Timezone**, charge the upcoming week as:

40 × `All-Inclusive Billing Rate`
(Note for Developer: The "All-Inclusive Rate" displayed on the Worker UI cards in the Marketplace already includes the 30% SmartBench service fee).

`All-Inclusive Billing Rate` = `Marketplace Hourly Rate` + (`Marketplace Hourly Rate` * 30% SmartBench Service Fee)
`Marketplace Hourly Rate` = `Employee Hourly Rate` + `Labor Burden` + `Company Markup`
(The Wage, Burden, and Markup are set by the Lending Company Admin).


#### 1. The 40-Hour Guarantee Policy (The "Pay Floor")
Your policy is codified primarily in the **Long Term Booking SLA** (Section 6) and the **Secondment Work Order** (Section 7.1). 

* **Pay Floor, Not a Pay Ceiling:** The Borrowing Company is financially obligated to pay for a minimum of 40 hours of labor per week, **regardless of the actual hours of work available or performed**. If the worker works *more* than 40 hours, overtime is billed separately on top of this guarantee.
* **Borrower Inefficiencies Do Not Reduce the Guarantee:** If the worker works only 25 hours in a week because the Borrower had a reduced scope of work, scheduling errors, or a shortage of materials, the Borrower *still pays the full 40-hour flat rate* (SLA Section 6.4).

#### 2. Factors That Can Limit or Reduce the 40-Hour Guarantee
There are exactly four mechanisms in your legal framework that can reduce or terminate this 40-hour financial obligation:

##### A. Excusable Weather Downtime & Acts of God
You have a specific carve-out for weather, but it requires strict compliance from the Borrower:
* **The Rule:** If severe weather or another "Act of God" makes work physically impossible or unsafe, and the Borrowing Company *formally closes the job site*, the 40-hour guarantee can be reduced. 
* **The Reduction:** The guarantee is reduced by the number of scheduled shift hours for that specific day (e.g., 6 or 8 hours) for each full day of Weather Delay, or a proportionate number of hours for a partial day.
* **The Requirement:** The Borrower must promptly record a "Weather Delay" through the SmartBench platform. 
* **The Disclaimer:** The SLA explicitly states this exception is *strictly limited* to weather/Acts of God and **does not** apply to delays caused by a shortage of materials, a change in project scope, or any other cause within the Borrowing Company’s control.

##### B. Lender-Initiated Recall Notice
The Lending Company retains a statutory right to recall their Worker at any time by issuing a **Recall Notice** with a minimum of 3 full business days' notice. 
* Once the 3-day notice period ends, the Borrower's 40-hour weekly pay obligation ends going forward.
* If the Borrower has already prepaid for days beyond that recall date via the Wednesday Rule, they receive a 100% refund for those unearned future days.

##### C. General Booking Termination / Contract Buyout
If the Borrowing Company wants to end the Long-Term Booking, they must provide 3 full business days' notice. The Worker finishes out the 3 days, and the 40-hour guarantee applies proportionately through the end of the notice period.

##### D. Employee Inefficiencies
If the worker is sick, arrives late, or fails to attend a shift of a long-term booking, these missed hours are deducted from the 40-hour guarantee. The platform must provide a "Report As Sick" toggle next to the "Clock In" function on the Timeclock page for the Employee. Additionally, the Borrowing Company's Supervisor UI must include a "Mark Worker as No-Show" toggle on their daily timesheet approval screen. If either of these are triggered, the platform mathematically reduces the Borrower's payable hours for that week.

