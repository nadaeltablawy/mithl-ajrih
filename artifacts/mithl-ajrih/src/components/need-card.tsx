import { Link } from "wouter";
import { MapPin, Clock, ChefHat, Check, Sparkles } from "lucide-react";
import type { IftarNeed } from "@workspace/api-client-react";
import { egp, mealPriceUnitLabel, peopleLabel } from "@/lib/app";
import { DeliverySummary } from "./order-bits";
import { VerifiedBadge } from "./portal";
import standardIftar from "@assets/generated_images/standard-iftar-box.jpg";
import familyTray from "@assets/generated_images/family-iftar-tray.jpg";
import grilledChicken from "@assets/generated_images/grilled-chicken-iftar-box.jpg";
import koftaBox from "@assets/generated_images/kofta-iftar-box.jpg";
import homeChicken from "@assets/generated_images/home-style-chicken-meal.jpg";
import beefFattah from "@assets/generated_images/beef-fattah-iftar-box.jpg";

const statusLabel: Record<string, string> = { open: "Open", "fully funded": "Fully funded", "ready to cook": "Ready to cook", cooking: "Cooking", delivered: "Delivered", "not funded": "Not funded" };

export function mealImageFor(mealName: string): string {
  const meal = mealName.toLowerCase();
  if (meal.includes("kofta")) return koftaBox;
  if (meal.includes("family") || meal.includes("tray")) return familyTray;
  if (meal.includes("grilled")) return grilledChicken;
  if (meal.includes("home")) return homeChicken;
  if (meal.includes("fattah")) return beefFattah;
  return standardIftar;
}

export function NeedCard({ need, index }: { need: IftarNeed; index: number }) {
  const pct = Math.min(100, Math.round((need.mealsFunded / Math.max(1, need.mealsTarget)) * 100));
  const fullyFunded = need.mealsFunded >= need.mealsTarget || need.status === "fully funded";
  const closed = need.status !== "open" || need.fundingClosed;
  const full = closed || fullyFunded;
  const fundedPeople = need.mealsFunded * need.feeds;
  const targetPeople = need.mealsTarget * need.feeds;
  const left = Math.max(0, need.mealsTarget - need.mealsFunded) * need.feeds;
  const remainingMeals = Math.max(0, need.mealsTarget - need.mealsFunded);
  const canComplete = need.status === "open" && !need.fundingClosed && remainingMeals > 0;
  const closesText = need.demoMode
    ? need.fundingClosesAt.startsWith("in ") ? need.fundingClosesAt : `in ${need.fundingClosesAt}`
    : `at ${need.fundingClosesAt}`;
  const fundingLine = fundedPeople === 0
    ? `🌙 Be the first to sponsor tonight's iftar — ${targetPeople} people need iftar. Funding closes ${closesText}.`
    : `🌙 Help complete tonight's iftar — ${fundedPeople} of ${targetPeople} people sponsored, ${left <= targetPeople * 0.25 || left <= 6 ? `only ${left} left` : `${left} of ${targetPeople} people still need iftar`}. Funding closes ${closesText}.`;
  return (
    <article data-testid={"card-need-" + need.id} style={{ animationDelay: index * 90 + "ms" }}
      className={"rise group overflow-hidden rounded-[26px] border bg-card transition-all duration-300 " + (need.isVisitorDemo ? "border-2 border-[#C9A227] shadow-[var(--shadow-md)]" : full ? "border-[#C9A227]/50 bg-[#FBF5E4]" : "border-[#C9A227]/25 shadow-[var(--shadow)] hover:-translate-y-1 hover:shadow-[var(--shadow-md)] hover:border-[#C9A227]/55")}>
      <div className="relative aspect-video w-full overflow-hidden bg-[#FAF6EE]">
        <img src={need.mealPhotoUrl || mealImageFor(need.mealName)} alt={need.mealName} className="h-full w-full object-cover" />
        {!need.mealPhotoUrl && <span className="absolute bottom-2 right-2 rounded-full bg-[#0F1B2D]/75 px-2 py-1 text-[10px] text-[#FAF6EE]/85">Illustrative photo</span>}
      </div>
      <div className="p-5 sm:p-6">
      {need.isVisitorDemo && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <span data-testid={"badge-visitor-demo-" + need.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A227] px-3 py-1 text-[11px] font-semibold text-[#0F1B2D]">
            <Sparkles className="h-3 w-3" /> Your demo request {need.referenceCode}
          </span>
        </div>
      )}
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#0F1B2D] text-lg font-semibold text-[#C9A227]">{need.logoInitial}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-semibold leading-snug" data-testid={"text-charity-" + need.id}>{need.charityName}</h3>
            {need.status !== "open" && need.status !== "fully funded" ? (
              <span className="shrink-0 rounded-full bg-[#0F1B2D] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#C9A227]">{need.receivedAt ? "Received" : statusLabel[need.status]}</span>
            ) : !need.isVisitorDemo ? (
              <span data-testid={"text-ref-" + need.id} className="shrink-0 rounded-full bg-[#F3ECDD] px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">{need.referenceCode}</span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2"><p className="text-sm text-muted-foreground">{need.neighborhood}</p>{need.verified && <VerifiedBadge verified small testId={"badge-verified-" + need.id} />}{!need.isVisitorDemo && need.status !== "open" && need.status !== "fully funded" && <span data-testid={"text-ref-" + need.id} className="text-[11px] font-medium tabular-nums text-muted-foreground">{need.referenceCode}</span>}</div>
        </div>
      </div>
      {canComplete && (
        <p className="mt-4 rounded-2xl border border-[#C9A227]/25 bg-[#FBF5E4] px-4 py-3 text-sm leading-relaxed text-[#6E5714]" data-testid={"text-complete-need-" + need.id}>
          {fundingLine}
        </p>
      )}
      <dl className="mt-5 grid gap-2.5 text-sm">
        <div className="flex gap-2.5"><ChefHat className="h-4 w-4 mt-0.5 text-[#9A7B14] shrink-0" /><dd><span className="font-medium" data-testid={"text-meal-" + need.id}>{need.mealName}</span><span className="text-muted-foreground"> · {egp(need.pricePerMeal)} / {mealPriceUnitLabel(need.mealName)} · {need.restaurantName}</span></dd></div>
        <div className="flex gap-2.5"><MapPin className="h-4 w-4 mt-0.5 text-[#9A7B14] shrink-0" /><dd>{need.deliveryPlace}</dd></div>
        <div className="flex gap-2.5"><Clock className="h-4 w-4 mt-0.5 text-[#9A7B14] shrink-0" /><dd>{need.deliveryTime}<span className="block text-xs text-muted-foreground" data-testid={"text-closes-" + need.id}>{need.fundingClosed ? "Funding closed" : need.demoMode ? `Funding closes ${need.fundingClosesAt}` : `Funding closes at ${need.fundingClosesAt}`}</span></dd></div>
      </dl>
      <div className="mt-6">
        <div className="h-2.5 overflow-hidden rounded-full bg-[#EFE6D2]" role="progressbar" aria-valuenow={fundedPeople} aria-valuemin={0} aria-valuemax={targetPeople}>
          <div className="h-full rounded-full bg-gradient-to-r from-[#B8901C] to-[#D9B648] transition-[width] duration-1000 ease-out" style={{ width: pct + "%" }} />
        </div>
        <div className="mt-2 flex items-baseline justify-between text-sm">
          <span data-testid={"text-progress-" + need.id}><span className="font-semibold tabular-nums">{fundedPeople}</span><span className="text-muted-foreground"> / {targetPeople} people</span></span>
          {!full && <span className="text-xs text-muted-foreground tabular-nums">{peopleLabel(left)} left</span>}
        </div>
      </div>
      <div className="mt-6">
        {need.status === "delivered" && <DeliverySummary need={need} />}
        {full ? (
          <div className="flex items-center justify-between gap-3">
            {need.status === "delivered" ? (
              <Link href={"/track/" + need.trackingToken} data-testid={"link-delivered-photo-" + need.id} className="text-sm font-semibold text-[#8A6C0E] hover:underline">{need.receivedAt ? "Received ✓ — see photo" : "Delivered ✓ — see photo"}</Link>
            ) : fullyFunded ? <p className="flex items-center gap-2 text-sm font-semibold text-[#8A6C0E]" data-testid={"status-funded-" + need.id}>
              <Check className="h-4 w-4" /> Fully funded — <span dir="rtl" lang="ar" className="font-amiri text-base">الحمد لله</span>
            </p> : <p className="text-sm font-semibold text-muted-foreground" data-testid={"status-closed-" + need.id}>Funding closed</p>}
            <button disabled data-testid={"button-give-" + need.id} className="rounded-full bg-[#E8DFC9] px-5 py-2.5 text-sm font-semibold text-[#1C2433]/45 cursor-not-allowed">Give iftar</button>
          </div>
        ) : (
          <div className="grid gap-2">
            {canComplete && (
              <Link href={`/give/${need.id}?complete=1`} data-testid={"button-complete-iftar-" + need.id}
                className="flex w-full items-center justify-center rounded-full bg-[#C9A227] px-5 py-3 text-sm font-semibold text-[#0F1B2D] transition-all duration-200 hover:bg-[#D4AF3A] active:scale-[.98]">
                Complete this iftar — {egp(remainingMeals * need.pricePerMeal)}
              </Link>
            )}
            <Link href={"/give/" + need.id} data-testid={"button-give-" + need.id}
              className="flex w-full items-center justify-center rounded-full border border-[#C9A227]/45 bg-card px-5 py-3 text-sm font-semibold text-[#0F1B2D] transition-all duration-200 hover:bg-[#C9A227]/10 active:scale-[.98]">
              Give iftar
            </Link>
          </div>
        )}
      </div>
      </div>
    </article>
  );
}
