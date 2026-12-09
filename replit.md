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

Mobile-first Ramadan iftar giving app connecting Cairo donors, charities, and partner restaurants:
- **Donor flow (no sign-in):** Browse today's verified, restaurant-accepted iftar needs with meal options, prices, and 2-hour funding cutoffs; fund meals in 3 taps (demo payment only); track an iftar across a 5-step public timeline (Accepted by restaurant → Funded → Cooking → Delivered with photo → Received by charity).
- **Charity accounts:** Sign up/sign in (demo auto-verified with Verified badge), view My needs first, post today's iftar needs by picking a restaurant (with neighborhood-based suggestion) and one of its meal options, cancel awaiting or zero-donation needs, and confirm delivery receipt.
- **Restaurant accounts:** Two-step sign-up including 1–3 iftar meal options (name, description, EGP price, optional photo) and one daily kitchen capacity; edit menu and capacity anytime in My kitchen; accept or decline New requests; close funding early to cook funded meals; start cooking Fully funded or Ready to cook orders; mark delivered with a persistent proof-of-delivery photo in App Storage.

### Need statuses
- `awaiting restaurant` — Newly posted by a charity; hidden from donors; counts toward restaurant capacity; charity can cancel; restaurant can Accept or Decline.
- `open` — Accepted by the restaurant and visible to donors until fully funded or 2 hours before delivery (Cairo time); counts toward capacity; charity can cancel while 0 meals are funded; restaurant can close funding early once ≥ 1 meal is funded.
- `fully funded` — All target meals funded; ready for restaurant to Start cooking.
- `ready to cook` — Funding cutoff passed with partial funding (> 0 meals); `mealsToCook` equals funded meals; ready for restaurant to Start cooking.
- `cooking` — Restaurant is preparing `mealsToCook` meals; can Mark delivered with a photo upload.
- `delivered` — Delivery photo saved in App Storage; charity can Confirm received (sets `receivedAt`).
- `declined` — Restaurant declined the request (with optional reason); capacity released.
- `cancelled` — Charity cancelled before any donations; capacity released.
- `not funded` — Funding cutoff passed with 0 donations; capacity released.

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
