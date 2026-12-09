import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  GetCharityDashboardResponse,
  ListAvailableRestaurantsResponse,
  PostNeedBody,
  PostNeedResponse,
  ConfirmReceivedParams,
  ConfirmReceivedResponse,
} from "@workspace/api-zod";
import { requireRole, toPublicAccount } from "../lib/auth";
import { fetchCharityNeeds, fetchNeedById, formatDeliveryTime } from "../lib/needs";
import { cairoDate, seedToday } from "../lib/seed";

const router: IRouter = Router();

router.get("/restaurants/available", async (_req, res): Promise<void> => {
  await seedToday();
  const date = cairoDate();
  const result = await pool.query(
    `SELECT r.id, r.name, r.neighborhood, r.meal_description AS "mealDescription",
        r.price_per_meal AS "pricePerMeal", r.daily_capacity AS "dailyCapacity",
        COALESCE(SUM(n.meals_target), 0)::int AS booked
      FROM restaurants r
      LEFT JOIN iftar_needs n ON n.restaurant_id = r.id AND n.date = $1
      WHERE LENGTH(TRIM(r.meal_description)) > 0
      GROUP BY r.id
      HAVING r.daily_capacity - COALESCE(SUM(n.meals_target), 0) > 0
      ORDER BY r.name`,
    [date],
  );
  const kitchens = result.rows.map((r) => ({
    ...r,
    remainingCapacity: Math.max(0, Number(r.dailyCapacity) - Number(r.booked)),
  }));
  res.json(ListAvailableRestaurantsResponse.parse(kitchens));
});

router.get("/charity/dashboard", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "charity");
  if (!account || !account.charityId) return;
  const needs = await fetchCharityNeeds(account.charityId);
  res.json(GetCharityDashboardResponse.parse({
    account: toPublicAccount(account),
    needs,
  }));
});

router.post("/charity/needs", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "charity");
  if (!account || !account.charityId) return;

  const parsed = PostNeedBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check the restaurant, meal count, delivery place, and time before Maghrib." });
    return;
  }
  const input = parsed.data;
  const date = cairoDate();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rRes = await client.query(
      `SELECT id, meal_description, price_per_meal, daily_capacity
       FROM restaurants WHERE id = $1 FOR UPDATE`,
      [input.restaurantId],
    );
    if (!rRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Selected restaurant was not found." });
      return;
    }
    const restaurant = rRes.rows[0];
    if (!String(restaurant.meal_description || "").trim()) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This restaurant has not finished setting up its kitchen menu yet." });
      return;
    }
    const bookedRes = await client.query(
      `SELECT COALESCE(SUM(meals_target), 0)::int AS booked
       FROM iftar_needs WHERE restaurant_id = $1 AND date = $2`,
      [input.restaurantId, date],
    );
    const booked = Number(bookedRes.rows[0].booked);
    const remaining = Number(restaurant.daily_capacity) - booked;
    if (input.meals > remaining) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: remaining > 0
          ? `Only ${remaining} meals of capacity left at this restaurant today.`
          : "This restaurant has no remaining capacity today. Please pick another restaurant.",
      });
      return;
    }

    const inserted = await client.query(
      `INSERT INTO iftar_needs (charity_id, restaurant_id, date, meals_target, meals_funded, price_per_meal, delivery_place, delivery_time, note, status)
       VALUES ($1, $2, $3, $4, 0, $5, $6, $7, $8, 'open') RETURNING id`,
      [
        account.charityId,
        input.restaurantId,
        date,
        input.meals,
        restaurant.price_per_meal,
        input.deliveryPlace.trim(),
        formatDeliveryTime(input.deliveryTime),
        input.note.trim(),
      ],
    );
    await client.query("COMMIT");

    const created = await fetchNeedById(inserted.rows[0].id);
    res.status(201).json(PostNeedResponse.parse(created));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/charity/needs/:id/receive", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "charity");
  if (!account || !account.charityId) return;

  const params = ConfirmReceivedParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid need ID." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const needRes = await client.query(
      `SELECT id, charity_id, status, received_at FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!needRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Iftar need not found." });
      return;
    }
    const need = needRes.rows[0];
    if (need.charity_id !== account.charityId) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only confirm receipt for your own charity's needs." });
      return;
    }
    if (need.status !== "delivered") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This order has not been marked delivered by the restaurant yet." });
      return;
    }
    if (!need.received_at) {
      await client.query(`UPDATE iftar_needs SET received_at = NOW() WHERE id = $1`, [need.id]);
    }
    await client.query("COMMIT");

    const updated = await fetchNeedById(need.id);
    res.json(ConfirmReceivedResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export default router;
