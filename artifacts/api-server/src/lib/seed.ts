import { pool } from "@workspace/db";
import { hashPassword } from "./auth";
import {
  addCairoMinutes,
  formatDemoDeliveryTime,
  minutesUntilCairoDateTime,
  nextCairoDate,
} from "./needs";

export const DEMO_CHARITY_EMAIL = "charity@mithlajrih.demo";
export const DEMO_RESTAURANT_EMAIL = "restaurant@mithlajrih.demo";
const DEMO_PASSWORD = "Ramadan2026!";

export function cairoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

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
      ["Bait El Ful", "Shubra", "Rice, grilled chicken, salad, dates & water", 85, 500],
      ["Koshary Al-Saha", "Imbaba", "Koshary, crispy onions, tomato & daqqa sauce, dates & water", 75, 400],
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

    const restaurantIds: number[] = [];
    for (const r of restaurants) {
      const result = await client.query(
        `INSERT INTO restaurants (name, neighborhood, meal_description, price_per_meal, daily_capacity)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (name) DO UPDATE SET
           daily_capacity = GREATEST(restaurants.daily_capacity, EXCLUDED.daily_capacity)
         RETURNING id`,
        r,
      );
      restaurantIds.push(result.rows[0].id);
    }

    // Seed 2 meal options for each fictional restaurant if none exist yet
    const mealSeed: Array<Array<{ name: string; description: string; price: number }>> = [
      [
        { name: "Standard iftar box", description: "Rice, grilled chicken, salad, dates & water", price: 85 },
        { name: "Family iftar tray", description: "Roast chicken, kabsa rice, soup, salad, dates & juice (feeds 3)", price: 220 },
      ],
      [
        { name: "Classic koshary box", description: "Koshary, crispy onions, tomato & daqqa sauce, dates & water", price: 75 },
        { name: "Koshary & grilled kofta meal", description: "Koshary, grilled kofta, tahina, dates & tamarind juice", price: 115 },
      ],
      [
        { name: "Home-style chicken meal", description: "Roast chicken, vermicelli rice, molokhia, dates & water", price: 95 },
        { name: "Beef fattah iftar box", description: "Slow-cooked beef fattah, garlic tomato sauce, dates & juice", price: 145 },
      ],
    ];

    const mealOptionIds: number[][] = [];
    for (let i = 0; i < restaurantIds.length; i++) {
      const rid = restaurantIds[i];
      const existingOpts = await client.query(
        `SELECT id FROM meal_options WHERE restaurant_id = $1 AND active = true ORDER BY sort_order ASC, id ASC`,
        [rid],
      );
      if (existingOpts.rowCount) {
        mealOptionIds.push(existingOpts.rows.map((r: { id: number }) => Number(r.id)));
      } else {
        const ids: number[] = [];
        for (const [sortOrder, opt] of mealSeed[i].entries()) {
          const ins = await client.query(
            `INSERT INTO meal_options (restaurant_id, name, description, price_per_meal, sort_order, active)
             VALUES ($1, $2, $3, $4, $5, true) RETURNING id`,
            [rid, opt.name, opt.description, opt.price, sortOrder],
          );
          ids.push(Number(ins.rows[0].id));
        }
        mealOptionIds.push(ids);
      }
    }

    const demoSchedule = addCairoMinutes(240);
    const demoDate = demoSchedule.date;
    const demoTime = demoSchedule.time;

    const existingNeeds = await client.query(
      `SELECT id FROM iftar_needs
       WHERE date = ANY($1::date[]) OR (demo_mode = true AND date = $2)
       LIMIT 1`,
      [[date, nextCairoDate(date)], demoDate],
    );
    if (!existingNeeds.rowCount) {
      // Seed today's demo so every state is represented:
      // Al-Noor + Bait El Ful:
      //   1) Awaiting restaurant (40 meals, Family iftar tray 220 EGP)
      //   2) Open partly funded (200 meals, Standard iftar box 85 EGP, 120 funded)
      //   3) Fully funded ready to cook (100 meals, Standard iftar box 85 EGP, 100 funded)
      //   -> Bait El Ful booked = 340 / 500 (160 free today!)
      // Plus other fictional charities Open for donors
      const needs = [
        {
          c: 0, r: 0, m: 1, target: 40, funded: 0, status: "awaiting restaurant",
          place: "Shubra community hall", hhmm: demoTime,
          note: "Family trays for larger households in Shubra",
        },
        {
          c: 0, r: 0, m: 0, target: 200, funded: 120, status: "open",
          place: "Shubra mosque courtyard", hhmm: demoTime,
          note: "Families and elders gathering at Shubra courtyard",
        },
        {
          c: 0, r: 0, m: 0, target: 100, funded: 100, status: "fully funded",
          place: "Shubra youth center", hhmm: demoTime,
          note: "Ready for evening kitchen prep in Shubra",
        },
        {
          c: 1, r: 1, m: 0, target: 180, funded: 70, status: "open",
          place: "Imbaba community center", hhmm: demoTime,
          note: "Evening iftar table for Imbaba families",
        },
        {
          c: 2, r: 2, m: 0, target: 120, funded: 45, status: "open",
          place: "Ain Shams neighborhood kitchen", hhmm: demoTime,
          note: "Daily warm meals for Ain Shams neighbors",
        },
        {
          c: 3, r: 1, m: 1, target: 80, funded: 15, status: "open",
          place: "Sayeda Zeinab community courtyard", hhmm: demoTime,
          note: "Workers and passersby before Maghrib",
        },
      ];

      for (const [i, n] of needs.entries()) {
        const opt = mealSeed[n.r][n.m];
        const optId = mealOptionIds[n.r][n.m];
        const acceptedAt = n.status === "awaiting restaurant" ? null : new Date();
        const fundedAt = n.status === "fully funded" ? new Date() : null;
        const mealsToCook = n.status === "fully funded" ? n.target : null;
        const result = await client.query(
          `INSERT INTO iftar_needs (
             charity_id, restaurant_id, meal_option_id, meal_name, meal_description,
             date, meals_target, meals_funded, meals_to_cook, price_per_meal,
             delivery_place, delivery_time, delivery_time_hhmm, note, status, demo_mode, accepted_at, funded_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,$16,$17) RETURNING id`,
          [
            charityIds[n.c], restaurantIds[n.r], optId, opt.name, opt.description,
            demoDate, n.target, n.funded, mealsToCook, opt.price,
            n.place, formatDemoDeliveryTime(demoDate, n.hhmm), n.hhmm, n.note, n.status, acceptedAt, fundedAt,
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
               meal_name = CASE WHEN meal_name = 'Standard iftar box' AND $2 <> 'Standard iftar box' THEN $2 ELSE meal_name END,
               meal_description = CASE WHEN meal_description = '' THEN $3 ELSE meal_description END,
               accepted_at = CASE WHEN status <> 'awaiting restaurant' AND accepted_at IS NULL THEN NOW() ELSE accepted_at END,
               funded_at = CASE WHEN meals_funded = meals_target AND funded_at IS NULL THEN NOW() ELSE funded_at END,
               meals_to_cook = CASE WHEN status IN ('fully funded', 'cooking', 'delivered') AND meals_to_cook IS NULL THEN meals_funded ELSE meals_to_cook END
           WHERE restaurant_id = $4 AND meal_option_id IS NULL`,
          [optId, opt.name, opt.description, rid],
        );
      }
    }

    // Mark only the known fictional seed organizations as demo fixtures. Real sign-ups are never flagged.
    await client.query(
      `UPDATE iftar_needs n SET demo_mode = true
       FROM charities c, restaurants r
       WHERE n.charity_id = c.id AND n.restaurant_id = r.id
         AND c.name = ANY($1::text[]) AND r.name = ANY($2::text[])`,
      [charities.map((c) => c[0]), restaurants.map((r) => r[0])],
    );

    // Keep at least three fundable Open demo needs and one Bait El Ful request for judges.
    const openCount = await client.query(
      `SELECT COUNT(*)::int AS count FROM iftar_needs
       WHERE demo_mode = true AND status = 'open' AND meals_funded < meals_target
         AND date BETWEEN $1 AND $2`,
      [date, nextCairoDate(date)],
    );
    let missingOpen = Math.max(0, 3 - Number(openCount.rows[0].count));
    let openIndex = 0;
    while (missingOpen > 0) {
      const restaurantIndex = openIndex % restaurantIds.length;
      const option = mealSeed[restaurantIndex][0];
      const target = 10;
      await client.query(
        `INSERT INTO iftar_needs (
           charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
           meals_target, meals_funded, price_per_meal, delivery_place, delivery_time,
           delivery_time_hhmm, note, status, demo_mode, accepted_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12,'open',true,NOW())`,
        [
          charityIds[openIndex % charityIds.length],
          restaurantIds[restaurantIndex],
          mealOptionIds[restaurantIndex][0],
          option.name,
          option.description,
          demoDate,
          target,
          option.price,
          `${charities[openIndex % charities.length][1]} community iftar`,
          formatDemoDeliveryTime(demoDate, demoTime),
          demoTime,
          "Demo iftar need — ready for donors to fund",
        ],
      );
      missingOpen--;
      openIndex++;
    }

    const awaitingCheck = await client.query(
      `SELECT id FROM iftar_needs
       WHERE demo_mode = true AND restaurant_id = $1 AND status = 'awaiting restaurant'
         AND date BETWEEN $2 AND $3 LIMIT 1`,
      [restaurantIds[0], date, nextCairoDate(date)],
    );
    if (!awaitingCheck.rowCount) {
      await client.query(
        `INSERT INTO iftar_needs (
           charity_id, restaurant_id, meal_option_id, meal_name, meal_description, date,
           meals_target, meals_funded, price_per_meal, delivery_place, delivery_time,
           delivery_time_hhmm, note, status, demo_mode
         ) VALUES ($1,$2,$3,$4,$5,$6,10,0,$7,$8,$9,$10,$11,'awaiting restaurant',true)`,
        [
          charityIds[0], restaurantIds[0], mealOptionIds[0][1], mealSeed[0][1].name,
          mealSeed[0][1].description, demoDate, mealSeed[0][1].price,
          "Shubra community hall", formatDemoDeliveryTime(demoDate, demoTime), demoTime,
          "Demo request — accept this to begin the judges' journey",
        ],
      );
    }

    // Reopen only demo Open/Awaiting needs whose cutoff has passed by moving their schedule forward.
    const expiringDemo = await client.query(
      `SELECT id, date::text AS date, delivery_time_hhmm AS time
       FROM iftar_needs
       WHERE demo_mode = true AND status IN ('open', 'awaiting restaurant')`,
      [],
    );
    for (const row of expiringDemo.rows) {
      if (minutesUntilCairoDateTime(String(row.date), String(row.time)) > 120) continue;
      const next = addCairoMinutes(240);
      await client.query(
        `UPDATE iftar_needs SET date = $1, delivery_time_hhmm = $2,
           delivery_time = $3, funding_closed_at = NULL
         WHERE id = $4 AND demo_mode = true AND status IN ('open', 'awaiting restaurant')`,
        [next.date, next.time, formatDemoDeliveryTime(next.date, next.time), row.id],
      );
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

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
