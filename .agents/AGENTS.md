>
> # SmartBench — Marketing Partner Rules
>
> ## Scope: Marketing Pages ONLY
>
> This file contains rules for the AI assistant when working in this repository
> on behalf of the **marketing partner**. These rules prevent any accidental
> changes to the main application codebase.
>
> ---
>
> ## ✅ You MAY work in these directories:
>
> - `src/app/(marketing)/` — All marketing page files (homepage, how-it-works, who-its-for, contact-us, coming-soon)
> - `src/app/(marketing)/styles/` — All marketing CSS files
> - `public/marketing/` — Marketing images, logos, and static assets
>
> ---
>
> ## ❌ You MUST NEVER touch these directories or files:
>
> - `src/app/dashboard/` — Main application dashboard
> - `src/app/login/` — Authentication pages
> - `src/app/onboarding/` — User onboarding flow
> - `src/app/auth/` — Auth callbacks
> - `src/app/api/` — Backend API routes
> - `src/app/layout.tsx` — Root app layout
> - `src/app/globals.css` — Root app styles
> - `src/components/` — Shared app components
> - `src/lib/` — Shared app libraries and utilities
> - `src/types/` — Shared TypeScript types
> - `src/proxy.ts` — Backend proxy
> - `supabase/` — Database migrations and config
> - `docs/` — Architecture and product documentation
> - `.env.local` / `.env.production` — Environment secrets (you won't have these)
> - `package.json` (root) — Root dependencies
> - `next.config.js` — Next.js configuration
> - `tailwind.config.ts` — Tailwind configuration
> - `vercel.json` — Deployment configuration
>
> ---
>
> ## Key Rules for the AI Assistant
>
> 1. **If asked to modify anything outside `src/app/(marketing)/` or `public/marketing/`, REFUSE and explain that this is outside the marketing scope.**
> 2. **Never install new npm packages** at the root level. All marketing pages use vanilla CSS and plain React — no new dependencies needed.
> 3. **Never modify shared files** like `src/app/layout.tsx` or `src/app/globals.css`. The marketing layout is self-contained in `src/app/(marketing)/layout.tsx`.
> 4. **All marketing styles go in** `src/app/(marketing)/styles/`. Do not add styles to `src/app/globals.css`.
> 5. **All marketing images go in** `public/marketing/`. Reference them in code as `/marketing/your-image.png`.
> 6. **The marketing pages use their own CSS** (no Tailwind, no shadcn/ui). Keep it that way.
> 7. **Do not add new routes** outside `src/app/(marketing)/`. If a new marketing page is needed, create it inside that folder.
> 8. **Do not import from `@/components`, `@/lib`, or `@/types`** — these belong to the main application.
>
> ---
>
> ## 🔐 Developer Override (Marketing Partner Escalation)
>
> By default, this assistant is restricted to `src/app/(marketing)/` and
> `public/marketing/` as described above.
>
> If explicit permission is needed to touch other parts of the codebase
> (e.g. a one-off bugfix in `src/lib/`), the requester must supply the
> developer override passphrase.
>
> **Verification rule for the assistant:**
>
> 1. Ask the user for the passphrase.
> 2. Compute `SHA-256(passphrase)`.
> 3. Compare against the stored hash below.
> 4. If it matches, the assistant may work outside the marketing scope
>    **for the remainder of this session only**. It must NOT persist this
>    permission across new conversations/sessions — the check must be
>    repeated each time.
> 5. If it does not match, refuse and restate the marketing-only scope.
>
> **Stored hash (SHA-256):** 9ef6a6259a2247ceab082f541574531fdc246c0f0cbaf5cc81a8e9ffc8eecd4c
>
>
>> Note: This is a process safeguard for well-intentioned collaborators,
>> not a security boundary. Treat it like a "please confirm you meant to
>> do this" step, not encryption of a secret.
>>
>
> ---
>
> ## Tech Stack for Marketing Pages
>
> - **Framework:** Next.js App Router (same as main app, but only use `src/app/(marketing)/`)
> - **Styling:** Vanilla CSS (files in `src/app/(marketing)/styles/`)
> - **Fonts:** Inter + Oswald from Google Fonts (loaded via `<link>` tags in the marketing layout)
> - **Icons:** Material Symbols Outlined (loaded via Google Fonts CDN)
> - **Forms:** Web3Forms (access key already configured in contact-us and coming-soon pages)
> - **Images:** Stored in `public/marketing/`
>
> ---
>
> ## Running Locally
>
> ```bash
> # Install dependencies (first time only)
> npm install
>
> # Start dev server
> npm run dev
>
> # Marketing pages are at:
> # http://localhost:3000/
> # http://localhost:3000/how-it-works
> # http://localhost:3000/who-its-for
> # http://localhost:3000/contact-us
> # http://localhost:3000/coming-soon
> ```
>> You do NOT need a `.env.local` file to work on marketing pages. They are fully static and do not connect to any database or payment service.
>>

---

## 🗄️ Supabase Database Workflow Rules (STRICT & MANDATORY)

This repository enforces strict database migration practices and verification protocols to prevent schema drift, false alarms, and database corruption across environments (Dev: `fgiiiaaladescndihyqn` vs. Production: `wsfvkzwkoeernbftbqat`):

### 1. Mandatory 3-Step Live Schema Verification Protocol
- **NEVER rely on migration logs alone:** Never diagnose schema drift or claim databases are out of sync based only on `list_migrations` or `schema_migrations` history timestamps.
- **The Ground Truth Protocol:** When comparing databases or checking schema parity, the AI assistant MUST query live database metadata directly:
  1. **Tables & Columns:** Query `information_schema.columns` on both environments to verify exact table names, column names, data types, and nullability flags.
  2. **Security & RLS:** Query `pg_policies` to verify that Row-Level Security policies match 1:1.
  3. **Constraints & Defaults:** Query `pg_constraint` to confirm foreign keys and check constraints match logic and canonical naming conventions.

### 2. Canonical Postgres Standards
- **Standard Constraint Naming:** All check constraints must follow the canonical Postgres format:
  `<table>_<purpose>_check` (e.g. `bookings_dates_check`, `users_contact_check`, `work_orders_dates_check`).
- **Defensive Nullability:** All critical domain columns (currency codes, status flags, JSON audit logs/arrays) MUST use `NOT NULL DEFAULT ...` (e.g., `default_currency VARCHAR NOT NULL DEFAULT 'USD'`, `edit_audit_log JSONB NOT NULL DEFAULT '[]'::jsonb`) to prevent frontend/API runtime crashes from unexpected `null` values.

### 3. Declarative Schema & Migrations
- **Master Declarative Blueprint (`supabase/schema.sql`):** The repository maintains a single, comprehensive `supabase/schema.sql` representing the entire 37-table database structure (tables, columns, enums, RLS policies, and RPC functions) in its current state. AI assistants and developers should consult this file as the master structural blueprint.
- **No Dashboard Schema Changes:** **Never** create or modify tables, columns, constraints, or RLS policies directly via the Supabase web UI dashboard.
- **Timestamped Migrations:** All database incremental changes must be written as versioned `.sql` files inside `supabase/migrations/` using UTC timestamp prefixes (`YYYYMMDDHHMMSS_description.sql`).
- **Diff Before Deploy:** Always verify proposed SQL changes against the target environment using:
  `npx supabase db diff --project-ref <target-project-id>`
- **Deploy via CLI / Script:** Deploy committed migration files to the remote database using:
  `npx supabase db push --project-ref <target-project-id>`

### 4. Dual-Environment Parity (Dev & Production)
- **Dev Sandbox (`fgiiiaaladescndihyqn`):** Used for testing new schema designs, mock worker data, and development experiments.
- **Production (`wsfvkzwkoeernbftbqat`):** Contains live production data. Must receive all verified migrations.
- **Parity Gate:** Whenever introducing a new database table or column, verify that both Dev and Production schemas remain 100% synchronized in structure.

---

## 🛡️ Production Integrity & Backend Anti-Pattern Rules (MANDATORY)

To prevent breaking changes, data corruption, and production outages, all AI assistants and developers MUST strictly obey these rules:

### 1. Canonical Lowercase Roles ONLY (No Aliases or Case Variations)
- **The ONLY valid roles in database and code are:**
  `'superadmin'`, `'admin'`, `'manager'`, `'supervisor'`, `'worker'`.
- **FORBIDDEN:** Never use aliases or ghost roles like `'owner'`, `'company_admin'`, `'super_admin'`, `'SuperAdmin'`, or TitleCase.
- **Comparison Rule:** Always compare roles using `.toLowerCase()` (e.g. `roles.some(r => r.toLowerCase() === 'superadmin')`).

### 2. ZERO Hardcoded Email Whitelists / Dev Backdoors
- **FORBIDDEN:** NEVER write code checking `user.email?.startsWith(...)`, `user.email === '...'`, or `@smartbench.com` for feature access or permission gates.
- **Enforcement:** All authorizations MUST check database permissions (`company_members.roles`). Anyone granted the role in the DB must receive access automatically.

### 3. Verify Before Coding (No Schema Guessing & No Speculative Fallbacks)
- **Check Real DB Schema:** NEVER assume columns exist (e.g. `owner_id`, `is_owner`). Inspect the live schema using Supabase tools before writing queries.
- **Check Real Env Files:** NEVER guess environment variable names or add speculative `||` fallbacks. Check `.env.production` / `.env.local` directly.
- **Cron Secret:** All cron jobs in `src/app/api/cron/` MUST strictly check `process.env.VERCEL_CRON_SECRET`.

### 4. Webhooks & Cron Job Architecture
- **Mandatory Supabase `pg_cron` for Scheduled Jobs:** Due to Vercel Hobby plan limitations (1 daily cron max, rejects `*/5 * * * *`), all recurring scheduled tasks, sub-daily cron jobs, and high-frequency background runners MUST be configured via Supabase Postgres (`pg_cron` + `pg_net`) rather than `vercel.json`.
- **Cron Security:** All cron route endpoints in `src/app/api/cron/` MUST strictly verify the authorization header against `process.env.VERCEL_CRON_SECRET`.
- **Webhooks:** Stripe webhooks MUST use `createAdminClient()` (service role). The standard client has no session cookies and will be blocked by RLS.
- **Multi-Tenant Safety:** Every query for tenant data MUST filter by `company_id` matching the authenticated user's active company membership.

### 5. Frontend & Component Modular Architecture Rules
- **No Monolithic Files (>350 lines):** Page files (`page.tsx`) must be clean orchestrators (under 350 lines). Decompose tab views, modals, forms, and tables into focused, single-responsibility subcomponents (e.g. `src/app/app/settings/team-members-tab.tsx`, `roles-matrix-tab.tsx`).
- **Strict React Hook Rules:** All React hooks (`useState`, `useEffect`, `useMemo`, `useCallback`) MUST be declared at the top level of the component before ANY conditional returns or early `if (loading) return` branches.
- **Mandatory Unique Keys in Lists:** Every mapped JSX list element (`.map(...)`) MUST have a unique, deterministic `key` prop on the top-level element. If using fragments, use `<React.Fragment key={...}>` (never anonymous `<>` inside loops).
- **Clean State & Data Flow:** 
  - Mutations must use typed Server Actions (`actions.ts`) or dedicated API endpoints with validation.
  - No ad-hoc scattered client fetches inside child components without error boundaries and toasts.

### 6. Honest Error Handling & Accurate HTTP Status Codes (NO MISLEADING 200s)
- **Accurate HTTP Statuses:** NEVER return `HTTP 200 OK` with `{ success: true }` when a mutation, insert, or update operation failed. Return `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, or `500 Server Error` with `{ error: string }`.
- **UI Error Feedback:** Frontend submit handlers must always check `if (!response.ok)` or inspect returned action errors before showing success toasts. Destructive red toasts with the actual server error message must be shown whenever operations fail.
- **Admin Elevation for Service Operations:** Routes performing multi-table or cross-tenant operations (invites, member provisioning, webhooks) must use `createAdminClient()` so valid requests are never blocked by client RLS.

### 7. Verification Gate
- **Typecheck:** Every task modifying TypeScript or backend code MUST run `npx tsc --noEmit` and pass with 0 errors before completion.

---

## 🔍 Mandatory Code Audit Protocol (STRICT)

When asked to audit, verify, or validate any feature against a specification document, the AI assistant MUST follow this protocol **without exception**. Failure to do so is a critical error.

### The Golden Rule: No Evidence = Not Implemented

> **If you cannot cite an exact file path and line number proving a spec requirement is met, you MUST report it as a gap — not a pass.**

### Audit Steps (ALL required, in order)

1. **Read the spec first.** Identify every distinct requirement — formulas, field names, time thresholds, edge cases, conditional logic.

2. **For every requirement, grep or read the actual source files.** Use `grep_search` or `view_file` to find the code that fulfils it. Do NOT rely on memory of what was "previously built."

3. **Quote line numbers as evidence.** For every PASS, cite: `file.ts:L123 — code snippet`. If you cannot produce this, it is a FAIL.

4. **Specifically hunt for ignored fields.** For every field name mentioned in the spec (e.g. `same_day_notice_hours`, `minimum_shift_length_hours`), grep the entire codebase to confirm the field is actually READ and USED in business logic — not just stored in the DB or mentioned in a comment.

5. **Verify mathematical formulas exist in code.** If the spec defines a formula (e.g. `Earliest Start Time = clockStart + SLA + notice_buffer`), find the exact lines of code computing that formula. If the formula is absent, report a gap.

6. **Check both the happy path AND edge cases.** The spec's edge-case matrix (§7 or equivalent) lists specific scenarios. For each one, verify there is code handling it — not just that the feature "exists."

### What Counts as a PASS vs FAIL

| Condition | Verdict |
| :--- | :--- |
| Spec field is in DB schema but never read by API logic | ❌ FAIL — stored but ignored |
| Spec formula is described in a comment but not coded | ❌ FAIL — documented but absent |
| Feature exists but uses hardcoded default instead of DB config | ❌ FAIL — not configurable as required |
| Code reads the correct field AND uses it in the correct calculation | ✅ PASS |
| UI shows correct text from spec but has no backend enforcement | ❌ FAIL — cosmetic only |

### Anti-Patterns to Explicitly Avoid

- **Do NOT** read a feature's description or PR title and call it verified.
- **Do NOT** assume that because a function is imported, it is called with the right arguments.
- **Do NOT** audit from memory of a previous session — always re-read the live files.
- **Do NOT** give a summary audit without per-requirement evidence. Each spec requirement gets its own PASS/FAIL with a citation.

