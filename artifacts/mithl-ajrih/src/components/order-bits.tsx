import type { IftarNeed } from "@workspace/api-client-react";
import { egp, mealUnitLabel } from "@/lib/app";

export function needStage(n: IftarNeed) {
  if (n.receivedAt) return "Received";
  return ({ "awaiting restaurant": "Awaiting restaurant", open: "Open", "fully funded": "Fully funded", "ready to cook": "Ready to cook", cooking: "Cooking", delivered: "Delivered", declined: "Declined", cancelled: "Cancelled", "not funded": "Not funded" } as Record<string, string>)[n.status] ?? n.status;
}
export function StagePill({ need }: { need: IftarNeed }) {
  const st = needStage(need);
  const dark = st === "Cooking" || st === "Delivered" || st === "Received";
  const muted = st === "Declined" || st === "Cancelled" || st === "Not funded";
  const dashed = st === "Awaiting restaurant";
  const cls = dark ? "bg-[#0F1B2D] text-[#C9A227]" : muted ? "bg-[#E8DFC9] text-[#1C2433]/60" : dashed ? "border border-dashed border-[#C9A227] text-[#8A6C0E] bg-[#FBF5E4]" : st === "Open" ? "border border-[#C9A227]/50 text-[#8A6C0E]" : "bg-[#C9A227] text-[#0F1B2D]";
  return <span data-testid={"status-need-" + need.id} className={"shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider " + cls}>{st}</span>;
}
export function Progress({ need }: { need: IftarNeed }) {
  const pct = Math.min(100, Math.round((need.mealsFunded / Math.max(1, need.mealsTarget)) * 100));
  const fundedPeople = need.mealsFunded * need.feeds;
  const targetPeople = need.mealsTarget * need.feeds;
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-[#EFE6D2]" role="progressbar" aria-valuenow={fundedPeople} aria-valuemin={0} aria-valuemax={targetPeople}>
        <div className="h-full rounded-full bg-gradient-to-r from-[#B8901C] to-[#D9B648] transition-[width] duration-1000" style={{ width: pct + "%" }} />
      </div>
      <p className="mt-1.5 text-sm" data-testid={"text-funded-" + need.id}><span className="font-semibold tabular-nums">{fundedPeople}</span><span className="text-muted-foreground"> / {targetPeople} people funded</span></p>
    </div>
  );
}

export function DeliverySummary({ need }: { need: IftarNeed }) {
  const received = !!need.receivedAt;
  const fundedAmount = need.mealsFunded * need.pricePerMeal;
  const requestedAmount = need.mealsTarget * need.pricePerMeal;
  const isPartial = need.mealsFunded < need.mealsTarget;
  return (
    <p className="mt-3 text-sm leading-relaxed" data-testid={"text-delivery-summary-" + need.id}>
      {need.mealsFunded} {mealUnitLabel(need.mealName, need.mealsFunded)} {received ? "received" : "delivered"} for {need.mealsFunded * need.feeds} {need.mealsFunded * need.feeds === 1 ? "person" : "people"} · {egp(fundedAmount)} funded{isPartial ? ` of ${egp(requestedAmount)} requested` : ""}
    </p>
  );
}
