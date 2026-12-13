import { Router, type IRouter, type Request, type Response } from "express";
import { Readable } from "node:stream";
import { pool } from "@workspace/db";
import { RequestUploadUrlBody, RequestUploadUrlResponse } from "@workspace/api-zod";
import { isDemoNeed } from "@workspace/api-zod/demo";
import { getVisitorId, requireRole } from "../lib/auth";
import { canManageRestaurantOrder } from "../lib/restaurantAuthorization";
import { DEMO_RESTAURANT_EMAIL } from "../lib/demoConstants";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import { ObjectPermission } from "../lib/objectAcl";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

router.post("/storage/uploads/request-url", async (req: Request, res: Response): Promise<void> => {
  const account = await requireRole(req, res, "restaurant");
  if (!account || !account.restaurantId) return;

  const parsed = RequestUploadUrlBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a JPG, PNG, or WebP photo up to 5 MB." });
    return;
  }
  const { purpose, needId, contentType } = parsed.data;

  const isDeliveryUpload = purpose === "delivery" || purpose === "sample_delivery";
  if (isDeliveryUpload) {
    if (!needId) {
      res.status(400).json({ error: "Order ID is required for a delivery photo." });
      return;
    }
    const orderRes = await pool.query(
      `SELECT id, restaurant_id AS "restaurantId", status, demo_mode AS "demoMode",
         demo_visitor_id AS "demoVisitorId"
       FROM iftar_needs WHERE id = $1`,
      [needId],
    );
    if (!orderRes.rowCount) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const order = orderRes.rows[0];
    if (!canManageRestaurantOrder(
      { restaurantId: account.restaurantId, isDemoRestaurant: account.email === DEMO_RESTAURANT_EMAIL },
      getVisitorId(req),
      order,
    )) {
      res.status(403).json({ error: "You can only upload delivery photos for orders from your restaurant session." });
      return;
    }
    if (order.status !== "cooking") {
      res.status(409).json({ error: "Start cooking this order before uploading a delivery photo." });
      return;
    }
    if (purpose === "sample_delivery" && !isDemoNeed(order)) {
      res.status(400).json({ error: "Sample photos are only available for demo orders." });
      return;
    }
  }

  const uploadURL = await objectStorageService.getObjectEntityUploadURL();
  const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

  await pool.query(
    `INSERT INTO delivery_uploads (object_path, purpose, need_id, account_id, content_type)
     VALUES ($1, $2, $3, $4, $5)`,
    [objectPath, purpose, isDeliveryUpload ? needId ?? null : null, account.id, contentType],
  );

  res.json(RequestUploadUrlResponse.parse({ uploadURL, objectPath }));
});

router.get("/storage/objects/{*objectPath}", async (req: Request, res: Response): Promise<void> => {
  const raw = req.params.objectPath;
  const suffix = Array.isArray(raw) ? raw.join("/") : raw;
  const objectPath = `/objects/${suffix}`;

  try {
    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const canAccess = await objectStorageService.canAccessObjectEntity({
      objectFile,
      requestedPermission: ObjectPermission.READ,
    });
    if (!canAccess) {
      res.status(403).json({ error: "Photo is not accessible." });
      return;
    }

    const response = await objectStorageService.downloadObject(objectFile);
    res.status(response.status);
    res.setHeader("X-Content-Type-Options", "nosniff");
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    if (err instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }
    req.log.error({ err }, "Failed to serve object");
    res.status(500).json({ error: "Could not load photo." });
  }
});

export default router;
