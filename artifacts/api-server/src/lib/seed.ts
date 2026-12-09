import { pool } from "@workspace/db";

export function cairoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

// Sample donations and progress are created together; no totals are hardcoded in the UI.
// Only data is seeded at runtime. Schema changes are handled by the managed publish flow.
export async function seedToday(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(837196)");
    const date = cairoDate();
    const existing = await client.query("SELECT id FROM iftar_needs WHERE date = $1 LIMIT 1", [date]);
    if (existing.rowCount) {
      await client.query("COMMIT");
      return;
    }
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
        `INSERT INTO charities (name, neighborhood, description, logo_initial) VALUES ($1,$2,$3,$4)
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
    const needs = [
      { r: 0, target: 200, funded: 188, place: "Shubra mosque courtyard" },
      { r: 1, target: 180, funded: 70, place: "Imbaba community center" },
      { r: 2, target: 150, funded: 150, place: "Ain Shams neighborhood kitchen" },
      { r: 1, target: 120, funded: 5, place: "Sayeda Zeinab community courtyard" },
      { r: 0, target: 100, funded: 45, place: "Heliopolis neighborhood table" },
    ];
    for (const [i, n] of needs.entries()) {
      const result = await client.query(
        `INSERT INTO iftar_needs (charity_id, restaurant_id, date, meals_target, meals_funded, delivery_place, delivery_time, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [charityIds[i], restaurantIds[n.r], date, n.target, n.funded, n.place, "Before Maghrib · 4:45 pm", n.funded === n.target ? "fully funded" : "open"]);
      let remaining = n.funded;
      let j = 0;
      while (remaining > 0) {
        const meals = Math.min(remaining, 10 + (j % 3) * 5);
        await client.query(
          `INSERT INTO donations (need_id, meals, amount, donor_name, anonymous, request_id) VALUES ($1,$2,$3,NULL,true,$4)`,
          [result.rows[0].id, meals, meals * Number(restaurants[n.r][3]), `sample-${date}-${i}-${j}`]);
        remaining -= meals;
        j++;
      }
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
