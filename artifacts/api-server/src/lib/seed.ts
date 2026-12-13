import { pool } from "@workspace/db";
import { hashPassword } from "./auth";
import { DEMO_CHARITY_EMAIL, DEMO_RESTAURANT_EMAIL } from "./demoConstants";
import {
  ACTIVE_CAPACITY_STATUSES,
  addCairoMinutes,
  demoMinutesUntilDelivery,
  formatDemoDeliveryTime,
  nextCairoDate,
} from "./needs";

export { DEMO_CHARITY_EMAIL, DEMO_RESTAURANT_EMAIL } from "./demoConstants";
const DEMO_PASSWORD = "Ramadan2026!";
const DEMO_DELIVERY_PHOTO_PATH = "/demo-delivery.jpg";
const SEED_COOLDOWN_MS = 30_000;

let lastSeededDate: string | null = null;
let lastSeededAt = 0;
let inflightSeed: Promise<void> | null = null;

export function cairoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

async function getCapacity(
  client: unknown,
  restaurantId: number,
  date: string,
  excludeNeedId?: number,
): Promise<{ capacity: number; booked: number; remaining: number }> {
  const connection = client as {
    query: (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>;
  };
  const restaurant = await connection.query(
    `SELECT daily_capacity FROM restaurants WHERE id = $1 FOR UPDATE`,
    [restaurantId],
  );
  if (!restaurant.rowCount) return { capacity: 0, booked: 0, remaining: 0 };
  const bookedResult = await connection.query(
    `SELECT COALESCE(SUM(COALESCE(meals_to_cook, meals_target)), 0)::int AS booked
     FROM iftar_needs
     WHERE restaurant_id = $1
       AND demo_visitor_id IS NULL
       AND (date = $2 OR (demo_mode = true AND date BETWEEN $2::date AND $2::date + 14))
       AND status = ANY($3::text[])
       AND ($4::int IS NULL OR id <> $4)`,
    [restaurantId, date, ACTIVE_CAPACITY_STATUSES, excludeNeedId ?? null],
  );
  const capacity = Number(restaurant.rows[0].daily_capacity);
  const booked = Number(bookedResult.rows[0].booked);
  return { capacity, booked, remaining: Math.max(0, capacity - booked) };
}

export async function seedToday(options?: { force?: boolean }): Promise<void> {
  const today = cairoDate();
  if (!options?.force && lastSeededDate === today && Date.now() - lastSeededAt < SEED_COOLDOWN_MS) {
    return;
  }
  if (inflightSeed) {
    return inflightSeed;
  }
  const run = runSeedToday().then(() => {
    lastSeededDate = cairoDate();
    lastSeededAt = Date.now();
  }).finally(() => {
    if (inflightSeed === run) inflightSeed = null;
  });
  inflightSeed = run;
  return run;
}

async function runSeedToday(): Promise<void> {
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
      ["Bait El Ful", "Shubra", "Rice, grilled chicken, salad, dates & water", 85, 500],
      ["Al-Hara Grill", "Imbaba", "Quarter grilled chicken, rice, salad, dates & water", 90, 400],
      ["Sofret Teta", "Ain Shams", "Roast chicken, vermicelli rice, molokhia, dates & water", 95, 250],
    ];

    const charityIds: number[] = [];
    for (const c of charities) {
      const result = await client.query(
        `INSERT INTO charities (name, neighborhood, description, logo_initial, verified) VALUES ($1,$2,$3,$4,true)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        c,
      );
      charityIds.push(result.rows[0].id);
    }

    // Rename only the old fictional Imbaba seed restaurant, and only when no real account or need uses it.
    await client.query(
      `UPDATE restaurants AS r SET name = $1
       WHERE r.name <> $1 AND r.neighborhood = $2 AND r.daily_capacity = $3 AND r.price_per_meal = $4
         AND EXISTS (
           SELECT 1 FROM meal_options mo
           WHERE mo.restaurant_id = r.id AND mo.sort_order = 0 AND mo.price_per_meal = $4
         )
         AND EXISTS (
           SELECT 1 FROM iftar_needs n
           WHERE n.restaurant_id = r.id AND n.demo_mode = true
         )
         AND NOT EXISTS (
           SELECT 1 FROM iftar_needs n
           WHERE n.restaurant_id = r.id AND n.demo_mode = false
         )
         AND NOT EXISTS (
           SELECT 1 FROM accounts a WHERE a.restaurant_id = r.id
         )
         AND NOT EXISTS (
           SELECT 1 FROM restaurants target WHERE target.name = $1
         )`,
      ["Al-Hara Grill", "Imbaba", 400, 75],
    );

    const restaurantIds: number[] = [];
    for (const r of restaurants) {
      const result = await client.query(
        `INSERT INTO restaurants (name, neighborhood, meal_description, price_per_meal, daily_capacity, demo_mode)
         VALUES ($1,$2,$3,$4,$5,true)
         ON CONFLICT (name) DO UPDATE SET
           neighborhood = CASE WHEN EXCLUDED.name = 'Al-Hara Grill' THEN EXCLUDED.neighborhood ELSE restaurants.neighborhood END,
           meal_description = CASE WHEN EXCLUDED.name = 'Al-Hara Grill' THEN EXCLUDED.meal_description ELSE restaurants.meal_description END,
           price_per_meal = CASE WHEN EXCLUDED.name = 'Al-Hara Grill' THEN EXCLUDED.price_per_meal ELSE restaurants.price_per_meal END,
           daily_capacity = GREATEST(restaurants.daily_capacity, EXCLUDED.daily_capacity),
           demo_mode = CASE
             WHEN EXISTS (
               SELECT 1 FROM accounts a
               WHERE a.restaurant_id = restaurants.id AND a.email <> $6
             ) THEN false
             ELSE true
           END
         RETURNING id`,
        [...r, DEMO_RESTAURANT_EMAIL],
      );
      restaurantIds.push(result.rows[0].id);
    }

    // Seed 2 meal options for each fictional restaurant if none exist yet
    const mealSeed: Array<Array<{ name: string; description: string; price: number; feeds: number }>> = [
      [
        { name: "Standard iftar box", description: "Rice, grilled chicken, salad, dates & water", price: 85, feeds: 1 },
        { name: "Family iftar tray", description: "Roast chicken, kabsa rice, soup, salad, dates & juice (feeds 3)", price: 220, feeds: 3 },
      ],
      [
        { name: "Grilled chicken iftar box", description: "Quarter grilled chicken, rice, salad, dates & water", price: 90, feeds: 1 },
        { name: "Kofta iftar box", description: "Grilled kofta, rice, tahini salad, dates & juice", price: 110, feeds: 1 },
      ],
      [
        { name: "Home-style chicken meal", description: "Roast chicken, vermicelli rice, molokhia, dates & water", price: 95, feeds: 1 },
        { name: "Beef fattah iftar box", description: "Slow-cooked beef fattah, garlic tomato sauce, dates & juice", price: 145, feeds: 1 },
      ],
    ];

    const mealOptionIds: number[][] = [];
    for (let i = 0; i < restaurantIds.length; i++) {
      const rid = restaurantIds[i];
      const existingOpts = await client.query(
        `SELECT id, name FROM meal_options WHERE restaurant_id = $1 ${i === 1 ? "" : "AND active = true"} ORDER BY sort_order ASC, id ASC`,
        [rid],
      );
      if (i === 1) {
        const ids: number[] = [];
        for (const [sortOrder, opt] of mealSeed[i].entries()) {
          const existing = existingOpts.rows[sortOrder];
          if (existing) {
            const id = Number(existing.id);
            await client.query(
              `UPDATE meal_options
               SET name = $1, description = $2, price_per_meal = $3, feeds = $4,
                   sort_order = $5, active = true
               WHERE id = $6 AND restaurant_id = $7`,
              [opt.name, opt.description, opt.price, opt.feeds, sortOrder, id, rid],
            );
            ids.push(id);
          } else {
            const ins = await client.query(
              `INSERT INTO meal_options (restaurant_id, name, description, price_per_meal, feeds, sort_order, active)
               VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING id`,
              [rid, opt.name, opt.description, opt.price, opt.feeds, sortOrder],
            );
            ids.push(Number(ins.rows[0].id));
          }
        }
        await client.query(
          `UPDATE meal_options SET active = false
           WHERE restaurant_id = $1 AND NOT (id = ANY($2::int[]))`,
          [rid, ids],
        );
        mealOptionIds.push(ids);
        continue;
      }
      if (existingOpts.rowCount) {
        for (const option of existingOpts.rows) {
          const seededOption = mealSeed[i].find((m) => m.name === option.name);
          if (seededOption) {
            await client.query(`UPDATE meal_options SET feeds = $1 WHERE id = $2`, [seededOption.feeds, option.id]);
          }
        }
        mealOptionIds.push(existingOpts.rows.map((r: { id: number }) => Number(r.id)));
      } else {
        const ids: number[] = [];
        for (const [sortOrder, opt] of mealSeed[i].entries()) {
          const ins = await client.query(
            `INSERT INTO meal_options (restaurant_id, name, description, price_per_meal, feeds, sort_order, active)
             VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING id`,
            [rid, opt.name, opt.description, opt.price, opt.feeds, sortOrder],
          );
          ids.push(Number(ins.rows[0].id));
        }
        mealOptionIds.push(ids);
      }
    }

    const demoSchedule = addCairoMinutes(240);
    const demoScheduleDate = demoSchedule.date;
    const demoTime = demoSchedule.time;

    // Keep demo needs dated on the current Cairo day so they always count toward today's capacity.
    await client.query(
      `UPDATE iftar_needs SET date = $1
       WHERE demo_mode = true AND date > $1::date`,
      [date],
    );

    // Clean up expired per-visitor demo requests older than 24 hours.
    const staleVisitorNeeds = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NOT NULL
         AND created_at < NOW() - INTERVAL '24 hours'`,
    );
    if (staleVisitorNeeds.rowCount) {
      const staleIds = staleVisitorNeeds.rows.map((row: { id: number }) => Number(row.id));
      await client.query(`DELETE FROM donations WHERE need_id = ANY($1::int[])`, [staleIds]);
      await client.query(`DELETE FROM iftar_needs WHERE id = ANY($1::int[])`, [staleIds]);
    }

    const seedState = await client.query(
      `SELECT reset_date::text AS "resetDate" FROM demo_seed_state WHERE id = 1 FOR UPDATE`,
    );
    const dailyReset = !seedState.rowCount || String(seedState.rows[0].resetDate) !== date;
    if (dailyReset) {
      const photoTemplate = await client.query(
        `SELECT id FROM iftar_needs
         WHERE demo_mode = true AND demo_visitor_id IS NULL AND photo_object_path IS NOT NULL
         ORDER BY (status = 'delivered') DESC, delivered_at DESC NULLS LAST, id DESC
         LIMIT 1`,
      );
      const keepPhotoNeedId = photoTemplate.rowCount ? Number(photoTemplate.rows[0].id) : null;
      const demoNeedIds = await client.query(
        `SELECT id FROM iftar_needs WHERE demo_mode = true AND demo_visitor_id IS NULL`,
      );
      const ids = demoNeedIds.rows.map((row: { id: number }) => Number(row.id));
      if (ids.length) {
        await client.query(`DELETE FROM donations WHERE need_id = ANY($1::int[])`, [ids]);
      }
      await client.query(
        `DELETE FROM iftar_needs
         WHERE demo_mode = true AND demo_visitor_id IS NULL AND ($1::int IS NULL OR id <> $1)`,
        [keepPhotoNeedId],
      );
      if (keepPhotoNeedId != null) {
        await client.query(
          `UPDATE iftar_needs SET
             charity_id=$1, restaurant_id=$2, meal_option_id=$3, meal_name=$4, meal_description=$5,
             date=$6, meals_target=10, meals_funded=10, meals_to_cook=10, feeds=$7, price_per_meal=$8,
             delivery_place='Shubra community hall', delivery_time=$9, delivery_time_hhmm=$10,
             note='Delivered with photo proof', status='delivered', demo_mode=true,
             decline_reason=NULL, accepted_at=NOW()-INTERVAL '40 minutes',
             funded_at=NOW()-INTERVAL '30 minutes', funding_closed_at=NOW()-INTERVAL '30 minutes',
             cooking_at=NOW()-INTERVAL '20 minutes', delivered_at=NOW()-INTERVAL '10 minutes',
              received_at=NULL
           WHERE id=$11`,
          [
            charityIds[0], restaurantIds[0], mealOptionIds[0][1],
            mealSeed[0][1].name, mealSeed[0][1].description, date, mealSeed[0][1].feeds,
            mealSeed[0][1].price, formatDemoDeliveryTime(demoScheduleDate, demoTime), demoTime,
            keepPhotoNeedId,
          ],
        );
        await client.query(
          `INSERT INTO donations (need_id, meals, amount, donor_name, anonymous, request_id)
           VALUES ($1, 10, $2, NULL, true, $3)`,
          [keepPhotoNeedId, 10 * mealSeed[0][1].price, `demo-daily-reset-${date}-delivered`],
        );
      }
    }

    const existingNeeds = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL
         AND date BETWEEN $1::date AND $1::date + 14
       LIMIT 1`,
      [date],
    );
    if (dailyReset || !existingNeeds.rowCount) {
      // Seed three fundable needs and two recently-funded examples within restaurant capacity.
      const needs = [
        {
          c: 0, r: 0, m: 1, target: 10, funded: 0, status: "awaiting restaurant",
          place: "Shubra community hall", hhmm: demoTime,
          note: "Demo request — accept this to begin the judges' journey",
        },
        {
          c: 4, r: 0, m: 0, target: 20, funded: 20, status: "fully funded",
          place: "Shubra youth center", hhmm: demoTime,
          note: "Ready for evening kitchen prep in Shubra",
        },
        {
          c: 3, r: 1, m: 0, target: 20, funded: 12, status: "ready to cook",
          place: "Sayeda Zeinab community hall", hhmm: demoTime,
          note: "Ready to cook the meals already funded",
        },
        {
          c: 0, r: 0, m: 1, target: 10, funded: 3, status: "open",
          place: "Shubra community courtyard", hhmm: demoTime,
          note: "Partly funded meals for Shubra families",
        },
        {
          c: 1, r: 1, m: 0, target: 60, funded: 15, status: "open",
          place: "Imbaba community center", hhmm: demoTime,
          note: "Evening iftar table for Imbaba families",
        },
        {
          c: 2, r: 2, m: 0, target: 40, funded: 10, status: "open",
          place: "Ain Shams neighborhood kitchen", hhmm: demoTime,
          note: "Daily warm meals for Ain Shams neighbors",
        },
      ];

      for (const [i, n] of needs.entries()) {
        const opt = mealSeed[n.r][n.m];
        const optId = mealOptionIds[n.r][n.m];
        const acceptedAt = n.status === "awaiting restaurant" ? null : new Date();
        const fundedAt = n.funded > 0 ? new Date() : null;
        const mealsToCook = n.status === "fully funded" ? n.target : n.status === "ready to cook" ? n.funded : null;
        const result = await client.query(
          `INSERT INTO iftar_needs (
             charity_id, restaurant_id, meal_option_id, meal_name, meal_description,
             date, meals_target, meals_funded, meals_to_cook, feeds, price_per_meal,
             delivery_place, delivery_time, delivery_time_hhmm, note, status, demo_mode,
             accepted_at, funded_at, funding_closed_at
           )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,true,$17,$18,
              CASE WHEN $16 IN ('fully funded', 'ready to cook') THEN NOW() ELSE NULL END) RETURNING id`,
          [
            charityIds[n.c], restaurantIds[n.r], optId, opt.name, opt.description,
            date, n.target, n.funded, mealsToCook, opt.feeds, opt.price,
            n.place, formatDemoDeliveryTime(demoScheduleDate, n.hhmm), n.hhmm, n.note, n.status, acceptedAt, fundedAt,
          ],
        );
        let remaining = n.funded;
        let j = 0;
        while (remaining > 0) {
          const meals = Math.min(remaining, 15 + (j % 3) * 5);
          await client.query(
            `INSERT INTO donations (need_id, meals, amount, donor_name, anonymous, request_id)
             VALUES ($1,$2,$3,NULL,true,$4)`,
            [result.rows[0].id, meals, meals * opt.price, `sample-${date}-${i}-${j}`],
          );
          remaining -= meals;
          j++;
        }
      }
    } else {
      // One-time backfill for any legacy pre-Round-3 rows (only where meal_option_id IS NULL)
      for (let i = 0; i < restaurantIds.length; i++) {
        const rid = restaurantIds[i];
        const opt = mealSeed[i][0];
        const optId = mealOptionIds[i][0];
        await client.query(
          `UPDATE iftar_needs
           SET meal_option_id = $1,
                feeds = COALESCE((SELECT mo.feeds FROM meal_options mo WHERE mo.id = $1), 1),
               meal_name = CASE WHEN meal_name = 'Standard iftar box' AND $2 <> 'Standard iftar box' THEN $2 ELSE meal_name END,
               meal_description = CASE WHEN meal_description = '' THEN $3 ELSE meal_description END,
               accepted_at = CASE WHEN status <> 'awaiting restaurant' AND accepted_at IS NULL THEN NOW() ELSE accepted_at END,
               funded_at = CASE WHEN meals_funded = meals_target AND funded_at IS NULL THEN NOW() ELSE funded_at END,
               meals_to_cook = CASE WHEN status IN ('fully funded', 'cooking', 'delivered') AND meals_to_cook IS NULL THEN meals_funded ELSE meals_to_cook END
           WHERE restaurant_id = $4 AND demo_mode = true AND meal_option_id IS NULL`,
          [optId, opt.name, opt.description, rid],
        );
      }
    }

    // Refresh existing demo need snapshots to match the revised Imbaba menu without changing
    // their charities, places, meal progress, timestamps, or statuses.
    for (const [sortOrder, meal] of mealSeed[1].entries()) {
      const mealOptionId = mealOptionIds[1][sortOrder];
      await client.query(
        `UPDATE iftar_needs
         SET meal_name = $1, meal_description = $2, price_per_meal = $3, feeds = $4
         WHERE demo_mode = true AND restaurant_id = $5 AND meal_option_id = $6`,
        [meal.name, meal.description, meal.price, meal.feeds, restaurantIds[1], mealOptionId],
      );
      await client.query(
        `UPDATE donations d
         SET amount = d.meals * $1
         FROM iftar_needs n
         WHERE n.id = d.need_id AND n.demo_mode = true
           AND n.restaurant_id = $2 AND n.meal_option_id = $3`,
        [meal.price, restaurantIds[1], mealOptionId],
      );
    }

    await client.query(
      `UPDATE iftar_needs n SET feeds = COALESCE(mo.feeds, 1)
       FROM meal_options mo
       WHERE n.meal_option_id = mo.id AND n.demo_mode = true AND n.feeds = 1
         AND n.meal_name = 'Family iftar tray' AND mo.feeds = 3`,
    );

    // Collapse duplicate seeded Open rows without dropping their donations.
    const openRows = await client.query(
      `SELECT id, date::text AS date, charity_id, restaurant_id, meal_option_id,
         delivery_place, meals_target, meals_funded
       FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL AND status = 'open' AND date BETWEEN $1::date AND $1::date + 14
       ORDER BY date, charity_id, restaurant_id, meal_option_id, delivery_place, meals_funded DESC, id`,
      [date],
    );
    const openGroups = new Map<string, typeof openRows.rows>();
    for (const row of openRows.rows) {
      const key = [row.charity_id, row.restaurant_id, row.meal_option_id, row.delivery_place].join("|");
      openGroups.set(key, [...(openGroups.get(key) ?? []), row]);
    }
    for (const group of openGroups.values()) {
      for (const duplicate of group.slice(1)) {
        if (Number(duplicate.meals_funded) > 0) {
          await client.query(
            `UPDATE iftar_needs SET status = 'ready to cook', meals_to_cook = meals_funded,
               funding_closed_at = COALESCE(funding_closed_at, NOW())
             WHERE id = $1 AND status = 'open' AND demo_mode = true`,
            [duplicate.id],
          );
        } else {
          await client.query(
            `UPDATE iftar_needs SET status = 'not funded', meals_to_cook = 0,
               funding_closed_at = COALESCE(funding_closed_at, NOW())
             WHERE id = $1 AND status = 'open' AND demo_mode = true`,
            [duplicate.id],
          );
        }
      }
    }

    // Keep exactly one shared demo request awaiting Bait El Ful; retire duplicate pending copies.
    const baitAwaiting = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL AND restaurant_id = $1 AND status = 'awaiting restaurant'
       ORDER BY (charity_id = $2) DESC, date DESC, id DESC`,
      [restaurantIds[0], charityIds[0]],
    );
    for (const duplicate of baitAwaiting.rows.slice(1)) {
      await client.query(
        `UPDATE iftar_needs SET status = 'cancelled'
         WHERE id = $1 AND status = 'awaiting restaurant' AND demo_mode = true AND demo_visitor_id IS NULL`,
        [duplicate.id],
      );
    }
    if (baitAwaiting.rowCount) {
      await client.query(
        `UPDATE iftar_needs SET note = 'Demo request — accept this to begin the judges'' journey'
         WHERE id = $1 AND demo_mode = true AND demo_visitor_id IS NULL AND status = 'awaiting restaurant'`,
        [baitAwaiting.rows[0].id],
      );
    }

    // Reconcile legacy demo overbooking by closing only shared demo Open requests. Funded portions stay cookable.
    const overbookedDates = await client.query(
      `SELECT n.restaurant_id AS "restaurantId", n.date::text AS date,
         r.daily_capacity AS capacity,
         SUM(COALESCE(n.meals_to_cook, n.meals_target))::int AS booked
       FROM iftar_needs n JOIN restaurants r ON r.id = n.restaurant_id
       WHERE n.demo_visitor_id IS NULL AND n.date BETWEEN $1 AND $2 AND n.status = ANY($3::text[])
       GROUP BY n.restaurant_id, n.date, r.daily_capacity
        HAVING SUM(COALESCE(n.meals_to_cook, n.meals_target)) > r.daily_capacity`,
      [date, nextCairoDate(date), ACTIVE_CAPACITY_STATUSES],
    );
    for (const day of overbookedDates.rows) {
      let booked = Number(day.booked);
      const open = await client.query(
        `SELECT id, meals_target AS target, meals_funded AS funded, feeds
         FROM iftar_needs
         WHERE demo_mode = true AND demo_visitor_id IS NULL AND restaurant_id = $1 AND date = $2 AND status = 'open'
         ORDER BY (meals_funded = 0) DESC, meals_target - meals_funded DESC, id DESC`,
        [day.restaurantId, day.date],
      );
      for (const row of open.rows) {
        if (booked <= Number(day.capacity)) break;
        const target = Number(row.target);
        const funded = Number(row.funded);
        if (Number(row.funded) > 0) {
          await client.query(
            `UPDATE iftar_needs SET status = 'ready to cook', meals_to_cook = meals_funded,
               funding_closed_at = COALESCE(funding_closed_at, NOW())
             WHERE id = $1 AND status = 'open' AND demo_mode = true`,
            [row.id],
          );
          booked -= target - funded;
        } else {
          await client.query(
            `UPDATE iftar_needs SET status = 'not funded', meals_to_cook = 0,
               funding_closed_at = COALESCE(funding_closed_at, NOW())
             WHERE id = $1 AND status = 'open' AND demo_mode = true`,
            [row.id],
          );
          booked -= target;
        }
      }
      if (booked > Number(day.capacity)) {
        const awaiting = await client.query(
          `SELECT id, meals_target AS target
           FROM iftar_needs WHERE demo_mode = true AND restaurant_id = $1 AND date = $2
             AND status = 'awaiting restaurant'
           ORDER BY id DESC`,
          [day.restaurantId, day.date],
        );
        for (const row of awaiting.rows) {
          if (booked <= Number(day.capacity)) break;
          const currentTarget = Number(row.target);
          const reducibleTo = Math.max(1, currentTarget - (booked - Number(day.capacity)));
          if (reducibleTo < currentTarget) {
            await client.query(`UPDATE iftar_needs SET meals_target = $1 WHERE id = $2 AND meals_funded = 0`, [reducibleTo, row.id]);
            booked -= currentTarget - reducibleTo;
          }
        }
      }
    }

    // Roll only active demo requests whose cutoff has arrived; leave completed statuses and donations untouched.
    const expiringDemo = await client.query(
      `SELECT id, restaurant_id AS "restaurantId", meals_target AS target, feeds,
         demo_visitor_id AS "demoVisitorId",
         date::text AS date, delivery_time_hhmm AS time
       FROM iftar_needs
       WHERE demo_mode = true AND status IN ('open', 'awaiting restaurant')`,
    );
    for (const row of expiringDemo.rows) {
      if (demoMinutesUntilDelivery(String(row.date), String(row.time)) > 120) continue;
      const schedule = addCairoMinutes(240);
      if (!row.demoVisitorId) {
        const booking = await getCapacity(client, Number(row.restaurantId), date, Number(row.id));
        if (booking.remaining < Number(row.target)) continue;
      }
      await client.query(
        `UPDATE iftar_needs SET date = $1, delivery_time_hhmm = $2,
           delivery_time = $3, funding_closed_at = NULL
         WHERE id = $4 AND demo_mode = true AND status IN ('open', 'awaiting restaurant')`,
        [date, schedule.time, formatDemoDeliveryTime(schedule.date, schedule.time), row.id],
      );
    }

    // Ensure Al-Noor + Bait El Ful always has its Open partly funded need on demand (including right after deploy).
    const alNoorOpen = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL AND charity_id = $1 AND restaurant_id = $2 AND date = $3
         AND (
           (status = 'open' AND meals_funded > 0 AND meals_funded < meals_target)
           OR delivery_place = 'Shubra community courtyard'
         )
       LIMIT 1`,
      [charityIds[0], restaurantIds[0], date],
    );
    if (!alNoorOpen.rowCount) {
      const booking = await getCapacity(client, restaurantIds[0], date);
      const target = Math.min(10, booking.remaining);
      if (target >= 4) {
        const meal = mealSeed[0][1];
        const funded = 3;
        const ins = await client.query(
          `INSERT INTO iftar_needs (
             charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
             meals_target, meals_funded, feeds, price_per_meal, delivery_place, delivery_time,
             delivery_time_hhmm, note, status, demo_mode, accepted_at, funded_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'open',true,NOW(),NOW())
           RETURNING id`,
          [
            charityIds[0], restaurantIds[0], mealOptionIds[0][1], meal.name, meal.description,
            date, target, funded, meal.feeds, meal.price, "Shubra community courtyard",
            formatDemoDeliveryTime(demoScheduleDate, demoTime), demoTime,
            "Partly funded meals for Shubra families",
          ],
        );
        const newId = Number(ins.rows[0].id);
        await client.query(
          `INSERT INTO donations (need_id, meals, amount, donor_name, anonymous, request_id)
           VALUES ($1,$2,$3,NULL,true,$4)`,
          [newId, funded, funded * meal.price, `demo-alnoor-open-${date}-${newId}`],
        );
      }
    }

    // Ensure Al-Noor + Bait El Ful always has a Delivered demo need with photo proof on demand.
    const alNoorDelivered = await client.query(
      `SELECT id, photo_object_path AS "photoObjectPath" FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL AND charity_id = $1 AND restaurant_id = $2
         AND status = 'delivered' AND date = $3
       ORDER BY (photo_object_path IS NOT NULL) DESC, id DESC
       LIMIT 1`,
      [charityIds[0], restaurantIds[0], date],
    );
    if (!alNoorDelivered.rowCount) {
      const booking = await getCapacity(client, restaurantIds[0], date);
      const target = Math.min(10, booking.remaining);
      if (target >= 1) {
        const meal = mealSeed[0][1];
        const ins = await client.query(
          `INSERT INTO iftar_needs (
             charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
             meals_target, meals_funded, meals_to_cook, feeds, price_per_meal,
             delivery_place, delivery_time, delivery_time_hhmm, note, status, demo_mode,
              photo_object_path, photo_is_sample, accepted_at, funded_at, funding_closed_at, cooking_at, delivered_at, received_at
           ) VALUES (
             $1,$2,$3,$4,$5,$6,$7,$7,$7,$8,$9,
             'Shubra community hall',$10,$11,'Delivered with photo proof','delivered',true,
              $12,true,NOW()-INTERVAL '40 minutes',NOW()-INTERVAL '30 minutes',NOW()-INTERVAL '30 minutes',
             NOW()-INTERVAL '20 minutes',NOW()-INTERVAL '10 minutes',NULL
           ) RETURNING id`,
          [
            charityIds[0], restaurantIds[0], mealOptionIds[0][1], meal.name, meal.description,
            date, target, meal.feeds, meal.price,
            formatDemoDeliveryTime(demoScheduleDate, demoTime), demoTime, DEMO_DELIVERY_PHOTO_PATH,
          ],
        );
        const newId = Number(ins.rows[0].id);
        await client.query(
          `INSERT INTO donations (need_id, meals, amount, donor_name, anonymous, request_id)
           VALUES ($1,$2,$3,NULL,true,$4)`,
          [newId, target, target * meal.price, `demo-alnoor-delivered-${date}-${newId}`],
        );
      }
    } else if (!alNoorDelivered.rows[0].photoObjectPath) {
      await client.query(
        `UPDATE iftar_needs SET photo_object_path = $1, photo_is_sample = true WHERE id = $2`,
        [DEMO_DELIVERY_PHOTO_PATH, alNoorDelivered.rows[0].id],
      );
    }

    // Keep exactly three varied Open demo options where capacity permits. Reuse an expired empty row first.
    const openSlots = [
      { c: 1, r: 1, m: 0, place: "Imbaba community center", note: "Evening iftar table for Imbaba families" },
      { c: 2, r: 2, m: 0, place: "Ain Shams neighborhood kitchen", note: "Daily warm meals for Ain Shams neighbors" },
      { c: 3, r: 1, m: 1, place: "Sayeda Zeinab community courtyard", note: "Workers and passersby before Maghrib" },
    ];
    const activeOpen = await client.query(
      `SELECT id, charity_id AS charity, meal_option_id AS meal, restaurant_id AS restaurant, delivery_place AS place
       FROM iftar_needs WHERE demo_mode = true AND demo_visitor_id IS NULL AND status = 'open'
         AND meals_funded < meals_target AND date BETWEEN $1::date AND $1::date + 14
       ORDER BY meals_funded DESC, id`,
      [date],
    );
    let missingOpen = Math.max(0, 3 - new Set(activeOpen.rows.map((row) => Number(row.charity))).size);
    for (const slot of openSlots) {
      if (missingOpen <= 0) break;
      const charityId = charityIds[slot.c];
      const restaurantId = restaurantIds[slot.r];
      const meal = mealSeed[slot.r][slot.m];
      const mealOptionId = mealOptionIds[slot.r][slot.m];
      const alreadyExists = activeOpen.rows.some((row) =>
        Number(row.charity) === charityId && Number(row.meal) === mealOptionId &&
        Number(row.restaurant) === restaurantId && String(row.place) === slot.place);
      if (alreadyExists) continue;

      const booking = await getCapacity(client, restaurantId, date);
      const maxUnits = booking.remaining;
      if (maxUnits < 1) continue;
      const target = Math.min(10, maxUnits);
      const reusable = await client.query(
        `SELECT id FROM iftar_needs n
         WHERE n.demo_mode = true AND n.status = 'not funded' AND n.meals_funded = 0
           AND n.restaurant_id = $1 AND NOT EXISTS (SELECT 1 FROM donations d WHERE d.need_id = n.id)
         ORDER BY n.date DESC, n.id DESC LIMIT 1`,
        [restaurantId],
      );
      const values = [
        charityId, restaurantId, mealOptionId, meal.name, meal.description, date,
        target, meal.feeds, meal.price, slot.place,
        formatDemoDeliveryTime(demoScheduleDate, demoTime), demoTime, slot.note,
      ];
      if (reusable.rowCount) {
        await client.query(
          `UPDATE iftar_needs SET charity_id=$1, restaurant_id=$2, meal_option_id=$3,
             meal_name=$4, meal_description=$5, date=$6, meals_target=$7, meals_funded=0,
             meals_to_cook=NULL, feeds=$8, price_per_meal=$9, delivery_place=$10,
             delivery_time=$11, delivery_time_hhmm=$12, note=$13, status='open',
             accepted_at=NOW(), funded_at=NULL, funding_closed_at=NULL, received_at=NULL
           WHERE id=$14`,
          [...values, reusable.rows[0].id],
        );
      } else {
        await client.query(
          `INSERT INTO iftar_needs (
             charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
             meals_target, meals_funded, feeds, price_per_meal, delivery_place, delivery_time,
             delivery_time_hhmm, note, status, demo_mode, accepted_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12,$13,'open',true,NOW())`,
          values,
        );
      }
      missingOpen--;
      activeOpen.rows.push({ charity: charityId, meal: mealOptionId, restaurant: restaurantId, place: slot.place });
    }

    // Create one shared Al-Noor/Bait El Ful request only when its meal capacity allows it.
    const finalAwaiting = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL AND restaurant_id = $1 AND status = 'awaiting restaurant'
       ORDER BY (charity_id = $2) DESC, date DESC, id DESC LIMIT 1`,
      [restaurantIds[0], charityIds[0]],
    );
    const journeyRequest = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id IS NULL AND charity_id = $1 AND restaurant_id = $2
         AND note = 'Demo request — accept this to begin the judges'' journey'
         AND date BETWEEN $3::date AND $3::date + 14
       LIMIT 1`,
      [charityIds[0], restaurantIds[0], date],
    );
    if (!finalAwaiting.rowCount && !journeyRequest.rowCount) {
      const meal = mealSeed[0][1];
      const booking = await getCapacity(client, restaurantIds[0], date);
      const target = Math.min(10, booking.remaining);
      if (target > 0) {
        const reusable = await client.query(
          `SELECT id FROM iftar_needs n
           WHERE n.demo_mode = true AND n.status = 'not funded' AND n.meals_funded = 0
             AND n.restaurant_id = $1 AND NOT EXISTS (SELECT 1 FROM donations d WHERE d.need_id = n.id)
           ORDER BY n.date DESC, n.id DESC LIMIT 1`,
          [restaurantIds[0]],
        );
        const values = [
          charityIds[0], restaurantIds[0], mealOptionIds[0][1], meal.name, meal.description,
          date, target, meal.feeds, meal.price, "Shubra community hall",
          formatDemoDeliveryTime(demoScheduleDate, demoTime), demoTime,
          "Demo request — accept this to begin the judges' journey",
        ];
        if (reusable.rowCount) {
          await client.query(
            `UPDATE iftar_needs SET charity_id=$1, restaurant_id=$2, meal_option_id=$3,
               meal_name=$4, meal_description=$5, date=$6, meals_target=$7, meals_funded=0,
               meals_to_cook=NULL, feeds=$8, price_per_meal=$9, delivery_place=$10,
               delivery_time=$11, delivery_time_hhmm=$12, note=$13, status='awaiting restaurant',
               accepted_at=NULL, funded_at=NULL, funding_closed_at=NULL, received_at=NULL
             WHERE id=$14`,
            [...values, reusable.rows[0].id],
          );
        } else {
          await client.query(
            `INSERT INTO iftar_needs (
               charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
               meals_target, meals_funded, feeds, price_per_meal, delivery_place, delivery_time,
               delivery_time_hhmm, note, status, demo_mode
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12,$13,'awaiting restaurant',true)`,
            values,
          );
        }
      }
    }

    // Ensure the 2 demo accounts exist
    const demoCheck = await client.query(
      `SELECT email FROM accounts WHERE email = ANY($1::text[])`,
      [[DEMO_CHARITY_EMAIL, DEMO_RESTAURANT_EMAIL]],
    );
    const existingEmails = new Set(demoCheck.rows.map((r: { email: string }) => r.email));

    if (!existingEmails.has(DEMO_CHARITY_EMAIL)) {
      const passwordHash = await hashPassword(DEMO_PASSWORD);
      await client.query(
        `INSERT INTO accounts (role, organization_name, contact_person, email, password_hash, phone, neighborhood, charity_id)
         VALUES ('charity', $1, $2, $3, $4, $5, $6, $7) ON CONFLICT (email) DO NOTHING`,
        ["Al-Noor Community Kitchen", "Amina Hassan", DEMO_CHARITY_EMAIL, passwordHash, "+20 100 555 0101", "Shubra", charityIds[0]],
      );
    }

    if (!existingEmails.has(DEMO_RESTAURANT_EMAIL)) {
      const passwordHash = await hashPassword(DEMO_PASSWORD);
      await client.query(
        `INSERT INTO accounts (role, organization_name, contact_person, email, password_hash, phone, neighborhood, restaurant_id)
         VALUES ('restaurant', $1, $2, $3, $4, $5, $6, $7) ON CONFLICT (email) DO NOTHING`,
        ["Bait El Ful", "Tarek Mansour", DEMO_RESTAURANT_EMAIL, passwordHash, "+20 100 555 0202", "Shubra", restaurantIds[0]],
      );
    }

    if (dailyReset) {
      await client.query(
        `INSERT INTO demo_seed_state (id, reset_date) VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET reset_date = EXCLUDED.reset_date`,
        [date],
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

/**
 * Ensures the given browser visitor has an active personal demo request
 * (Al-Noor Community Kitchen -> Bait El Ful, 10 Family iftar trays = 30 people).
 * Reuses an in-progress personal request if one exists; creates a fresh
 * "awaiting restaurant" request if none exists or the previous one finished.
 */
export async function ensureVisitorDemoRequest(
  visitorId: string,
  selectedRestaurantId?: number,
): Promise<number | null> {
  const date = cairoDate();
  const schedule = addCairoMinutes(240);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`visitor-demo:${visitorId}`]);

    const existing = await client.query(
      `SELECT id, status, date::text AS date, delivery_time_hhmm AS time
       FROM iftar_needs
       WHERE demo_mode = true AND demo_visitor_id = $1
         AND (
           status IN ('awaiting restaurant', 'open', 'fully funded', 'ready to cook', 'cooking')
           OR (status = 'delivered' AND received_at IS NULL)
         )
       ORDER BY id DESC
       LIMIT 1`,
      [visitorId],
    );
    if (existing.rowCount) {
      const row = existing.rows[0];
      if ((row.status === "awaiting restaurant" || row.status === "open") &&
          demoMinutesUntilDelivery(String(row.date), String(row.time || "16:45")) <= 120) {
        await client.query(
          `UPDATE iftar_needs SET date = $1, delivery_time_hhmm = $2, delivery_time = $3, funding_closed_at = NULL
           WHERE id = $4`,
          [date, schedule.time, formatDemoDeliveryTime(schedule.date, schedule.time), row.id],
        );
      }
      await client.query("COMMIT");
      return Number(row.id);
    }

    const orgs = await client.query(
      `SELECT
         (SELECT charity_id FROM accounts WHERE email = $1 LIMIT 1) AS "charityId",
         (SELECT restaurant_id FROM accounts WHERE email = $2 LIMIT 1) AS "restaurantId"`,
      [DEMO_CHARITY_EMAIL, DEMO_RESTAURANT_EMAIL],
    );
    const charityId = orgs.rows[0]?.charityId ? Number(orgs.rows[0].charityId) : null;
    const restaurantId = selectedRestaurantId
      ?? (orgs.rows[0]?.restaurantId ? Number(orgs.rows[0].restaurantId) : null);
    if (!charityId || !restaurantId) {
      await client.query("COMMIT");
      return null;
    }

    const mealRes = await client.query(
      `SELECT id, name, description, price_per_meal AS price, feeds
       FROM meal_options
       WHERE restaurant_id = $1 AND active = true
       ORDER BY (name = 'Family iftar tray') DESC, sort_order ASC, id ASC
       LIMIT 1`,
      [restaurantId],
    );
    if (!mealRes.rowCount) {
      await client.query("COMMIT");
      return null;
    }
    const meal = mealRes.rows[0];

    const ins = await client.query(
      `INSERT INTO iftar_needs (
         charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
         meals_target, meals_funded, feeds, price_per_meal, delivery_place, delivery_time,
         delivery_time_hhmm, note, status, demo_mode, demo_visitor_id
       ) VALUES ($1,$2,$3,$4,$5,$6,10,0,$7,$8,'Shubra community hall',$9,$10,$11,'awaiting restaurant',true,$12)
       RETURNING id`,
      [
        charityId,
        restaurantId,
        Number(meal.id),
        String(meal.name),
        String(meal.description),
        date,
        Math.max(1, Number(meal.feeds ?? 1)),
        Number(meal.price),
        formatDemoDeliveryTime(schedule.date, schedule.time),
        schedule.time,
        "Demo request — accept this to begin the judges' journey",
        visitorId,
      ],
    );
    await client.query("COMMIT");
    return Number(ins.rows[0].id);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
