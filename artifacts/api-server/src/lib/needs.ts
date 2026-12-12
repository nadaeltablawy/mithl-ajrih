import { pool } from "@workspace/db";
import { isDemoNeed } from "@workspace/api-zod/demo";

export const ACTIVE_CAPACITY_STATUSES = [
  "awaiting restaurant",
  "open",
  "fully funded",
  "ready to cook",
  "cooking",
  "delivered",
] as const;

export const DONOR_VISIBLE_STATUSES = [
  "open",
  "fully funded",
  "ready to cook",
  "cooking",
  "delivered",
] as const;

export function cairoNowMinutes(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return (hour === 24 ? 0 : hour) * 60 + minute;
}

function cairoClockNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function pseudoUtcMinutes(year: number, month: number, day: number, hour: number, minute: number) {
  return Math.floor(Date.UTC(year, month - 1, day, hour, minute) / 60_000);
}

export function addCairoMinutes(offset: number): { date: string; time: string } {
  const now = cairoClockNow();
  const shifted = new Date(Date.UTC(now.year, now.month - 1, now.day, now.hour, now.minute + offset));
  const date = [
    shifted.getUTCFullYear(),
    String(shifted.getUTCMonth() + 1).padStart(2, "0"),
    String(shifted.getUTCDate()).padStart(2, "0"),
  ].join("-");
  const time = `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}`;
  return { date, time };
}

export function minutesUntilCairoDateTime(date: string, hhmm: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = hhmm.split(":").map(Number);
  const now = cairoClockNow();
  return pseudoUtcMinutes(year, month, day, hour, minute) -
    pseudoUtcMinutes(now.year, now.month, now.day, now.hour, now.minute);
}

/**
 * Demo needs stay dated on the current Cairo day so they count toward today's
 * capacity and totals, even when a +4h rolling time wraps past midnight (e.g. 01:30).
 */
export function demoMinutesUntilDelivery(date: string, hhmm: string): number {
  const raw = minutesUntilCairoDateTime(date, hhmm);
  const now = cairoClockNow();
  const today = `${now.year}-${String(now.month).padStart(2, "0")}-${String(now.day).padStart(2, "0")}`;
  if (date === today && raw < 0 && raw + 1440 <= 480) {
    return raw + 1440;
  }
  return raw;
}

export function nextCairoDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

export function parseHhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (Number.isFinite(h) ? h : 16) * 60 + (Number.isFinite(m) ? m : 45);
}

export function cutoffMinutes(deliveryTimeHhmm: string): number {
  return Math.max(0, parseHhmmToMinutes(deliveryTimeHhmm) - 120);
}

export function formatMinutes12h(totalMin: number): string {
  const clamped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  const period = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function formatDeliveryTime(hhmm: string): string {
  const mins = parseHhmmToMinutes(hhmm);
  const label = formatMinutes12h(mins);
  return mins <= 17 * 60 ? `Before Maghrib · ${label}` : `Today · ${label}`;
}

export function formatDemoDeliveryTime(date: string, hhmm: string): string {
  const today = cairoClockNow();
  const todayText = `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`;
  const tomorrowText = nextCairoDate(todayText);
  const dayLabel = date === todayText ? "Today" : date === tomorrowText ? "Tomorrow" : date;
  return `${dayLabel} · ${formatMinutes12h(parseHhmmToMinutes(hhmm))}`;
}

function demoHoursLabel(minutes: number): string {
  if (minutes <= 0) return "closed";
  if (minutes < 60) return "in less than an hour";
  const hours = Math.ceil(minutes / 60);
  return `in about ${hours} hour${hours === 1 ? "" : "s"}`;
}

function demoDeliveryLabel(minutesUntilDelivery: number, status: string): string {
  if (status === "delivered") return "Iftar · delivered";
  if (status === "cooking") return "Iftar · cooking now";
  if (minutesUntilDelivery <= 0) return "Iftar · funding closed";
  return `Iftar · ${demoHoursLabel(minutesUntilDelivery)}`;
}

/**
 * Transitions any open needs on `date` whose funding cutoff (2 hours before delivery) has passed:
 * - fully funded -> 'fully funded'
 * - partly funded (meals_funded > 0) -> 'ready to cook' (meals_to_cook = meals_funded)
 * - 0 meals funded -> 'not funded' (capacity released)
 */
export async function syncExpiredCutoffs(date: string): Promise<void> {
  const nowMin = cairoNowMinutes();
  const openRes = await pool.query(
    `SELECT id, delivery_time_hhmm, meals_target, meals_funded
     FROM iftar_needs
     WHERE date = $1 AND status = 'open' AND demo_mode = false`,
    [date],
  );
  for (const row of openRes.rows) {
    const cutoff = cutoffMinutes(String(row.delivery_time_hhmm || "16:45"));
    if (nowMin < cutoff) continue;
    const funded = Number(row.meals_funded);
    const target = Number(row.meals_target);
    if (funded >= target) {
      await pool.query(
        `UPDATE iftar_needs
         SET status = 'fully funded', meals_to_cook = meals_target,
             funding_closed_at = COALESCE(funding_closed_at, NOW()),
             funded_at = COALESCE(funded_at, NOW())
         WHERE id = $1 AND status = 'open'`,
        [row.id],
      );
    } else if (funded > 0) {
      await pool.query(
        `UPDATE iftar_needs
         SET status = 'ready to cook', meals_to_cook = meals_funded,
             funding_closed_at = COALESCE(funding_closed_at, NOW())
         WHERE id = $1 AND status = 'open'`,
        [row.id],
      );
    } else {
      await pool.query(
        `UPDATE iftar_needs
         SET status = 'not funded', meals_to_cook = 0,
             funding_closed_at = COALESCE(funding_closed_at, NOW())
         WHERE id = $1 AND status = 'open'`,
        [row.id],
      );
    }
  }
}

const NEED_SELECT = `
  SELECT n.id, c.name AS "charityName", c.neighborhood, c.description, c.logo_initial AS "logoInitial",
    c.verified, r.name AS "restaurantName",
    n.meal_option_id AS "mealOptionId", n.meal_name AS "mealName",
    COALESCE(NULLIF(n.meal_description, ''), r.meal_description) AS "mealDescription",
    n.price_per_meal AS "pricePerMeal", r.daily_capacity AS "dailyCapacity",
    n.date::text AS date, n.meals_target AS "mealsTarget", n.meals_funded AS "mealsFunded",
    n.meals_to_cook AS "mealsToCook", n.feeds,
    n.delivery_place AS "deliveryPlace", n.delivery_time AS "deliveryTime",
    n.delivery_time_hhmm AS "deliveryTimeHhmm",
    n.note, n.status, n.demo_mode AS "demoMode", n.demo_visitor_id AS "demoVisitorId",
    n.decline_reason AS "declineReason",
    n.photo_object_path AS "photoObjectPath", n.photo_is_sample AS "photoIsSample",
    mo.photo_object_path AS "mealPhotoObjectPath", n.tracking_token::text AS "trackingToken",
    n.accepted_at AS "acceptedAt", n.funded_at AS "fundedAt",
    n.funding_closed_at AS "fundingClosedAt", n.cooking_at AS "cookingAt",
    n.delivered_at AS "deliveredAt", n.received_at AS "receivedAt"
  FROM iftar_needs n
  JOIN charities c ON c.id = n.charity_id
  JOIN restaurants r ON r.id = n.restaurant_id
  LEFT JOIN meal_options mo ON mo.id = n.meal_option_id
`;

export function formatReferenceCode(id: number): string {
  return `#MA-${1000 + id}`;
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function formatNeedRow(row: Record<string, unknown>, visitorId?: string | null) {
  const id = Number(row.id);
  const photoObjectPath = typeof row.photoObjectPath === "string" ? row.photoObjectPath : null;
  const mealPhotoObjectPath = typeof row.mealPhotoObjectPath === "string" ? row.mealPhotoObjectPath : null;
  const deliveryTimeHhmm = String(row.deliveryTimeHhmm || "16:45");
  const status = String(row.status) as
    | "awaiting restaurant"
    | "open"
    | "fully funded"
    | "ready to cook"
    | "cooking"
    | "delivered"
    | "declined"
    | "cancelled"
    | "not funded";
  const cutoff = cutoffMinutes(deliveryTimeHhmm);
  const demoVisitorId = typeof row.demoVisitorId === "string" ? row.demoVisitorId : null;
  const demoMode = isDemoNeed({ demoMode: Boolean(row.demoMode), demoVisitorId });
  const isVisitorDemo = Boolean(visitorId && demoVisitorId && demoVisitorId === visitorId);
  const date = String(row.date);
  const minutesUntilDelivery = demoMode ? demoMinutesUntilDelivery(date, deliveryTimeHhmm) : null;
  const fundingClosed =
    status !== "open" && status !== "awaiting restaurant"
      ? true
      : status === "open" && (demoMode
        ? (minutesUntilDelivery ?? 0) <= 120
        : cairoNowMinutes() >= cutoff);

  return {
    id,
    referenceCode: formatReferenceCode(id),
    isVisitorDemo,
    charityName: String(row.charityName),
    neighborhood: String(row.neighborhood),
    description: String(row.description),
    logoInitial: String(row.logoInitial),
    verified: Boolean(row.verified),
    restaurantName: String(row.restaurantName),
    mealOptionId: row.mealOptionId != null ? Number(row.mealOptionId) : null,
    mealName: String(row.mealName || "Standard iftar box"),
    mealDescription: String(row.mealDescription ?? ""),
    pricePerMeal: Number(row.pricePerMeal),
    dailyCapacity: Number(row.dailyCapacity),
    date,
    mealsTarget: Number(row.mealsTarget),
    mealsFunded: Number(row.mealsFunded),
    mealsToCook: row.mealsToCook != null ? Number(row.mealsToCook) : null,
    feeds: Math.max(1, Number(row.feeds ?? 1)),
    deliveryPlace: String(row.deliveryPlace),
    deliveryTime: demoMode ? demoDeliveryLabel(minutesUntilDelivery ?? 0, status) : String(row.deliveryTime),
    deliveryTimeHhmm,
    fundingClosesAt: demoMode
      ? status === "awaiting restaurant"
        ? "after acceptance"
        : status === "open"
          ? demoHoursLabel((minutesUntilDelivery ?? 0) - 120)
          : "closed"
      : formatMinutes12h(cutoff),
    fundingClosed,
    demoMode,
    demoMinutesUntilDelivery: minutesUntilDelivery,
    note: String(row.note ?? ""),
    status,
    declineReason: typeof row.declineReason === "string" ? row.declineReason : null,
    photoUrl: photoObjectPath
      ? (photoObjectPath.startsWith("/objects/") ? `/api/storage${photoObjectPath}` : photoObjectPath)
      : null,
    photoIsSample: Boolean(row.photoIsSample) ||
      (Boolean(row.demoMode) && photoObjectPath === "/demo-delivery.jpg"),
    mealPhotoUrl: mealPhotoObjectPath
      ? (mealPhotoObjectPath.startsWith("/objects/") ? `/api/storage${mealPhotoObjectPath}` : mealPhotoObjectPath)
      : null,
    trackingToken: String(row.trackingToken),
    acceptedAt: toIso(row.acceptedAt),
    fundedAt: toIso(row.fundedAt),
    fundingClosedAt: toIso(row.fundingClosedAt),
    cookingAt: toIso(row.cookingAt),
    deliveredAt: toIso(row.deliveredAt),
    receivedAt: toIso(row.receivedAt),
  };
}

export async function fetchNeedById(id: number, visitorId?: string | null) {
  const result = await pool.query(`${NEED_SELECT} WHERE n.id = $1`, [id]);
  return result.rowCount ? formatNeedRow(result.rows[0], visitorId) : null;
}

export async function fetchNeedByToken(token: string, visitorId?: string | null) {
  const result = await pool.query(`${NEED_SELECT} WHERE n.tracking_token = $1`, [token]);
  return result.rowCount ? formatNeedRow(result.rows[0], visitorId) : null;
}

export async function fetchVerifiedNeedsForDate(date: string, visitorId?: string | null) {
  const tomorrow = nextCairoDate(date);
  const result = await pool.query(
    `WITH ranked_demo_open AS (
       SELECT n.id,
         ROW_NUMBER() OVER (
           PARTITION BY n.charity_id
           ORDER BY (n.accepted_at IS NOT NULL) DESC, n.accepted_at DESC NULLS LAST, n.id DESC
         ) AS charity_rank
       FROM iftar_needs n
       WHERE n.demo_mode = true AND n.demo_visitor_id IS NULL
         AND n.status = 'open' AND n.meals_funded < n.meals_target
         AND n.date BETWEEN $1::date AND $1::date + 14
     ),
     visible_demo_open AS (
       SELECT id, ROW_NUMBER() OVER (ORDER BY id DESC) AS visible_rank
       FROM ranked_demo_open WHERE charity_rank = 1
     )
     ${NEED_SELECT}
      WHERE (n.date = $1 OR (n.demo_mode = true AND (
          n.date = $2 OR (n.status = 'open' AND n.date BETWEEN $1::date AND $1::date + 14)
        )))
       AND c.verified = true
       AND n.status = ANY($3::text[])
       AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $4)
       AND (
         n.demo_mode = false
         OR n.demo_visitor_id = $4
         OR n.status <> 'open'
         OR (n.accepted_at IS NOT NULL AND n.accepted_at >= NOW() - INTERVAL '4 hours' AND n.meals_funded = 0)
         OR n.id IN (SELECT id FROM visible_demo_open WHERE visible_rank <= 3)
       )
     ORDER BY (n.demo_visitor_id IS NOT NULL AND n.demo_visitor_id = $4) DESC, (n.status = 'open') DESC, n.id DESC`,
    [date, tomorrow, DONOR_VISIBLE_STATUSES, visitorId ?? null],
  );
  const formatted = result.rows.map((r) => formatNeedRow(r, visitorId));
  const nowMs = Date.now();
  const isFreshlyAccepted = (need: (typeof formatted)[number]) => {
    if (!need.acceptedAt) return false;
    const ms = Date.parse(need.acceptedAt);
    return Number.isFinite(ms) && nowMs - ms < 15 * 60 * 1000;
  };
  const minutesLeft = (need: (typeof formatted)[number]) =>
    need.demoMinutesUntilDelivery ?? (parseHhmmToMinutes(need.deliveryTimeHhmm) - cairoNowMinutes());
  const fundable = formatted
    .filter((need) => need.status === "open" && !need.fundingClosed && need.mealsFunded < need.mealsTarget)
    .sort((a, b) => {
      if (a.isVisitorDemo !== b.isVisitorDemo) return a.isVisitorDemo ? -1 : 1;
      const aFresh = isFreshlyAccepted(a);
      const bFresh = isFreshlyAccepted(b);
      if (aFresh !== bFresh) return aFresh ? -1 : 1;
      if (aFresh && bFresh) {
        return (Date.parse(b.acceptedAt || "") || 0) - (Date.parse(a.acceptedAt || "") || 0);
      }
      return minutesLeft(a) - minutesLeft(b) || a.id - b.id;
    });
  const recentTimestamp = (need: (typeof formatted)[number]) =>
    Date.parse(need.deliveredAt || need.cookingAt || need.fundedAt || need.acceptedAt || "") || 0;
  const recentlyFunded = formatted
    .filter((need) => ["fully funded", "ready to cook", "cooking", "delivered"].includes(need.status))
    .sort((a, b) => {
      if (a.isVisitorDemo !== b.isVisitorDemo) return a.isVisitorDemo ? -1 : 1;
      return recentTimestamp(b) - recentTimestamp(a) || b.id - a.id;
    })
    .slice(0, 4);
  return [...fundable, ...recentlyFunded];
}

export async function fetchCharityNeeds(charityId: number, visitorId?: string | null, limit?: number) {
  const limitSql = limit == null ? "" : "LIMIT $3";
  const result = await pool.query(
    `${NEED_SELECT}
     WHERE n.charity_id = $1
       AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $2)
     ORDER BY (n.demo_visitor_id IS NOT NULL AND n.demo_visitor_id = $2) DESC, n.date DESC,
       CASE n.status WHEN 'awaiting restaurant' THEN 0 WHEN 'open' THEN 1 ELSE 2 END,
       n.id DESC ${limitSql}`,
    limit == null ? [charityId, visitorId ?? null] : [charityId, visitorId ?? null, limit],
  );
  return result.rows.map((r) => formatNeedRow(r, visitorId));
}

export async function fetchRestaurantOrdersForDate(
  restaurantId: number,
  date: string,
  visitorId?: string | null,
  isDemoRestaurant = false,
) {
  const result = await pool.query(
    `${NEED_SELECT}
     WHERE n.restaurant_id = $1
       AND (n.date = $2 OR (n.demo_mode = true AND n.date BETWEEN $2::date AND $2::date + 14))
       AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $3)
     ORDER BY (n.demo_visitor_id IS NOT NULL AND n.demo_visitor_id = $3) DESC, n.id DESC`,
    [restaurantId, date, visitorId ?? null],
  );
  const formatted = result.rows.map((r) => formatNeedRow(r, visitorId));
  if (isDemoRestaurant && visitorId) {
    const hasVisitorAwaiting = formatted.some((o) => o.isVisitorDemo && o.status === "awaiting restaurant");
    if (hasVisitorAwaiting) {
      return formatted.filter((o) => !(o.status === "awaiting restaurant" && o.demoMode && !o.isVisitorDemo));
    }
  }
  return formatted;
}

export async function fetchKitchenWithMeals(restaurantId: number, date: string, visitorId?: string | null) {
  const rRes = await pool.query(
    `SELECT r.id, r.name, r.neighborhood, r.daily_capacity AS "dailyCapacity",
        COALESCE(SUM(COALESCE(n.meals_to_cook, n.meals_target))
          FILTER (WHERE n.status = ANY($3::text[])), 0)::int AS booked
      FROM restaurants r
      LEFT JOIN iftar_needs n ON n.restaurant_id = r.id
        AND (n.date = $2 OR (n.demo_mode = true AND n.date BETWEEN $2::date AND $2::date + 14))
        AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $4)
      WHERE r.id = $1
      GROUP BY r.id`,
    [restaurantId, date, ACTIVE_CAPACITY_STATUSES, visitorId ?? null],
  );
  if (!rRes.rowCount) return null;
  const row = rRes.rows[0];
  const dailyCapacity = Number(row.dailyCapacity);
  const booked = Math.min(Number(row.booked), dailyCapacity);
  const mRes = await pool.query(
    `SELECT id, name, description, price_per_meal AS "pricePerMeal", feeds,
        photo_object_path AS "photoObjectPath"
     FROM meal_options
     WHERE restaurant_id = $1 AND active = true
     ORDER BY sort_order ASC, id ASC`,
    [restaurantId],
  );
  const meals = mRes.rows.map((m) => ({
    id: Number(m.id),
    name: String(m.name),
    description: String(m.description),
    pricePerMeal: Number(m.pricePerMeal),
    feeds: Number(m.feeds),
    photoUrl: typeof m.photoObjectPath === "string" ? `/api/storage${m.photoObjectPath}` : null,
  }));
  const minPrice = meals.length ? Math.min(...meals.map((m) => m.pricePerMeal)) : null;
  return {
    id: Number(row.id),
    name: String(row.name),
    neighborhood: String(row.neighborhood),
    dailyCapacity,
    booked,
    remainingCapacity: Math.max(0, dailyCapacity - booked),
    minPrice,
    meals,
  };
}

export async function fetchAvailableKitchens(date: string) {
  const rRes = await pool.query(
    `SELECT r.id, r.name, r.neighborhood, r.daily_capacity AS "dailyCapacity",
        COALESCE(SUM(COALESCE(n.meals_to_cook, n.meals_target))
          FILTER (WHERE n.status = ANY($2::text[])), 0)::int AS booked
      FROM restaurants r
      LEFT JOIN iftar_needs n ON n.restaurant_id = r.id
        AND n.demo_visitor_id IS NULL
        AND (n.date = $1 OR (n.demo_mode = true AND n.date BETWEEN $1::date AND $1::date + 14))
      GROUP BY r.id
      HAVING r.daily_capacity - COALESCE(SUM(COALESCE(n.meals_to_cook, n.meals_target))
        FILTER (WHERE n.status = ANY($2::text[])), 0) > 0
      ORDER BY r.name`,
    [date, ACTIVE_CAPACITY_STATUSES],
  );
  if (!rRes.rowCount) return [];
  const ids = rRes.rows.map((r) => Number(r.id));
  const mRes = await pool.query(
    `SELECT id, restaurant_id AS "restaurantId", name, description,
        price_per_meal AS "pricePerMeal", feeds, photo_object_path AS "photoObjectPath"
     FROM meal_options
     WHERE restaurant_id = ANY($1::int[]) AND active = true
     ORDER BY sort_order ASC, id ASC`,
    [ids],
  );
  const byRest = new Map<number, Array<{ id: number; name: string; description: string; pricePerMeal: number; feeds: number; photoUrl: string | null }>>();
  for (const m of mRes.rows) {
    const rid = Number(m.restaurantId);
    const list = byRest.get(rid) ?? [];
    list.push({
      id: Number(m.id),
      name: String(m.name),
      description: String(m.description),
      pricePerMeal: Number(m.pricePerMeal),
      feeds: Number(m.feeds),
      photoUrl: typeof m.photoObjectPath === "string" ? `/api/storage${m.photoObjectPath}` : null,
    });
    byRest.set(rid, list);
  }

  return rRes.rows
    .map((row) => {
      const meals = byRest.get(Number(row.id)) ?? [];
      const minPrice = meals.length ? Math.min(...meals.map((m) => m.pricePerMeal)) : null;
      return {
        id: Number(row.id),
        name: String(row.name),
        neighborhood: String(row.neighborhood),
        dailyCapacity: Number(row.dailyCapacity),
        booked: Number(row.booked),
        remainingCapacity: Math.max(0, Number(row.dailyCapacity) - Number(row.booked)),
        minPrice,
        meals,
      };
    })
    .filter((k) => k.meals.length > 0 && k.remainingCapacity > 0);
}
