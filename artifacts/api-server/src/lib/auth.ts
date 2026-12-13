import crypto from "node:crypto";
import { promisify } from "node:util";
import type { Request, Response } from "express";
import { pool } from "@workspace/db";
import { DEMO_RESTAURANT_EMAIL } from "./demoConstants";
import { isDemoRestaurantId } from "./demoRestaurants";

const scryptAsync = promisify(crypto.scrypt);
const SESSION_COOKIE = "mithl_session";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const VISITOR_COOKIE = "mithl_visitor";
const DEMO_RESTAURANT_COOKIE = "mithl_demo_restaurant";
const VISITOR_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const VISITOR_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;

export function getVisitorId(req: Request): string | null {
  const raw = req.cookies?.[VISITOR_COOKIE];
  if (typeof raw === "string" && VISITOR_ID_RE.test(raw)) return raw;
  return null;
}

export function ensureVisitorId(req: Request, res: Response): string {
  const existing = getVisitorId(req);
  if (existing) return existing;
  const created = crypto.randomUUID();
  res.cookie(VISITOR_COOKIE, created, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VISITOR_TTL_MS,
  });
  return created;
}

export function getDemoRestaurantSelection(req: Request): number | null {
  const visitorId = getVisitorId(req);
  const raw = req.cookies?.[DEMO_RESTAURANT_COOKIE];
  if (!visitorId || typeof raw !== "string") return null;
  const [savedVisitorId, idText, ...extra] = raw.split(":");
  if (savedVisitorId !== visitorId || extra.length > 0 || !/^[1-9]\d*$/.test(idText ?? "")) return null;
  const restaurantId = Number(idText);
  return Number.isSafeInteger(restaurantId) ? restaurantId : null;
}

export function setDemoRestaurantSelection(res: Response, visitorId: string, restaurantId: number): void {
  res.cookie(DEMO_RESTAURANT_COOKIE, `${visitorId}:${restaurantId}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VISITOR_TTL_MS,
  });
}

export interface SessionAccount {
  id: number;
  role: "charity" | "restaurant";
  organizationName: string;
  contactPerson: string;
  email: string;
  phone: string | null;
  neighborhood: string;
  verified: boolean;
  charityId: number | null;
  restaurantId: number | null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function toPublicAccount(a: SessionAccount) {
  return {
    id: a.id,
    role: a.role,
    organizationName: a.organizationName,
    contactPerson: a.contactPerson,
    email: a.email,
    phone: a.phone,
    neighborhood: a.neighborhood,
    verified: a.verified,
  };
}

export async function createSession(res: Response, accountId: number): Promise<void> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await pool.query(
    `INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)`,
    [tokenHash, accountId, expiresAt],
  );
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS,
  });
}

export async function deleteSessionRow(req: Request): Promise<void> {
  const token = typeof req.cookies?.[SESSION_COOKIE] === "string" ? req.cookies[SESSION_COOKIE] : null;
  if (token) {
    await pool.query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
  }
}

export async function clearSession(req: Request, res: Response): Promise<void> {
  await deleteSessionRow(req);
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function getSessionAccount(req: Request): Promise<SessionAccount | null> {
  const token = typeof req.cookies?.[SESSION_COOKIE] === "string" ? req.cookies[SESSION_COOKIE] : null;
  if (!token) return null;
  const tokenHash = hashToken(token);
  const result = await pool.query(
    `SELECT a.id, a.role, a.organization_name AS "organizationName", a.contact_person AS "contactPerson",
        a.email, a.phone, a.neighborhood, a.charity_id AS "charityId", a.restaurant_id AS "restaurantId",
        COALESCE(c.verified, true) AS verified, s.expires_at AS "expiresAt"
      FROM sessions s
      JOIN accounts a ON a.id = s.account_id
      LEFT JOIN charities c ON c.id = a.charity_id
      WHERE s.token_hash = $1`,
    [tokenHash],
  );
  if (!result.rowCount) return null;
  const row = result.rows[0];
  if (new Date(row.expiresAt).getTime() <= Date.now()) {
    await pool.query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
    return null;
  }
  return {
    id: row.id,
    role: row.role,
    organizationName: row.organizationName,
    contactPerson: row.contactPerson,
    email: row.email,
    phone: row.phone,
    neighborhood: row.neighborhood,
    verified: Boolean(row.verified),
    charityId: row.charityId,
    restaurantId: row.restaurantId,
  };
}

export async function requireRole(
  req: Request,
  res: Response,
  role: "charity" | "restaurant",
): Promise<SessionAccount | null> {
  const account = await getSessionAccount(req);
  if (!account) {
    res.status(401).json({ error: "Please sign in to continue." });
    return null;
  }
  if (account.role !== role) {
    res.status(403).json({ error: `This page is only for ${role} accounts.` });
    return null;
  }
  if (role === "restaurant" && account.email === DEMO_RESTAURANT_EMAIL) {
    const selectedRestaurantId = getDemoRestaurantSelection(req);
    if (selectedRestaurantId && await isDemoRestaurantId(selectedRestaurantId)) {
      return { ...account, restaurantId: selectedRestaurantId };
    }
  }
  return account;
}
