import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  GetCharityDashboardResponse,
  ListAvailableRestaurantsResponse,
  PostNeedBody,
  PostNeedResponse,
  CancelNeedParams,
  CancelNeedResponse,
  ConfirmReceivedParams,
  ConfirmReceivedResponse,
} from "@workspace/api-zod";
import { ensureVisitorId, getVisitorId, requireRole, toPublicAccount } from "../lib/auth";
import {
  ACTIVE_CAPACITY_STATUSES,
  fetchAvailableKitchens,
  fetchCharityNeeds,
  fetchNeedById,
  addCairoMinutes,
  cairoNowMinutes,
  formatDeliveryTime,
  formatDemoDeliveryTime,
  minutesUntilCairoDateTime,
  nextCairoDate,
  syncExpiredCutoffs,
} from "../lib/needs";
import { cairoDate, DEMO_CHARITY_EMAIL, seedToday } from "../lib/seed";

const router: IRouter = Router();

router.get("/restaurants/available", async (_req, res): Promise<void> => {
  await seedToday();
  const date = cairoDate();
  await syncExpiredCutoffs(date);
  const kitchens = await fetchAvailableKitchens(date);
  res.json(ListAvailableRestaurantsResponse.parse(kitchens));
});

router.get("/charity/dashboard", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "charity");
  if (!account || !account.charityId) return;
  await syncExpiredCutoffs(cairoDate());
  const visitorId = getVisitorId(req);
  const needs = await fetchCharityNeeds(
    account.charityId,
    visitorId,
    account.email === DEMO_CHARITY_EMAIL ? 5 : undefined,
  );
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
    res.status(400).json({ error: "Please choose a restaurant, meal option, meal count, delivery place, and delivery time." });
    return;
  }
  const input = parsed.data;
  const date = cairoDate();
  const demoMode = account.email === DEMO_CHARITY_EMAIL;
  const demoVisitorId = demoMode ? getVisitorId(req) ?? ensureVisitorId(req, res) : null;
  const nowMin = cairoNowMinutes();
  const [requestedHour, requestedMinute] = input.deliveryTime.split(":").map(Number);
  const requestedMin = requestedHour * 60 + requestedMinute;
  const deliveryDate = date;
  const displayDate = demoMode && requestedMin <= nowMin ? nextCairoDate(date) : date;
  if (demoMode) {
    const untilDelivery = minutesUntilCairoDateTime(displayDate, input.deliveryTime);
    if (untilDelivery < 120) {
      res.status(400).json({ error: "Demo delivery must be at least 2 hours from now. Choose a later time." });
      return;
    }
  } else if (requestedMin > 16 * 60 + 59) {
    res.status(400).json({ error: "Delivery must be before Maghrib (by 16:59)." });
    return;
  }
  await syncExpiredCutoffs(date);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rRes = await client.query(
      `SELECT id, daily_capacity FROM restaurants WHERE id = $1 FOR UPDATE`,
      [input.restaurantId],
    );
    if (!rRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Selected restaurant was not found." });
      return;
    }
    const restaurant = rRes.rows[0];

    const optRes = await client.query(
       `SELECT id, name, description, price_per_meal, feeds
       FROM meal_options
       WHERE id = $1 AND restaurant_id = $2 AND active = true`,
      [input.mealOptionId, input.restaurantId],
    );
    if (!optRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Please choose an active meal option from this restaurant." });
      return;
    }
    const option = optRes.rows[0];

    const bookedRes = await client.query(
       `SELECT COALESCE(SUM(COALESCE(meals_to_cook, meals_target)), 0)::int AS booked
       FROM iftar_needs
       WHERE restaurant_id = $1
         AND (demo_visitor_id IS NULL OR demo_visitor_id = $4)
         AND (date = $2 OR (demo_mode = true AND date BETWEEN $2::date AND $2::date + 14))
         AND status = ANY($3::text[])`,
      [input.restaurantId, deliveryDate, ACTIVE_CAPACITY_STATUSES, demoVisitorId],
    );
    const booked = Number(bookedRes.rows[0].booked);
    const remaining = Number(restaurant.daily_capacity) - booked;
    const capacityNeeded = input.meals;
    if (capacityNeeded > remaining) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: remaining > 0
          ? `Only ${remaining} meals of capacity left at this restaurant today.`
          : "This restaurant has no remaining capacity today. Please pick another restaurant.",
      });
      return;
    }

    const inserted = await client.query(
      `INSERT INTO iftar_needs (
         charity_id, restaurant_id, meal_option_id, meal_name, meal_description,
          date, meals_target, meals_funded, feeds, price_per_meal,
           delivery_place, delivery_time, delivery_time_hhmm, note, status, demo_mode, demo_visitor_id
       )
         VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12,$13,'awaiting restaurant',$14,$15) RETURNING id`,
      [
        account.charityId,
        input.restaurantId,
        option.id,
        option.name,
        option.description,
        deliveryDate,
        input.meals,
        option.feeds,
        option.price_per_meal,
        input.deliveryPlace.trim(),
        demoMode ? formatDemoDeliveryTime(displayDate, input.deliveryTime) : formatDeliveryTime(input.deliveryTime),
        input.deliveryTime,
        input.note.trim(),
        demoMode,
        demoVisitorId,
      ],
    );
    await client.query("COMMIT");

    const created = await fetchNeedById(inserted.rows[0].id, getVisitorId(req));
    res.status(201).json(PostNeedResponse.parse(created));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/charity/needs/:id/cancel", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "charity");
  if (!account || !account.charityId) return;

  const params = CancelNeedParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid need ID." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const needRes = await client.query(
      `SELECT id, charity_id, status, meals_funded FROM iftar_needs WHERE id = $1 FOR UPDATE`,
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
      res.status(403).json({ error: "You can only cancel your own charity's needs." });
      return;
    }
    const canCancel =
      need.status === "awaiting restaurant" ||
      (need.status === "open" && Number(need.meals_funded) === 0);
    if (!canCancel) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "You can only cancel a need while awaiting restaurant approval or open with zero donations." });
      return;
    }
    await client.query(`UPDATE iftar_needs SET status = 'cancelled' WHERE id = $1`, [need.id]);
    await client.query("COMMIT");

    const updated = await fetchNeedById(need.id, getVisitorId(req));
    res.json(CancelNeedResponse.parse(updated));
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

    const updated = await fetchNeedById(need.id, getVisitorId(req));
    res.json(ConfirmReceivedResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export default router;
