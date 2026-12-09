import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Crescent } from "./crescent";

export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const lg = size === "lg";
  return (
    <span className="inline-flex items-center gap-3">
      <Crescent className={lg ? "h-14 w-14" : "h-9 w-9"} />
      <span className="flex flex-col leading-none">
        <span dir="rtl" lang="ar" className={"font-ruqaa text-[#FAF6EE] " + (lg ? "text-5xl" : "text-[28px]")}>مثل أجره</span>
        <span className={"mt-1 uppercase tracking-[0.28em] text-[#C9A227] font-medium " + (lg ? "text-xs" : "text-[10px]")}>Mithl Ajrih</span>
      </span>
    </span>
  );
}

const roles = [
  { href: "/", label: "Donor", id: "donor" },
  { href: "/charity", label: "Charity", id: "charity" },
  { href: "/restaurant", label: "Restaurant", id: "restaurant" },
];

function activeRole(loc: string) {
  if (loc.startsWith("/charity")) return "charity";
  if (loc.startsWith("/restaurant")) return "restaurant";
  return "donor";
}

export function Layout({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const active = activeRole(loc);
  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="night-sky border-b border-[#C9A227]/20 sticky top-0 z-30">
        <div className="mx-auto max-w-5xl px-5 py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Link href="/" data-testid="link-home" aria-label="Mithl Ajrih home"><Logo /></Link>
          <div className="flex items-center gap-3">
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#FAF6EE]/55">View as</span>
            <nav className="flex rounded-full border border-[#C9A227]/30 bg-white/5 p-1" aria-label="View as">
              {roles.map((r) => (
                <Link key={r.id} href={r.href} data-testid={"link-role-" + r.id}
                  aria-current={active === r.id ? "page" : undefined}
                  className={"rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-300 " + (active === r.id ? "bg-[#C9A227] text-[#0F1B2D] shadow-sm" : "text-[#FAF6EE]/75 hover:text-[#FAF6EE]")}>
                  {r.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[#C9A227]/20 bg-[#F3ECDD]">
        <div className="mx-auto max-w-5xl px-5 py-10 flex flex-col sm:flex-row gap-4 sm:items-center justify-between text-sm text-muted-foreground">
          <p>All charities and restaurants in this demo are fictional.</p>
          <div className="flex gap-6">
            <Link href="/" data-testid="link-footer-home" className="hover:text-foreground transition-colors">Today's needs</Link>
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
