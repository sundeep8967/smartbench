# PRD: Breaks & Lunch Policy Management

**Document ID:** PRD-BREAK-LUNCH-001  
**Category:** PRD / Company Policies & Compliance  
**Last Updated:** August 2026  
**Status:** Implemented  

---

## 1. Executive Summary

This document specifies the data model, time-tracking administration, multi-break configuration, and user experience for **Breaks & Lunch Policies** in SmartBench. 

Lending companies must have granular control over rest periods, statutory meal periods, tracking methods (manual clock-in/out vs. auto-deduction), conditional waivers, and marketplace disclosures for borrowing contractors.

---

## 2. The Data Model

The break and lunch policy architecture handles *how* time is tracked (Administration) and *what consequences apply* if a break is missed or waived (Compensation Consequence).

### Table 1: `BreakPolicy` (The Policy Container)
Holds high-level settings and dictates how time is tracked for billing and payroll.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key |
| `company_id` | UUID | Foreign Key to Lending Company |
| `name` | String | e.g. "Standard Company Policy", "California Warehouse" |
| `is_default` | Boolean | If true, automatically applied to new shifts |
| `applies_to` | Enum | `ALL`, `SPECIFIC_ROLES`, `CUSTOM` |
| `time_tracking_method` | Enum | `MANUAL_CLOCK_OUT`, `AUTO_DEDUCT`, `SELF_REPORT` |
| `active` | Boolean | Soft delete / archive toggle |

---

### Table 2: `BreakRule` (Individual Breaks & Consequences)
Holds granular break rules for rest and meal periods.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key |
| `policy_id` | UUID | Foreign Key to `BreakPolicy` |
| `sort_order` | Integer | Execution/display order (1, 2, 3...) |
| `break_type` | Enum | `MEAL`, `REST`, `CUSTOM` |
| `duration_minutes` | Integer | 10, 15, 20, 30, 45, 60 minutes |
| `is_paid` | Boolean | `true` for paid rest breaks, `false` for unpaid meals |
| `trigger_type` | Enum | `AFTER_HOURS`, `BEFORE_HOUR`, `MIDPOINT`, `FIXED_TIME` |
| `trigger_value_hours` | Decimal (Nullable) | e.g. 2.0 or 5.0 (shift hour threshold) |
| `trigger_value_time` | Time (Nullable) | e.g. 12:00:00 (clock time trigger) |
| `is_mandatory` | Boolean | Statutory requirement indicator |
| `is_duty_free` | Boolean | FLSA requirement: completely relieved of duty |
| `is_waivable` | Boolean | Can employee mutually waive this break? |
| `waiver_max_shift_hours` | Decimal (Nullable) | Waivable *only if* shift duration is $\le$ X hours |
| `if_missed_action` | Enum (Nullable) | `PAY_REGULAR_TIME`, `REQUIRE_RESCHEDULE`, `PREMIUM_PENALTY_PAY` |

---

### Table 3: `PolicyInstruction` (Marketplace Communications)
Communicates requirements to the borrowing contractor and the worker.

| Field | Type | Description |
| :--- | :--- | :--- |
| `policy_id` | UUID | Foreign Key to `BreakPolicy` |
| `employee_notes` | Text (Nullable) | Displayed on worker mobile app (e.g. "Take lunch in break room") |
| `borrower_notes` | Text (Nullable) | Visible on host marketplace listing & dispatch instructions |

---

## 3. Marketplace & Shift Connection

Bookings reference the active `break_policy_id`. When a borrowing company books a shift:
1. Rules and time-tracking methods automatically govern mobile punch rules and timesheet calculations.
2. The auto-generated policy summary and borrower instructions display publicly on job listings.

---

## 4. UI / UX Design & Screen Specifications

### Screen 1: The Breaks & Lunch Tab Dashboard
Dedicated tab in Company Settings (`/app/settings?tab=Breaks%20%26%20Lunch`) displaying active policies, quick template loader, and rule summaries.

### Screen 2: Template Selection Modal
Pre-configures standard compliance baselines:
* **Standard Federal / Basic:** 1x 30-min unpaid meal, 2x 15-min paid rest breaks.
* **California Strict Compliance:** 2x 10-min paid rests, 1x 30-min meal before hour 5, waivable on shifts $\le$ 6h, 1-hour premium pay penalty if missed.
* **Custom / Blank:** Configured from scratch.

### Screen 3: Policy Editor with Live Shift Simulator
* **Left Column:** Break rule builder list with edit/delete actions, timing badges, and borrower instruction textarea.
* **Right Column:** Interactive shift duration simulator (6.0h, 8.0h, 8.5h, 10.0h) with graphical visual timeline bar and auto-generated worker summary list.

### Screen 4: Add / Edit Break Rule Modal
Granular configuration modal with:
* Break Type (`REST`, `MEAL`, `CUSTOM`), Duration, and Compensation (`Paid` vs `Unpaid`).
* Timing Trigger (`AFTER_HOURS`, `BEFORE_HOUR`, `MIDPOINT`).
* Collapsible **Advanced Compliance & Exceptions** section (Duty-free, Conditional waiver threshold, and Missed penalty consequence).
