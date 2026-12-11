import { Link } from "wouter";
import { Moon, RotateCw } from "lucide-react";
import { useListNeeds, getListNeedsQueryKey } from "@workspace/api-client-react";
import { Star } from "@/components/crescent";
import { NeedCard } from "@/components/need-card";
import { Reflection } from "@/components/reflection";
import { useMaghrib } from "@/hooks/use-maghrib";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function Home() {
  usePageMeta("Give an iftar today", "Fund an iftar meal for fasting people in Cairo today. Pick a charity's need and a partner restaurant cooks and delivers before Maghrib.");
  const needs = useListNeeds({ query: { queryKey: getListNeedsQueryKey(), refetchInterval: 30000 } });
  const demoMinutes = needs.data?.filter((need) => need.demoMode && need.status === "open" && !need.fundingClosed && need.demoMinutesUntilDelivery != null)
    .reduce<number | null>((nearest, need) => nearest == null ? need.demoMinutesUntilDelivery : Math.min(nearest, need.demoMinutesUntilDelivery!), null);
  const maghrib = useMaghrib(demoMinutes);
  const fundableNeeds = needs.data?.filter((need) =>
    need.status === "open" && !need.fundingClosed && need.mealsFunded < need.mealsTarget
  ) ?? [];
  const recentlyFundedNeeds = needs.data?.filter((need) =>
    ["fully funded", "ready to cook", "cooking", "delivered"].includes(need.status)
  ).slice(0, 4) ?? [];

  return (
    <div>
      <section className="night-sky relative overflow-hidden text-[#FAF6EE]">
        <Star className="twinkle absolute right-[12%] top-10 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute left-[8%] bottom-16 h-2 w-2 text-[#FAF6EE]/60 [animation-delay:1.4s]" />
        <div className="mx-auto max-w-5xl px-5 pt-10 pb-12 sm:pt-14 sm:pb-14">
          <p className="rise inline-flex rounded-full bg-[#C9A227] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#0F1B2D]">Give iftar</p>
          <h1 className="rise mt-4 max-w-xl text-3xl sm:text-4xl font-semibold leading-[1.1] tracking-tight" style={{ animationDelay: "120ms" }}>Today's iftar needs</h1>
          <Reflection
            className="rise mt-3 max-w-2xl"
            tone="dark"
            arabic="كان رسولُ اللهِ ﷺ أجودَ الناسِ، وكان أجودَ ما يكونُ في رمضانَ"
            ornament="hadith"
            english="The Prophet ﷺ was the most generous of people, and he was most generous in Ramadan."
            source="رواه البخاري ومسلم"
          />
          <div className="rise mt-6" style={{ animationDelay: "240ms" }}>
            <span className="inline-flex items-center gap-2.5 rounded-full border border-[#C9A227]/40 bg-white/5 px-4 py-2 text-sm" data-testid="text-maghrib-countdown">
              <Moon className="h-4 w-4 text-[#C9A227]" />
              <span className="font-medium tabular-nums">{maghrib.label}</span>
            </span>
            <p className="mt-2.5 text-xs text-[#FAF6EE]/65" data-testid="text-demo-mode-note">Demo mode: times adjust so you can try the full journey anytime.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-14 sm:py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Pick a need to fund</h2>
            <p className="mt-1 text-sm text-muted-foreground">Cairo charities, cooked by partner restaurants, delivered before Maghrib.</p>
          </div>
          <Link href="/about" data-testid="link-how-it-works" className="hidden sm:inline text-sm font-medium text-[#8A6C0E] hover:underline underline-offset-4">How it works</Link>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {needs.isLoading && Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-[26px] border border-[#C9A227]/20 bg-card p-6 space-y-4">
              <div className="flex gap-4"><div className="h-12 w-12 rounded-2xl bg-muted animate-pulse" /><div className="flex-1 space-y-2"><div className="h-4 w-2/3 rounded bg-muted animate-pulse" /><div className="h-3 w-1/3 rounded bg-muted animate-pulse" /></div></div>
              <div className="h-3 w-full rounded bg-muted animate-pulse" /><div className="h-3 w-4/5 rounded bg-muted animate-pulse" />
              <div className="h-2.5 w-full rounded-full bg-muted animate-pulse" /><div className="h-11 w-full rounded-full bg-muted animate-pulse" />
            </div>
          ))}
          {needs.isError && (
            <div className="md:col-span-2 rounded-[26px] border border-[#C9A227]/30 bg-card p-10 text-center">
              <p className="font-semibold">We couldn't load today's needs.</p>
              <p className="mt-1 text-sm text-muted-foreground">Please check your connection and try again.</p>
              <button onClick={() => needs.refetch()} data-testid="button-retry-needs" className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#C9A227]/60 px-5 py-2.5 text-sm font-semibold hover:bg-[#C9A227]/10"><RotateCw className="h-4 w-4" /> Try again</button>
            </div>
          )}
          {needs.data && fundableNeeds.length === 0 && recentlyFundedNeeds.length === 0 && (
            <div className="md:col-span-2 rounded-[26px] border border-dashed border-[#C9A227]/50 bg-card p-10 text-center">
              <p className="font-semibold">No iftar needs posted for today yet.</p>
              <p className="mt-1 text-sm text-muted-foreground">Check back soon, in sha Allah.</p>
            </div>
          )}
          {fundableNeeds.map((n, i) => <NeedCard key={n.id} need={n} index={i} />)}
          {recentlyFundedNeeds.length > 0 && (
            <>
              <div className="md:col-span-2 pt-4">
                <h3 className="text-lg font-semibold tracking-tight">Recently funded</h3>
              </div>
              {recentlyFundedNeeds.map((n, i) => <NeedCard key={n.id} need={n} index={fundableNeeds.length + i} />)}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
