# Developer Brief: Worker Credential Taxonomy — Revised Structure

**Document Version:** 1.0
**Status:** Approved for Implementation
**Audience:** Development Team
**Context:** This brief amends the existing Worker Profile specification (`Catalog-continued.md v3.0`). The app is already in active development. This document describes only the changes to make — do not rebuild anything that is not mentioned here.

---

## Background & Why This Change Is Needed

The original specification defined **3 credential buckets** in the worker profile (Tab 3):

1. State & Municipal Licenses
2. Trade Certifications
3. Safety Cards

After review, this structure has two problems:

1. **"Safety Cards" is too narrow a label.** It was intended to capture completion-based training credentials (OSHA 10, Flagger, MEWP Operator Training, etc.), but the name implies only safety-specific items. Many credentials in this bucket are trade-completion certificates unrelated to safety (e.g., CERTA Torch Applicator, EPA RRP Certified Renovator).

2. **A fourth class of credentials was missing entirely.** There is a real class of credentials called **Employer Designations** (e.g., Excavation Competent Person, Fall Protection Competent Person, Scaffold Competent Person). These are different from certifications — they are internal authorizations issued by an employer. They are important experience signals for borrowing contractors, but they are **not portable** — a borrowing contractor cannot rely on a designation issued by a different employer. This distinction must be surfaced in the UI.

---

## The Change: Tab 3 Now Has 5 Sections (Not 3)

### Before (Original Spec)

```
Tab 3: CREDENTIALS
  Section 1: State & Municipal Licenses
  Section 2: Trade Certifications
  Section 3: Safety Cards         ← too narrow; catches everything
```

### After (This Brief)

```
Tab 3: CREDENTIALS
  Section 1: State & Municipal Licenses      ← unchanged
  Section 2: Trade Certifications            ← unchanged
  Section 3: Training Certificates           ← renamed from "Safety Cards" + scope clarified
  Section 4: Equipment Experience            ← unchanged
  Section 5: Employer Designations           ← NEW section
```

---

## Section-by-Section Specifications

---

### Section 1: State & Municipal Licenses *(No change)*

**What goes here:** Government-issued licenses required to legally perform a scope of work. These are portable — the worker holds them regardless of employer.

**Examples:**
- MN Journeyworker Plumber License
- MN Class A Journeyworker Electrician License
- WI Journeyman Plumber License
- Commercial Driver's License (CDL) Class A / Class B
- MN Asbestos Worker Certification (MDH)
- WI Lead Abatement Worker (DHS)

**Data fields per license entry:**
- State (dropdown)
- License Type (typeahead, filtered to master dictionary)
- License Number
- Expiration Date
- Document Upload (image/PDF)
- Verified flag (admin-set)

---

### Section 2: Trade Certifications *(No change to structure, scope clarification added)*

**What goes here:** Credentials issued by a recognized third-party organization based on a formal exam or accredited training program. These are nationally portable — the card belongs to the individual worker, not their employer.

> **Important scope note for developers:** NCCCO-issued machine certifications (e.g., NCCCO Certified Rigger Level I, NCCCO Mobile Crane Operator Certification, NCCCO Telehandler Operator Certification) belong in **this section**, NOT in the Equipment section. They are nationally portable exam-based credentials issued by a third party. The Equipment section is reserved for machine operating experience that does NOT carry a third-party exam cert.

**Examples:**
- EPA Section 608 Universal (HVAC refrigerant handling)
- NCCCO Certified Rigger Level I / Level II
- NCCCO Certified Signalperson
- NCCCO Mobile Crane Operator
- ACI Concrete Flatwork Finisher
- NABCEP PV Installation Professional
- CTI Certified Tile Installer
- NWFA Certified Installer (hardwood flooring)
- NRCA ProCertified® Installer credentials
- AWS Certified Welder

**Data fields per certification entry:**
- Certification Name (typeahead, filtered to master dictionary)
- Certifying Organization
- Certificate Number
- Expiration Date
- Document Upload (image/PDF)
- Verified flag (admin-set)

---

### Section 3: Training Certificates *(Renamed from "Safety Cards" — scope clarified)*

**What goes here:** Credentials earned by completing a training course or program. These are issued by training providers, industry associations, or under OSHA's Outreach Training Program. They are completion-based (not exam-scored like Section 2), and many are DOL-tracked cards. These are portable — the worker takes their card with them.

> **This is the renamed "Safety Cards" section.** The new name "Training Certificates" better reflects the full scope. Not everything in this section is a safety item — include all completion-based credentials here.

**Examples:**
- OSHA 10-Hour Construction Outreach Training
- OSHA 30-Hour Construction Outreach Training
- American Red Cross Adult First Aid CPR AED
- AHA Heartsaver First Aid CPR AED
- ATSSA Flagger Certification
- MnDOT-Qualified Flagger Training
- MEWP Operator Training (ANSI/SAIA A92.24) *(employer-issued card — see note below)*
- Powered Industrial Truck (Forklift) Operator *(employer-issued card — see note below)*
- Telehandler Operator Training *(employer-issued card — see note below)*
- CERTA Certified Roofing Torch Applicator
- EPA Lead Renovation, Repair and Painting (RRP) — Certified Renovator
- 40-Hour HAZWOPER General Site Worker
- 24-Hour HAZWOPER Occasional Site Worker
- Firestop Instructional Training (FIT)

> **Note on MEWP / Forklift / Telehandler:** These machines have both an employer-issued training card (which goes in this section) AND an operating experience record (which also goes in Section 4: Equipment Experience). A worker may have both — a card and years of experience. They are not duplicates; capture both independently.

**Data fields per training certificate entry:**
- Training/Certificate Name (typeahead, filtered to master dictionary)
- Issuing Body / Training Provider
- Issue Date (no expiration required — some cards are indefinite)
- Expiration Date (optional — some cards expire, e.g., First Aid CPR = 2 years)
- Card / Certificate Photo Upload
- Verified flag (admin-set)

---

### Section 4: Equipment Experience *(No change to position — scope clarification added)*

**What goes here:** Machines and heavy equipment that a worker has operating experience with, regardless of whether they hold a formal certification card for it. This captures hands-on experience as its own signal separate from paperwork.

> **Key rule:** If the machine has an NCCCO or NCCER exam-based certification (e.g., NCCCO Mobile Crane Operator), that credential belongs in **Section 2 (Trade Certifications)**. The Equipment section is for experience records — with or without a card attached. Many machines (Skid Steer, Mini-Excavator, Bulldozer, Grader) are operated by experience alone with no national cert program.

**Examples of equipment to list here:**
- Skid Steer Loader
- Mini-Excavator
- Compact Track Loader
- Bulldozer / Dozer
- Motor Grader
- MEWP Scissor Lift *(experience record; card if employer-issued goes in Section 3)*
- MEWP Boom Lift
- Telehandler / Rough Terrain Forklift *(experience record; card in Section 3 if held)*
- Forklift *(experience record; card in Section 3 if held)*

**Data fields per equipment entry:**
- Machine Name (typeahead, filtered to master dictionary)
- Operating Experience: `[ X ] Years` (integer)
- Operator Card Upload (optional — mark clearly as optional; not all machines have a card)
- Verified flag (admin-set, only relevant when a card is attached)

> **UX note:** The card upload field should be clearly marked as optional. The UI should not imply a card is required — many machines have no formal card. A record with years of experience and no card is valid and complete.

---

### Section 5: Employer Designations *(NEW section)*

**What goes here:** Safety roles and authorizations that a worker's employer has formally assigned to them under OSHA regulations. These are NOT third-party certifications — they are an employer's internal documentation that they have trained and appointed a specific worker to a designated safety role on their jobsite.

> **⚠️ Critical display requirement:** This section MUST display a clear, permanent disclaimer to both the worker filling out their profile AND to borrowing contractors viewing the profile. The disclaimer should read:
>
> *"Employer designations are not portable certifications. They indicate that a worker has been trained and appointed to this role by their current employer. A borrowing contractor must independently re-designate and re-authorize this worker for any safety-critical roles on their own jobsite before work begins."*

**Why include it at all?** Even though designations are not portable, they are a strong experience signal. A borrowing contractor benefits from knowing that a worker has previously been designated as a Confined Space Entry Supervisor — it tells them this worker has that depth of training and experience, even if they must formally re-designate them.

**Examples:**
- Fall Protection Competent Person (29 CFR 1926.502)
- Excavation & Trenching Competent Person (29 CFR 1926 Subpart P)
- Scaffold Competent Person (29 CFR 1926.454)
- Permit-Required Confined Space Entry Supervisor
- Silica Competent Person (29 CFR 1926.1153)
- Lockout/Tagout Authorized Employee

**Data fields per designation entry:**
- Designation Title (typeahead, filtered to master dictionary)
- Appointing Employer (text — name of the company that issued the designation)
- Date Authorized
- No document upload required (these are rarely issued as a physical card)

---

## Updated Tab 3 UI Wireframe

```
┌────────────────────────────────────────────────────────────────────────┐
│  TAB 3: CREDENTIALS                                                    │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  🏛️  1. STATE & MUNICIPAL LICENSES             [ + Add License ]       │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ 📄 Minnesota Journeyworker Plumber License                       │  │
│  │    Lic #: PJ-0849201  |  Exp: Dec 2027  |  [ View Doc ] ✓ Verif │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  📜  2. TRADE CERTIFICATIONS              [ + Add Trade Cert ]         │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ 📄 EPA Section 608 Universal                                     │  │
│  │    Cert #: EPA-992104  |  Issued: National  | [ View Doc ] ✓ Verif│ │
│  │ 📄 NCCCO Certified Rigger Level I                                │  │
│  │    Cert #: RIG-04812  |  Exp: Jun 2028  | [ View Doc ] ✓ Verified│  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  🎓  3. TRAINING CERTIFICATES         [ + Add Training Certificate ]   │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ 📄 OSHA 10-Hour Construction Outreach Training                   │  │
│  │    Card #: 36-0091823  |  Issued: Mar 2023  | [ View Doc ] ✓ Verif│ │
│  │ 📄 MEWP Operator Training (ANSI/SAIA A92.24)                    │  │
│  │    Issued By: Apex Structural LLC  |  Date: Jan 2024  | [ View Doc]│ │
│  │ 📄 ATSSA Flagger Certification                                   │  │
│  │    Issued By: ATSSA  |  Date: Aug 2022  | [ View Doc ]           │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  🚜  4. EQUIPMENT EXPERIENCE                  [ + Add Equipment ]      │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ 🚜 MEWP Scissor Lift                                             │  │
│  │    Operating Exp: [ 4 ] Years  |  Card: [ View Doc ] ✓ Verified  │  │
│  │ 🚜 Skid Steer Loader                                             │  │
│  │    Operating Exp: [ 2 ] Years  |  Card: [ Not Attached — Optional]│  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  🔰  5. EMPLOYER DESIGNATIONS          [ + Add Employer Designation ]  │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ ⚠️  These are experience indicators, not portable credentials.    │  │
│  │     Borrowing contractors must re-designate independently.        │  │
│  │                                                                  │  │
│  │ 🔰 Fall Protection Competent Person (29 CFR 1926.502)            │  │
│  │    Appointed by: Apex Structural LLC  |  Since: Feb 2022         │  │
│  │ 🔰 Excavation & Trenching Competent Person                       │  │
│  │    Appointed by: Apex Structural LLC  |  Since: Jun 2023         │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  --------------------------------------------------------------------  │
│  [                                                  SAVE & CONTINUE ➔] │
└────────────────────────────────────────────────────────────────────────┘
```

---

## What Changes in the Search / Marketplace

The marketplace search sidebar (Filter Panel) and worker result cards should reflect the updated 5-section structure.

### Filter Panel (Section 6: Credentials)

The credentials filter should now offer 5 distinct sub-sections matching the worker profile:

```
6. CREDENTIALS
  LICENSES
    [x] MN Journeyworker Plumber
    [ ] CDL Class A
  TRADE CERTIFICATIONS
    [x] NCCCO Rigger Level I
    [ ] EPA 608 Universal
  TRAINING CERTIFICATES
    [x] OSHA 10-Hour Card Attached
    [x] MEWP Operator Training
    [ ] ATSSA Flagger
  EQUIPMENT
    [x] Skid Steer (Min: 2 Yrs)
    [x] MEWP Scissor Lift (Min: 3 Yrs)
  EMPLOYER DESIGNATIONS
    [ ] Fall Protection Competent Person
    [ ] Excavation Competent Person
```

> **Note on filtering by Employer Designations:** When a borrowing contractor filters by an Employer Designation (e.g., "Excavation Competent Person"), the results should display with a small badge or tooltip reminding them that they must re-designate the worker. This is not a blocker for the search — it is an informational note only.

### Worker Result Card (Verified Credentials Section)

The `📜 VERIFIED CREDENTIALS` row in result cards should display credential chips grouped by type, with an icon indicating type:

```
📜 VERIFIED CREDENTIALS:
  [🏛 MN Plumber Lic]  [📜 EPA 608]  [📜 NCCCO Rigger I]
  [🎓 OSHA 10]  [🎓 MEWP Card]  [🔰 Excavation CP ⚠️]
```

The `⚠️` icon on Employer Designation chips should trigger a tooltip: *"Experience indicator only — not a portable certification."*

---

## Dynamic Profile Suggestion Logic (Optional Enhancement)

When a worker selects their Primary Role in Tab 2, Tab 3 should intelligently suggest credentials relevant to that role based on the master taxonomy's Required / Recommended / Suggested mapping.

**Behavior:**
- After a worker saves their Primary Role, Tab 3 displays a **smart prompt banner**:
  > *"Based on your role as a Framing Carpenter, workers typically hold the following credentials. Would you like to add them now?"*
- The banner lists **Required** credentials with a `[ + Add ]` button.
- A secondary list shows **Recommended** credentials.
- Suggested credentials are discoverable through the normal typeahead search only (not surfaced in the banner).
- Workers can dismiss the banner.

**Important:** The `Required / Recommended / Suggested` tier labels are internal data only. Workers never see these tier labels in the UI. The banner copy uses plain language ("workers in this role typically hold…") — it does not show the word "Required" or "Recommended."

---

## Summary of Changes From Original Spec

| Item | Original | Updated |
|---|---|---|
| Number of credential sections | 3 | **5** |
| "Safety Cards" section | Existed | **Renamed to "Training Certificates"** |
| NCCCO machine certs (Rigger, Crane) | Ambiguous — could land in Equipment | **Explicitly in Trade Certifications** |
| MEWP / Forklift training cards | Ambiguous | **In Training Certificates (card); Equipment (experience)** |
| Employer Designations | Missing | **New Section 5 with disclaimer** |
| Equipment card upload | Implied required | **Explicitly optional** |
| Credential filter in search | 3 groups | **5 groups matching profile sections** |
| Employer Designation in search results | N/A | **Displayed with ⚠️ non-portable indicator** |

---

*Brief prepared by: SmartBench Product Team*
*Based on: Catalog-continued.md v3.0 + taxonomy review session Aug 2026*
