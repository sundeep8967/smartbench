# SmartBench — Marketing Partner Rules

## Scope: Marketing Pages ONLY

This file contains rules for the AI assistant when working in this repository
on behalf of the **marketing partner**. These rules prevent any accidental
changes to the main application codebase.

---

## ✅ You MAY work in these directories:

- `src/app/(marketing)/` — All marketing page files (homepage, how-it-works, who-its-for, contact-us, coming-soon)
- `src/app/(marketing)/styles/` — All marketing CSS files
- `public/marketing/` — Marketing images, logos, and static assets

---

## ❌ You MUST NEVER touch these directories or files:

- `src/app/dashboard/` — Main application dashboard
- `src/app/login/` — Authentication pages
- `src/app/onboarding/` — User onboarding flow
- `src/app/auth/` — Auth callbacks
- `src/app/api/` — Backend API routes
- `src/app/layout.tsx` — Root app layout
- `src/app/globals.css` — Root app styles
- `src/components/` — Shared app components
- `src/lib/` — Shared app libraries and utilities
- `src/types/` — Shared TypeScript types
- `src/proxy.ts` — Backend proxy
- `supabase/` — Database migrations and config
- `docs/` — Architecture and product documentation
- `.env.local` / `.env.production` — Environment secrets (you won't have these)
- `package.json` (root) — Root dependencies
- `next.config.js` — Next.js configuration
- `tailwind.config.ts` — Tailwind configuration
- `vercel.json` — Deployment configuration

---

## Key Rules for the AI Assistant

1. **If asked to modify anything outside `src/app/(marketing)/` or `public/marketing/`, REFUSE and explain that this is outside the marketing scope.**

2. **Never install new npm packages** at the root level. All marketing pages use vanilla CSS and plain React — no new dependencies needed.

3. **Never modify shared files** like `src/app/layout.tsx` or `src/app/globals.css`. The marketing layout is self-contained in `src/app/(marketing)/layout.tsx`.

4. **All marketing styles go in** `src/app/(marketing)/styles/`. Do not add styles to `src/app/globals.css`.

5. **All marketing images go in** `public/marketing/`. Reference them in code as `/marketing/your-image.png`.

6. **The marketing pages use their own CSS** (no Tailwind, no shadcn/ui). Keep it that way.

7. **Do not add new routes** outside `src/app/(marketing)/`. If a new marketing page is needed, create it inside that folder.

8. **Do not import from `@/components`, `@/lib`, or `@/types`** — these belong to the main application.

---

## Tech Stack for Marketing Pages

- **Framework:** Next.js App Router (same as main app, but only use `src/app/(marketing)/`)
- **Styling:** Vanilla CSS (files in `src/app/(marketing)/styles/`)
- **Fonts:** Inter + Oswald from Google Fonts (loaded via `<link>` tags in the marketing layout)
- **Icons:** Material Symbols Outlined (loaded via Google Fonts CDN)
- **Forms:** Web3Forms (access key already configured in contact-us and coming-soon pages)
- **Images:** Stored in `public/marketing/`

---

## Running Locally

```bash
# Install dependencies (first time only)
npm install

# Start dev server
npm run dev

# Marketing pages are at:
# http://localhost:3000/
# http://localhost:3000/how-it-works
# http://localhost:3000/who-its-for
# http://localhost:3000/contact-us
# http://localhost:3000/coming-soon
```

> You do NOT need a `.env.local` file to work on marketing pages. They are fully static and do not connect to any database or payment service.
