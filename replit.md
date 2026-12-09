# Mithl Ajrih (مثل أجره)

A mobile-first Ramadan giving demo: donors fund today's iftar meals for fictional Cairo charities, prepared by fictional partner restaurants.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/mithl-ajrih run dev` — frontend (use its managed workflow for PORT and BASE_PATH)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/mithl-ajrih/` — React + Tailwind app (donor giving, organization sign-in/sign-up, charity & restaurant dashboards, public iftar tracking)
- `artifacts/api-server/src/routes/` — `auth.ts` (sessions & demo accounts), `giving.ts` (needs, totals, demo donations, tracking), `charity.ts` (posting needs, confirm received), `restaurant.ts` (kitchen settings, cooking/delivered), `storage.ts` (App Storage presigned uploads & photo serving)
- `artifacts/api-server/src/lib/seed.ts` — idempotent daily fictional sample data and demo accounts
- `lib/db/src/schema/` — charities, restaurants, iftar_needs, donations, accounts, sessions, delivery_uploads
- `lib/api-spec/openapi.yaml` — source of truth for API contracts

## Architecture decisions

- Use Cairo calendar dates for "today," not the server's timezone.
- Create fictional needs and matching donations together so seeded progress and totals agree.
- Create a new day's demo needs without rewriting past dates or deleting donations; this keeps a fresh preview useful after midnight.
- Never run schema DDL at server startup; use development schema push and Replit's managed publish-time schema flow.

## Product

Today's iftar needs and totals, meal selection, optional donor names/anonymity, demo payment confirmation, thank-you receipts and sharing, About, and charity/restaurant role placeholders.

## User preferences

- No real payments, real card details, or sign-in in this version.
- All charities and restaurants are fictional. Keep that disclosure visible.
- Charity and Restaurant are intentionally placeholders; the user plans to build those in a later prompt.
- Keep this one deployable web app, mobile-first. Do not add unrequested features.
- User brand: navy `#0F1B2D`, gold `#C9A227`, cream `#FAF6EE`, text `#1C2433`; Inter English, Aref Ruqaa logo, Amiri Arabic.

## Gotchas

- Maghrib is a clearly labeled demo approximation of 5:00 pm Cairo time, not a prayer-time service.
- API amounts are server-calculated; row locking prevents concurrent donors from exceeding remaining meals.
- Reuse a payment request ID on retries to avoid recording a donation twice.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
