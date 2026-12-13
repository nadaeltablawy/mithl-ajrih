import { useState, type ReactNode } from "react";
import { signOut } from "@workspace/api-client-react";
import { useSession, useSessionSwap } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { LogOut } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { Crescent } from "./crescent";

export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const lg = size === "lg";
  return (
    <span className="inline-flex items-center gap-3">
      <Crescent className={lg ? "h-14 w-14" : "h-8 w-8 sm:h-9 sm:w-9"} />
      <span className="flex flex-col">
        <span dir="rtl" lang="ar" className={"font-logo-arabic py-0.5 font-semibold leading-[1.55] text-[#FAF6EE] " + (lg ? "text-5xl" : "text-[22px] sm:text-[28px]")}>مثلُ أجرِه</span>
        <span className={"mt-1 hidden sm:block uppercase tracking-[0.28em] text-[#C9A227] font-medium " + (lg ? "text-xs" : "text-[10px]")}>Mithl Ajrih</span>
      </span>
    </span>
  );
}

export const ROLE_COLORS = {
  donor: { bg: "#C9A227", fg: "#0F1B2D", label: "Donor" },
  charity: { bg: "#2E7D74", fg: "#FAF6EE", label: "Charity" },
  restaurant: { bg: "#B5533C", fg: "#FAF6EE", label: "Restaurant" },
} as const;
export type Space = keyof typeof ROLE_COLORS;

export function RoleTag({ space, children, testId }: { space: Space; children?: ReactNode; testId?: string }) {
  const c = ROLE_COLORS[space];
  return <span data-testid={testId ?? "tag-role-" + space} className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ background: c.bg, color: c.fg }}>{children ?? c.label}</span>;
}

function spaceOf(loc: string, search: string): Space | "start" | "auth" {
  if (loc === "/") return "start";
  if (loc.startsWith("/charity")) return "charity";
  if (loc.startsWith("/restaurant")) return "restaurant";
  if (loc.startsWith("/sign")) {
    const r = new URLSearchParams(search).get("role");
    return r === "charity" || r === "restaurant" ? r : "auth";
  }
  return "donor";
}

const pill = "rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors";
const quiet = pill + " text-[#FAF6EE]/75 hover:text-[#FAF6EE]";
const outline = pill + " border border-[#C9A227]/50 text-[#C9A227] hover:bg-[#C9A227]/10 disabled:opacity-50";

function SwitchRole() {
  const s = useSession();
  const swap = useSessionSwap();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    if (s.account) { setBusy(true); try { await signOut(); } catch { /* still leave */ } swap(null); setBusy(false); }
    navigate("/");
  };
  return <button type="button" onClick={go} disabled={busy} data-testid="button-switch-role" className={outline}>{busy ? "Leaving…" : "Switch role"}</button>;
}

function SignOutButton() {
  const s = useSession();
  const swap = useSessionSwap();
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  if (!s.account) return null;
  const out = async () => {
    setBusy(true);
    try { await signOut(); swap(null); toast({ title: "Signed out", description: "See you before Maghrib." }); }
    catch { toast({ title: "Couldn't sign out", description: "Please try again.", variant: "destructive" }); }
    finally { setBusy(false); }
  };
  const demoAccount = s.account.email.endsWith(".demo");
  const signOutLabel = demoAccount ? "Sign out of demo" : `Sign out of ${s.account.organizationName}`;
  return <button onClick={out} disabled={busy} data-testid="button-sign-out" aria-label={busy ? "Signing out" : signOutLabel} title={busy ? "Signing out" : signOutLabel} className={quiet + " px-2 sm:px-3 disabled:opacity-50"}>
    <LogOut aria-hidden="true" className="h-4 w-4 sm:hidden" />
    <span className="hidden sm:inline">{busy ? "Signing out" : "Sign out"}</span>
  </button>;
}

export function Layout({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const search = useSearch();
  const space = spaceOf(loc, search);
  return (
    <div className="min-h-[100dvh] flex flex-col bg-background overflow-x-clip">
      <header className="night-sky border-b border-[#C9A227]/20 sticky top-0 z-30">
        {space !== "start" && space !== "auth" && <div className="h-[3px]" style={{ background: ROLE_COLORS[space].bg }} />}
        <div className="mx-auto max-w-5xl px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link href="/" data-testid="link-home" aria-label="Mithl Ajrih home" className="shrink-0"><Logo /></Link>
            {space !== "start" && space !== "auth" && <RoleTag space={space} />}
          </div>
          <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Main">
            {(space === "start" || space === "donor") && <Link href="/about" data-testid="link-about" className={quiet}>About</Link>}
            {(space === "charity" || space === "restaurant") && <SignOutButton />}
            {space !== "start" && <SwitchRole />}
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[#C9A227]/20 bg-[#F3ECDD]">
        <div className="mx-auto max-w-5xl px-5 py-10 flex flex-col sm:flex-row gap-4 sm:items-center justify-between text-sm text-muted-foreground">
          <p>Sample charities and restaurants are fictional. Real organizations can sign up.</p>
          <div className="flex gap-6">
            <Link href="/give" data-testid="link-footer-home" className="hover:text-foreground transition-colors">Today's needs</Link>
            <Link href="/about" data-testid="link-footer-about" className="hover:text-foreground transition-colors">About</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function GoldButton({ children, className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest}
      className={"inline-flex items-center justify-center gap-2 rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D] shadow-[0_8px_24px_-12px_rgba(201,162,39,.8)] transition-all duration-200 hover:bg-[#D4AF3A] hover:-translate-y-0.5 active:translate-y-0 active:scale-[.98] disabled:opacity-45 disabled:pointer-events-none disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 " + className}>
      {children}
    </button>
  );
}

export function GhostButton({ children, className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest}
      className={"inline-flex items-center justify-center gap-2 rounded-full border border-[#C9A227]/50 px-6 py-3 text-sm font-semibold text-[#1C2433] transition-all duration-200 hover:bg-[#C9A227]/10 active:scale-[.98] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] " + className}>
      {children}
    </button>
  );
}
