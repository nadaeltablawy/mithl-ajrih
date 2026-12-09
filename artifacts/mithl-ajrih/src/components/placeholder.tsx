import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Crescent, Star } from "./crescent";

export function ComingNext({ role, title, arabic, body }: { role: string; title: string; arabic: string; body: string }) {
  return (
    <section className="mx-auto max-w-xl px-5 py-16 sm:py-24">
      <div className="rise relative overflow-hidden rounded-[28px] night-sky border border-[#C9A227]/30 px-7 py-12 text-center text-[#FAF6EE]">
        <Star className="twinkle absolute left-8 top-8 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute right-10 bottom-10 h-2 w-2 text-[#FAF6EE]/70 [animation-delay:1.2s]" />
        <Crescent className="mx-auto h-16 w-16 glowin" strokeless />
        <p className="mt-6 text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">{role} view</p>
        <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight" data-testid="text-coming-next">{title}</h1>
        <p dir="rtl" lang="ar" className="font-amiri mt-3 text-xl text-[#C9A227]">{arabic}</p>
        <p className="mt-5 text-[15px] leading-relaxed text-[#FAF6EE]/70">{body}</p>
        <Link href="/" data-testid="link-back-donor" className="mt-9 inline-flex items-center gap-2 rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D] transition-transform hover:-translate-y-0.5">
          <ArrowLeft className="h-4 w-4" /> Back to today's needs
        </Link>
      </div>
    </section>
  );
}
