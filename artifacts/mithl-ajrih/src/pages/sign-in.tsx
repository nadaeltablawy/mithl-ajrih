import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { HeartHandshake, ChefHat, Loader2 } from "lucide-react";
import { signIn, demoSignIn, type Account, type DemoInputRole } from "@workspace/api-client-react";
import { AuthCard, Field, TextInput, ErrorNote } from "@/components/portal";
import { GoldButton } from "@/components/layout";
import { useSession, useSessionSwap, dashboardFor } from "@/lib/session";
import { errorMessage } from "@/lib/app";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function SignIn() {
  usePageMeta("Sign in", "Sign in to your Mithl Ajrih charity or restaurant account.");
  const [, navigate] = useLocation();
  const swap = useSessionSwap();
  const s = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"" | "form" | DemoInputRole>("");
  const [error, setError] = useState("");

  const done = (a: Account) => { swap(a); navigate(dashboardFor(a)); };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setBusy("form"); setError("");
    try { done(await signIn({ email: email.trim(), password })); } catch (err) { setError(errorMessage(err)); } finally { setBusy(""); }
  };
  const demo = async (role: DemoInputRole) => {
    if (busy) return; setBusy(role); setError("");
    try { done(await demoSignIn({ role })); } catch (err) { setError(errorMessage(err)); } finally { setBusy(""); }
  };

  return (
    <AuthCard eyebrow="Charities & restaurants" title="Welcome back" arabic="أهلًا وسهلًا">
      {s.account && (
        <div className="mb-6 rounded-2xl bg-[#F3ECDD] px-4 py-3 text-sm" data-testid="text-already-signed-in">
          Signed in as <span className="font-semibold">{s.account.organizationName}</span>.{" "}
          <Link href={dashboardFor(s.account)} data-testid="link-current-dashboard" className="font-semibold text-[#8A6C0E] underline-offset-2 hover:underline">Go to my {s.account.role} dashboard</Link>
        </div>
      )}
      <p className="text-xs uppercase tracking-[0.22em] font-semibold text-[#8A6C0E]">Instant demo</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {([["charity", "Try as demo charity", HeartHandshake], ["restaurant", "Try as demo restaurant", ChefHat]] as const).map(([role, label, Icon]) => (
          <button key={role} type="button" onClick={() => demo(role)} disabled={!!busy} data-testid={"button-demo-" + role}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#C9A227]/40 bg-[#FBF5E4] px-4 py-3.5 text-sm font-semibold transition-all hover:-translate-y-0.5 hover:border-[#C9A227] disabled:opacity-50 disabled:pointer-events-none">
            {busy === role ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4 text-[#9A7B14]" />} {label}
          </button>
        ))}
      </div>
      <div className="my-7 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-[#C9A227]/25" />or with email<span className="h-px flex-1 bg-[#C9A227]/25" /></div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email"><TextInput type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-email" /></Field>
        <Field label="Password"><TextInput type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="input-password" /></Field>
        {error && <ErrorNote message={error} />}
        <GoldButton type="submit" disabled={!!busy} className="w-full" data-testid="button-sign-in">{busy === "form" && <Loader2 className="h-4 w-4 animate-spin" />} Sign in</GoldButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">New here? <Link href="/sign-up" data-testid="link-to-sign-up" className="font-semibold text-[#8A6C0E] hover:underline">Create an account</Link></p>
      <p className="mt-2 text-center text-xs text-muted-foreground">Donors never need an account. <Link href="/give" data-testid="link-signin-give" className="underline">Give iftar</Link></p>
    </AuthCard>
  );
}
