import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  GetRestaurantDashboardResponse,
  UpdateKitchenBody,
  UpdateKitchenResponse,
  StartCookingParams,
  StartCookingResponse,
  MarkDeliveredParams,
  MarkDeliveredBody,
  MarkDeliveredResponse,
} from "@workspace/api-zod";
import { requireRole, toPublicAccount } from "../lib/auth";
import { fetchNeedById, fetchRestaurantOrdersForDate } from "../lib/needs";
import { cairoDate, seedToday } from "../lib/seed";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function fetchKitchen(restaurantId: number, date: string) {
  const result = await pool.query(
    `SELECT r.id, r.name, r.neighborhood, r.meal_description AS "mealDescription",
        r.price_per_meal AS "pricePerMeal", r.daily_capacity AS "dailyCapacity",
        COALESCE(SUM(n.meals_target), 0)::int AS booked
      FROM restaurants r
      LEFT JOIN iftar_needs n ON n.restaurant_id = r.id AND n.date = $2
      WHERE r.id = $1
      GROUP BY r.id`,
    [restaurantId, date],
  );
  if (!result.rowCount) return null;
  const row = result.rows[0];
  return {
    ...row,
    remainingCapacity: Math.max(0, Number(row.dailyCapacity) - Number(row.booked)),
  };
}

router.get("/restaurant/dashboard", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;
  const date = cairoDate();
  const [kitchen, orders] = await Promise.all([
    fetchKitchen(account.restaurantId, date),
    fetchRestaurantOrdersForDate(account.restaurantId, date),
  ]);
  if (!kitchen) {
    res.status(404).json({ error: "Kitchen profile not found." });
    return;
  }
  res.json(GetRestaurantDashboardResponse.parse({
    account: toPublicAccount(account),
    kitchen,
    orders,
  }));
});

router.patch("/restaurant/kitchen", async (req, res): Promise<void> => {
  await seedToday();
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const parsed = UpdateKitchenBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a meal description, a valid price in EGP, and a positive daily capacity." });
    return;
  }
  const input = parsed.data;
  const date = cairoDate();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT id FROM restaurants WHERE id = $1 FOR UPDATE`, [account.restaurantId]);
    const bookedRes = await client.query(
      `SELECT COALESCE(SUM(meals_target), 0)::int AS booked FROM iftar_needs WHERE restaurant_id = $1 AND date = $2`,
      [account.restaurantId, date],
    );
    const booked = Number(bookedRes.rows[0].booked);
    if (input.dailyCapacity < booked) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: `Daily capacity cannot be lower than today's ${booked} booked meals.` });
      return;
    }
    await client.query(
      `UPDATE restaurants SET meal_description = $1, price_per_meal = $2, daily_capacity = $3 WHERE id = $4`,
      [input.mealDescription.trim(), input.pricePerMeal, input.dailyCapacity, account.restaurantId],
    );
    await client.query("COMMIT");

    const kitchen = await fetchKitchen(account.restaurantId, date);
    res.json(UpdateKitchenResponse.parse(kitchen));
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT id, restaurant_id, status FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (order.restaurant_id !== account.restaurantId) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage orders assigned to your kitchen." });
      return;
    }
    if (order.status !== "fully funded") {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: order.status === "open"
          ? "Only fully funded orders can be started."
          : "This order has already moved past the fully funded stage.",
      });
      return;
    }
    await client.query(
      `UPDATE iftar_needs SET status = 'cooking', cooking_at = NOW() WHERE id = $1`,
      [order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id);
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
  if (!objectPath.startsWith("/objects/uploads/")) {
    res.status(400).json({ error: "Invalid delivery photo path." });
    return;
  }

  // Verify upload ticket belongs to this restaurant account & order
  const ticket = await pool.query(
    `SELECT object_path, content_type FROM delivery_uploads
     WHERE object_path = $1 AND need_id = $2 AND account_id = $3`,
    [objectPath, params.data.id, account.id],
  );
  if (!ticket.rowCount) {
    res.status(400).json({ error: "Please upload a fresh delivery photo for this order." });
    return;
  }

  // Verify uploaded object actually exists in App Storage and is a valid image <= 5MB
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
      `SELECT id, restaurant_id, status FROM iftar_needs WHERE id = $1 FOR UPDATE`,
      [params.data.id],
    );
    if (!orderRes.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (order.restaurant_id !== account.restaurantId) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You can only manage orders assigned to your kitchen." });
      return;
    }
    if (order.status !== "cooking") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "Start cooking this order before marking it delivered." });
      return;
    }
    await client.query(
      `UPDATE iftar_needs SET status = 'delivered', photo_object_path = $1, delivered_at = NOW() WHERE id = $2`,
      [objectPath, order.id],
    );
    await client.query("COMMIT");

    const updated = await fetchNeedById(order.id);
    res.json(MarkDeliveredResponse.parse(updated));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export default router;
