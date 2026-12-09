import { pool } from "@workspace/db";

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
     WHERE date = $1 AND status = 'open'`,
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
    n.meals_to_cook AS "mealsToCook",
    n.delivery_place AS "deliveryPlace", n.delivery_time AS "deliveryTime",
    n.delivery_time_hhmm AS "deliveryTimeHhmm",
    n.note, n.status, n.decline_reason AS "declineReason",
    n.photo_object_path AS "photoObjectPath", n.tracking_token::text AS "trackingToken",
    n.accepted_at AS "acceptedAt", n.funded_at AS "fundedAt",
    n.funding_closed_at AS "fundingClosedAt", n.cooking_at AS "cookingAt",
    n.delivered_at AS "deliveredAt", n.received_at AS "receivedAt"
  FROM iftar_needs n
  JOIN charities c ON c.id = n.charity_id
  JOIN restaurants r ON r.id = n.restaurant_id
`;

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function formatNeedRow(row: Record<string, unknown>) {
  const photoObjectPath = typeof row.photoObjectPath === "string" ? row.photoObjectPath : null;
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
  const fundingClosed =
    status !== "open" && status !== "awaiting restaurant"
      ? true
      : status === "open" && cairoNowMinutes() >= cutoff;

  return {
    id: Number(row.id),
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
    date: String(row.date),
    mealsTarget: Number(row.mealsTarget),
    mealsFunded: Number(row.mealsFunded),
    mealsToCook: row.mealsToCook != null ? Number(row.mealsToCook) : null,
    deliveryPlace: String(row.deliveryPlace),
    deliveryTime: String(row.deliveryTime),
    deliveryTimeHhmm,
    fundingClosesAt: formatMinutes12h(cutoff),
    fundingClosed,
    note: String(row.note ?? ""),
    status,
    declineReason: typeof row.declineReason === "string" ? row.declineReason : null,
    photoUrl: photoObjectPath ? `/api/storage${photoObjectPath}` : null,
    trackingToken: String(row.trackingToken),
    acceptedAt: toIso(row.acceptedAt),
    fundedAt: toIso(row.fundedAt),
    fundingClosedAt: toIso(row.fundingClosedAt),
    cookingAt: toIso(row.cookingAt),
    deliveredAt: toIso(row.deliveredAt),
    receivedAt: toIso(row.receivedAt),
  };
}

export async function fetchNeedById(id: number) {
  const result = await pool.query(`${NEED_SELECT} WHERE n.id = $1`, [id]);
  return result.rowCount ? formatNeedRow(result.rows[0]) : null;
}

export async function fetchNeedByToken(token: string) {
  const result = await pool.query(`${NEED_SELECT} WHERE n.tracking_token = $1`, [token]);
  return result.rowCount ? formatNeedRow(result.rows[0]) : null;
}

export async function fetchVerifiedNeedsForDate(date: string) {
  const result = await pool.query(
    `${NEED_SELECT}
     WHERE n.date = $1
       AND c.verified = true
       AND n.status = ANY($2::text[])
     ORDER BY (n.status = 'open') DESC, n.id DESC`,
    [date, DONOR_VISIBLE_STATUSES],
  );
  return result.rows.map(formatNeedRow);
}

export async function fetchCharityNeeds(charityId: number) {
  const result = await pool.query(
    `${NEED_SELECT} WHERE n.charity_id = $1 ORDER BY n.date DESC, n.id DESC`,
    [charityId],
  );
  return result.rows.map(formatNeedRow);
}

export async function fetchRestaurantOrdersForDate(restaurantId: number, date: string) {
  const result = await pool.query(
    `${NEED_SELECT} WHERE n.restaurant_id = $1 AND n.date = $2 ORDER BY n.id DESC`,
    [restaurantId, date],
  );
  return result.rows.map(formatNeedRow);
}

export async function fetchKitchenWithMeals(restaurantId: number, date: string) {
  const rRes = await pool.query(
    `SELECT r.id, r.name, r.neighborhood, r.daily_capacity AS "dailyCapacity",
        COALESCE(SUM(COALESCE(n.meals_to_cook, n.meals_target))
          FILTER (WHERE n.status = ANY($3::text[])), 0)::int AS booked
      FROM restaurants r
      LEFT JOIN iftar_needs n ON n.restaurant_id = r.id AND n.date = $2
      WHERE r.id = $1
      GROUP BY r.id`,
    [restaurantId, date, ACTIVE_CAPACITY_STATUSES],
  );
  if (!rRes.rowCount) return null;
  const row = rRes.rows[0];
  const mRes = await pool.query(
    `SELECT id, name, description, price_per_meal AS "pricePerMeal", photo_object_path AS "photoObjectPath"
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
    photoUrl: typeof m.photoObjectPath === "string" ? `/api/storage${m.photoObjectPath}` : null,
  }));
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
}

export async function fetchAvailableKitchens(date: string) {
  const rRes = await pool.query(
    `SELECT r.id, r.name, r.neighborhood, r.daily_capacity AS "dailyCapacity",
        COALESCE(SUM(COALESCE(n.meals_to_cook, n.meals_target))
          FILTER (WHERE n.status = ANY($2::text[])), 0)::int AS booked
      FROM restaurants r
      LEFT JOIN iftar_needs n ON n.restaurant_id = r.id AND n.date = $1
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
        price_per_meal AS "pricePerMeal", photo_object_path AS "photoObjectPath"
     FROM meal_options
     WHERE restaurant_id = ANY($1::int[]) AND active = true
     ORDER BY sort_order ASC, id ASC`,
    [ids],
  );
  const byRest = new Map<number, Array<{ id: number; name: string; description: string; pricePerMeal: number; photoUrl: string | null }>>();
  for (const m of mRes.rows) {
    const rid = Number(m.restaurantId);
    const list = byRest.get(rid) ?? [];
    list.push({
      id: Number(m.id),
      name: String(m.name),
      description: String(m.description),
      pricePerMeal: Number(m.pricePerMeal),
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
