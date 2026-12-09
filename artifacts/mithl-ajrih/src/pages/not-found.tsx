import { ComingNext } from "@/components/placeholder";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function NotFound() {
  usePageMeta("Page not found", "This page doesn't exist on Mithl Ajrih.");
  return <ComingNext role="Lost" title="This page isn't here" arabic="لا بأس" body="The page you were looking for doesn't exist. Today's iftar needs are one tap away." />;
}
