import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  SignUpBody,
  SignUpResponse,
  SignInBody,
  SignInResponse,
  DemoSignInBody,
  DemoSignInResponse,
  GetAccountResponse,
  SignOutResponse,
} from "@workspace/api-zod";
import {
  clearSession,
  createSession,
  deleteSessionRow,
  ensureVisitorId,
  getSessionAccount,
  getDemoRestaurantSelection,
  hashPassword,
  toPublicAccount,
  verifyPassword,
  setDemoRestaurantSelection,
} from "../lib/auth";
import { DEMO_CHARITY_EMAIL, DEMO_RESTAURANT_EMAIL, ensureVisitorDemoRequest, seedToday } from "../lib/seed";
import { getDemoNeedRestaurantId, isDemoRestaurantId } from "../lib/demoRestaurants";

const router: IRouter = Router();

router.get("/auth/me", async (req, res): Promise<void> => {
  const account = await getSessionAccount(req);
  res.json(GetAccountResponse.parse({ account: account ? toPublicAccount(account) : null }));
});

router.post("/auth/signup", async (req, res): Promise<void> => {
  await seedToday();
  const parsed = SignUpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check all fields. Password must be at least 10 characters." });
    return;
  }
  const input = parsed.data;
  const email = input.email.trim().toLowerCase();
  const orgName = input.organizationName.trim();
  const contactPerson = input.contactPerson.trim();
  const neighborhood = input.neighborhood.trim();
  const phone = input.phone?.trim() || null;

  const passwordHash = await hashPassword(input.password);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dupEmail = await client.query(`SELECT id FROM accounts WHERE email = $1`, [email]);
    if (dupEmail.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "An account with this email already exists. Try signing in instead." });
      return;
    }

    let charityId: number | null = null;
    let restaurantId: number | null = null;
    const verified = true; // Auto-approved for demo while showing the Verified badge

    if (input.role === "charity") {
      const dupOrg = await client.query(`SELECT id FROM charities WHERE LOWER(name) = LOWER($1)`, [orgName]);
      if (dupOrg.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "A charity with this name is already registered." });
        return;
      }
      const initial = orgName.replace(/[^A-Za-z0-9]/g, "").charAt(0).toUpperCase() || "C";
      const created = await client.query(
        `INSERT INTO charities (name, neighborhood, description, logo_initial, verified)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [orgName, neighborhood, `Serving warm iftar meals to neighbors in ${neighborhood}.`, initial, verified],
      );
      charityId = created.rows[0].id;
    } else {
      const dupOrg = await client.query(`SELECT id FROM restaurants WHERE LOWER(name) = LOWER($1)`, [orgName]);
      if (dupOrg.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "A restaurant with this name is already registered." });
        return;
      }
      const created = await client.query(
        `INSERT INTO restaurants (name, neighborhood, meal_description, price_per_meal, daily_capacity)
         VALUES ($1, $2, '', 85, 300) RETURNING id`,
        [orgName, neighborhood],
      );
      restaurantId = created.rows[0].id;
    }

    const inserted = await client.query(
      `INSERT INTO accounts (role, organization_name, contact_person, email, password_hash, phone, neighborhood, charity_id, restaurant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [input.role, orgName, contactPerson, email, passwordHash, phone, neighborhood, charityId, restaurantId],
    );
    await client.query("COMMIT");

    const accountId = inserted.rows[0].id as number;
    await deleteSessionRow(req);
    await createSession(res, accountId);

    res.status(201).json(SignUpResponse.parse({
      id: accountId,
      role: input.role,
      organizationName: orgName,
      contactPerson,
      email,
      phone,
      neighborhood,
      verified,
    }));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

router.post("/auth/signin", async (req, res): Promise<void> => {
  await seedToday();
  const parsed = SignInBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid email and password." });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const result = await pool.query(
    `SELECT a.id, a.role, a.organization_name AS "organizationName", a.contact_person AS "contactPerson",
        a.email, a.password_hash AS "passwordHash", a.phone, a.neighborhood,
        COALESCE(c.verified, true) AS verified
      FROM accounts a
      LEFT JOIN charities c ON c.id = a.charity_id
      WHERE a.email = $1`,
    [email],
  );
  if (!result.rowCount) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }
  const row = result.rows[0];
  const valid = await verifyPassword(parsed.data.password, row.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }
  await deleteSessionRow(req);
  await createSession(res, row.id);
  res.json(SignInResponse.parse({
    id: row.id,
    role: row.role,
    organizationName: row.organizationName,
    contactPerson: row.contactPerson,
    email: row.email,
    phone: row.phone,
    neighborhood: row.neighborhood,
    verified: Boolean(row.verified),
  }));
});

router.post("/auth/demo", async (req, res): Promise<void> => {
  await seedToday();
  const parsed = DemoSignInBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose either charity or restaurant." });
    return;
  }
  const email = parsed.data.role === "charity" ? DEMO_CHARITY_EMAIL : DEMO_RESTAURANT_EMAIL;
  const result = await pool.query(
    `SELECT a.id, a.role, a.organization_name AS "organizationName", a.contact_person AS "contactPerson",
        a.email, a.phone, a.neighborhood, a.restaurant_id AS "restaurantId",
        COALESCE(c.verified, true) AS verified
      FROM accounts a
      LEFT JOIN charities c ON c.id = a.charity_id
      WHERE a.email = $1`,
    [email],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: "Demo account is not available right now." });
    return;
  }
  const row = result.rows[0];
  if (parsed.data.role === "charity" && parsed.data.needId != null) {
    res.status(400).json({ error: "A restaurant request can only be used when continuing as restaurant." });
    return;
  }
  const visitorId = ensureVisitorId(req, res);
  let selectedRestaurantId: number | null = null;
  if (parsed.data.role === "restaurant") {
    const previousSelection = getDemoRestaurantSelection(req);
    selectedRestaurantId = parsed.data.needId != null
      ? await getDemoNeedRestaurantId(parsed.data.needId, visitorId)
      : previousSelection && await isDemoRestaurantId(previousSelection)
        ? previousSelection
        : Number(row.restaurantId) || null;
    if (!selectedRestaurantId || !await isDemoRestaurantId(selectedRestaurantId)) {
      res.status(404).json({ error: "This demo restaurant is not available." });
      return;
    }
  }
  await deleteSessionRow(req);
  await createSession(res, row.id);
  if (parsed.data.role === "restaurant") {
    setDemoRestaurantSelection(res, visitorId, selectedRestaurantId!);
    if (parsed.data.needId == null) await ensureVisitorDemoRequest(visitorId, selectedRestaurantId!);
  }
  res.json(DemoSignInResponse.parse({
    id: row.id,
    role: row.role,
    organizationName: row.organizationName,
    contactPerson: row.contactPerson,
    email: row.email,
    phone: row.phone,
    neighborhood: row.neighborhood,
    verified: Boolean(row.verified),
  }));
});

router.post("/auth/signout", async (req, res): Promise<void> => {
  await clearSession(req, res);
  res.json(SignOutResponse.parse({ ok: true }));
});

export default router;
