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
  { id: "donor", href: "/give", color: "#C9A227", ink: "#7A5F0C", Icon: Moon, tag: "Donor", title: "I want to give iftar", body: "Give iftar in under a minute — no account needed." },
  { id: "charity", href: "/charity", color: "#2E7D74", ink: "#2E7D74", Icon: HomeIcon, tag: "Charity", title: "I'm a charity", body: "Post today's needs and track every delivery." },
  { id: "restaurant", href: "/restaurant", color: "#B5533C", ink: "#B5533C", Icon: UtensilsCrossed, tag: "Restaurant", title: "I'm a restaurant", body: "Accept orders, cook, and deliver with photo proof." },
];

const steps = [
  <>Open <b>Restaurant</b> → tap <b>"Try demo restaurant"</b> → <b>Accept</b> your personal demo request.</>,
  <>Tap <b>"Continue as donor →"</b> → fund meals on that exact request.</>,
  <>Tap <b>"Continue as restaurant →"</b> first. Follow your highlighted reference. For all ten trays, tap <b>"Start cooking"</b>. For fewer trays, tap <b>"Close funding &amp; prepare"</b> on that same request. Then add the photo and mark it delivered.</>,
  <>Tap <b>"Continue as charity →"</b> → <b>Confirm received</b> → tap <b>"See the donor's timeline →"</b>.</>,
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
  const lowestOpenPrice = needs.data?.reduce<number | null>((lowest, need) => {
    if (need.status !== "open" || need.fundingClosed || need.mealsFunded >= need.mealsTarget) return lowest;
    return lowest === null ? need.pricePerMeal : Math.min(lowest, need.pricePerMeal);
  }, null) ?? null;
  const deliveredDemo = needs.data?.find((need) =>
    need.demoMode && need.status === "delivered" && !!need.trackingToken
  );
  return (
    <div>
      <section className="night-sky start-page-hero relative overflow-hidden text-[#FAF6EE]">
        <div className="start-page-hero-art" aria-hidden="true">
          <div className="hero-star-pattern" />
          <svg className="hero-crescent" viewBox="0 0 120 120">
            <path d="M78 12a48 48 0 1 0 30 82A51 51 0 0 1 78 12Z" fill="currentColor" />
          </svg>
          <svg className="hero-garland" viewBox="0 0 1200 110" preserveAspectRatio="none">
            <path d="M0 20 C220 72 390 96 600 70 S980 7 1200 35" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="1 8" strokeLinecap="round" />
            <g className="hero-garland-dots" fill="currentColor">
              <circle cx="65" cy="34" r="2" /><circle cx="154" cy="52" r="1.7" /><circle cx="247" cy="68" r="2" />
              <circle cx="340" cy="82" r="1.7" /><circle cx="440" cy="88" r="2" /><circle cx="540" cy="78" r="1.7" />
              <circle cx="650" cy="61" r="2" /><circle cx="758" cy="41" r="1.7" /><circle cx="862" cy="23" r="2" />
              <circle cx="970" cy="16" r="1.7" /><circle cx="1080" cy="21" r="2" /><circle cx="1160" cy="31" r="1.7" />
            </g>
          </svg>
          <svg className="hero-cairo-skyline" viewBox="0 0 1200 190" preserveAspectRatio="none">
            <defs>
              <linearGradient id="cairo-horizon" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#D39A54" stopOpacity=".02" />
                <stop offset="1" stopColor="#D39A54" stopOpacity=".24" />
              </linearGradient>
            </defs>
            <path className="skyline-horizon" d="M0 140 Q170 126 330 143 T650 135 T930 142 T1200 132V190H0Z" />
            <g className="skyline-buildings">
              <path d="M0 150h58v-24h18v24h22v-35h20v35h34v-19h24v19h30v40H0z" />
              <path d="M177 145h24v-25h9v-12h5v12h9v25h18v-38h9v-19h5v19h9v38h30v45H177z" />
              <path d="M321 151h35v-27h17v27h24v-32h10v-17h6v17h10v32h40v39H321z" />
              <path d="M470 151h30v-26h18v26h25v-40h10v-21h6v21h10v40h35v39H470z" />
              <path d="M624 151h30v-29h10v-15h5v15h10v29h32v-34h10v-20h6v20h10v34h36v39H624z" />
              <path d="M798 151h42v-25h16v25h25v-38h11v-22h6v22h11v38h31v39H798z" />
              <path d="M960 151h30v-31h10v-17h6v17h10v31h30v-25h19v25h23v-37h10v-19h6v19h10v37h76v39H960z" />
            </g>
            <g className="skyline-windows">
              <path d="M18 162h5v8h-5zm18 0h5v8h-5zm28 0h5v8h-5zm74-8h5v7h-5zm18 0h5v7h-5zm42 8h5v8h-5zm80-7h5v7h-5zm36 0h5v7h-5zm74 9h5v8h-5zm48 0h5v8h-5zm68-2h5v8h-5zm40 0h5v8h-5zm76 0h5v8h-5zm42 0h5v8h-5zm72 0h5v8h-5zm41 0h5v8h-5zm76 0h5v8h-5zm36 0h5v8h-5zm70 0h5v8h-5zm44 0h5v8h-5z" />
            </g>
            <g className="skyline-mosque">
              <path d="M506 151v-24h7v-20h5v20h7v24h9v-18h6v-15h3v-20h3v20h4v15h6v18h5v-10q18-31 36 0v10h8v-18h6v-15h3v-20h3v20h4v15h6v18h10v-24h7v-20h5v20h7v24h12v39H494v-39z" />
              <path d="M551 132q18-29 36 0v4h-36zm45 0q18-29 36 0v4h-36z" />
            </g>
          </svg>
          <svg className="hero-lantern hero-lantern-one" viewBox="0 0 72 112">
            <path className="lantern-line" d="M36 0v24" />
            <path className="lantern-outline" d="M31 24h10l-2 8h-6l-2-8Zm-6 8h22l-4 8 5 8v30l-5 8H26l-5-8V48l5-8-1-8Zm5 54h12l-6 10-6-10Zm-9-38h30M20 70h32M27 40l-3 38m21-38 3 38" />
            <path className="lantern-core" d="M30 43h12l5 7v27l-4 6h-14l-4-6V50l5-7Z" />
            <path className="lantern-outline" d="M30 43h12l5 7v27l-4 6h-14l-4-6V50l5-7Z" />
            <path className="lantern-outline" d="M31 90h10l-5 8-5-8Z" />
          </svg>
          <svg className="hero-lantern hero-lantern-two" viewBox="0 0 72 112">
            <path className="lantern-line" d="M36 0v24" />
            <path className="lantern-outline" d="M31 24h10l-2 8h-6l-2-8Zm-6 8h22l-4 8 5 8v30l-5 8H26l-5-8V48l5-8-1-8Zm5 54h12l-6 10-6-10Zm-9-38h30M20 70h32M27 40l-3 38m21-38 3 38" />
            <path className="lantern-core" d="M30 43h12l5 7v27l-4 6h-14l-4-6V50l5-7Z" />
            <path className="lantern-outline" d="M30 43h12l5 7v27l-4 6h-14l-4-6V50l5-7Z" />
            <path className="lantern-outline" d="M31 90h10l-5 8-5-8Z" />
          </svg>
          <svg className="hero-lantern hero-lantern-three" viewBox="0 0 72 112">
            <path className="lantern-line" d="M36 0v24" />
            <path className="lantern-outline" d="M31 24h10l-2 8h-6l-2-8Zm-6 8h22l-4 8 5 8v30l-5 8H26l-5-8V48l5-8-1-8Zm5 54h12l-6 10-6-10Zm-9-38h30M20 70h32M27 40l-3 38m21-38 3 38" />
            <path className="lantern-core" d="M30 43h12l5 7v27l-4 6h-14l-4-6V50l5-7Z" />
            <path className="lantern-outline" d="M30 43h12l5 7v27l-4 6h-14l-4-6V50l5-7Z" />
            <path className="lantern-outline" d="M31 90h10l-5 8-5-8Z" />
          </svg>
          <svg className="hero-bottom-mashrabiya" viewBox="0 0 1200 42" preserveAspectRatio="none">
            <path d="M0 25 Q150 2 300 25 T600 25 T900 25 T1200 25" fill="none" stroke="currentColor" strokeWidth="1" />
            <path d="M0 29 Q150 6 300 29 T600 29 T900 29 T1200 29" fill="none" stroke="currentColor" strokeWidth=".6" />
            <g fill="currentColor">
              <circle cx="150" cy="17" r="1.5" /><circle cx="300" cy="25" r="1.5" /><circle cx="450" cy="29" r="1.5" />
              <circle cx="600" cy="25" r="1.5" /><circle cx="750" cy="29" r="1.5" /><circle cx="900" cy="25" r="1.5" />
              <circle cx="1050" cy="17" r="1.5" />
            </g>
          </svg>
        </div>
        <Star className="twinkle absolute right-[12%] top-10 z-[1] h-3 w-3 text-[#C9A227]" aria-hidden="true" />
        <Star className="twinkle absolute left-[8%] bottom-16 z-[1] h-2 w-2 text-[#FAF6EE]/60 [animation-delay:1.4s]" aria-hidden="true" />
        <Star className="start-page-hero-star absolute right-[34%] top-[28%] z-[1] h-1.5 w-1.5 text-[#C9A227]/70" aria-hidden="true" />
        <Star className="start-page-hero-star absolute left-[42%] bottom-[18%] z-[1] h-1 w-1 text-[#FAF6EE]/55 [animation-delay:1.8s]" aria-hidden="true" />
        <div className="relative z-[2] mx-auto max-w-5xl px-5 pt-8 pb-16 sm:pt-14 sm:pb-20">
          <p className="start-page-ramadan-chip rise" aria-label="Ramadan Kareem">
            <span lang="ar" dir="rtl" className="font-amiri">رمضان كريم</span>
            <span className="hero-chip-separator" aria-hidden="true">·</span>
            <span>Ramadan Kareem</span>
          </p>
          <h1 className="rise mt-2.5 max-w-xl text-[30px] sm:text-5xl font-semibold leading-[1.1] tracking-tight">Give an iftar. Earn the same reward.</h1>
          <p dir="rtl" lang="ar" className="rise font-amiri mt-4 text-[22px] sm:text-[28px] leading-[1.75] text-right text-[#FAF6EE]/90" style={{ animationDelay: "140ms" }}>
            قال رسول الله ﷺ: «مَن فطَّر صائمًا كان له <span className="text-[#C9A227]">مثلُ أجرِه</span>، غيرَ أنَّه لا يَنقُصُ مِن أجرِ الصائمِ شيئًا»
          </p>
          <p className="rise mt-1 text-[15px] leading-relaxed text-[#FAF6EE]/90 sm:text-base" data-testid="text-hadith-english">
            "Whoever gives iftar to a fasting person will have the same reward as them, without reducing the fasting person's reward at all."
          </p>
          <p dir="rtl" lang="ar" className="font-amiri mt-0.5 text-[13px] leading-relaxed text-right text-[#FAF6EE]/80 sm:text-sm" data-testid="text-hadith-source">
            رواه الترمذي وابن ماجه، وصححه ابن حبان
          </p>
          <p className="rise mt-3 max-w-2xl text-xs leading-relaxed text-[#FAF6EE]/80 sm:text-sm" data-testid="text-start-explanation">
            Fund cooked iftar meals for fasting people in Cairo. Local charities ask, nearby restaurants cook, and you see the photo when it's delivered.
          </p>
          <div className="rise mt-5 flex flex-wrap items-center gap-3" style={{ animationDelay: "200ms" }}>
            <Link
              href="/give"
              data-testid="button-hero-give"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D] shadow-[0_8px_24px_-12px_rgba(201,162,39,.8)] transition-all duration-200 hover:bg-[#D4AF3A] hover:-translate-y-0.5"
            >
              Give iftar now <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#how-it-works"
              data-testid="button-hero-how-it-works"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#FAF6EE]/35 px-5 py-3 text-sm font-semibold text-[#FAF6EE] transition-colors hover:bg-white/10"
            >
              See how it works
            </a>
          </div>
          {lowestOpenPrice !== null && (
            <p className="rise mt-2.5 text-xs text-[#FAF6EE]/65" data-testid="text-hero-price-hint">
              From {lowestOpenPrice} EGP · No account needed
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 -mt-10 relative z-10">
        <div className="grid grid-cols-3 rounded-[26px] border border-[#C9A227]/35 bg-card shadow-[var(--shadow-md)] divide-x divide-[#C9A227]/20">
          {[
            { k: "meals", label: "People sponsored today", v: summary.data?.peopleFed },
            { k: "donors", label: "Donors today", v: summary.data?.donorsCount },
            { k: "needs", label: "Iftar requests fully funded", v: summary.data?.fullyFundedNeeds },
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

      <section id="how-it-works" className="mx-auto max-w-5xl scroll-mt-20 px-5 pt-10 sm:pt-12" aria-labelledby="how-it-works-title">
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
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Give iftar in under a minute{lowestOpenPrice !== null ? ` — from ${lowestOpenPrice} EGP a meal` : ""}, no account needed.
            </p>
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
