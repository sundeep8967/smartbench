# Marketing Route Group

This directory `src/app/(marketing)` contains the static landing pages and marketing site for SmartBench.

## Architecture

- **Route Group:** By using the `(marketing)` folder syntax, Next.js ignores this directory in the URL path. This means `src/app/(marketing)/how-it-works/page.tsx` routes to exactly `smartbench.app/how-it-works`.
- **Isolated Layout:** The `layout.tsx` inside this folder ensures that the marketing-specific CSS (`styles.css`, `nav-active.css`) is *only* applied to these pages, preventing styling conflicts with the main dashboard.
- **Static Assets:** All images and icons used by these marketing pages are isolated in the `public/marketing/` directory.

## Pages
- `/` - The main landing page
- `/how-it-works` - Details the platform mechanics
- `/who-its-for` - Target audience breakdown
- `/contact-us` - Contact forms
- `/coming-soon` - Fallback page for locked features

## Modifying Assets
If you need to update a logo or background image on the marketing site, place the new image in `public/marketing/` and reference it in your code as `/marketing/your-image.png`.
