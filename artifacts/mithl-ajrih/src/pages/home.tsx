import { Link } from "wouter";
import { Moon, RotateCw } from "lucide-react";
import { useListNeeds, getListNeedsQueryKey, useGetSummary, getGetSummaryQueryKey } from "@workspace/api-client-react";
import { Logo } from "@/components/layout";
import { Star } from "@/components/crescent";
import { NeedCard } from "@/components/need-card";
import { useMaghrib } from "@/hooks/use-maghrib";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function Home() {
  usePageMeta("Give an iftar today", "Fund an iftar meal for fasting people in Cairo today. Pick a charity's need and a partner restaurant cooks and delivers before Maghrib.");
  const needs = useListNeeds({ query: { queryKey: getListNeedsQueryKey(), refetchInterval: 30000 } });
  const summary = useGetSummary({ query: { queryKey: getGetSummaryQueryKey(), refetchInterval: 30000 } });
  const maghrib = useMaghrib();

  return (
    <div>
      <section className="night-sky relative overflow-hidden text-[#FAF6EE]">
        <Star className="twinkle absolute right-[12%] top-10 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute left-[8%] bottom-16 h-2 w-2 text-[#FAF6EE]/60 [animation-delay:1.4s]" />
        <div className="mx-auto max-w-5xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-24">
          <div className="rise"><Logo size="lg" /></div>
          <h1 className="rise mt-10 max-w-xl text-[34px] sm:text-5xl font-semibold leading-[1.1] tracking-tight" style={{ animationDelay: "120ms" }}>Give an iftar. Earn the same reward.</h1>
          <p dir="rtl" lang="ar" className="rise font-amiri mt-6 text-2xl sm:text-3xl leading-loose text-[#FAF6EE]/90 text-left" style={{ animationDelay: "240ms" }}>
            «مَن فطَّر صائمًا كان له <span className="text-[#C9A227]">مثلُ أجرِه</span>»
          </p>
          <div className="rise mt-8" style={{ animationDelay: "360ms" }}>
            <span className="inline-flex items-center gap-2.5 rounded-full border border-[#C9A227]/40 bg-white/5 px-4 py-2 text-sm" data-testid="text-maghrib-countdown">
              <Moon className="h-4 w-4 text-[#C9A227]" />
              <span className="font-medium tabular-nums">{maghrib.label}</span>
            </span>
            <p className="mt-2.5 text-xs text-[#FAF6EE]/50">Demo time: Maghrib is set to 5:00 pm Cairo time.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 -mt-10 relative z-10">
        <div className="grid grid-cols-3 rounded-[26px] border border-[#C9A227]/35 bg-card shadow-[var(--shadow-md)] divide-x divide-[#C9A227]/20">
          {[
            { k: "meals", label: "Meals funded today", v: summary.data?.mealsFunded },
            { k: "donors", label: "People who gave", v: summary.data?.donorsCount },
            { k: "needs", label: "Needs fully funded", v: summary.data?.fullyFundedNeeds },
          ].map((s) => (
            <div key={s.k} className="px-3 py-5 sm:px-6 sm:py-6 text-center sm:text-left">
              {summary.isLoading ? <div className="mx-auto sm:mx-0 h-8 w-12 rounded-lg bg-muted animate-pulse" /> :
                <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-[#0F1B2D]" data-testid={"text-summary-" + s.k}>{summary.isError ? "—" : s.v ?? 0}</p>}
              <p className="mt-1 text-[11px] sm:text-xs leading-snug text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-14 sm:py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Today's iftar needs</h2>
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
          {needs.data && needs.data.length === 0 && (
            <div className="md:col-span-2 rounded-[26px] border border-dashed border-[#C9A227]/50 bg-card p-10 text-center">
              <p className="font-semibold">No iftar needs posted for today yet.</p>
              <p className="mt-1 text-sm text-muted-foreground">Check back soon, in sha Allah.</p>
            </div>
          )}
          {needs.data?.map((n, i) => <NeedCard key={n.id} need={n} index={i} />)}
        </div>
      </section>
    </div>
  );
}
