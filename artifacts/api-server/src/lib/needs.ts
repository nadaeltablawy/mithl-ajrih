import { pool } from "@workspace/db";

const NEED_SELECT = `
  SELECT n.id, c.name AS "charityName", c.neighborhood, c.description, c.logo_initial AS "logoInitial",
    c.verified, r.name AS "restaurantName", r.meal_description AS "mealDescription",
    n.price_per_meal AS "pricePerMeal", r.daily_capacity AS "dailyCapacity",
    n.date::text AS date, n.meals_target AS "mealsTarget", n.meals_funded AS "mealsFunded",
    n.delivery_place AS "deliveryPlace", n.delivery_time AS "deliveryTime", n.note, n.status,
    n.photo_object_path AS "photoObjectPath", n.tracking_token::text AS "trackingToken",
    n.funded_at AS "fundedAt", n.cooking_at AS "cookingAt",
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
  return {
    id: Number(row.id),
    charityName: String(row.charityName),
    neighborhood: String(row.neighborhood),
    description: String(row.description),
    logoInitial: String(row.logoInitial),
    verified: Boolean(row.verified),
    restaurantName: String(row.restaurantName),
    mealDescription: String(row.mealDescription),
    pricePerMeal: Number(row.pricePerMeal),
    dailyCapacity: Number(row.dailyCapacity),
    date: String(row.date),
    mealsTarget: Number(row.mealsTarget),
    mealsFunded: Number(row.mealsFunded),
    deliveryPlace: String(row.deliveryPlace),
    deliveryTime: String(row.deliveryTime),
    note: String(row.note ?? ""),
    status: String(row.status) as "open" | "fully funded" | "cooking" | "delivered",
    photoUrl: photoObjectPath ? `/api/storage${photoObjectPath}` : null,
    trackingToken: String(row.trackingToken),
    fundedAt: toIso(row.fundedAt),
    cookingAt: toIso(row.cookingAt),
    deliveredAt: toIso(row.deliveredAt),
    receivedAt: toIso(row.receivedAt),
  };
}

export function formatDeliveryTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `Before Maghrib · ${h12}:${mStr} ${period}`;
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
    `${NEED_SELECT} WHERE n.date = $1 AND c.verified = true ORDER BY (n.status = 'open') DESC, n.id DESC`,
    [date],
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
