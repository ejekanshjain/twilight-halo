# AGENTS.md

This file provides shared guidance for agentic coding tools working in this repository.

## Behaviour

At the beginning of every new session, load the "ponytail" skill in "lite" mode if it is available.

## What is this project

Twilight Halo is a multi-tenant SaaS platform for restaurant operations: QR-code table ordering, menu management, billing, invoicing, and payments. Users own restaurant workspaces; staff operate within them.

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

bun run email:dev    # React Email preview server (src/emails/)
bun run gen:key      # Generate PAYMENT_GATEWAY_ENCRYPTION_KEY
```

## Required environment variables

Defined and validated in [src/env.ts](src/env.ts) via `@t3-oss/env-nextjs`:

- `APP_ENV` — `development | staging | production`
- `DATABASE_URL` — PostgreSQL connection string
- `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`
- `BETTER_AUTH_GITHUB_ID`, `BETTER_AUTH_GITHUB_SECRET`
- `BETTER_AUTH_GOOGLE_ID`, `BETTER_AUTH_GOOGLE_SECRET`
- `EMAIL_SERVER_USER`, `EMAIL_SERVER_PASSWORD`, `EMAIL_SERVER_HOST`, `EMAIL_SERVER_PORT`, `EMAIL_FROM`
- `GOOGLE_GENERATIVE_AI_API_KEY`
- `PAYMENT_GATEWAY_ENCRYPTION_KEY` — 64-character hex string (generate with `bun run gen:key`)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` — platform Razorpay credentials for SaaS subscription billing

**R2 storage (optional — all five required to enable R2 mode, otherwise falls back to base64 dev mode):**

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

- `actionClient` — injects auth session into ctx; no auth required
- `authActionClient` — requires authenticated user
- `adminActionClient` — requires `admin` or `superadmin` system role
- `superAdminActionClient` — requires `superadmin` system role

Actions live alongside routes in `actions/` directories. Zod validation schemas for actions are in co-located `.validation.ts` files.

### Two-tier RBAC

**System level** (Better Auth admin plugin, defined in [src/lib/permissions.ts](src/lib/permissions.ts)):

- `user` — regular customer (no admin panel)
- `admin` — can access `/admin` panel, customer data, support; no user-management or payment gateway access
- `superadmin` — full control, including user management, impersonation, payment gateways

**Restaurant level** (defined in [src/lib/rbac.ts](src/lib/rbac.ts)):

- `owner` — full control including deletion and ownership transfer
- `admin` — manager; same as owner except ownership operations
- `staff` — operational only (orders, menu viewing, tables)

Restaurant-level access is asserted via helpers in [src/lib/restaurant-access.ts](src/lib/restaurant-access.ts): `assertMember`, `assertRole`, `assertCanManageRestaurant`, `assertCanOperateRestaurant`.

### Plan/quota enforcement

Plans gate features (ordering, invoicing, payments, email) and set numeric limits (tables, menu items, staff, monthly orders). Quota assertions live in [src/lib/plan-limits.ts](src/lib/plan-limits.ts) — call the relevant `assert*Quota` function before creating any resource.

### Database

Schema is all in [src/db/schema.ts](src/db/schema.ts). All enums live in [src/db/enum.ts](src/db/enum.ts). Reusable column helpers (CUID IDs, timestamps, decimal prices) are in `src/db/common.ts`. IDs use CUID2 with a model-name prefix (e.g., `user_xxx`, `restaurant_xxx`).

### Payment gateways

**SaaS billing (platform):** credentials come from env vars (`RAZORPAY_KEY_ID` etc.) — no DB row. Used by `src/lib/saas-billing.ts` to create Razorpay customers (keyed to restaurants), manage subscription checkout, and handle webhooks.

**Diner payments (per restaurant):** credentials are stored encrypted in the `payment_gateways` table. Use `decryptGatewaySecret` from [src/lib/payment-gateway-crypto.ts](src/lib/payment-gateway-crypto.ts) to read them.

Webhook handlers: `src/app/api/payments/razorpay/webhook/route.ts`.

### File storage (R2)

Storage logic is in [src/lib/storage.ts](src/lib/storage.ts). When all five R2 env vars are present, files are uploaded directly to R2 via presigned PUT URLs; otherwise the app falls back to base64 data URLs (dev mode).

Image DB fields hold one of: R2 object key, `data:` base64, or `https://` URL. Use `resolveImageUrl` before rendering and `isR2Key` before calling `confirmUpload`/`deleteFile`. Call `confirmUpload(newKey, oldKey?)` in the server action that saves the resource to mark the upload permanent and delete the replaced file.

The `FileUpload` component ([src/app/(app)/app/components/file-upload.tsx](<src/app/(app)/app/components/file-upload.tsx>)) handles the client-side upload flow. Pass `currentUrl` as the output of `resolveImageUrl` from the parent server component. The `sizes` prop must match the rendered widget width.

### Email

Templates are React Email components in `src/emails/`. Send via helpers in [src/lib/email-service.ts](src/lib/email-service.ts), which uses Nodemailer under the hood.
