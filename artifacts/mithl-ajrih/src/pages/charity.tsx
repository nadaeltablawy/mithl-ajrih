import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Clock, ChefHat, CheckCheck, ArrowUpRight, Soup, Plus, Sparkles, Hourglass, ListChecks } from "lucide-react";
import {
  useGetCharityDashboard, getGetCharityDashboardQueryKey, useListAvailableRestaurants, getListAvailableRestaurantsQueryKey,
  getListNeedsQueryKey, getGetAccountQueryKey, postNeed, confirmReceived, cancelNeed, signOut, demoSignIn, type IftarNeed, type Kitchen,
} from "@workspace/api-client-react";
import { RoleGate, SpaceBanner, SpaceTag, Tabs, VerifiedBadge, Field, TextInput, TextArea, ErrorNote, DashboardSkeleton, Skel } from "@/components/portal";
import { DeliverySummary, StagePill, Progress } from "@/components/order-bits";
import { GoldButton, GhostButton } from "@/components/layout";
import { Reflection } from "@/components/reflection";
import { egp, errorMessage, errorStatus, mealPriceUnitLabel } from "@/lib/app";
import { useSessionSwap } from "@/lib/session";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function CharityPage() {
  usePageMeta("Charity dashboard", "Post today's iftar need and follow every meal to your table.");
  return <RoleGate role="charity"><Dashboard /></RoleGate>;
}

type DashData = { needs: IftarNeed[] };

function Dashboard() {
  const qc = useQueryClient();
  const search = useSearch();
  const focusId = Number(new URLSearchParams(search).get("focus") || 0) || null;
  const [tab, setTab] = useState<"needs" | "post">("needs");
  const dash = useGetCharityDashboard({ query: { queryKey: getGetCharityDashboardQueryKey(), refetchInterval: 20000 } });
  useEffect(() => { if (errorStatus(dash.error) === 401 || errorStatus(dash.error) === 403) qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); }, [dash.error, qc]);
  if (dash.isLoading) return <DashboardSkeleton />;
  if (dash.isError || !dash.data) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message={errorMessage(dash.error)} onRetry={() => dash.refetch()} /></div>;
  const { account, needs } = dash.data;
  return (
    <div className="overflow-x-clip">
      <SpaceBanner role="charity">
        <div className="flex flex-wrap items-center gap-2">
          <SpaceTag role="charity">Charity · <span data-testid="text-org-name" className="ml-1">{account.organizationName}</span></SpaceTag>
          <span className="rounded-full bg-[#FAF6EE] p-0.5"><VerifiedBadge verified={account.verified} /></span>
        </div>
        <p className="mt-3 text-sm text-[#FAF6EE]/70">{account.neighborhood} · {needs.length} need{needs.length === 1 ? "" : "s"} today</p>
        {!account.verified && <p className="mt-2 max-w-lg text-sm text-[#FAF6EE]/70">You can post needs now. They appear to donors once your charity is verified.</p>}
      </SpaceBanner>
      <div className="mx-auto max-w-3xl px-5">
        <Reflection
          className="mt-3"
          compact
          arabic="أطعِموا الجائعَ، وعودوا المريضَ، وفُكُّوا العانيَ"
          ornament="hadith"
          english="Feed the hungry, visit the sick, and free the captive."
          source="رواه البخاري"
        />
      </div>
      <div className="mx-auto max-w-3xl px-5 py-8 space-y-6">
        <Tabs color="#2E7D74" value={tab} onChange={(v) => setTab(v as "needs" | "post")} tabs={[
          { id: "needs", label: <><ListChecks className="h-4 w-4" /> My needs</>, testId: "tab-my-needs" },
          { id: "post", label: <><Plus className="h-4 w-4" /> Post a need</>, testId: "tab-post-need" },
        ]} />
        {tab === "post" ? <PostForm neighborhood={account.neighborhood} isDemo={account.email === "charity@mithlajrih.demo"} onDone={() => setTab("needs")} /> : (
          <section className="space-y-4">
            {needs.length === 0 ? (
              <div className="rounded-[26px] border border-dashed border-[#2E7D74]/40 bg-[#FBF5E4] p-8 text-center" data-testid="empty-needs">
                <Soup className="mx-auto h-8 w-8 text-[#2E7D74]" />
                <p className="mt-3 font-semibold">No needs posted yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Post today's iftar need. Once a kitchen accepts, donors start funding.</p>
                <GoldButton onClick={() => setTab("post")} className="mt-5" data-testid="button-empty-post"><Plus className="h-4 w-4" /> Post a need</GoldButton>
              </div>
            ) : needs.map((n, i) => <NeedRow key={n.id} need={n} index={i} focused={focusId === n.id} />)}
          </section>
        )}
      </div>
    </div>
  );
}

function NeedRow({ need, index, focused }: { need: IftarNeed; index: number; focused?: boolean }) {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const swap = useSessionSwap();
  const [busy, setBusy] = useState("");
  const [askCancel, setAskCancel] = useState(false);
  const [err, setErr] = useState("");
  const patch = (u: IftarNeed) => qc.setQueryData(getGetCharityDashboardQueryKey(), (old: DashData | undefined) => old ? { ...old, needs: old.needs.map((x) => x.id === u.id ? u : x) } : old);
  const run = async (kind: string, fn: () => Promise<IftarNeed>) => {
    if (busy) return; setBusy(kind); setErr("");
    try { patch(await fn()); qc.invalidateQueries({ queryKey: getListNeedsQueryKey() }); qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() }); setAskCancel(false); }
    catch (e) { setErr(errorMessage(e)); qc.invalidateQueries({ queryKey: getGetCharityDashboardQueryKey() }); } finally { setBusy(""); }
  };
  const openDonorTimeline = async () => {
    if (busy || !need.trackingToken) return;
    setBusy("timeline");
    try { await signOut(); } catch { /* still navigate */ }
    swap(null);
    setBusy("");
    navigate("/track/" + need.trackingToken);
  };
  const continueAsRestaurant = async () => {
    if (busy) return;
    setBusy("restaurant");
    setErr("");
    try {
      const account = await demoSignIn({ role: "restaurant", needId: need.id });
      swap(account);
      navigate(`/restaurant?tab=requests&focus=${need.id}`);
    } catch (error) {
      setErr(errorMessage(error));
    } finally {
      setBusy("");
    }
  };
  const canCancel = need.status === "awaiting restaurant" || (need.status === "open" && need.mealsFunded === 0);
  const inactive = need.status === "declined" || need.status === "cancelled" || need.status === "not funded";
  return (
    <article className={"rise rounded-[24px] border bg-card p-5 shadow-[var(--shadow)] " + (focused || need.isVisitorDemo ? "border-2 border-[#C9A227] shadow-[var(--shadow-md)]" : inactive ? "border-[#C9A227]/15 opacity-75" : "border-[#C9A227]/30")} style={{ animationDelay: index * 70 + "ms" }} data-testid={"card-my-need-" + need.id}>
      {need.isVisitorDemo && (
        <div className="mb-2.5">
          <span data-testid={"badge-visitor-demo-" + need.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A227] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F1B2D]">
            <Sparkles className="h-3 w-3" /> Your demo request {need.referenceCode}
          </span>
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {need.mealName}
            {!need.isVisitorDemo && <span className="ml-2 text-xs font-medium tabular-nums text-muted-foreground" data-testid={"text-ref-" + need.id}>{need.referenceCode}</span>}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground"><ChefHat className="h-3.5 w-3.5 text-[#9A7B14]" />{need.restaurantName} · {egp(need.pricePerMeal)} / {mealPriceUnitLabel(need.mealName)}</p>
        </div>
        <StagePill need={need} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{need.deliveryPlace}</span>
        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{need.deliveryTime}</span>
        <span className="flex items-center gap-1.5"><Hourglass className="h-3.5 w-3.5" />{need.status === "awaiting restaurant" ? "Funding starts after acceptance" : need.fundingClosed ? "Funding closed" : need.demoMode ? "Funding closes " + need.fundingClosesAt : "Funding closes at " + need.fundingClosesAt}</span>
      </div>
      {need.status === "awaiting restaurant" && <p className="mt-3 rounded-2xl bg-[#FBF5E4] px-4 py-2.5 text-sm">Waiting for {need.restaurantName} to accept</p>}
      {need.isVisitorDemo && need.demoMode && need.status === "awaiting restaurant" && (
        <GoldButton
          type="button"
          onClick={continueAsRestaurant}
          disabled={!!busy}
          className="mt-3"
          data-testid={"button-continue-restaurant-" + need.id}
        >
          {busy === "restaurant" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUpRight className="h-4 w-4" />}
          Continue as restaurant →
        </GoldButton>
      )}
      {need.status === "declined" && <p className="mt-3 rounded-2xl bg-[#F3ECDD] px-4 py-2.5 text-sm" data-testid={"text-decline-" + need.id}>{need.restaurantName} declined{need.declineReason ? ": " + need.declineReason : "."} You can post again with another kitchen.</p>}
      {need.mealsToCook != null && need.mealsToCook < need.mealsTarget && need.status !== "not funded" && need.status !== "delivered" && <p className="mt-3 text-sm text-[#8A6C0E]">Funding closed early — {need.mealsToCook} meals will be cooked.</p>}
      {need.note && need.status !== "awaiting restaurant" && need.note !== "Demo request — accept this to begin the judges' journey" && <p className="mt-2 text-sm italic">{need.note}</p>}
      {need.status !== "awaiting restaurant" && need.status !== "declined" && need.status !== "cancelled" && <div className="mt-4"><Progress need={need} />{need.status === "delivered" && <DeliverySummary need={need} />}</div>}
      {need.photoUrl && <a href={need.photoUrl} target="_blank" rel="noreferrer" aria-label="Open delivery photo full size" className="mt-4 block w-fit max-w-full">
        <img src={need.photoUrl} alt="Delivery proof" loading="lazy" data-testid={"img-photo-" + need.id} className="max-h-[220px] max-w-full rounded-2xl border border-[#C9A227]/25 object-contain" />
      </a>}
      {need.photoIsSample && <p className="mt-1.5 text-xs text-muted-foreground">Sample photo (demo)</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {need.trackingToken ? <Link href={"/track/" + need.trackingToken} data-testid={"link-track-" + need.id} className="inline-flex items-center gap-1 text-sm font-semibold text-[#8A6C0E] hover:underline">Public timeline <ArrowUpRight className="h-3.5 w-3.5" /></Link> : <span />}
        <div className="flex flex-wrap items-center gap-2">
          {canCancel && !askCancel && <GhostButton onClick={() => setAskCancel(true)} className="px-5 py-2.5" data-testid={"button-cancel-" + need.id}>Cancel need</GhostButton>}
          {canCancel && askCancel && (
            <>
              <GhostButton onClick={() => setAskCancel(false)} className="px-4 py-2.5">Keep it</GhostButton>
              <button onClick={() => run("cancel", () => cancelNeed(need.id))} disabled={!!busy} data-testid={"button-confirm-cancel-" + need.id} className="inline-flex items-center gap-2 rounded-full bg-destructive px-5 py-2.5 text-sm font-semibold text-[#FAF6EE] disabled:opacity-50">{busy === "cancel" && <Loader2 className="h-4 w-4 animate-spin" />} Yes, cancel</button>
            </>
          )}
          {need.status === "delivered" && !need.receivedAt && (
            <GoldButton onClick={() => run("confirm", () => confirmReceived(need.id))} disabled={!!busy} className="px-5 py-2.5" data-testid={"button-confirm-" + need.id}>{busy === "confirm" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />} Confirm received</GoldButton>
          )}
          {need.receivedAt && (
            <>
              <span className="text-sm font-semibold text-[#8A6C0E]">Received. <span dir="rtl" lang="ar" className="font-amiri">الحمد لله</span></span>
              {need.trackingToken && (
                <GoldButton type="button" onClick={openDonorTimeline} disabled={!!busy} className="px-5 py-2.5" data-testid={"button-see-timeline-" + need.id}>
                  {busy === "timeline" && <Loader2 className="h-4 w-4 animate-spin" />} See the donor's timeline →
                </GoldButton>
              )}
            </>
          )}
        </div>
      </div>
      {err && <div className="mt-3"><ErrorNote message={err} /></div>}
    </article>
  );
}

const NEAR: Record<string, string[]> = {
  shubra: ["ain shams", "heliopolis", "downtown", "imbaba"],
  imbaba: ["mohandessin", "zamalek", "shubra", "dokki"],
  "ain shams": ["heliopolis", "nasr city", "shubra"],
  "sayeda zeinab": ["downtown", "garden city", "old cairo", "maadi"],
  heliopolis: ["nasr city", "ain shams", "shubra"],
  maadi: ["old cairo", "sayeda zeinab", "garden city"],
  zamalek: ["dokki", "mohandessin", "downtown", "imbaba"],
  "nasr city": ["heliopolis", "ain shams"],
  dokki: ["mohandessin", "zamalek", "giza", "imbaba"],
  mohandessin: ["dokki", "imbaba", "zamalek"],
  downtown: ["sayeda zeinab", "zamalek", "garden city", "shubra"],
};
const norm = (s: string) => s.toLowerCase().trim();
function proximity(a: string, b: string) {
  const x = norm(a), y = norm(b);
  if (x === y || x.includes(y) || y.includes(x)) return 0;
  const key = Object.keys(NEAR).find((k) => x.includes(k));
  const list = key ? NEAR[key] : [];
  const i = list.findIndex((n) => y.includes(n));
  return i === -1 ? 99 : 1 + i;
}
function suggest(kitchens: Kitchen[], hood: string, need: number) {
  const usable = kitchens.filter((k) => k.meals.length > 0 && k.remainingCapacity > 0);
  const ranked = [...usable].sort((a, b) => {
    const ea = a.remainingCapacity >= need ? 0 : 1, eb = b.remainingCapacity >= need ? 0 : 1;
    return ea - eb || proximity(hood, a.neighborhood) - proximity(hood, b.neighborhood) || b.remainingCapacity - a.remainingCapacity;
  });
  return ranked[0];
}

function PostForm({ neighborhood, isDemo, onDone }: { neighborhood: string; isDemo: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const rest = useListAvailableRestaurants({ query: { queryKey: getListAvailableRestaurantsQueryKey(), refetchInterval: 20000 } });
  const [restaurantId, setRestaurantId] = useState<number | null>(null);
  const [mealId, setMealId] = useState<number | null>(null);
  const [meals, setMeals] = useState("50");
  const [place, setPlace] = useState("");
  const [time, setTime] = useState(() => {
    if (!isDemo) return "16:30";
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const h = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
    const m = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
    const target = new Date(Date.UTC(2000, 0, 1, h, m + 240));
    return `${String(target.getUTCHours()).padStart(2, "0")}:${String(target.getUTCMinutes()).padStart(2, "0")}`;
  });
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const kitchens = useMemo(() => (rest.data ?? []).filter((k) => k.meals.length > 0), [rest.data]);
  const suggested = useMemo(() => suggest(kitchens, neighborhood, 50), [kitchens, neighborhood]);
  useEffect(() => {
    if (restaurantId == null && suggested) { setRestaurantId(suggested.id); setMealId(suggested.meals[0]?.id ?? null); }
  }, [suggested, restaurantId]);
  const k = kitchens.find((x) => x.id === restaurantId);
  const meal = k?.meals.find((x) => x.id === mealId);
  const m = Math.floor(Number(meals) || 0);

  const pickKitchen = (id: number) => { setRestaurantId(id); const kk = kitchens.find((x) => x.id === id); setMealId(kk?.meals[0]?.id ?? null); setErr(""); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (!k) return setErr("Choose a restaurant.");
    if (!meal) return setErr("Choose a meal option.");
    if (m < 1) return setErr("Enter at least 1 meal.");
    if (m > k.remainingCapacity) return setErr(k.name + " has room for " + k.remainingCapacity + " more meals today.");
    if (place.trim().length < 3) return setErr("Add a delivery place.");
    if (isDemo) {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
      const nowMinutes = Number(parts.find((part) => part.type === "hour")?.value ?? 0) * 60 + Number(parts.find((part) => part.type === "minute")?.value ?? 0);
      const [hour, minute] = time.split(":").map(Number);
      const requested = hour * 60 + minute;
      const ahead = (requested - nowMinutes + 1440) % 1440;
      if (ahead < 120) return setErr("Demo delivery must be at least 2 hours from now. Choose a later time.");
    } else if (!/^(0[2-9]|1[0-6]):[0-5][0-9]$/.test(time)) {
      return setErr("Delivery must be before Maghrib (by 16:59).");
    }
    setBusy(true); setErr("");
    try {
      await postNeed({ restaurantId: k.id, mealOptionId: meal.id, meals: m, deliveryPlace: place.trim(), deliveryTime: time, note: note.trim() });
      qc.invalidateQueries({ queryKey: getGetCharityDashboardQueryKey() });
      qc.invalidateQueries({ queryKey: getListNeedsQueryKey() });
      qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() });
      onDone();
    } catch (e2) {
      setErr(errorMessage(e2));
      if (errorStatus(e2) === 409) qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() });
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="rise rounded-[26px] border border-[#C9A227]/40 bg-card p-6 shadow-[var(--shadow-md)] space-y-5" data-testid="form-post-need">
      <div>
        <h2 className="text-xl font-semibold">Post a new iftar need</h2>
        <p className="mt-1 text-sm text-muted-foreground">The kitchen accepts first, then donors can fund it.</p>
      </div>
      {rest.isLoading ? <Skel className="h-24" /> : rest.isError ? <ErrorNote message="Couldn't load kitchens." onRetry={() => rest.refetch()} /> : kitchens.length === 0 ? (
        <p className="rounded-2xl bg-[#F3ECDD] px-4 py-3 text-sm" data-testid="empty-kitchens">Every kitchen is fully booked for today. Check back soon.</p>
      ) : (
        <>
          {suggested && restaurantId === suggested.id && (
            <div className="flex items-start gap-3 rounded-2xl night-sky px-4 py-3 text-[#FAF6EE]" data-testid="banner-suggested">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" />
              <div className="text-sm">
                <p className="font-semibold"><span className="mr-2 rounded-full bg-[#C9A227] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#0F1B2D]">Suggested for you</span>{suggested.name}</p>
                <p className="mt-1 text-[#FAF6EE]/70">Near {suggested.neighborhood} · {suggested.remainingCapacity} meals free today{suggested.minPrice != null ? " · from " + suggested.minPrice + " EGP/meal" : ""}</p>
              </div>
            </div>
          )}
          <div>
            <p className="text-sm font-medium">Restaurant</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {kitchens.map((x) => (
                <button type="button" key={x.id} onClick={() => pickKitchen(x.id)} data-testid={"button-kitchen-" + x.id} aria-pressed={x.id === restaurantId}
                  className={"rounded-2xl border px-4 py-3 text-left transition-all " + (x.id === restaurantId ? "border-[#C9A227] bg-[#FBF5E4] shadow-[var(--shadow)]" : "border-[#C9A227]/25 hover:border-[#C9A227]/60")}>
                  <p className="text-sm font-semibold">{x.name}{suggested?.id === x.id && <span className="ml-1.5 text-[10px] uppercase tracking-wider text-[#8A6C0E]">Suggested</span>}</p>
                  <p className="text-xs text-muted-foreground">{x.neighborhood} · {x.remainingCapacity} left{x.minPrice != null ? " · from " + x.minPrice + " EGP" : ""}</p>
                </button>
              ))}
            </div>
          </div>
          {k && (
            <div>
              <p className="text-sm font-medium">Meal option</p>
              <div className="mt-2 space-y-2">
                {k.meals.map((o) => (
                  <button type="button" key={o.id} onClick={() => setMealId(o.id)} data-testid={"button-meal-option-" + o.id} aria-pressed={o.id === mealId}
                    className={"flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all " + (o.id === mealId ? "border-[#C9A227] bg-[#FBF5E4]" : "border-[#C9A227]/25 hover:border-[#C9A227]/60")}>
                    {o.photoUrl ? <img src={o.photoUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#0F1B2D]"><Soup className="h-5 w-5 text-[#C9A227]" /></span>}
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{o.name}</span><span className="block text-xs text-muted-foreground">{o.description}</span></span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{egp(o.pricePerMeal)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Meals" hint={k ? "Up to " + k.remainingCapacity + " today" : undefined}>
          <TextInput type="number" inputMode="numeric" min={1} max={k?.remainingCapacity} value={meals} onChange={(e) => setMeals(e.target.value)} data-testid="input-meals" />
        </Field>
        <Field label="Delivery time" hint={isDemo ? "Demo mode: choose any time at least 2 hours ahead." : "Before Maghrib."}><TextInput type="time" max={isDemo ? undefined : "16:59"} value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-time" /></Field>
      </div>
      <Field label="Delivery place"><TextInput value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Shubra shelter, Street 12" maxLength={200} data-testid="input-place" /></Field>
      <Field label="Short note (optional)"><TextArea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Families at Shubra shelter" maxLength={500} data-testid="input-note" /></Field>
      <div className="flex items-baseline justify-between rounded-2xl bg-[#FBF5E4] px-4 py-3" data-testid="text-total">
        <span className="text-sm text-muted-foreground">{meal ? egp(meal.pricePerMeal) + " × " + m : "Total needed"}</span>
        <span className="text-lg font-semibold tabular-nums">{meal ? egp(meal.pricePerMeal * m) : "—"}</span>
      </div>
      {err && <ErrorNote message={err} />}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <GhostButton type="button" onClick={onDone}>Cancel</GhostButton>
        <GoldButton type="submit" disabled={busy || kitchens.length === 0} data-testid="button-post-need">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Send to restaurant</GoldButton>
      </div>
    </form>
  );
}
