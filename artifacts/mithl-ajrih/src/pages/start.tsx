import { Link } from "wouter";
import { Moon, Home as HomeIcon, UtensilsCrossed, ArrowRight } from "lucide-react";
import {
  useGetSummary,
  getGetSummaryQueryKey,
  useListNeeds,
  getListNeedsQueryKey,
} from "@workspace/api-client-react";
import { Star } from "@/components/crescent";
import { usePageMeta } from "@/hooks/use-page-meta";

const cards = [
  { id: "donor", href: "/give", color: "#C9A227", ink: "#7A5F0C", Icon: Moon, tag: "Donor", title: "I want to give iftar", body: "Fund iftar meals in 3 taps. No sign-in." },
  { id: "charity", href: "/charity", color: "#2E7D74", ink: "#2E7D74", Icon: HomeIcon, tag: "Charity", title: "I'm a charity", body: "Post today's needs and track every delivery." },
  { id: "restaurant", href: "/restaurant", color: "#B5533C", ink: "#B5533C", Icon: UtensilsCrossed, tag: "Restaurant", title: "I'm a restaurant", body: "Accept orders, cook, and deliver with photo proof." },
];

const steps = [
  <>Restaurant → <b>"Try demo restaurant"</b> → Accept the new request.</>,
  <>Donor → Give iftar → fund meals on that need.</>,
  <>Restaurant → Start cooking → Mark delivered with a photo.</>,
  <>Charity → <b>"Try demo charity"</b> → Confirm received. Then open <b>"Track this iftar"</b>.</>,
];

export default function Start() {
  usePageMeta("Give an iftar. Earn the same reward.", "Donors fund iftar meals, charities post needs, restaurants cook and deliver before Maghrib in Cairo.");
  const summary = useGetSummary({
    query: {
      queryKey: getGetSummaryQueryKey(),
      refetchInterval: 30000,
      retry: 2,
      retryDelay: 800,
    },
  });
  const needs = useListNeeds({
    query: {
      queryKey: getListNeedsQueryKey(),
      refetchInterval: 30000,
    },
  });
  const deliveredDemo = needs.data?.find((need) =>
    need.demoMode && need.status === "delivered" && !!need.trackingToken
  );
  return (
    <div>
      <section className="night-sky relative overflow-hidden text-[#FAF6EE]">
        <Star className="twinkle absolute right-[12%] top-10 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute left-[8%] bottom-16 h-2 w-2 text-[#FAF6EE]/60 [animation-delay:1.4s]" />
        <div className="mx-auto max-w-5xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-24">
          <h1 className="rise max-w-xl text-[34px] sm:text-5xl font-semibold leading-[1.1] tracking-tight">Give an iftar. Earn the same reward.</h1>
          <p dir="rtl" lang="ar" className="rise font-amiri mt-6 text-xl sm:text-2xl leading-[2.05] text-right text-[#FAF6EE]/90" style={{ animationDelay: "140ms" }}>
            قال رسول الله ﷺ: «مَن فطَّر صائمًا كان له <span className="text-[#C9A227]">مثلُ أجرِه</span>، غيرَ أنَّه لا يَنقُصُ مِن أجرِ الصائمِ شيئًا»
          </p>
          <p dir="rtl" lang="ar" className="font-amiri mt-1 text-sm leading-relaxed text-right text-[#FAF6EE]/60" data-testid="text-hadith-source">
            رواه الترمذي وابن ماجه، وصححه ابن حبان
          </p>
          <p className="rise mt-3 max-w-2xl text-xs leading-relaxed text-[#FAF6EE]/75 sm:text-sm" data-testid="text-start-explanation">
            Fund cooked iftar meals for fasting people in Cairo. Local charities ask, nearby restaurants cook, and you see the photo when it's delivered.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 -mt-10 relative z-10">
        <div className="grid grid-cols-3 rounded-[26px] border border-[#C9A227]/35 bg-card shadow-[var(--shadow-md)] divide-x divide-[#C9A227]/20">
          {[
            { k: "meals", label: "People fed today", v: summary.data?.peopleFed },
            { k: "donors", label: "People who gave", v: summary.data?.donorsCount },
            { k: "needs", label: "Needs fully funded", v: summary.data?.fullyFundedNeeds },
          ].map((s) => (
            <div key={s.k} className="px-3 py-5 sm:px-6 sm:py-6 text-center sm:text-left">
              <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-[#0F1B2D]" data-testid={"text-summary-" + s.k}>
                {summary.data ? (s.v ?? 0) : summary.isError ? 0 : "–"}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs leading-snug text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="mx-auto mt-3 max-w-5xl px-5 text-xs text-muted-foreground" data-testid="text-demo-mode-note">
        Demo mode: times adjust so you can try the full journey anytime.
      </p>

      <section className="mx-auto max-w-5xl px-5 pt-10 sm:pt-12" aria-labelledby="how-it-works-title">
        <h2 id="how-it-works-title" className="text-xl font-semibold tracking-tight sm:text-2xl">How it works</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <article className="rounded-[22px] border border-[#2E7D74]/25 bg-card p-4 sm:p-5" data-testid="card-how-charity-asks">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#2E7D74]/10 text-[#2E7D74]">
                <HomeIcon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-semibold text-[#2E7D74]">1 · A charity asks</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Al-Noor needs 30 iftar meals tonight.</p>
          </article>
          <article className="rounded-[22px] border border-[#C9A227]/30 bg-card p-4 sm:p-5" data-testid="card-how-you-fund">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#C9A227]/15 text-[#8A6C0E]">
                <Moon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-semibold text-[#8A6C0E]">2 · You fund meals</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">3 taps, from 75 EGP a meal. No sign-in.</p>
          </article>
          <article className="rounded-[22px] border border-[#B5533C]/25 bg-card p-4 sm:p-5" data-testid="card-how-restaurant-delivers">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#B5533C]/10 text-[#B5533C]">
                <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-semibold text-[#B5533C]">3 · A restaurant cooks &amp; delivers</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Photo proof at the door.</p>
          </article>
        </div>
        <p className="mt-4 text-center text-sm leading-relaxed text-muted-foreground" data-testid="text-shared-timeline">
          Everyone sees the same timeline: funded → cooking → delivered → received.
        </p>
      </section>

      {deliveredDemo && (
        <div className="mx-auto max-w-5xl px-5 pt-5 text-center">
          <Link
            href={"/track/" + deliveredDemo.trackingToken}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#C9A227]/45 bg-card px-5 py-2.5 text-sm font-semibold text-[#8A6C0E] transition-colors hover:bg-[#C9A227]/10"
            data-testid="link-delivered-iftar"
          >
            See a delivered iftar →
          </Link>
        </div>
      )}

      <section className="mx-auto max-w-5xl px-5 pt-14 sm:pt-16">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">How do you want to help?</h2>
        <p className="mt-1.5 text-sm text-muted-foreground" data-testid="text-start-giving-hint">Not sure? Start by giving — no account needed.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {cards.map((c, i) => (
            <Link key={c.id} href={c.href} data-testid={"card-role-" + c.id}
              className="rise group relative flex flex-col overflow-hidden rounded-[26px] border bg-card p-6 shadow-[var(--shadow)] transition-transform duration-300 hover:-translate-y-1"
              style={{ animationDelay: i * 90 + "ms", borderColor: c.color + "55" }}>
              <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: c.color }} />
              <div className="flex items-center justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-2xl" style={{ background: c.color + "1F", color: c.ink }}><c.Icon className="h-6 w-6" /></span>
                <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ background: c.color + "1A", color: c.ink }}>{c.tag}</span>
              </div>
              <h3 className="mt-5 text-xl font-semibold">{c.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: c.ink }}>
                Continue <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-12 sm:py-14">
        <div className="rounded-[24px] border border-dashed border-[#0F1B2D]/25 bg-[#F3ECDD] p-5 sm:p-6" data-testid="box-judges">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#0F1B2D]">Judges: try it in 3 minutes</p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0F1B2D] text-xs font-semibold text-[#C9A227]">{i + 1}</span>
                <span className="[&_b]:font-semibold">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
