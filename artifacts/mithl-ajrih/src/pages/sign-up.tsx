import { useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { HeartHandshake, ChefHat, Loader2 } from "lucide-react";
import { signUp, type SignupInputRole } from "@workspace/api-client-react";
import { AuthCard, Field, TextInput, ErrorNote } from "@/components/portal";
import { GoldButton } from "@/components/layout";
import { useSessionSwap, dashboardFor } from "@/lib/session";
import { errorMessage } from "@/lib/app";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function SignUp() {
  usePageMeta("Create an account", "Charities and restaurants in Cairo can join Mithl Ajrih to coordinate donor-funded iftar meals.");
  const search = useSearch();
  const [, navigate] = useLocation();
  const swap = useSessionSwap();
  const [role, setRole] = useState<SignupInputRole>(new URLSearchParams(search).get("role") === "restaurant" ? "restaurant" : "charity");
  const [f, setF] = useState({ organizationName: "", contactPerson: "", email: "", password: "", phone: "", neighborhood: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    const v: Record<string, string> = {};
    if (f.organizationName.trim().length < 2) v.organizationName = "At least 2 characters.";
    if (f.contactPerson.trim().length < 2) v.contactPerson = "At least 2 characters.";
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) v.email = "Enter a valid email.";
    if (f.password.length < 10) v.password = "Use at least 10 characters.";
    if (f.neighborhood.trim().length < 2) v.neighborhood = "Which part of Cairo?";
    setErrs(v); if (Object.keys(v).length) return;
    setBusy(true); setError("");
    try {
      const a = await signUp({ role, organizationName: f.organizationName.trim(), contactPerson: f.contactPerson.trim(), email: f.email.trim(), password: f.password, neighborhood: f.neighborhood.trim(), ...(f.phone.trim() ? { phone: f.phone.trim() } : {}) });
      swap(a); navigate(dashboardFor(a));
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <AuthCard eyebrow="Join Mithl Ajrih" title="Create an account" arabic="بارك الله فيكم">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
          {([["charity", "I'm a charity", HeartHandshake], ["restaurant", "I'm a restaurant", ChefHat]] as const).map(([r, label, Icon]) => (
            <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} data-testid={"button-role-" + r}
              className={"flex flex-col items-center gap-2 rounded-2xl border px-3 py-4 text-sm font-semibold transition-all " + (role === r ? "border-[#C9A227] bg-[#FBF5E4] shadow-[var(--shadow)]" : "border-[#C9A227]/25 text-muted-foreground hover:border-[#C9A227]/60")}>
              <Icon className={"h-5 w-5 " + (role === r ? "text-[#9A7B14]" : "")} /> {label}
            </button>
          ))}
        </div>
        <Field label={role === "charity" ? "Charity name" : "Restaurant name"} error={errs.organizationName}><TextInput value={f.organizationName} onChange={set("organizationName")} maxLength={120} data-testid="input-organization" /></Field>
        <Field label="Contact person" error={errs.contactPerson}><TextInput value={f.contactPerson} onChange={set("contactPerson")} maxLength={100} autoComplete="name" data-testid="input-contact" /></Field>
        <Field label="Email" error={errs.email}><TextInput type="email" value={f.email} onChange={set("email")} autoComplete="email" data-testid="input-email" /></Field>
        <Field label="Password" error={errs.password} hint="At least 10 characters."><TextInput type="password" value={f.password} onChange={set("password")} autoComplete="new-password" maxLength={128} data-testid="input-password" /></Field>
        <Field label="Phone (optional)" hint="Kept private, never shown to donors."><TextInput type="tel" value={f.phone} onChange={set("phone")} maxLength={30} data-testid="input-phone" /></Field>
        <Field label="Neighborhood" error={errs.neighborhood}><TextInput value={f.neighborhood} onChange={set("neighborhood")} placeholder="Shubra, Sayeda Zeinab, Imbaba..." maxLength={100} data-testid="input-neighborhood" /></Field>
        {error && <ErrorNote message={error} />}
        <GoldButton type="submit" disabled={busy} className="w-full" data-testid="button-sign-up">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Create account</GoldButton>
        {role === "charity" && <p className="text-xs text-center text-muted-foreground">New charities show "Pending verification" until approved. During this demo, sign-ups are approved right away.</p>}
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">Already have an account? <Link href="/sign-in" data-testid="link-to-sign-in" className="font-semibold text-[#8A6C0E] hover:underline">Sign in</Link></p>
    </AuthCard>
  );
}
