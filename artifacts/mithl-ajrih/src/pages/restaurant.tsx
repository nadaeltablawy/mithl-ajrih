import { ComingNext } from "@/components/placeholder";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function RestaurantPage() {
  usePageMeta("Restaurant view", "Coming next: partner restaurants will see today's funded iftar orders on Mithl Ajrih.");
  return <ComingNext role="Restaurant" title="Coming next: today's orders" arabic="قريبًا إن شاء الله" body="Soon, partner restaurants will see every funded meal to cook and where to deliver it before Maghrib." />;
}
