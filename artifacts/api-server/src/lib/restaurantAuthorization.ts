export interface RestaurantOrderAccess {
  restaurantId: number | string;
  demoMode: boolean;
  demoVisitorId: string | null;
}

export interface RestaurantSessionAccess {
  restaurantId: number | null;
  isDemoRestaurant: boolean;
}

export function canManageRestaurantOrder(
  account: RestaurantSessionAccess,
  visitorId: string | null,
  order: RestaurantOrderAccess,
): boolean {
  if (account.restaurantId == null || Number(order.restaurantId) !== account.restaurantId) return false;
  if (!account.isDemoRestaurant) return !order.demoMode;
  return order.demoMode && visitorId !== null && order.demoVisitorId === visitorId;
}
