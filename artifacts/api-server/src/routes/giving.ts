import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { CreateDonationBody, CreateDonationResponse, ListNeedsResponse, GetSummaryResponse } from "@workspace/api-zod";
import { seedToday, cairoDate } from "../lib/seed";

const router: IRouter = Router();

router.get("/needs", async (_req, res): Promise<void> => {
  await seedToday();
  const result = await pool.query(`
    SELECT n.id, c.name AS "charityName", c.neighborhood, c.description, c.logo_initial AS "logoInitial",
      r.name AS "restaurantName", r.meal_description AS "mealDescription", r.price_per_meal AS "pricePerMeal",
      r.daily_capacity AS "dailyCapacity", n.date::text, n.meals_target AS "mealsTarget",
      n.meals_funded AS "mealsFunded", n.delivery_place AS "deliveryPlace", n.delivery_time AS "deliveryTime", n.status
    FROM iftar_needs n JOIN charities c ON c.id=n.charity_id JOIN restaurants r ON r.id=n.restaurant_id
    WHERE n.date=$1 ORDER BY n.id`, [cairoDate()]);
  res.json(ListNeedsResponse.parse(result.rows));
});

router.get("/summary", async (_req, res): Promise<void> => {
  await seedToday();
  const date = cairoDate();
  const result = await pool.query(`
    SELECT COALESCE(SUM(meals_funded),0)::int AS "mealsFunded",
      COUNT(*) FILTER (WHERE meals_funded=meals_target)::int AS "fullyFundedNeeds",
      (SELECT COUNT(*)::int FROM donations d JOIN iftar_needs i ON i.id=d.need_id WHERE i.date=$1) AS "donorsCount"
    FROM iftar_needs WHERE date=$1`, [date]);
  res.json(GetSummaryResponse.parse({ ...result.rows[0], date }));
});

router.post("/donations", async (req, res): Promise<void> => {
  const parsed = CreateDonationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a valid whole number of meals and a name of at most 80 characters." });
    return;
  }
  const input = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize retries before checking the unique request ID.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [input.requestId]);
    const existing = await client.query(`
      SELECT d.id, d.need_id AS "needId", d.meals, d.amount, d.anonymous, d.created_at AS "createdAt",
        c.name AS "charityName", r.name AS "restaurantName"
      FROM donations d JOIN iftar_needs n ON n.id=d.need_id JOIN charities c ON c.id=n.charity_id
      JOIN restaurants r ON r.id=n.restaurant_id WHERE d.request_id=$1`, [input.requestId]);
    if (existing.rowCount) {
      const donation = existing.rows[0];
      if (donation.needId !== input.needId || donation.meals !== input.meals || donation.anonymous !== input.anonymous) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "This payment reference was already used. Start a new donation." });
        return;
      }
      await client.query("COMMIT");
      res.status(201).json(CreateDonationResponse.parse({ ...donation, createdAt: donation.createdAt.toISOString() }));
      return;
    }
    const needs = await client.query(`
      SELECT n.*, r.price_per_meal, r.name AS restaurant_name, c.name AS charity_name
      FROM iftar_needs n JOIN restaurants r ON r.id=n.restaurant_id JOIN charities c ON c.id=n.charity_id
      WHERE n.id=$1 FOR UPDATE OF n`, [input.needId]);
    const need = needs.rows[0];
    if (!need) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "This iftar need could not be found." });
      return;
    }
    const remaining = need.meals_target - need.meals_funded;
    const needDate = await client.query("SELECT date::text FROM iftar_needs WHERE id=$1", [input.needId]);
    if (needDate.rows[0].date !== cairoDate() || need.status !== "open" || remaining < input.meals) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: remaining > 0 && need.status === "open"
        ? `Only ${remaining} meals left — please refresh and choose again.`
        : "This need is no longer accepting donations. Please choose another iftar." });
      return;
    }
    const amount = input.meals * need.price_per_meal;
    const donation = await client.query(`
      INSERT INTO donations (need_id,meals,amount,donor_name,anonymous,request_id)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,created_at`,
      [input.needId, input.meals, amount, input.anonymous ? null : input.donorName?.trim() || null, input.anonymous, input.requestId]);
    await client.query(`
      UPDATE iftar_needs SET meals_funded=meals_funded+$1,
        status=CASE WHEN meals_funded+$1=meals_target THEN 'fully funded' ELSE 'open' END WHERE id=$2`,
      [input.meals, input.needId]);
    await client.query("COMMIT");
    res.status(201).json(CreateDonationResponse.parse({
      id: donation.rows[0].id, needId: input.needId, meals: input.meals, amount,
      anonymous: input.anonymous, createdAt: donation.rows[0].created_at.toISOString(),
      charityName: need.charity_name, restaurantName: need.restaurant_name,
    }));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

export default router;
