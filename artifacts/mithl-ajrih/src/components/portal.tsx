import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Link } from "wouter";
import { BadgeCheck, Hourglass, RefreshCw, AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { signOut, demoSignIn, type AccountRole } from "@workspace/api-client-react";
import { Crescent, Star } from "./crescent";
import { Reflection } from "./reflection";
import { useSession, useSessionSwap } from "@/lib/session";
import { errorStatus, errorMessage } from "@/lib/app";

export function VerifiedBadge({ verified, small = false, testId }: { verified?: boolean; small?: boolean; testId?: string }) {
  const cls = small ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]";
  return verified ? (
    <span data-testid={testId ?? "badge-verified"} className={"inline-flex items-center gap-1 rounded-full bg-[#C9A227]/15 font-semibold uppercase tracking-wider text-[#8A6C0E] " + cls}>
      <BadgeCheck className={small ? "h-3 w-3" : "h-3.5 w-3.5"} /> Verified
    </span>
  ) : (
    <span data-testid={testId ?? "badge-pending"} className={"inline-flex items-center gap-1 rounded-full border border-dashed border-[#C9A227]/60 font-semibold uppercase tracking-wider text-muted-foreground " + cls}>
      <Hourglass className={small ? "h-3 w-3" : "h-3.5 w-3.5"} /> Pending verification
    </span>
  );
}

const inputCls = "min-w-0 w-full rounded-2xl border border-[#C9A227]/30 bg-[#FFFDF8] px-4 py-3 text-[15px] outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-[#C9A227] focus:ring-2 focus:ring-[#C9A227]/25 disabled:opacity-60";

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-1.5">{children}</div>
      {error ? <span className="mt-1.5 block text-xs text-destructive">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
export function TextInput(p: InputHTMLAttributes<HTMLInputElement>) { return <input {...p} className={inputCls + " " + (p.className ?? "")} />; }
export function TextArea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...p} className={inputCls + " resize-none " + (p.className ?? "")} />; }
export const selectCls = inputCls + " appearance-none";

export function ErrorNote({ message, onRetry, testId = "text-error" }: { message: string; onRetry?: () => void; testId?: string }) {
  return (
    <div role="alert" data-testid={testId} className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} data-testid={testId + "-retry"} className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"><RefreshCw className="h-3.5 w-3.5" /> Retry</button>}
    </div>
  );
}

export function Skel({ className = "" }: { className?: string }) { return <div className={"animate-pulse rounded-2xl bg-[#EFE6D2] " + className} />; }

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-10 space-y-6" data-testid="status-loading">
      <Skel className="h-28" /><div className="grid gap-6 md:grid-cols-[1fr_1.2fr]"><Skel className="h-80" /><Skel className="h-80" /></div>
    </div>
  );
}

export function NightPanel({ eyebrow, title, arabic, children }: { eyebrow: string; title: string; arabic?: string; children: ReactNode }) {
  return (
    <section className="mx-auto max-w-xl px-5 py-14 sm:py-20">
      <div className="rise relative overflow-hidden rounded-[28px] night-sky border border-[#C9A227]/30 px-7 py-12 text-center text-[#FAF6EE]">
        <Star className="twinkle absolute left-8 top-8 h-3 w-3 text-[#C9A227]" />
        <Star className="twinkle absolute right-10 bottom-10 h-2 w-2 text-[#FAF6EE]/70 [animation-delay:1.2s]" />
        <Crescent className="mx-auto h-16 w-16 glowin" strokeless />
        <p className="mt-6 text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">{eyebrow}</p>
        <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight" data-testid="text-panel-title">{title}</h1>
        {arabic && <p dir="rtl" lang="ar" className="font-amiri mt-3 text-xl text-[#C9A227]">{arabic}</p>}
        <div className="mt-5 text-[15px] leading-relaxed text-[#FAF6EE]/75">{children}</div>
      </div>
    </section>
  );
}

const goldLink = "inline-flex items-center justify-center gap-2 rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D] transition-transform hover:-translate-y-0.5 disabled:opacity-50";
const ghostLink = "inline-flex items-center justify-center gap-2 rounded-full border border-[#FAF6EE]/30 px-6 py-3 text-sm font-semibold text-[#FAF6EE] hover:bg-white/10";

const SPACE = {
  charity: { color: "#2E7D74", tag: "Charity", eyebrow: "For charities", title: "Post today's iftar need", arabic: "وَمَا تُنفِقُوا مِنْ خَيْرٍ فَإِنَّ اللَّهَ بِهِ عَلِيمٌ", source: "سورة البقرة، الآية ٢٧٣", ornament: "quran" as const, body: "Tell donors how many meals you need tonight, pick a neighborhood kitchen with room left, and watch every meal get funded, cooked and delivered before Maghrib.", create: "Create a charity account" },
  restaurant: { color: "#B5533C", tag: "Restaurant", eyebrow: "For restaurants", title: "Cook iftar for your neighbors", arabic: "طعام الواحد يكفي الاثنين", source: "رواه مسلم", ornament: "none" as const, body: "Set your iftar meals and daily capacity. Charities book you, donors fund the meals, and you cook only once an order is paid.", create: "Create a restaurant account" },
} as const;

export function SpaceBanner({ role, children }: { role: AccountRole; children: ReactNode }) {
  const c = SPACE[role];
  return (
    <section className="night-sky text-[#FAF6EE] border-b-4" style={{ borderColor: c.color }}>
      <div className="mx-auto max-w-5xl px-5 py-8 sm:py-10 rise min-w-0">{children}</div>
    </section>
  );
}

export function SpaceTag({ role, children }: { role: AccountRole; children: ReactNode }) {
  return <span data-testid={"tag-space-" + role} className="inline-flex max-w-full items-center rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FAF6EE] break-words" style={{ background: SPACE[role].color }}>{children}</span>;
}

export function Tabs<T extends string>({ tabs, value, onChange, color }: { tabs: { id: T; label: ReactNode; testId: string }[]; value: T; onChange: (v: T) => void; color: string }) {
  return (
    <div role="tablist" className="grid grid-flow-col auto-cols-fr gap-1 rounded-full border border-[#C9A227]/25 bg-[#F3ECDD] p-1">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.id)} data-testid={t.testId}
            className={"flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-all " + (on ? "text-[#FAF6EE] shadow-sm" : "text-[#1C2433]/70 hover:text-[#1C2433]")}
            style={on ? { background: color } : undefined}>{t.label}</button>
        );
      })}
    </div>
  );
}

/** Guards a role space: landing with demo/sign-in for visitors, automatic sign-out for the wrong role. */
export function RoleGate({ role, children }: { role: AccountRole; children: ReactNode }) {
  const s = useSession();
  const swap = useSessionSwap();
  const [prevOrg, setPrevOrg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const wrong = !!s.account && s.account.role !== role;
  const swapRef = useRef(swap);
  swapRef.current = swap;
  const orgName = s.account?.organizationName ?? "";
  useEffect(() => {
    if (!wrong) return;
    setPrevOrg(orgName);
    signOut().catch(() => undefined).finally(() => swapRef.current(null));
  }, [wrong, orgName]);

  if (s.isLoading) return <DashboardSkeleton />;
  if (s.isError && errorStatus(s.error) !== 401) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message="We couldn't check your session." onRetry={() => s.refetch()} /></div>;
  if (s.account && !wrong) return <>{children}</>;
  const signedOutName = prevOrg || (wrong ? orgName : "");
  const c = SPACE[role];
  const demo = async () => {
    if (busy) return; setBusy(true); setErr("");
    try { swap(await demoSignIn({ role })); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <section className="mx-auto max-w-xl px-5 py-10 sm:py-16">
      {signedOutName && <p data-testid="text-auto-signed-out" className="rise mb-4 rounded-2xl border border-[#C9A227]/30 bg-[#FBF5E4] px-4 py-3 text-sm">You were signed out of <span className="font-semibold">{signedOutName}</span>.</p>}
      <div className="rise relative overflow-hidden rounded-[28px] night-sky border-t-4 px-6 sm:px-8 py-10 text-center text-[#FAF6EE]" style={{ borderColor: c.color }}>
        <Star className="twinkle absolute left-8 top-8 h-3 w-3 text-[#C9A227]" />
        <Crescent className="mx-auto h-14 w-14 glowin" strokeless />
        <div className="mt-5"><SpaceTag role={role}>{c.tag}</SpaceTag></div>
        <h1 className="mt-4 text-2xl sm:text-3xl font-semibold tracking-tight" data-testid="text-panel-title">{c.title}</h1>
        <Reflection
          className="mt-3 border-t-0 pt-0"
          tone="dark"
          arabic={c.arabic}
          source={c.source}
          ornament={c.ornament}
        />
        <p className="mt-4 text-[15px] leading-relaxed text-[#FAF6EE]/75">{c.body}</p>
        <div className="mt-8 flex flex-col gap-3">
          <button type="button" onClick={demo} disabled={busy} data-testid={"button-demo-" + role} className={goldLink}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Try demo {role} <ArrowRight className="h-4 w-4" />
          </button>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link href={"/sign-in?role=" + role} data-testid={"link-signin-" + role} className={ghostLink}>Sign in</Link>
            <Link href={"/sign-up?role=" + role} data-testid={"link-signup-" + role} className={ghostLink}>{c.create}</Link>
          </div>
        </div>
        {err && <div className="mt-4 text-left"><ErrorNote message={err} /></div>}
      </div>
    </section>
  );
}

export function AuthCard({ eyebrow, title, arabic, children }: { eyebrow: string; title: string; arabic: string; children: ReactNode }) {
  return (
    <div className="relative">
      <div className="night-sky absolute inset-x-0 top-0 h-56" />
      <section className="relative mx-auto max-w-md px-5 pt-12 pb-16">
        <div className="text-center text-[#FAF6EE] rise">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">{eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
          <p dir="rtl" lang="ar" className="font-amiri mt-1 text-lg text-[#C9A227]/90">{arabic}</p>
        </div>
        <div className="rise mt-8 rounded-[26px] border border-[#C9A227]/35 bg-card p-6 sm:p-8 shadow-[var(--shadow-md)]" style={{ animationDelay: "120ms" }}>{children}</div>
      </section>
    </div>
  );
}
