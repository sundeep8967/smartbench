

### Part 1: The Updated Data Model

We will add fields to handle *how* the time is tracked (Administration) and *what happens* if a break is skipped/waived (Compensation Consequence).

### Table 1: `BreakPolicy` (The Container)
This table holds the high-level settings and tells the system *how* the time is tracked for billing purposes.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key |
| `company_id` | UUID | Foreign Key to the Lending Company |
| `name` | String | e.g., "Standard 8-Hour Shift", "CA Warehouse" |
| `is_default` | Boolean | If true, automatically applied to new shifts |
| `applies_to` | Enum | `ALL`, `SPECIFIC_ROLES`, `CUSTOM` |
| `time_tracking_method` | Enum | `MANUAL_CLOCK_OUT`, `AUTO_DEDUCT`, `SELF_REPORT` |
| `active` | Boolean | Soft delete / archive toggle |

---

### Table 2: `BreakRule` (The Individual Breaks & Consequences)
This table holds the actual breaks. Every break gets its own row.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key |
| `policy_id` | UUID | Foreign Key to `BreakPolicy` |
| `sort_order` | Integer | Display/execution order (1, 2, 3...) |
| `break_type` | Enum | `MEAL`, `REST`, `CUSTOM` |
| `duration_minutes` | Integer | e.g., 10, 15, 30 |
| `is_paid` | Boolean | True for rest breaks, False for meals |
| `trigger_type` | Enum | `AFTER_HOURS`, `BEFORE_HOUR`, `MIDPOINT`, `FIXED_TIME` |
| **`trigger_value_hours`** | Decimal (Nullable) | e.g., 5.0 (Used if trigger relies on shift hours) |
| **`trigger_value_time`** | Time (Nullable) | e.g., 12:00:00 (Used if trigger relies on a clock time) |
| `is_mandatory` | Boolean | Is the employee forced to take this? |
| `is_duty_free` | Boolean | FLSA requirement: completely relieved of duty? |
| `is_waivable` | Boolean | Can the employee waive it? |
| `waiver_max_shift_hours`| Decimal (Nullable)| Waivable *only if* shift total is $\le$ X hours |
| `if_missed_action` | Enum (Nullable)| `PAY_REGULAR_TIME`, `REQUIRE_RESCHEDULE`, `PREMIUM_PENALTY_PAY` |

---

### Table 3: `PolicyInstruction` (Marketplace Communications)
Because your app is a marketplace, the Borrowing Company (who manages the shift) and the Employee (who works the shift) need to know different things.

| Field | Type | Description |
| :--- | :--- | :--- |
| `policy_id` | UUID | Foreign Key to `BreakPolicy` |
| `employee_notes` | Text (Nullable) | Visible on Worker App (e.g., "Take your lunch in the break room.") |
| `borrower_notes` | Text (Nullable) | Visible to the Host Company (e.g., "Supervisor must sign off on missed lunches.") |

---

### How this connects to your Shifts/Jobs
While not part of the policy builder itself, it is worth noting that your `Bookings` table will simply need a **`break_policy_id` (Foreign Key)**. 

When a borrowing company posts a listing, they select a Policy from Table 1. All the rules (Table 2) and notes (Table 3) automatically flow into that shift's timesheet and billing calculations.

---

### Part 2: UI / UX Screen Layouts (ASCII Diagrams)

### Screen 1: The Policy Dashboard
The landing page where a company owner views and manages their various policies.

```text
+-----------------------------------------------------------------------------+
|  BREAK & LUNCH POLICIES                                     [ + New Policy ]|
|-----------------------------------------------------------------------------|
|                                                                             |
|  [ * ] Standard Company Policy (Default)                                    |
|        Tracking: Employees must clock out for meals                         |
|        Summary: 1 Unpaid Meal, 2 Paid Rests                     [ Edit ]    |
|                                                                             |
|  [   ] California Warehouse Operations                                      |
|        Tracking: Automated 30-min payroll deduction                         |
|        Summary: Strict CA rules apply. 2 Meals, 3 Rests.        [ Edit ]    |
|                                                                             |
+-----------------------------------------------------------------------------+
```

### Screen 2: Template Selection Modal (The Restored Screen)
When the user clicks `[ + New Policy ]`, this modal intercepts them. It is crucial because it pre-populates the complex compensation and waiver rules in the next screens.

```text
+-------------------------------------------------------------+
| Create New Policy                                     [ X ] |
|-------------------------------------------------------------|
| Choose a starting point to auto-fill your rules:            |
|                                                             |
|  (o) Standard Federal / Basic                               |
|      1x 30m unpaid meal, 2x 15m paid rests                  |
|                                                             |
|  ( ) California Strict Compliance                           |
|      Auto-populates strict timing, waivers, & premium pay   |
|                                                             |
|  ( ) Duplicate Existing Policy                              |
|      [ Select Policy ▼ ]                                    |
|                                                             |
|  ( ) Blank / Custom                                         |
|      Start from scratch                                     |
|                                                             |
|                                [ Cancel ]  [ Continue ➔ ]   |
+-------------------------------------------------------------+
```

### Screen 3: The Main Policy Editor
This view puts the **Rule Builder** on the left and the **Live Timeline Simulator** on the right. It includes the "Break Administration" block to dictate how timesheets are handled.

```text
+-----------------------------------------------------------------------------+
| Edit Policy: Standard Company Policy                      [ Save Policy ]   |
+-----------------------------------------------------------------------------+
|                                      |                                      |
|  POLICY BASICS                       |  SHIFT SIMULATOR & PREVIEW           |
|  Name: [ Standard Company Policy  ]  |  Test Shift: [ 8:00 AM - 4:30 PM ]   |
|  [x] Set as default policy           |                                      |
|                                      |  Timeline: 8.5 Hours                 |
|  BREAK ADMINISTRATION (Time Tracking)|  0h ------ 2h ------ 4h ------ 8.5h  |
|  How are unpaid breaks tracked?      |  |          |         |         |    |
|  [ Employees clock in/out ▼ ]        |  |--[Rest]--|-[Meal]--|-[Rest]--|    |
|                                      |      10m       30m       10m         |
|--------------------------------------|                                      |
|  BREAK RULES        [ + Add Break ]  |  Policy Auto-Summary (For Workers):  |
|                                      |  ----------------------------------  |
|  [::] 1st Rest Break      [ Edit ]   |  • One unpaid 30-min meal break      |
|       10 min Paid | After 2 hours    |  • Two paid 10-min rest breaks       |
|                                      |  • Meal break required before hr 5   |
|  [::] 1st Meal Break      [ Edit ]   |  • Meal break may be waived on       |
|       30 min Unpaid | Before Hour 5  |    shifts of 6 hours or less.        |
|                                      |  • Meal tracking: Manual Clock Out   |
|--------------------------------------|                                      |
|  INSTRUCTIONS FOR BORROWING COMPANY  |                                      |
|  [ "Ensure workers notify shift supervisor before leaving the floor..." ]   |
+-----------------------------------------------------------------------------+
```

### Screen 4: Add / Edit Break Rule Modal
When the user configures a specific break, they define the rules. If they check "Waivable" on an unpaid break, the system explicitly asks what happens to the worker's pay.

```text
+-------------------------------------------------------------+
| Break Rule Configuration                              [ X ] |
|-------------------------------------------------------------|
| Break Type:         Duration:           Paid Status:        |
| [ Meal ▼ ]          [ 30 ] Minutes      ( ) Paid  (o) Unpaid|
|                                                             |
| When does this break occur? (Trigger)                       |
| [ Before Hour ▼ ]   Hour Value: [ 5 ]                       |
|                                                             |
| [x] This break is mandatory                                 |
|                                                             |
| ▼ ADVANCED COMPLIANCE & EXCEPTIONS (Click to collapse)      |
| ----------------------------------------------------------- |
| [x] Duty-Free: Employee must be fully relieved of duties    |
|                                                             |
| [x] Waivable: Employee can agree to waive this break        |
|     ↳ Only allowed if shift is under [ 6.0 ] hours          |
|                                                             |
| ⚠️ If this unpaid break is waived or missed:                  |
|     [ Employee stays on clock & receives regular pay  ▼ ]   |
|     ↳ Options: Regular Pay, Require Reschedule, Premium Pay |
|                                                             |
| Internal Note / Tag: [ "First lunch"                  ]     |
|                                                             |
|                                 [ Delete ]     [ Save Rule ]|
+-------------------------------------------------------------+
```






