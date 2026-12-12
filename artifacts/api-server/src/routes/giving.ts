import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  CreateDonationBody,
  CreateDonationResponse,
  ListNeedsResponse,
  GetSummaryResponse,
  TrackIftarParams,
  TrackIftarResponse,
} from "@workspace/api-zod";
import { seedToday, cairoDate } from "../lib/seed";
import { getVisitorId } from "../lib/auth";
import {
  addCairoMinutes,
  cairoNowMinutes,
  cutoffMinutes,
  demoMinutesUntilDelivery,
  DONOR_VISIBLE_STATUSES,
  formatDemoDeliveryTime,
  formatReferenceCode,
  fetchNeedByToken,
  fetchVerifiedNeedsForDate,
  syncExpiredCutoffs,
} from "../lib/needs";

const router: IRouter = Router();

router.get("/needs", async (req, res): Promise<void> => {
  await seedToday();
  const date = cairoDate();
  await syncExpiredCutoffs(date);
  const visitorId = getVisitorId(req);
  const needs = await fetchVerifiedNeedsForDate(date, visitorId);
  res.json(ListNeedsResponse.parse(needs));
});

router.get("/summary", async (req, res): Promise<void> => {
  await seedToday();
  const date = cairoDate();
  await syncExpiredCutoffs(date);
  const visitorId = getVisitorId(req);
  const result = await pool.query(`
    SELECT COALESCE(SUM(n.meals_funded),0)::int AS "mealsFunded",
      COALESCE(SUM(n.meals_funded * n.feeds),0)::int AS "peopleFed",
      COUNT(*) FILTER (WHERE n.meals_funded = n.meals_target AND n.status = ANY($2::text[]))::int AS "fullyFundedNeeds",
      (SELECT COUNT(*)::int FROM donations d
        JOIN iftar_needs i ON i.id = d.need_id
        JOIN charities c2 ON c2.id = i.charity_id
        WHERE c2.verified = true AND i.status = ANY($2::text[])
          AND (i.demo_visitor_id IS NULL OR i.demo_visitor_id = $3)
          AND ((i.demo_mode = false AND i.date = $1)
            OR (i.demo_mode = true AND i.date BETWEEN $1::date AND $1::date + 14))) AS "donorsCount"
    FROM iftar_needs n
    JOIN charities c ON c.id = n.charity_id
    WHERE c.verified = true AND n.status = ANY($2::text[])
      AND (n.demo_visitor_id IS NULL OR n.demo_visitor_id = $3)
      AND ((n.demo_mode = false AND n.date = $1)
        OR (n.demo_mode = true AND n.date BETWEEN $1::date AND $1::date + 14))`,
    [date, DONOR_VISIBLE_STATUSES, visitorId],
  );
  res.json(GetSummaryResponse.parse({ ...result.rows[0], date }));
});

router.get("/track/:token", async (req, res): Promise<void> => {
  await seedToday();
  await syncExpiredCutoffs(cairoDate());
  const params = TrackIftarParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid tracking link." });
    return;
  }
  const need = await fetchNeedByToken(params.data.token, getVisitorId(req));
  if (!need) {
    res.status(404).json({ error: "This iftar could not be found." });
    return;
  }
  res.json(TrackIftarResponse.parse(need));
});

router.post("/donations", async (req, res): Promise<void> => {
  await seedToday();
  const parsed = CreateDonationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a valid whole number of meals and a name of at most 80 characters." });
    return;
  }
  const input = parsed.data;
  const dedicationType = input.dedicationType ?? "myself";
  const dedicationName = dedicationType === "myself" ? null : input.dedicationName?.trim() || null;
  const dedicationMessage = dedicationType === "myself" ? null : input.dedicationMessage?.trim() || null;
  const date = cairoDate();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [input.requestId]);
    const existing = await client.query(`
      SELECT d.id, d.need_id AS "needId", d.meals, d.amount, d.anonymous, d.created_at AS "createdAt",
        d.dedication_type AS "dedicationType", d.dedication_name AS "dedicationName",
        d.dedication_message AS "dedicationMessage",
        d.completed_iftar AS "completedIftar", n.meals_target AS "mealsTarget",
        c.name AS "charityName", r.name AS "restaurantName", n.tracking_token::text AS "trackingToken",
        n.meal_name AS "mealName", n.feeds, n.demo_mode AS "demoMode"
      FROM donations d JOIN iftar_needs n ON n.id=d.need_id JOIN charities c ON c.id=n.charity_id
      JOIN restaurants r ON r.id=n.restaurant_id WHERE d.request_id=$1`, [input.requestId]);
    if (existing.rowCount) {
      const donation = existing.rows[0];
      if (donation.needId !== input.needId || donation.meals !== input.meals || donation.anonymous !== input.anonymous
        || donation.dedicationType !== dedicationType || donation.dedicationName !== dedicationName
        || donation.dedicationMessage !== dedicationMessage) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "This payment reference was already used. Start a new donation." });
        return;
      }
      await client.query("COMMIT");
      res.status(201).json(CreateDonationResponse.parse({
        ...donation,
        referenceCode: formatReferenceCode(Number(donation.needId)),
        demoMode: Boolean(donation.demoMode),
        createdAt: donation.createdAt.toISOString(),
        dedicationName: donation.dedicationName,
        completedIftar: Boolean(donation.completedIftar),
        completedPeople: donation.completedIftar
          ? Number(donation.mealsTarget) * Number(donation.feeds)
          : null,
      }));
      return;
    }

    const needs = await client.query(`
      SELECT n.*, n.date::text AS date_text, n.tracking_token::text AS tracking_token_text,
        r.name AS restaurant_name, c.name AS charity_name, c.verified AS charity_verified
      FROM iftar_needs n JOIN restaurants r ON r.id=n.restaurant_id JOIN charities c ON c.id=n.charity_id
      WHERE n.id=$1 FOR UPDATE OF n`, [input.needId]);
    const need = needs.rows[0];
    if (!need || !need.charity_verified) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "This iftar need could not be found." });
      return;
    }

    const demoMode = Boolean(need.demo_mode);
    // Demo fixtures roll their schedule forward at cutoff; real needs keep the fixed Cairo cutoff.
    if (demoMode && need.status === "open" &&
        demoMinutesUntilDelivery(String(need.date_text), String(need.delivery_time_hhmm || "16:45")) <= 120) {
      const next = addCairoMinutes(240);
      await client.query(
        `UPDATE iftar_needs SET date = $1, delivery_time_hhmm = $2, delivery_time = $3,
           funding_closed_at = NULL WHERE id = $4 AND demo_mode = true AND status = 'open'`,
        [date, next.time, formatDemoDeliveryTime(next.date, next.time), need.id],
      );
      need.date_text = date;
      need.delivery_time_hhmm = next.time;
    } else if (!demoMode && need.status === "open" && need.date_text === date) {
      const cutoff = cutoffMinutes(String(need.delivery_time_hhmm || "16:45"));
      if (cairoNowMinutes() >= cutoff) {
        const nextStatus = need.meals_funded > 0 ? "ready to cook" : "not funded";
        await client.query(
          `UPDATE iftar_needs SET status = $1, meals_to_cook = $2, funding_closed_at = NOW() WHERE id = $3`,
          [nextStatus, need.meals_funded, need.id],
        );
        await client.query("COMMIT");
        res.status(409).json({ error: "Funding for this iftar has closed." });
        return;
      }
    }

    const remaining = need.meals_target - need.meals_funded;
    if ((!demoMode && need.date_text !== date) || need.status !== "open" || remaining < input.meals) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: remaining > 0 && need.status === "open"
          ? `Only ${remaining} meals left — please refresh and choose again.`
          : "This need is no longer accepting donations. Please choose another iftar.",
      });
      return;
    }

    const amount = input.meals * need.price_per_meal;
    const completedIftar = Number(need.meals_funded) + input.meals === Number(need.meals_target);
    const donation = await client.query(`
      INSERT INTO donations (
        need_id, meals, amount, donor_name, anonymous, dedication_type, dedication_name,
        dedication_message, completed_iftar, request_id
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,created_at`,
      [
        input.needId, input.meals, amount, input.anonymous ? null : input.donorName?.trim() || null,
        input.anonymous, dedicationType, dedicationName, dedicationMessage, completedIftar,
        input.requestId,
      ]);
    await client.query(`
      UPDATE iftar_needs SET
        meals_funded = meals_funded + $1,
        status = CASE WHEN meals_funded + $1 = meals_target THEN 'fully funded' ELSE 'open' END,
        meals_to_cook = CASE WHEN meals_funded + $1 = meals_target THEN meals_target ELSE meals_to_cook END,
        funded_at = CASE WHEN meals_funded + $1 = meals_target THEN NOW() ELSE funded_at END,
        funding_closed_at = CASE WHEN meals_funded + $1 = meals_target THEN NOW() ELSE funding_closed_at END
      WHERE id = $2`,
      [input.meals, input.needId]);
    await client.query("COMMIT");
    res.status(201).json(CreateDonationResponse.parse({
      id: donation.rows[0].id, needId: input.needId,
      referenceCode: formatReferenceCode(input.needId),
      demoMode,
       dedicationType,
       dedicationName,
       completedIftar,
       completedPeople: completedIftar ? Number(need.meals_target) * Number(need.feeds ?? 1) : null,
      meals: input.meals, amount,
      anonymous: input.anonymous, createdAt: donation.rows[0].created_at.toISOString(),
      charityName: need.charity_name, restaurantName: need.restaurant_name,
      mealName: need.meal_name, feeds: Number(need.feeds ?? 1),
      trackingToken: need.tracking_token_text,
    }));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

export default router;
