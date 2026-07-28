# AGENTS.md

This file provides shared guidance for agentic coding tools working in this repository.

## What is this project

Twilight Halo is a multi-tenant SaaS platform for restaurant operations: QR-code table ordering, menu management, billing, invoicing, and payments. Users own restaurant workspaces; staff operate within them.

## Coding preferences

- Keep things simple. Channel “yagni” energy unless told otherwise.
- Type safety is useful; take advantage of it.
- Don't write code that introduces security vulnerabilities. Include authorization checks and input validation, and follow security best practices.
- Don't be scared to propose bold ideas or breaking changes if they can meaningfully benefit our work.
- Be careful with destructive actions I haven't explicitly requested.
- Write performant, optimized code.
- Tests are good! Endless smoke tests and “regression tests” for feature deletions are much less good. Tests should be focused, not slop.
- Comments are a great way to clarify functionality and how code is used. Don't comment every line. Concisely describe how functions and classes are used above their definitions, and explain only the tricky lines.
- If you need a paragraph-long comment to justify why a workaround is OK, the code is wrong. Fix the code unless I tell you otherwise.
- When designing or building something new, ask me about any design or flow decision you're unsure about, unless the answer is obvious. I'd rather clarify upfront than redo work built on an assumption. When you ask, give your recommendation and suggested answers so I can confirm, redirect, or decide.
- Report any bug, problem, or security issue you notice anywhere in the codebase, even if it's unrelated to the current work. Don't silently fix or ignore it.

## Commands

```bash
bun run dev          # Start Next.js dev server
bun run build        # Production build
bun run lint         # ESLint
bun run type-check   # TypeScript check (uses tsgo, faster than tsc)
bun run format       # Prettier

bun run db:push      # Run setup-db script then drizzle-kit push
bun run db:studio    # Open Drizzle Studio
bun run db:seed      # Seed database
bun run db:reset     # Reset database

bun test             # Bun tests (uses in-memory PGlite by default)
bun run test:real    # Same test suite against real Postgres (TEST_DATABASE=postgres)
bun run email:dev    # React Email preview server (src/emails/)
```

### Formatting after changes

After editing code, run Prettier before finishing:

- **Few files**: format only what you touched:
  ```bash
  bunx prettier --write path/to/file.ts path/to/other.tsx
  ```
- **Many files or a broad refactor**: format the whole codebase:
  ```bash
  bun run format
  ```

## Required environment variables

Defined and validated in [src/env.ts](src/env.ts) via `@t3-oss/env-nextjs`:

- `APP_ENV`: `development | staging | production`
- `DATABASE_URL`: PostgreSQL connection string
- `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`
- `BETTER_AUTH_GITHUB_ID`, `BETTER_AUTH_GITHUB_SECRET`
- `BETTER_AUTH_GOOGLE_ID`, `BETTER_AUTH_GOOGLE_SECRET`
- `EMAIL_SERVER_USER`, `EMAIL_SERVER_PASSWORD`, `EMAIL_SERVER_HOST`, `EMAIL_SERVER_PORT`, `EMAIL_FROM`
- `GOOGLE_GENERATIVE_AI_API_KEY`

**R2 storage** (optional): All five variables enable R2 mode. Otherwise, the app uses base64 development mode.

- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`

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

Plans gate ordering, invoicing, payments, and email, and set numeric limits for tables, menu items, staff, and monthly orders. Quota assertions live in [src/lib/plan-limits.ts](src/lib/plan-limits.ts): call the relevant `assert*Quota` function before creating a resource.

Restaurant plan assignments are manual and date-based. Assignment history is stored in the `subscriptions` table using `startedAt` and `endsAt`; the row whose `startedAt` is in the past and whose `endsAt` is null or in the future is the active plan. Admin and superadmin users assign plans from `/admin/restaurants`. New restaurants receive the active trial plan automatically.

### Database

Schema is all in [src/db/schema.ts](src/db/schema.ts). All enums live in [src/db/enums.ts](src/db/enums.ts). Reusable column helpers (CUID IDs, timestamps, decimal prices) are in `src/db/common.ts`. IDs use CUID2 with a model-name prefix (e.g., `user_xxx`, `restaurant_xxx`).

### File storage (R2)

Storage logic is in [src/lib/storage.ts](src/lib/storage.ts). When all five R2 env vars are present, files are uploaded directly to R2 via presigned PUT URLs; otherwise the app falls back to base64 data URLs (dev mode).

Image DB fields hold one of: R2 object key, `data:` base64, or `https://` URL. Use `resolveImageUrl` before rendering and `isR2Key` before calling `confirmUpload`/`deleteFile`. Call `confirmUpload(newKey, oldKey?)` in the server action that saves the resource to mark the upload permanent and delete the replaced file.

The `FileUpload` component ([src/app/(app)/app/components/file-upload.tsx](<src/app/(app)/app/components/file-upload.tsx>)) handles the client-side upload flow. Pass `currentUrl` as the output of `resolveImageUrl` from the parent server component. The `sizes` prop must match the rendered widget width.

### Email

Templates are React Email components in `src/emails/`. Send via helpers in [src/lib/email-service.ts](src/lib/email-service.ts), which uses Nodemailer under the hood.

### Tests

**Test-driven development (TDD):** For new features, bugs, or behavior changes, write tests, including edge cases, or update existing ones.

Bun tests use **in-memory Postgres via Electric PGlite** (WASM) by default. Preload boots one PGlite instance per worker, applies the Drizzle schema + custom functions/triggers, and mocks `~/db`. Auth is **mocked** (`getAuthSession` via AsyncLocalStorage). Preload: [tests/setup/preload.ts](tests/setup/preload.ts). PGlite bootstrap: [tests/setup/pglite-db.ts](tests/setup/pglite-db.ts). Helpers: [tests/helpers/fixtures.ts](tests/helpers/fixtures.ts).

Escape hatch for running tests against a real server: `bun run test:real` (sets `TEST_DATABASE=postgres`; requires `DATABASE_URL` + schema via `db:push`).

**PGlite constraint:** PGlite has a single connection, so calling the outer `db` client (or any helper that uses it) inside `db.transaction(...)` deadlocks. Run plan and quota checks before opening the transaction, or pass `tx` into loaders.

```ts
const fx = new Fixtures()
afterEach(() => fx.cleanup())

const ws = await fx.workspace({ plan: 'pro' }) // plan + restaurant + owner/admin/staff
await asUser(ws.owner, () => someAction(...))
```

- `fx.workspace({ plan: 'essentials' | 'pro' | 'ultimate' })`: full workspace
- `fx.ops(restaurant)`: table, open session, category, and menu item for order and invoice tests
- `fx.seedOrder(restaurant, { menuItem, status?, total? })`: inserts a sales order and line item
- `fx.updatePlan(planId, patch)`: updates plan quotas or flags in the test fixture
- `fx.addMember(restaurantId, 'admin' | 'staff')`: adds a restaurant member
- `fx.platformUser('admin' | 'superadmin')`: creates a platform user for admin-panel tests
- `asUser(user, fn)` / `asAnonymous(fn)`: sets the action actor; the public menu uses `asAnonymous` and a cookie jar
- `fx.cleanup()`: deletes tracked restaurants (cascade), support tickets, users, and plans

**Restaurant suite** (`tests/restaurants/`): lifecycle, settings/theme, menu, tables/sessions, orders, invoices, public guest cart/checkout/reviews, members, tax classes, plan gating, quotas, dashboard/feedback, support tickets.

**Admin suite** (`tests/admin/`): dashboard, restaurants/plan assignment, support/feedback/contact leads, auth/RBAC (`admin` vs `superadmin` vs regular user).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.
<!-- END:nextjs-agent-rules -->
