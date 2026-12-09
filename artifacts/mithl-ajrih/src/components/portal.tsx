import { useState, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Link } from "wouter";
import { BadgeCheck, Hourglass, RefreshCw, AlertCircle, ArrowRight, LogOut, Loader2 } from "lucide-react";
import { signOut, type AccountRole } from "@workspace/api-client-react";
import { Crescent, Star } from "./crescent";
import { useSession, useSessionSwap, dashboardFor } from "@/lib/session";
import { errorStatus } from "@/lib/app";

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

const goldLink = "inline-flex items-center justify-center gap-2 rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D] transition-transform hover:-translate-y-0.5";
const ghostLink = "inline-flex items-center justify-center gap-2 rounded-full border border-[#C9A227]/50 px-6 py-3 text-sm font-semibold text-[#FAF6EE] hover:bg-[#C9A227]/10";

const roleCopy: Record<AccountRole, { eyebrow: string; title: string; arabic: string; body: string }> = {
  charity: { eyebrow: "For charities", title: "Post today's iftar need", arabic: "وما تُنفقوا من خير", body: "Tell donors how many meals you need tonight, pick a neighborhood kitchen with room left, and watch every meal get funded, cooked and delivered before Maghrib." },
  restaurant: { eyebrow: "For restaurants", title: "Cook iftar for your neighbors", arabic: "طعام الواحد يكفي الاثنين", body: "Set your iftar meal, price and daily capacity. Charities book you, donors fund the meals, and you cook only once an order is fully paid." },
};

/** Guards a role dashboard: friendly entry for logged-out visitors, clear sign-out/redirect for the wrong role. */
export function RoleGate({ role, children }: { role: AccountRole; children: ReactNode }) {
  const s = useSession();
  const swap = useSessionSwap();
  const [signingOut, setSigningOut] = useState(false);
  if (s.isLoading) return <DashboardSkeleton />;
  if (s.isError && errorStatus(s.error) !== 401) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message="We couldn't check your session." onRetry={() => s.refetch()} /></div>;
  const c = roleCopy[role];
  if (!s.account) return (
    <NightPanel eyebrow={c.eyebrow} title={c.title} arabic={c.arabic}>
      <p>{c.body}</p>
      <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
        <Link href={"/sign-up?role=" + role} data-testid={"link-signup-" + role} className={goldLink}>Create a {role} account <ArrowRight className="h-4 w-4" /></Link>
        <Link href="/sign-in" data-testid={"link-signin-" + role} className={ghostLink}>Sign in</Link>
      </div>
      <p className="mt-6 text-xs text-[#FAF6EE]/55">Just looking? The sign-in page has an instant demo {role} account.</p>
    </NightPanel>
  );
  if (s.account.role !== role) {
    const handleSignOut = async () => {
      if (signingOut) return;
      setSigningOut(true);
      try {
        await signOut();
        swap(null);
      } finally {
        setSigningOut(false);
      }
    };
    return (
      <NightPanel eyebrow={c.eyebrow} title={"This page is for " + role + " accounts"}>
        <p data-testid="text-wrong-role">You're signed in as a {s.account.role}. Sign out to use the {role} side.</p>
        <p className="mt-2 text-xs text-[#FAF6EE]/60">Currently signed in as <span className="text-[#C9A227] font-medium">{s.account.organizationName}</span>.</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button type="button" onClick={handleSignOut} disabled={signingOut} data-testid="button-wrong-role-signout" className={goldLink + " disabled:opacity-50"}>
            {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />} Sign out
          </button>
          <Link href={dashboardFor(s.account)} data-testid="link-own-dashboard" className={ghostLink}>Go to my {s.account.role} dashboard <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </NightPanel>
    );
  }
  return <>{children}</>;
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
