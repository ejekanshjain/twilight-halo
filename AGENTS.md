# AGENTS.md

Shared guidance for agentic coding tools working in this repository.

## What is this project

Twilight Halo is a multi-tenant SaaS platform for restaurant operations: QR-code table ordering, menu management, billing, invoicing, and payments. Users own restaurant workspaces; staff operate within them.

## Surfaces

One website serves every surface. A change to ordering, money, menus, or access stays correct on each surface it touches:

- **Guest menu**: A guest opens this on their phone from a table QR code, with no account. They browse and order. Keep it public, usable on a phone, and free of staff controls.
- **Restaurant dashboard**: Owners, admins, and staff run the menu, tables, live orders, invoices, reports, and the team here. Enforce the restaurant role and the plan limits.
- **Platform admin**: Operators manage restaurants, plans, users, and support. Each page checks the right system role on its own.
- **Marketing and docs**: Write these as public pages in customer language. Never show orders, invoices, guests, or table sessions.
- **Account and email**: Sign-in, profile, invitations, and mail follow the same voice, money, and dates as the screen they refer to.

## Coding preferences

- Keep things simple. Channel “yagni” energy unless told otherwise.
- Don't export a function or type, or define a type, that nothing uses.
- Type safety is useful; take advantage of it.
- Don't write code that introduces security vulnerabilities. Include authorization checks and input validation, and follow security best practices.
- Don't be scared to propose bold ideas or breaking changes if they can meaningfully benefit our work.
- Be careful with destructive actions I haven't explicitly requested.
- Write performant, optimized code.
- Don't hardcode limits, labels, or repeated values. Put them in `src/lib/constants.ts` or the matching registry, and read them from there in the UI, validation, tests and docs so one change updates every place.
- Tests are good! Endless smoke tests and “regression tests” for feature deletions are much less good. Tests should be focused, not slop.
- Comments are a great way to clarify functionality and how code is used. Don't comment every line. Concisely describe how functions and classes are used above their definitions, and explain only the tricky lines.
- If you need a paragraph-long comment to justify why a workaround is OK, the code is wrong. Fix the code unless I tell you otherwise.
- When designing or building something new, ask me about any design or flow decision you're unsure about, unless the answer is obvious. I'd rather clarify upfront than redo work built on an assumption. When you ask, give your recommendation and suggested answers so I can confirm, redirect, or decide.
- Report any bug, problem, or security issue you notice anywhere in the codebase, even if it's unrelated to the current work. Don't silently fix or ignore it.

## Writing guidelines

These cover every word that ships: UI copy, dialog and page titles, toasts, validation and error messages, emails, code comments, commit messages, PR descriptions, and Markdown in the repo.

**Fix the English you notice.** Typos, awkward phrasing, and copy that breaks these rules get fixed on sight, even outside the task you were given. This is the one exception to the reporting rule above. Bugs and security issues are still reported rather than silently changed; wording is not.

### Sample dishes

Placeholders, previews, and docs use vegetarian dishes only. No meat, fish, egg, or mushroom.

### Casing

Title Case for headings, page and section titles, dialog titles, nav labels, button labels, and table column headers: `Support Tickets`, `Save Changes`, not `Support tickets` or `Save changes`. Sentence case for body copy, descriptions, field labels, helper text, validation messages, and Markdown headings in repo docs.

### Voice

- Active voice, present tense. Append "by monkeys" as a test: if the sentence still parses, rewrite it.
- Address the reader as `you`, never "the user".
- Imperative for actions: "Select a plan", not "You will need to select a plan".
- Aim under 20 words per sentence. Paragraphs of 2 to 4 sentences, one idea each. Contractions are welcome.
- No rhetorical questions.
- Don't open a paragraph by recapping the previous one: "With that in place…".
- Don't have machines perform human actions: "the browser fetches the URL", not "hand the browser a URL".
- Commit subjects are lowercase imperative sentences.
- Don't include `Co-authored-by` or similar attribution trailers in commit messages or descriptions.
- Avoid repeating the same information across UI copy on a page. Give each heading, description, and helper text a distinct purpose.

### Words to cut

- `easy`, `simple`, `quick`: name the concrete thing instead, such as "one command" or "default settings".
- `very`, `just`, `really`, `simply`: filler.
- Vague quantifiers such as `many`, `often`, `typically`, `significantly`, `near-zero`, and `sub-second`: give the number or the specific claim.
- Metaphor verbs such as `lands`, `carries`, `hits`, and `flows through`: name the literal action.
- Spec-sheet phrasing: "provides", "is configurable", "is explicitly labeled".

### Punctuation and units

- No em dashes or curly quotes. Use a colon, a comma, or a period, or rewrite the sentence.
- Ellipsis character `…`, never three dots. Loading states end with it: `Saving…`.
- Units take a space and an uppercase symbol: `64 KB`, `200 ms`. Seconds stay bare: `30s`.

### Emphasis and code

- Bold marks a UI element or a critical fact, never emphasis.
- Inline code for paths, identifiers, file extensions, and short snippets.
- Code blocks carry a language tag, stay under 25 lines, and are explained in prose.
- Placeholders are descriptive `snake_case`: `your_access_token_here`, never `<TOKEN>` or `xxx`.

### Lists

- Introduce every list with a colon.
- Three or more list-shaped items in a paragraph become a list.
- No trailing period on a fragment; keep it on a full sentence.
- Bold term then colon for definitions: `- **Term**: description`.

### Error and toast messages

Name the subject, the action, and the consequence. No apologies. For customer-facing copy, say what happened and what to do next: "This restaurant hit its monthly limit of 500 orders. Upgrade your plan to raise it." Never "Error" or "Something went wrong" on its own. Keep internals out of anything a customer reads: no table names, stack traces, or raw IDs.

## Commands

```bash
bun run dev          # Start Next.js dev server
bun run build        # Production build
bun run lint         # ESLint
bun run type-check   # TypeScript check
bun run format       # Prettier

bun run db:push      # Apply schema to the database
bun run db:studio    # Open Drizzle Studio
bun run db:seed      # Seed database
bun run db:seed:demo # Seed database, plus the configured days of sample trading data
bun run db:reset     # Reset database

bun test             # Bun tests against in-memory PGlite
bun run test:real    # Same test suite against real Postgres (TEST_DATABASE=postgres)
bun run email:dev    # React Email preview server (src/emails/)

bun run video:data   # Refresh sample data before recording the product video
bun run video        # Record and export the homepage product video
bun run video:check  # Check the exported video for flashes

bun run pdfs         # Print the product guide and brochure PDFs from the running app
```

Do not start the dev server or any other long-running process unless asked.

After editing code, run `bunx prettier --write` on the files you touched, or `bun run format` after a broad refactor.

## Environment variables

All app env is defined and validated in [src/env.ts](src/env.ts) via `@t3-oss/env-nextjs`.

## Architecture

**Stack:** Next.js 16 App Router, React 19, TypeScript, Drizzle ORM (PostgreSQL), Better Auth, shadcn/ui, Tailwind CSS 4, Zod, next-safe-action, TanStack Query.

**Path alias:** `~/` maps to `src/`.

### Route groups

| Group         | URL prefix                | Purpose                                |
| ------------- | ------------------------- | -------------------------------------- |
| `(marketing)` | `/`                       | Landing, pricing, contact, legal pages |
| `(auth)`      | `/login`, `/profile`      | Auth pages                             |
| `(app)`       | `/app/...`                | Restaurant management dashboard        |
| `(admin)`     | `/admin/...`              | Platform superadmin panel              |
| `(menu)`      | `/m/[restaurant]/[table]` | Customer-facing QR menu (public)       |

### Server actions

All server actions use `next-safe-action` with layered clients defined in [src/lib/safe-action.ts](src/lib/safe-action.ts):

- `actionClient`: injects the auth session into `ctx`; no authentication required
- `authActionClient`: requires an authenticated user
- `adminActionClient`: requires the `admin` or `superadmin` system role
- `superAdminActionClient`: requires the `superadmin` system role

Actions live alongside routes in `actions/` directories. Zod validation schemas for actions are in co-located `.validation.ts` files.

No page or layout under `src/app` imports `~/db` directly. Fetch through an action whose client enforces the right role, then call `notFound()` when it returns no data. An ancestor layout check is not enough: the `/admin` layout checks only `isAdmin`, so any page trusting it stays open to a plain admin.

### Errors (`AppError`)

[src/lib/errors.ts](src/lib/errors.ts). Throw `AppError` for expected failures (auth, not-found, quota, business rules). `message` is customer-facing (what happened + next step); no internals.

`handleServerError` in [src/lib/safe-action.ts](src/lib/safe-action.ts): `AppError` → client gets `message`; anything else → generic mask + `recordError`. Do not catch-and-rethrow as plain `Error` or return `null` on failure; let errors bubble. Try/catch only for non-fatal side effects.

### Observability

One structured span per action, with its input, duration, and outcome as attributes. Setup is in [src/instrumentation.ts](src/instrumentation.ts) and [src/lib/otel.ts](src/lib/otel.ts); add attributes with `recordWideEvent` and `recordError`.

Wrap new actions with `withWideEvent` from [src/lib/safe-action.ts](src/lib/safe-action.ts): `.action(withWideEvent('myAction', async ({ parsedInput, ctx }) => { … }))`. Prefer that over ad-hoc logging in handlers. No secrets in attributes.

### Client toasts

[src/lib/toast-message.ts](src/lib/toast-message.ts) only (not raw Sonner):

- `await action`: `if (toastIfActionFailed(result)) return` then `toastSuccessMessage`
- hook `onError`: `toastActionError(err, 'Failed to …')`
- client-only validation: `toastErrorMessage`

Query/mutation helpers: [src/lib/safe-action-client.ts](src/lib/safe-action-client.ts).

### Client / server boundary

`'use client'` modules must never pull server runtime, secrets, or the database into the browser bundle. Transitive imports count: a Zod schema that pulls in `drizzle-orm` still ships drizzle.

**Never import from client:**

- `~/db` and anything under it (including for types)
- `~/env`
- `drizzle-orm`
- Any module with `import 'server-only'`
- Server helpers that open the DB or hold secrets (route-local `actions/lib.ts`, SQL metric builders, …)

**OK from client:**

- Server actions from `'use server'` modules
- Pure modules free of SQL and secrets: constants, validations, timezone/format helpers, string-only RBAC predicates
- Domain values for UI and Zod (enums, labels, status maps) in modules that never import the DB
- Explicit client siblings when a feature has both sides (`*-client.ts`), never the server module that hits the DB

**`server-only` placement:** add it to modules that open DB connections or hold secrets or must never ship to the client. Do not add it to `~/env`, `~/db/schema`, `~/db/enums`, or `~/db/common`: drizzle-kit and Node scripts load those without the `react-server` condition, and the real package throws there.

[tests/lib/client-server-boundary.test.ts](tests/lib/client-server-boundary.test.ts) fails if a `'use client'` file imports a forbidden path. Keep it green; extend its list when you add a new server lib.

### Input bounds and search

Shared Zod helpers live in [src/lib/validations.ts](src/lib/validations.ts); numeric ceilings live in [src/lib/constants.ts](src/lib/constants.ts).

### Two-tier RBAC

**System level** (Better Auth admin plugin, defined in [src/lib/auth-permissions.ts](src/lib/auth-permissions.ts)):

- `user`: regular customer with no admin-panel access
- `admin`: can access `/admin`, customer data, support, and restaurant plan assignments; cannot manage users
- `superadmin`: full control, including user management and impersonation

**Restaurant level** (defined in [src/lib/rbac.ts](src/lib/rbac.ts)):

- `owner`: full control, including deletion and ownership transfer
- `admin`: manager with every owner permission except ownership operations
- `staff`: operational access to orders, menu viewing, and tables

Restaurant-level access is asserted via helpers in [src/lib/restaurant-access.ts](src/lib/restaurant-access.ts): `assertMember`, `assertRole`, `assertCanManageRestaurant`, `assertCanOperateRestaurant`.

### Plan/quota enforcement

Plans gate ordering, invoicing, payments, and email, and set numeric limits for tables, menu items, staff, monthly orders, and file storage. Quota assertions live in [src/lib/plan-limits.ts](src/lib/plan-limits.ts): call the relevant `assert*Quota` function before creating a resource.

Plan assignments are manual and date-based, made by admins from `/admin/restaurants`. New restaurants receive the active trial plan automatically.

### Money and currency

Every amount is a decimal string, never a JS number, from action input to the database and back. Primitives live in [src/lib/money.ts](src/lib/money.ts); the currency registry is [src/lib/currency.ts](src/lib/currency.ts); the country registry is [src/lib/country.ts](src/lib/country.ts). All three are dependency-free, so client bundles can use them.

- The currency's `digits` (USD 2, KWD 3, JPY 0) drive every rounding, validation, and formatting decision. Nothing defaults to two decimals. Read them with `currencyDigits(code)`.
- Every persisted value is already rounded to the currency's digits. `moneyString(value, digits)` throws below the scale, so a skipped rounding fails loudly. Round on purpose with `roundMoney` first.
- Compare and sum with `moneyEq`, `moneyGt`, `sumMoney`, and friends. Never `parseFloat`, `Number`, `toFixed`, or `+` on floats.
- Validate action input with `moneyStringValidation` from [src/lib/validations.ts](src/lib/validations.ts), then call `assertAtCurrencyScale(value, currencyCode)` in the action once the restaurant or invoice currency is known. Zod cannot know the currency.
- Order and invoice math goes through `calculate` in [src/lib/calculation.ts](src/lib/calculation.ts). It takes the restaurant's `taxRounding` (`line` or `invoice`) and `roundingMode` (`half_up`, `down`, `up`), and orders and invoices snapshot both. Recompute a header from the engine, never by summing stored line values: that is only exact under `line`.
- `invoice_tax_summary` holds the per-rate rows an invoice prints. Reports aggregate that table, not item tax rows.
- Currency, postal code rules, tax ids, and rounding defaults derive from the restaurant's ISO country code through `getCountry`. Currency is immutable after creation.
- Render with `formatCurrency(code, value)` from [src/lib/format-currency.ts](src/lib/format-currency.ts). Add a currency or country by appending one registry row and one test line.

### Reports

Restaurant reports live in `src/lib/reports/` (server-only) with one action per report in `src/app/(app)/actions/reports.ts` and the tabbed UI under `src/app/(app)/app/[restaurantId]/reports/`. `loadReportContext` does the shared work: manager-only access, range validation, restaurant zone and currency, and the bucket keys. Add a report by writing one query module, one action, and one client view; declare its table columns once as `ReportColumn` so the CSV export reuses them.

### AI tools (MCP)

Owners and admins of a restaurant connect ChatGPT, Claude, and other AI tools at `/api/mcp`. The tools live in [src/app/api/mcp/server.ts](src/app/api/mcp/server.ts), and each one calls an existing dashboard read action as the approving user.

- When you add or change a read action, report, or filter that owners or admins use, add or update the matching tool in the same change. Keep its input schema and description in step with the action.
- Register tools with `restaurantTool`, which checks manager access and the plan's `enableAiTools`. Never expose a write action.
- Date inputs are restaurant-local `YYYY-MM-DD` days. Convert them with the tool server's `range` helper.
- Update [the AI tools docs page](src/app/docs/ai-tools/page.mdx) when what a tool reads changes, and add a case to `tests/restaurants/ai-tools.test.ts` for new access rules.

### Dates and timezones

Every restaurant stores its own IANA zone in `restaurants.timezone`. **Restaurant-scoped data renders and aggregates in that zone, never the server's or the viewer's.** Account, profile, and platform-admin surfaces stay viewer-local. The admin dashboard is pinned to UTC to match its aggregation.

Primitives are in [src/lib/timezone.ts](src/lib/timezone.ts) and have no dependencies, so client bundles can use them. Call `resolveTimeZone` on any zone string before it reaches SQL or `Intl`. Render through `formatDate`, `formatDateTime`, and `formatTime` in [src/lib/format-date.ts](src/lib/format-date.ts), each taking a `timeZone`.

Rules that cost us a bug each:

- Convert a calendar date to an instant starting from the date itself, with `startOfLocalDate`. Reading it as a UTC instant and asking which local day contains it returns a day early for every zone behind UTC.
- Keep picker and URL days as `YYYY-MM-DD` strings. Never carry them through an ISO-parsed `Date`.
- Step through calendar days on UTC-anchored midnights, never by adding 24 hours to an instant. Daylight saving makes days 23 or 25 hours long.
- A local midnight can be skipped or repeated. `startOfLocalDate` returns the earliest valid instant in the named day. Don't hand-roll it.
- SQL applies `AT TIME ZONE` before `date_trunc` and `extract` (`bucketExpr` and `hourExpr` in [src/lib/dashboard-metrics.ts](src/lib/dashboard-metrics.ts)). The zone is inlined with `sql.raw`, because Postgres treats bound parameters in SELECT and GROUP BY as distinct expressions. `resolveTimeZone` is what makes inlining safe.
- Bucket keys and SQL bucket labels must come from the same zone. If they drift, `zeroFill` returns an all-zero series and charts render flat with no error.
- Ranges exclude their end instant. Derive the last bucket key from the final instant a range includes, or the chart ends on an empty day.
- Dashboard limits, granularity, and comparison windows count calendar days in the dashboard zone, not fixed milliseconds. Enforce the limit after resolving the restaurant zone.
- Instants such as `createdAt`, `voidedAt`, and TTLs carry no zone, so leave them alone. `formatDistanceToNow` is zone-independent too.
- Pick a zone with `TimezonePicker` ([src/components/timezone-picker.tsx](src/components/timezone-picker.tsx)), never a free-text field.

### Database

Schema is all in [src/db/schema.ts](src/db/schema.ts). All enums live in [src/db/enums.ts](src/db/enums.ts). Reusable column helpers (CUID IDs, timestamps, decimal prices) are in `src/db/common.ts`. IDs use CUID2 with a model-name prefix (e.g., `user_xxx`, `restaurant_xxx`).

**Changing the schema:**

- Every foreign key must be the leading column of an index and must declare an explicit `onDelete`. Without an index, deleting a parent scans the child table while holding row locks, so removing one restaurant can stall the platform. `tests/db/fk-indexes.test.ts` enforces both.
- Before adding a CHECK, read what the code and the seed script write to that column. Negative values can be deliberate: `-1` is the unlimited sentinel every `assert*Quota` reads, and a negative `sortOrder` pins a row in front of the rest.
- Use `nonNegativeCheck` for money, quantities, and ratings. Use `atLeastCheck` where a sentinel sits below zero. Constraints belong on invariants, not on display ordering.

### File storage (R2)

Storage logic is in [src/lib/storage.ts](src/lib/storage.ts). When all five `R2_*` env vars are set, files upload directly to R2 via presigned PUT URLs. Otherwise the app stores base64 data URLs (dev mode).

Image DB fields hold one of: R2 object key, `data:` base64, or `https://` URL. Use `resolveImageUrl` before rendering and `isR2Key` before calling `confirmUpload`/`deleteFile`. Call `confirmUpload(newKey, oldKey?)` in the server action that saves the resource to mark the upload permanent and delete the replaced file.

The `FileUpload` component ([src/components/file-upload.tsx](src/components/file-upload.tsx)) handles the client-side upload flow. Pass `currentUrl` as the output of `resolveImageUrl` from the parent server component. The `sizes` prop must match the rendered widget width.

### Client data and forms

Query results are fresh object identities on every refetch, and TanStack refetches on window focus by default. An effect that depends on one re-runs on every alt-tab and discards typed input.

- Seed a dialog form once per open: depend on `[open, record?.id, reset]`, never on the record object, an options array, or a `useMemo` derived from them.
- When the data arrives after the dialog opens, guard the prefill with a ref that is cleared on close.
- These effects need `// eslint-disable-next-line react-hooks/exhaustive-deps` on the dependency array, with a comment saying why.
- Writing a ref during render is a React Compiler error here. Do it inside the effect.

### Sample data

`src/lib/demo-data/` generates the configured days of demo rows for one restaurant, marked with the `isDemo` column. Extend it whenever you add/change a feature or a table it should exercise.

### Google Analytics

Set the optional `GA_MEASUREMENT_ID` to turn it on. It loads only after a visitor accepts, on the pages listed in [src/lib/constants.ts](src/lib/constants.ts). Never add the guest menu, dashboard, admin, or sign-in pages. Keep Enhanced measurement off in Google Analytics, because automatic tracking would report dashboard addresses.

### Email

Templates are React Email components in `src/emails/`. Send via helpers in [src/lib/email-service.ts](src/lib/email-service.ts), which uses Nodemailer.

Emails run as Workflow SDK jobs through `start()`. Docker deployments store jobs in Postgres when `WORKFLOW_TARGET_WORLD` is set; see the README. Keep `/.well-known/workflow/` excluded in `src/proxy.ts`, or jobs stop running.

### Product video

`src/video/` records the homepage tour in `public/video/` from the running app. The README lists the commands. Keep these rules when you change it:

- Record against a local database only. `prepare.ts` refuses to run when `APP_ENV` is `production`.
- Each recording places a real order, invoice, and payment. Run `bun run video:data` first to clear them and refresh the sample data.
- Record against `bun run build` then `bun run start`. Framed pages never become interactive under `next dev`.
- Rehearse with `bun run video -- --dry` before you record, then run `bun run video:data` again, since a rehearsal places a real order too.
- The `bill` scene bills the order the `guest` scene places, so record `guest` first after a refresh.
- A scene plays a line with `s.say(key)`, and the line's MP3 in `src/video/audio/` is named after that key.
- The studio page frames the app in iframes. Only the recording browser drops the app's anti-framing headers and bypasses its service worker. Never loosen either in the app.
- When a screen shown in the video changes visibly, prompt user to re-record the scenes that show it.

### Product guide and brochure

`/product-guide` and `/brochure` are the printable sources of `public/product-guide.pdf` and `public/brochure.pdf`, both linked from the closing section of the homepage. Their screenshots live in `public/product-guide/`. With the app running, `bun run pdfs` prints both.

### Tests

**Test-driven development (TDD):** For new features, bugs, or behavior changes, write or update focused tests (including edge cases).

Bun tests run against **in-memory Postgres via PGlite** by default. The preload ([tests/setup/preload.ts](tests/setup/preload.ts)) boots one PGlite instance per worker, applies the Drizzle schema plus custom functions and triggers, mocks `~/db`, and mocks auth (`getAuthSession` via AsyncLocalStorage). Bootstrap: [tests/setup/pglite-db.ts](tests/setup/pglite-db.ts).

`bun run test:real` runs the same suite against a real server. It requires `DATABASE_URL` and a schema applied with `db:push`.

**PGlite constraint:** PGlite has a single connection, so calling the outer `db` client (or any helper that uses it) inside `db.transaction(...)` deadlocks. Run plan and quota checks before opening the transaction, or pass `tx` into loaders.

**Verify a test can fail:** after writing one, break the code it covers, confirm it goes red, then restore. A test that cannot fail reads as coverage and hides bugs.

**Tests must not depend on the machine clock.** Date-sensitive work should pass under any `TZ`. Check with `TZ=Pacific/Kiritimati bun test`, `TZ=Etc/GMT+12 bun test`, and `TZ=America/Havana bun test`, a zone that shifts at midnight. Pin the current time with `setSystemTime` from `bun:test` rather than computing offsets from the real clock.

**`db.execute` result shape differs by driver:** postgres-js returns a row array, PGlite returns `{ rows }`. Normalise before reading, as `toRows` in `tests/db/fk-indexes.test.ts` does.

**Fixtures** (full API in [tests/helpers/fixtures.ts](tests/helpers/fixtures.ts)):

```ts
const fx = new Fixtures()
afterEach(() => fx.cleanup())

const ws = await fx.workspace({ plan: 'pro' }) // plan + restaurant + owner/admin/staff
await asUser(ws.owner, () => someAction(...))
```

Use `asUser` / `asAnonymous` to set the action actor. Suites live under `tests/restaurants/`, `tests/admin/`, `tests/db/`, and `tests/lib/`.

### Documentation

The docs under `src/app/docs` are for restaurant owners, admins, and staff. When you add or change a feature they can see, update the matching page in the same change.

- Write for someone running a restaurant: name the sidebar page, the button, and the field, in plain words.
- Keep internals out: no architecture, identifiers, refresh intervals, thresholds, or platform administration.
- Start each page with `Access` and use `Callout` for notes and warnings. Both live in `src/app/docs/_components`.
- Register new pages in `src/lib/docs-navigation.ts`. The sidebar, search, pager, and sitemap read from it.
- Link to app pages with `DocsRestaurantLink`. Use `useDocsFromHref` and `useDocsFromParam` from `~/lib/docs-href` for links that leave or return to the app.
- Never hardcode the product name. Use `siteConfig.name` from `~/lib/siteConfig`.

### Legal pages

The privacy policy and terms of service live in `src/app/(marketing)`. Read both when you change how the platform behaves. If a change makes either page inaccurate or incomplete, update it and `siteConfig.legal.lastUpdated` in the same change. Describe what an end user experiences, never internal architecture.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
