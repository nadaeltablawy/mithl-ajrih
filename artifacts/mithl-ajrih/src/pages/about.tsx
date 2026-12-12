import { Link } from "wouter";
import { HandHeart, Soup, Building2, ArrowRight } from "lucide-react";
import { Crescent } from "@/components/crescent";
import { Reflection } from "@/components/reflection";
import { usePageMeta } from "@/hooks/use-page-meta";

const steps = [
  { icon: Building2, title: "Charity posts a need", body: "How many iftar meals it needs today, where, and by what time." },
  { icon: HandHeart, title: "Donors fund meals", body: "Pick a need, choose how many meals, and give iftar in under a minute — no account needed." },
  { icon: Soup, title: "Restaurant cooks and delivers", body: "A partner kitchen prepares the meals and delivers them before Maghrib." },
];

export default function AboutPage() {
  usePageMeta("About", "Why Mithl Ajrih exists and how it works: a charity posts a need, donors fund meals, a restaurant cooks and delivers.");
  return (
    <div>
      <section className="night-sky text-[#FAF6EE]">
        <div className="mx-auto max-w-3xl px-5 py-16 sm:py-20 rise">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">About</p>
          <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">Give an iftar. Earn the same reward.</h1>
          <p dir="rtl" lang="ar" className="font-amiri mt-5 text-2xl leading-loose">«مَن فطَّر صائمًا كان له <span className="text-[#C9A227]">مثلُ أجرِه</span>»</p>
          <Reflection
            className="mt-5 max-w-2xl"
            tone="dark"
            arabic="شَهْرُ رَمَضَانَ الَّذِي أُنزِلَ فِيهِ الْقُرْآنُ هُدًى لِّلنَّاسِ وَبَيِّنَاتٍ مِّنَ الْهُدَىٰ وَالْفُرْقَانِ"
            ornament="quran"
            english="The month of Ramadan, in which the Quran was revealed as guidance for people and clear proofs of guidance and criterion."
            source="سورة البقرة، الآية ١٨٥"
          />
        </div>
      </section>
      <section className="mx-auto max-w-3xl px-5 py-14 space-y-14">
        <div className="rise">
          <h2 className="text-xs uppercase tracking-[0.24em] text-[#9A7B14] font-semibold">The problem</h2>
          <p className="mt-4 text-lg leading-relaxed text-foreground">People want to feed fasting people but don't know which charity needs meals today. And charities struggle to get cooked meals on time.</p>
        </div>
        <div>
          <h2 className="text-xs uppercase tracking-[0.24em] text-[#9A7B14] font-semibold">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rise relative rounded-3xl border border-[#C9A227]/30 bg-card p-6 shadow-[var(--shadow)]" style={{ animationDelay: i * 120 + "ms" }} data-testid={"card-step-" + (i + 1)}>
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#0F1B2D] text-[#C9A227]"><s.icon className="h-5 w-5" /></span>
                  <span className="font-amiri text-3xl text-[#C9A227]/60">{["١", "٢", "٣"][i]}</span>
                </div>
                <h3 className="mt-5 font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-3xl border border-dashed border-[#C9A227]/60 bg-[#C9A227]/8 p-6 flex gap-4 items-start">
          <Crescent className="h-8 w-8 shrink-0" strokeless />
          <p className="text-[15px] font-medium" data-testid="text-fiction-note">Sample charities and restaurants are fictional. Real organizations can sign up.</p>
        </div>
        <Link href="/give" data-testid="link-about-give" className="inline-flex items-center gap-2 rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D] transition-transform hover:-translate-y-0.5">See today's iftar needs <ArrowRight className="h-4 w-4" /></Link>
      </section>
    </div>
  );
}
