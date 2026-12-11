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
- Reset only demo-mode needs and donations at the start of each Cairo day; preserve real sign-ups and their data.
- Never run schema DDL at server startup; use development schema push and Replit's managed publish-time schema flow.

## Product

Mobile-first Ramadan iftar giving app with a start page (`/`) and three visually distinct, separated role spaces (with automatic sign-out on "Switch role" or opening a different role's space):
- **Start page (`/`):** Navy hero with hadith, today's giving totals, three role doors ("I want to give iftar" → `/give`, "I'm a charity" → `/charity`, "I'm a restaurant" → `/restaurant`), and a 4-step "Judges: try it in 3 minutes" walkthrough.
- **Donor space (`/give`, `/give/:id`, `/thank-you`, `/track/:token`, `/about` — gold accent):** Browse today's verified, restaurant-accepted iftar needs with meal options, prices, and 2-hour funding cutoffs; fund meals in 3 taps (demo payment only, no sign-in); track an iftar across a 5-step public timeline (Accepted by restaurant → Funded → Cooking → Delivered with photo → Received by charity).
- **Charity space (`/charity` — soft teal `#2E7D74` accent):** Signed-out landing with Sign in, Create a charity account, and Try demo charity. Signed-in view has a role banner and two tabs (`My needs` default, `Post a need`): view status/progress/photos, cancel awaiting or zero-donation needs, confirm delivery receipt, and post needs by picking a suggested nearby restaurant and one of its meal options.
- **Restaurant space (`/restaurant` — warm terracotta `#B5533C` accent):** Signed-out landing with Sign in, Create a restaurant account (2-step sign-up with 1–3 meal options and daily capacity), and Try demo restaurant. Signed-in view has a role banner with daily capacity bar and three tabs (`New requests` with badge count, `Today's orders`, `My kitchen`): accept/decline requests, close funding early, start cooking Fully funded or Ready to cook orders, mark delivered with a proof photo in App Storage, and edit menu/capacity anytime.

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

- Demo payments only — no real money or card details. Donors never need to sign in; charities and restaurants have full email/password accounts plus one-tap demo accounts.
- All sample charities and restaurants are fictional. Keep that disclosure visible.
- Keep the three role spaces (Donor, Charity, Restaurant) clearly separated with distinct role tags and a one-tap "Switch role" back to the start page.
- Keep this one deployable web app, mobile-first. Do not add unrequested features.
- User brand: navy `#0F1B2D`, gold `#C9A227`, cream `#FAF6EE`, text `#1C2433`; role accents: Donor gold `#C9A227`, Charity soft teal `#2E7D74`, Restaurant warm terracotta `#B5533C`; Inter English, Aref Ruqaa logo, Amiri Arabic.

## Gotchas

- The demo countdown follows the next fundable demo need; real charity delivery times remain before the 5:00 pm Cairo demo Maghrib.
- Only seeded demo needs and the two demo accounts use rolling demo schedules (delivery about 4 hours ahead); real sign-ups keep the 2-hour Cairo cutoff and before-Maghrib rule.
- Keep 3 fundable demo Open needs and exactly 3 Al-Noor/Bait El Ful examples: Awaiting, partly funded Open, and Delivered pending receipt. Capacity counts meals, not people; use `feeds` only for donor-facing people totals.
- Reset only demo-mode needs and donations once per Cairo day; preserve one delivered sample photo for the Recently funded list.
- API amounts are server-calculated; row locking prevents concurrent donors from exceeding remaining meals.
- Reuse a payment request ID on retries to avoid recording a donation twice.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
