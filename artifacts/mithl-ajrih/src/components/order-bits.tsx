import type { IftarNeed } from "@workspace/api-client-react";

export function needStage(n: IftarNeed) {
  if (n.receivedAt) return "Received";
  return ({ open: "Open", "fully funded": "Fully funded", cooking: "Cooking", delivered: "Delivered" } as Record<string, string>)[n.status] ?? n.status;
}
export function StagePill({ need }: { need: IftarNeed }) {
  const st = needStage(need);
  const dark = st === "Cooking" || st === "Delivered" || st === "Received";
  return <span data-testid={"status-need-" + need.id} className={"shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider " + (dark ? "bg-[#0F1B2D] text-[#C9A227]" : st === "Open" ? "border border-[#C9A227]/50 text-[#8A6C0E]" : "bg-[#C9A227] text-[#0F1B2D]")}>{st}</span>;
}
export function Progress({ need }: { need: IftarNeed }) {
  const pct = Math.min(100, Math.round((need.mealsFunded / Math.max(1, need.mealsTarget)) * 100));
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-[#EFE6D2]" role="progressbar" aria-valuenow={need.mealsFunded} aria-valuemin={0} aria-valuemax={need.mealsTarget}>
        <div className="h-full rounded-full bg-gradient-to-r from-[#B8901C] to-[#D9B648] transition-[width] duration-1000" style={{ width: pct + "%" }} />
      </div>
      <p className="mt-1.5 text-sm" data-testid={"text-funded-" + need.id}><span className="font-semibold tabular-nums">{need.mealsFunded}</span><span className="text-muted-foreground"> / {need.mealsTarget} meals funded</span></p>
    </div>
  );
}
