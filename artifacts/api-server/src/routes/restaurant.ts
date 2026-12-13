import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  GetRestaurantDashboardResponse,
  SwitchDemoRestaurantBody,
  UpdateKitchenBody,
  UpdateKitchenResponse,
  AcceptOrderParams,
  AcceptOrderResponse,
  DeclineOrderParams,
  DeclineOrderBody,
  DeclineOrderResponse,
  CloseFundingEarlyParams,
  CloseFundingEarlyResponse,
  StartCookingParams,
  StartCookingResponse,
  MarkDeliveredParams,
  MarkDeliveredBody,
  MarkDeliveredResponse,
} from "@workspace/api-zod";
import { isDemoNeed } from "@workspace/api-zod/demo";
import { ensureVisitorId, getVisitorId, requireRole, setDemoRestaurantSelection, toPublicAccount, type SessionAccount } from "../lib/auth";
import {
  ACTIVE_CAPACITY_STATUSES,
  fetchKitchenWithMeals,
  fetchNeedById,
  fetchRestaurantOrdersForDate,
  syncExpiredCutoffs,
} from "../lib/needs";
import { cairoDate, DEMO_RESTAURANT_EMAIL, seedToday } from "../lib/seed";
import { listDemoRestaurants } from "../lib/demoRestaurants";
import { canManageRestaurantOrder, type RestaurantOrderAccess } from "../lib/restaurantAuthorization";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function canManageOrder(
  account: SessionAccount,
  visitorId: string | null,
  order: RestaurantOrderAccess,
): boolean {
  return canManageRestaurantOrder(
    {
      restaurantId: account.restaurantId,
      isDemoRestaurant: account.email === DEMO_RESTAURANT_EMAIL,
    },
    visitorId,
    order,
  );
}

async function loadRestaurantDashboard(account: SessionAccount, visitorId: string | null) {
  const date = cairoDate();
  await syncExpiredCutoffs(date);
  const isDemoRestaurant = account.email === DEMO_RESTAURANT_EMAIL;
  const [kitchen, orders] = await Promise.all([
    fetchKitchenWithMeals(account.restaurantId!, date, visitorId),
    fetchRestaurantOrdersForDate(account.restaurantId!, date, visitorId, isDemoRestaurant),
  ]);
  if (!kitchen) return null;
  const demoRestaurants = isDemoRestaurant && visitorId
    ? await listDemoRestaurants(visitorId, date)
    : [];
  return {
    account: toPublicAccount(account),
    kitchen,
    orders,
    demoRestaurants,
  };
}

router.get("/restaurant/dashboard", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;
  const visitorId = getVisitorId(req) ?? (account.email === DEMO_RESTAURANT_EMAIL ? ensureVisitorId(req, res) : null);
  const dashboard = await loadRestaurantDashboard(account, visitorId);
  if (!dashboard) {
    res.status(404).json({ error: "Kitchen profile not found." });
    return;
  }
  res.json(GetRestaurantDashboardResponse.parse(dashboard));
});

router.post("/restaurant/demo-switch", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;
  if (account.email !== DEMO_RESTAURANT_EMAIL) {
    res.status(403).json({ error: "Only the demo restaurant can switch kitchens." });
    return;
  }

  const parsed = SwitchDemoRestaurantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a demo restaurant." });
    return;
  }
  const visitorId = ensureVisitorId(req, res);
  const date = cairoDate();
  const options = await listDemoRestaurants(visitorId, date);
  if (!options.some((restaurant) => restaurant.id === parsed.data.restaurantId)) {
    res.status(404).json({ error: "This demo restaurant is not available." });
    return;
  }

  setDemoRestaurantSelection(res, visitorId, parsed.data.restaurantId);
  const dashboard = await loadRestaurantDashboard(
    { ...account, restaurantId: parsed.data.restaurantId },
    visitorId,
  );
  if (!dashboard) {
    res.status(404).json({ error: "Kitchen profile not found." });
    return;
  }
  res.json(GetRestaurantDashboardResponse.parse(dashboard));
});

router.patch("/restaurant/kitchen", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const parsed = UpdateKitchenBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Add 1 to 3 meal options (name, description, price) and a daily capacity." });
    return;
  }
  const input = parsed.data;
  const date = cairoDate();
  await syncExpiredCutoffs(date);

  // Validate any newly uploaded meal photos before opening transaction
  const existingPhotosRes = await pool.query(
    `SELECT photo_object_path FROM meal_options WHERE restaurant_id = $1 AND photo_object_path IS NOT NULL`,
    [account.restaurantId],
  );
  const existingPhotos = new Set(existingPhotosRes.rows.map((r: { photo_object_path: string }) => r.photo_object_path));

  for (const meal of input.meals) {
    const p = meal.photoObjectPath;
    if (!p) continue;
    if (existingPhotos.has(p)) continue;
    if (!p.startsWith("/objects/uploads/")) {
      res.status(400).json({ error: "Invalid meal photo path." });
      return;
    }
    const ticket = await pool.query(
      `SELECT object_path, content_type FROM delivery_uploads
       WHERE object_path = $1 AND account_id = $2 AND purpose = 'meal'`,
      [p, account.id],
    );
    if (!ticket.rowCount) {
      res.status(400).json({ error: "Please re-upload the meal photo." });
      return;
    }
    try {
      const file = await objectStorageService.getObjectEntityFile(p);
      const [metadata] = await file.getMetadata();
      const size = Number(metadata.size ?? 0);
      const contentType = String(metadata.contentType ?? ticket.rows[0].content_type);
      if (size <= 0 || size > MAX_IMAGE_BYTES || !ALLOWED_IMAGE_TYPES.has(contentType)) {
        res.status(400).json({ error: "Meal photo must be a JPG, PNG, or WebP image under 5 MB." });
        return;
      }
      await objectStorageService.trySetObjectEntityAclPolicy(p, {
        owner: String(account.id),
        visibility: "public",
      });
    } catch (err) {
      if (err instanceof ObjectNotFoundError) {
        res.status(400).json({ error: "Meal photo did not finish uploading. Please try again." });
        return;
      }
      throw err;
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT id FROM restaurants WHERE id = $1 FOR UPDATE`, [account.restaurantId]);
    const bookedRes = await client.query(
      `SELECT COALESCE(SUM(COALESCE(meals_to_cook, meals_target)), 0)::int AS booked
       FROM iftar_needs
       WHERE restaurant_id = $1
         AND (demo_visitor_id IS NULL OR demo_visitor_id = $4)
         AND (date = $2 OR (demo_mode = true AND date BETWEEN $2::date AND $2::date + 14))
         AND status = ANY($3::text[])`,
      [account.restaurantId, date, ACTIVE_CAPACITY_STATUSES, getVisitorId(req)],
    );
    const booked = Number(bookedRes.rows[0].booked);
    if (input.dailyCapacity < booked) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: `Daily capacity cannot be lower than today's ${booked} booked meals.` });
      return;
    }

    const firstMeal = input.meals[0];
    const minPrice = Math.min(...input.meals.map((m) => m.pricePerMeal));
    await client.query(
      `UPDATE restaurants SET meal_description = $1, price_per_meal = $2, daily_capacity = $3 WHERE id = $4`,
      [firstMeal.description.trim(), minPrice, input.dailyCapacity, account.restaurantId],
    );

    const keepIds: number[] = [];
    for (const [sortOrder, meal] of input.meals.entries()) {
      const photoPath = meal.photoObjectPath === undefined ? undefined : meal.photoObjectPath;
      if (meal.id) {
        const upd = await client.query(
          `UPDATE meal_options
           SET name = $1, description = $2, price_per_meal = $3, feeds = $4,
               sort_order = $5, active = true,
               photo_object_path = CASE WHEN $6::boolean THEN $7 ELSE photo_object_path END
           WHERE id = $8 AND restaurant_id = $9 RETURNING id`,
          [
            meal.name.trim(),
            meal.description.trim(),
            meal.pricePerMeal,
            meal.feeds ?? 1,
            sortOrder,
            photoPath !== undefined,
            photoPath ?? null,
            meal.id,
            account.restaurantId,
          ],
        );
        if (upd.rowCount) {
          keepIds.push(Number(upd.rows[0].id));
          continue;
        }
      }
      const ins = await client.query(
        `INSERT INTO meal_options (restaurant_id, name, description, price_per_meal, feeds, photo_object_path, sort_order, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true) RETURNING id`,
        [account.restaurantId, meal.name.trim(), meal.description.trim(), meal.pricePerMeal, meal.feeds ?? 1, photoPath ?? null, sortOrder],
      );
      keepIds.push(Number(ins.rows[0].id));
    }

    // Soft-deactivate removed options so historical needs keep their reference
    await client.query(
      `UPDATE meal_options SET active = false WHERE restaurant_id = $1 AND NOT (id = ANY($2::int[]))`,
      [account.restaurantId, keepIds],
    );

    await client.query("COMMIT");

    const kitchen = await fetchKitchenWithMeals(account.restaurantId, date, getVisitorId(req));
    res.json(UpdateKitchenResponse.parse(kitchen));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/restaurant/orders/:id/accept", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const params = AcceptOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid order ID." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT id, restaurant_id AS "restaurantId", status, demo_mode AS "demoMode",
          demo_visitor_id AS "demoVisitorId"
       FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (!canManageOrder(account, getVisitorId(req), order)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage requests from your restaurant session." });
      return;
    }
    if (order.status !== "awaiting restaurant") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This request has already been handled." });
      return;
    }
    await client.query(
      `UPDATE iftar_needs SET status = 'open', accepted_at = NOW() WHERE id = $1`,
      [order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id, getVisitorId(req));
    res.json(AcceptOrderResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/restaurant/orders/:id/decline", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const params = DeclineOrderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid order ID." });
    return;
  }
  const body = DeclineOrderBody.safeParse(req.body ?? {});
  if (!body.success) {
    res.status(400).json({ error: "Decline reason must be 300 characters or fewer." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT id, restaurant_id AS "restaurantId", status, demo_mode AS "demoMode",
          demo_visitor_id AS "demoVisitorId"
       FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (!canManageOrder(account, getVisitorId(req), order)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage requests from your restaurant session." });
      return;
    }
    if (order.status !== "awaiting restaurant") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This request can no longer be declined." });
      return;
    }
    const reason = body.data.reason?.trim() || null;
    await client.query(
      `UPDATE iftar_needs SET status = 'declined', decline_reason = $1 WHERE id = $2`,
      [reason, order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id, getVisitorId(req));
    res.json(DeclineOrderResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/restaurant/orders/:id/close-funding", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const params = CloseFundingEarlyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid order ID." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT id, restaurant_id AS "restaurantId", status, meals_funded AS "mealsFunded",
          demo_mode AS "demoMode", demo_visitor_id AS "demoVisitorId"
       FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (!canManageOrder(account, getVisitorId(req), order)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage requests from your restaurant session." });
      return;
    }
    if (order.status !== "open" || Number(order.mealsFunded) < 1) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "You can close funding early only on an open order with at least 1 funded meal." });
      return;
    }
    await client.query(
      `UPDATE iftar_needs
       SET status = 'cooking',
           meals_to_cook = meals_funded,
           funding_closed_at = NOW(),
           cooking_at = NOW()
       WHERE id = $1`,
      [order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id, getVisitorId(req));
    res.json(CloseFundingEarlyResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/restaurant/orders/:id/cook", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const params = StartCookingParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid order ID." });
    return;
  }

  await syncExpiredCutoffs(cairoDate());

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT id, restaurant_id AS "restaurantId", status, meals_funded AS "mealsFunded",
          meals_to_cook AS "mealsToCook", demo_mode AS "demoMode",
          demo_visitor_id AS "demoVisitorId"
       FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (!canManageOrder(account, getVisitorId(req), order)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage requests from your restaurant session." });
      return;
    }
    if (order.status !== "fully funded" && order.status !== "ready to cook") {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: order.status === "open"
          ? "Only fully funded or ready-to-cook orders can be started. You can close funding early once at least 1 meal is funded."
          : "This order cannot start cooking from its current status.",
      });
      return;
    }
    await client.query(
      `UPDATE iftar_needs
       SET status = 'cooking',
           meals_to_cook = COALESCE(meals_to_cook, meals_funded),
           cooking_at = NOW()
       WHERE id = $1`,
      [order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id, getVisitorId(req));
    res.json(StartCookingResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/restaurant/orders/:id/deliver", async (req, res): Promise<void> => {
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const params = MarkDeliveredParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid order ID." });
    return;
  }
  const body = MarkDeliveredBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Please upload a delivery photo before marking delivered." });
    return;
  }

  const objectPath = body.data.objectPath;
  const uploadPurpose = body.data.samplePhoto ? "sample_delivery" : "delivery";
  if (!objectPath.startsWith("/objects/uploads/")) {
    res.status(400).json({ error: "Invalid delivery photo path." });
    return;
  }

  const ticket = await pool.query(
    `SELECT object_path, content_type FROM delivery_uploads
     WHERE object_path = $1 AND need_id = $2 AND account_id = $3 AND purpose = $4`,
    [objectPath, params.data.id, account.id, uploadPurpose],
  );
  if (!ticket.rowCount) {
    res.status(400).json({ error: "Please upload a fresh delivery photo for this order." });
    return;
  }

  try {
    const file = await objectStorageService.getObjectEntityFile(objectPath);
    const [metadata] = await file.getMetadata();
    const size = Number(metadata.size ?? 0);
    const contentType = String(metadata.contentType ?? ticket.rows[0].content_type);
    if (size <= 0 || size > MAX_IMAGE_BYTES || !ALLOWED_IMAGE_TYPES.has(contentType)) {
      res.status(400).json({ error: "Delivery photo must be a JPG, PNG, or WebP image under 5 MB." });
      return;
    }
    await objectStorageService.trySetObjectEntityAclPolicy(objectPath, {
      owner: String(account.id),
      visibility: "public",
    });
  } catch (err) {
    if (err instanceof ObjectNotFoundError) {
      res.status(400).json({ error: "The delivery photo did not finish uploading. Please try uploading again." });
      return;
    }
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT id, restaurant_id AS "restaurantId", status, demo_mode AS "demoMode",
         demo_visitor_id AS "demoVisitorId"
       FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (!canManageOrder(account, getVisitorId(req), order)) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage requests from your restaurant session." });
      return;
    }
    if (order.status !== "cooking") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "Start cooking this order before marking it delivered." });
      return;
    }
    if (body.data.samplePhoto && !isDemoNeed(order)) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Sample photos are only available for demo orders." });
      return;
    }
    await client.query(
      `UPDATE iftar_needs SET status = 'delivered', photo_object_path = $1, photo_is_sample = $2, delivered_at = NOW() WHERE id = $3`,
      [objectPath, Boolean(body.data.samplePhoto), order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id, getVisitorId(req));
    res.json(MarkDeliveredResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export default router;
