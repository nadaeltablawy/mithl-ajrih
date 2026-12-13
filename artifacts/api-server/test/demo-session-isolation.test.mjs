import assert from "node:assert/strict";
import { after, test } from "node:test";
import pg from "pg";

const { Pool } = pg;
const apiBase = new URL(process.env.TEST_API_BASE_URL ?? "http://localhost:80/api");
if (!["localhost", "127.0.0.1"].includes(apiBase.hostname)) {
  throw new Error("Demo isolation tests only run against a local development API.");
}
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must point to the development database for disposable test cleanup.");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const sessions = [];

class SessionClient {
  cookies = new Map();
  needIds = new Set();

  get visitorId() {
    return this.cookies.get("mithl_visitor") ?? null;
  }

  async request(path, { method = "GET", body } = {}) {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await fetch(new URL(path.replace(/^\//, ""), `${apiBase.href.replace(/\/?$/, "/")}`), {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const setCookie of response.headers.getSetCookie?.() ?? []) {
      const first = setCookie.split(";", 1)[0];
      const separator = first.indexOf("=");
      if (separator > 0) this.cookies.set(first.slice(0, separator), first.slice(separator + 1));
    }
    let data = null;
    const text = await response.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: response.status, data };
  }

  async ok(path, options) {
    const result = await this.request(path, options);
    assert.ok(result.status >= 200 && result.status < 300, `${options?.method ?? "GET"} ${path} returned ${result.status}: ${JSON.stringify(result.data)}`);
    return result.data;
  }

  trackNeed(id) {
    this.needIds.add(id);
  }
}

function deliveryTimeInFourHours() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const shifted = new Date(Date.UTC(2000, 0, 1, hour, minute + 240));
  return `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}`;
}

function targetRestaurant(kitchens) {
  for (const kitchen of kitchens) {
    const meal = kitchen.meals.find((option) => option.pricePerMeal === 95 && option.feeds === 1);
    if (meal) return { kitchen, meal };
  }
  return null;
}

async function postDisposableNeed(client, restaurant, meal, note) {
  await client.ok("/auth/demo", { method: "POST", body: { role: "charity" } });
  const need = await client.ok("/charity/needs", {
    method: "POST",
    body: {
      restaurantId: restaurant.id,
      mealOptionId: meal.id,
      meals: 1,
      deliveryPlace: "Disposable session-isolation test",
      deliveryTime: deliveryTimeInFourHours(),
      note,
    },
  });
  client.trackNeed(need.id);
  return need;
}

async function restoreVisitorOwnership(needId, visitorId) {
  if (!needId || !visitorId) return;
  await pool.query(
    `UPDATE iftar_needs
     SET demo_visitor_id = $2
     WHERE id = $1 AND demo_mode = true AND demo_visitor_id IS NULL`,
    [needId, visitorId],
  );
}

async function cleanupSession(session) {
  const visitorId = session.visitorId;
  if (!visitorId) return;
  await restoreVisitorOwnership(session.legacyNeedId, visitorId);
  const ownNeeds = await pool.query(
    `SELECT id FROM iftar_needs WHERE demo_mode = true AND demo_visitor_id = $1`,
    [visitorId],
  );
  const ids = [...new Set([
    ...session.needIds,
    ...ownNeeds.rows.map((row) => Number(row.id)),
  ])];
  if (!ids.length) return;

  await pool.query("BEGIN");
  try {
    await pool.query(`DELETE FROM delivery_uploads WHERE need_id = ANY($1::int[])`, [ids]);
    await pool.query(`DELETE FROM donations WHERE need_id = ANY($1::int[])`, [ids]);
    await pool.query(
      `DELETE FROM iftar_needs
       WHERE id = ANY($1::int[]) AND demo_mode = true AND demo_visitor_id = $2`,
      [ids, visitorId],
    );
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

after(async () => {
  for (const session of sessions) {
    try {
      await cleanupSession(session);
    } catch {
      // Keep cleanup best-effort without touching any untracked request.
    }
  }
  await pool.end();
});

test("two demo sessions have isolated restaurant reads, counts, and actions", async () => {
  const sessionA = new SessionClient();
  const sessionB = new SessionClient();
  sessions.push(sessionA, sessionB);

  const kitchens = await sessionA.ok("/restaurants/available");
  const target = targetRestaurant(kitchens);
  assert.ok(target, "a seeded restaurant with a 95 EGP meal is available for the disposable test");

  const requestA = await postDisposableNeed(
    sessionA,
    target.kitchen,
    target.meal,
    "Disposable session A request",
  );
  await sessionA.ok("/auth/demo", {
    method: "POST",
    body: { role: "restaurant", needId: requestA.id },
  });

  await sessionB.ok("/auth/demo", { method: "POST", body: { role: "restaurant" } });
  const bInitial = await sessionB.ok("/restaurant/dashboard");
  const bDefaultNeed = bInitial.orders.find((need) => need.isVisitorDemo && need.status === "awaiting restaurant");
  if (bDefaultNeed) sessionB.trackNeed(bDefaultNeed.id);

  let bDashboard = await sessionB.ok("/restaurant/demo-switch", {
    method: "POST",
    body: { restaurantId: target.kitchen.id },
  });
  let targetOption = bDashboard.demoRestaurants.find((option) => option.id === target.kitchen.id);
  assert.ok(targetOption, "the target appears in the database-backed switcher");
  assert.equal(targetOption.pendingRequestCount, 0, "session B has no pending request at the target before creating one");
  assert.ok(!bDashboard.orders.some((need) => need.id === requestA.id), "session B cannot read session A's request");

  const acceptA = await sessionB.request(`/restaurant/orders/${requestA.id}/accept`, { method: "POST", body: {} });
  const declineA = await sessionB.request(`/restaurant/orders/${requestA.id}/decline`, { method: "POST", body: {} });
  assert.equal(acceptA.status, 403, "session B cannot accept session A's request");
  assert.equal(declineA.status, 403, "session B cannot decline session A's request");

  const nullLegacyRow = await pool.query(
    `UPDATE iftar_needs
     SET demo_visitor_id = NULL
     WHERE id = $1 AND demo_mode = true AND demo_visitor_id = $2
     RETURNING id`,
    [requestA.id, sessionA.visitorId],
  );
  assert.equal(nullLegacyRow.rowCount, 1, "only disposable request A is marked as an unscoped legacy fixture");
  sessionA.legacyNeedId = requestA.id;
  try {
    bDashboard = await sessionB.ok("/restaurant/dashboard");
    targetOption = bDashboard.demoRestaurants.find((option) => option.id === target.kitchen.id);
    assert.equal(targetOption?.pendingRequestCount, 0, "legacy unscoped requests do not inflate B's pending count");
    assert.ok(!bDashboard.orders.some((need) => need.id === requestA.id), "legacy unscoped requests do not reappear when B has zero pending");
    assert.equal(
      (await sessionB.request(`/restaurant/orders/${requestA.id}/accept`, { method: "POST", body: {} })).status,
      403,
      "B cannot accept an unscoped shared demo fixture",
    );

    const requestB = await postDisposableNeed(
      sessionB,
      target.kitchen,
      target.meal,
      "Disposable session B request",
    );
    await sessionB.ok("/auth/demo", {
      method: "POST",
      body: { role: "restaurant", needId: requestB.id },
    });
    bDashboard = await sessionB.ok("/restaurant/dashboard");
    targetOption = bDashboard.demoRestaurants.find((option) => option.id === target.kitchen.id);
    assert.equal(targetOption?.pendingRequestCount, 1, "B's pending count includes only B's request");
    assert.ok(bDashboard.orders.some((need) => need.id === requestB.id && need.status === "awaiting restaurant"));
    assert.ok(!bDashboard.orders.some((need) => need.id === requestA.id));

    await sessionB.ok(`/restaurant/orders/${requestB.id}/accept`, { method: "POST", body: {} });
    bDashboard = await sessionB.ok("/restaurant/dashboard");
    targetOption = bDashboard.demoRestaurants.find((option) => option.id === target.kitchen.id);
    assert.equal(targetOption?.pendingRequestCount, 0, "accepting B's request returns the pending count to zero");
    assert.ok(bDashboard.orders.some((need) => need.id === requestB.id && need.status === "open"));
    assert.ok(!bDashboard.orders.some((need) => need.id === requestA.id));

    await sessionB.ok("/auth/demo", { method: "POST", body: { role: "charity" } });
    await sessionB.ok("/auth/demo", { method: "POST", body: { role: "restaurant" } });
    bDashboard = await sessionB.ok("/restaurant/dashboard");
    assert.equal(bDashboard.kitchen.id, target.kitchen.id, "selected restaurant persists through role switch and refresh");
    assert.equal(bDashboard.orders.filter((need) => need.isVisitorDemo && need.status === "open").length, 1, "B's accepted request stays visible without duplicates");
    assert.ok(!bDashboard.orders.some((need) => need.id === requestA.id));
  } finally {
    await restoreVisitorOwnership(requestA.id, sessionA.visitorId);
    sessionA.legacyNeedId = null;
  }

  const aDashboard = await sessionA.ok("/restaurant/dashboard");
  assert.ok(aDashboard.orders.some((need) => need.id === requestA.id && need.status === "awaiting restaurant"));
  assert.ok(!aDashboard.orders.some((need) => sessionB.needIds.has(need.id)));
});
