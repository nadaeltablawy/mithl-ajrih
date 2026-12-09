import { ComingNext } from "@/components/placeholder";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function CharityPage() {
  usePageMeta("Charity view", "Coming next: charities will post today's iftar need on Mithl Ajrih.");
  return <ComingNext role="Charity" title="Coming next: post today's need" arabic="قريبًا إن شاء الله" body="Soon, charities will share how many iftar meals they need today, where, and by when." />;
}
