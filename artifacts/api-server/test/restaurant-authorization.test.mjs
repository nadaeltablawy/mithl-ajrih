import assert from "node:assert/strict";
import { test } from "node:test";
import { canManageRestaurantOrder } from "../src/lib/restaurantAuthorization.ts";

const order = {
  restaurantId: 42,
  demoMode: true,
  demoVisitorId: "visitor-a",
};

test("demo restaurant actions require the same restaurant and visitor session", () => {
  assert.equal(
    canManageRestaurantOrder({ restaurantId: 42, isDemoRestaurant: true }, "visitor-a", order),
    true,
  );
  assert.equal(
    canManageRestaurantOrder({ restaurantId: 42, isDemoRestaurant: true }, "visitor-b", order),
    false,
  );
  assert.equal(
    canManageRestaurantOrder(
      { restaurantId: 42, isDemoRestaurant: true },
      "visitor-b",
      { ...order, demoVisitorId: null },
    ),
    false,
  );
  assert.equal(
    canManageRestaurantOrder({ restaurantId: 43, isDemoRestaurant: true }, "visitor-a", order),
    false,
  );
});

test("real restaurants can manage only non-demo orders at their own restaurant", () => {
  assert.equal(
    canManageRestaurantOrder(
      { restaurantId: 42, isDemoRestaurant: false },
      "visitor-a",
      { ...order, demoMode: false, demoVisitorId: null },
    ),
    true,
  );
  assert.equal(
    canManageRestaurantOrder({ restaurantId: 43, isDemoRestaurant: false }, null, {
      ...order,
      demoMode: false,
      demoVisitorId: null,
    }),
    false,
  );
  assert.equal(
    canManageRestaurantOrder({ restaurantId: 42, isDemoRestaurant: false }, null, order),
    false,
  );
});
