import { pool } from "@workspace/db";
import { hashPassword } from "./auth";

export const DEMO_CHARITY_EMAIL = "charity@mithlajrih.demo";
export const DEMO_RESTAURANT_EMAIL = "restaurant@mithlajrih.demo";
const DEMO_PASSWORD = "Ramadan2026!";

export function cairoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

// Sample charities, restaurants, needs, donations, and demo accounts are created idempotently.
// Only data is seeded at runtime. Schema changes are handled by the managed publish flow.
export async function seedToday(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(837196)");
    const date = cairoDate();

    const charities = [
      ["Al-Noor Community Kitchen", "Shubra", "Warm meals and a welcoming table for our neighbors in Shubra.", "N"],
      ["Bayt Al-Khair Foundation", "Imbaba", "Helping families share a nourishing iftar, one meal at a time.", "B"],
      ["Rahma Youth Volunteers", "Ain Shams", "Young neighbors coming together to serve their community.", "R"],
      ["Sabil Community Table", "Sayeda Zeinab", "A place at the table for workers and families before sunset.", "S"],
      ["Dar Al-Wudd Initiative", "Heliopolis", "Bringing thoughtfully prepared meals to neighbors who need them.", "D"],
    ];
    const restaurants = [
      ["Bait El Ful", "Shubra", "Rice, chicken, salad, dates & water", 85, 300],
      ["Koshary Al-Saha", "Imbaba", "Koshary, crispy onions, dates & water", 75, 400],
      ["Sofret Teta", "Ain Shams", "Roast chicken, rice, vegetables, dates & water", 95, 200],
    ];
    const charityIds: number[] = [];
    for (const c of charities) {
      const result = await client.query(
        `INSERT INTO charities (name, neighborhood, description, logo_initial, verified) VALUES ($1,$2,$3,$4,true)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, c);
      charityIds.push(result.rows[0].id);
    }
    const restaurantIds: number[] = [];
    for (const r of restaurants) {
      const result = await client.query(
        `INSERT INTO restaurants (name, neighborhood, meal_description, price_per_meal, daily_capacity)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, r);
      restaurantIds.push(result.rows[0].id);
    }

    const existingNeeds = await client.query("SELECT id FROM iftar_needs WHERE date = $1 LIMIT 1", [date]);
    if (!existingNeeds.rowCount) {
      const needs = [
        { r: 0, target: 200, funded: 188, place: "Shubra mosque courtyard", note: "Families and elders gathering at Shubra courtyard" },
        { r: 1, target: 180, funded: 70, place: "Imbaba community center", note: "Evening iftar table for Imbaba families" },
        { r: 2, target: 150, funded: 150, place: "Ain Shams neighborhood kitchen", note: "Daily warm meals for Ain Shams neighbors" },
        { r: 1, target: 120, funded: 5, place: "Sayeda Zeinab community courtyard", note: "Workers and passersby before Maghrib" },
        { r: 0, target: 100, funded: 45, place: "Heliopolis neighborhood table", note: "Neighborhood families and hospital visitors" },
      ];
      for (const [i, n] of needs.entries()) {
        const price = Number(restaurants[n.r][3]);
        const isFull = n.funded === n.target;
        const result = await client.query(
          `INSERT INTO iftar_needs (charity_id, restaurant_id, date, meals_target, meals_funded, price_per_meal, delivery_place, delivery_time, note, status, funded_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
          [charityIds[i], restaurantIds[n.r], date, n.target, n.funded, price, n.place, "Before Maghrib · 4:45 pm", n.note, isFull ? "fully funded" : "open", isFull ? new Date() : null]);
        let remaining = n.funded;
        let j = 0;
        while (remaining > 0) {
          const meals = Math.min(remaining, 10 + (j % 3) * 5);
          await client.query(
            `INSERT INTO donations (need_id, meals, amount, donor_name, anonymous, request_id) VALUES ($1,$2,$3,NULL,true,$4)`,
            [result.rows[0].id, meals, meals * price, `sample-${date}-${i}-${j}`]);
          remaining -= meals;
          j++;
        }
      }
    } else {
      // Backfill funded_at for any pre-v2 fully funded rows
      await client.query(
        `UPDATE iftar_needs SET funded_at = NOW() WHERE meals_funded = meals_target AND funded_at IS NULL`,
      );
      await client.query(
        `UPDATE iftar_needs n SET price_per_meal = r.price_per_meal
         FROM restaurants r WHERE n.restaurant_id = r.id AND n.price_per_meal = 85 AND r.price_per_meal <> 85 AND n.note = ''`,
      );
    }

    // Ensure the 2 demo accounts exist and are linked to Al-Noor Community Kitchen & Bait El Ful
    const demoCheck = await client.query(
      `SELECT email FROM accounts WHERE email = ANY($1::text[])`,
      [[DEMO_CHARITY_EMAIL, DEMO_RESTAURANT_EMAIL]],
    );
    const existingEmails = new Set(demoCheck.rows.map((r: { email: string }) => r.email));

    if (!existingEmails.has(DEMO_CHARITY_EMAIL)) {
      const passwordHash = await hashPassword(DEMO_PASSWORD);
      await client.query(
        `INSERT INTO accounts (role, organization_name, contact_person, email, password_hash, phone, neighborhood, charity_id)
         VALUES ('charity', $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO NOTHING`,
        ["Al-Noor Community Kitchen", "Amina Hassan", DEMO_CHARITY_EMAIL, passwordHash, "+20 100 555 0101", "Shubra", charityIds[0]],
      );
    }

    if (!existingEmails.has(DEMO_RESTAURANT_EMAIL)) {
      const passwordHash = await hashPassword(DEMO_PASSWORD);
      await client.query(
        `INSERT INTO accounts (role, organization_name, contact_person, email, password_hash, phone, neighborhood, restaurant_id)
         VALUES ('restaurant', $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO NOTHING`,
        ["Bait El Ful", "Tarek Mansour", DEMO_RESTAURANT_EMAIL, passwordHash, "+20 100 555 0202", "Shubra", restaurantIds[0]],
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
