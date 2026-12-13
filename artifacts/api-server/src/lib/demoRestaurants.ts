import { pool } from "@workspace/db";

export interface DemoRestaurantOption {
  id: number;
  name: string;
  neighborhood: string;
  pendingRequestCount: number;
}

export async function listDemoRestaurants(
  visitorId: string,
  date: string,
): Promise<DemoRestaurantOption[]> {
  const result = await pool.query(
    `SELECT r.id, r.name, r.neighborhood,
        COUNT(n.id) FILTER (
          WHERE n.status = 'awaiting restaurant' AND n.demo_visitor_id = $2
        )::int AS "visitorPending",
        COUNT(n.id) FILTER (
          WHERE n.status = 'awaiting restaurant' AND n.demo_visitor_id IS NULL
        )::int AS "seededPending"
     FROM restaurants r
     LEFT JOIN iftar_needs n ON n.restaurant_id = r.id
       AND n.demo_mode = true
       AND (n.date = $1 OR n.date BETWEEN $1::date AND $1::date + 14)
       AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $2)
     WHERE r.demo_mode = true
     GROUP BY r.id
     ORDER BY r.name`,
    [date, visitorId],
  );

  return result.rows.map((row) => {
    const visitorPending = Number(row.visitorPending);
    return {
      id: Number(row.id),
      name: String(row.name),
      neighborhood: String(row.neighborhood),
      pendingRequestCount: visitorPending > 0 ? visitorPending : Number(row.seededPending),
    };
  });
}

export async function isDemoRestaurantId(restaurantId: number): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM restaurants WHERE id = $1 AND demo_mode = true`,
    [restaurantId],
  );
  return Boolean(result.rowCount);
}

export async function getDemoNeedRestaurantId(
  needId: number,
  visitorId: string,
): Promise<number | null> {
  const result = await pool.query(
    `SELECT n.restaurant_id AS id
     FROM iftar_needs n
     JOIN restaurants r ON r.id = n.restaurant_id AND r.demo_mode = true
     WHERE n.id = $1 AND n.demo_mode = true
       AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $2)`,
    [needId, visitorId],
  );
  return result.rowCount ? Number(result.rows[0].id) : null;
}
