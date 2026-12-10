import { Link } from "wouter";
import { Moon, Home as HomeIcon, UtensilsCrossed, ArrowRight } from "lucide-react";
import { useGetSummary, getGetSummaryQueryKey } from "@workspace/api-client-react";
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
  const summary = useGetSummary({ query: { queryKey: getGetSummaryQueryKey(), refetchInterval: 30000 } });
  return (
    <div>
      <section className="night-sky relative overflow-hidden text-[#FAF6EE]">
        <Star className="twinkle absolute right-[12%] top-10 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute left-[8%] bottom-16 h-2 w-2 text-[#FAF6EE]/60 [animation-delay:1.4s]" />
        <div className="mx-auto max-w-5xl px-5 pt-14 pb-20 sm:pt-20 sm:pb-24">
          <h1 className="rise max-w-xl text-[34px] sm:text-5xl font-semibold leading-[1.1] tracking-tight">Give an iftar. Earn the same reward.</h1>
          <p dir="rtl" lang="ar" className="rise font-amiri mt-6 text-2xl sm:text-3xl leading-loose text-[#FAF6EE]/90 text-left" style={{ animationDelay: "140ms" }}>
            «مَن فطَّر صائمًا كان له <span className="text-[#C9A227]">مثلُ أجرِه</span>»
          </p>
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

      <p className="mx-auto mt-3 max-w-5xl px-5 text-xs text-muted-foreground" data-testid="text-demo-mode-note">
        Demo mode: times adjust so you can try the full journey anytime.
      </p>

      <section className="mx-auto max-w-5xl px-5 pt-14 sm:pt-16">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">How do you want to help?</h2>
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
