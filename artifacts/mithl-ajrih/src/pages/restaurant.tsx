import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Clock, Flame, Camera, ArrowUpRight, ClipboardList, Save, Check, X, Inbox, Lock, Sparkles } from "lucide-react";
import {
  useGetRestaurantDashboard, getGetRestaurantDashboardQueryKey, getGetAccountQueryKey, getListAvailableRestaurantsQueryKey, getListNeedsQueryKey,
  updateKitchen, acceptOrder, declineOrder, closeFundingEarly, startCooking, markDelivered, requestUploadUrl, switchDemoRestaurant, signOut, demoSignIn,
  type IftarNeed, type Kitchen, type UploadInputContentType,
} from "@workspace/api-client-react";
import { isDemoNeed } from "@workspace/api-zod/demo";
import { RoleGate, SpaceBanner, SpaceTag, Tabs, Field, TextInput, ErrorNote, DashboardSkeleton } from "@/components/portal";
import { DeliverySummary, StagePill, Progress } from "@/components/order-bits";
import { GoldButton, GhostButton } from "@/components/layout";
import { MenuEditor, blankMeal, draftFrom, toInputs, type MealDraft } from "@/components/menu-editor";
import { egp, errorMessage, errorStatus, mealPriceUnitLabel, mealUnitLabel, peopleLabel } from "@/lib/app";
import { useSessionSwap } from "@/lib/session";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function RestaurantPage() {
  usePageMeta("Restaurant dashboard", "Manage your iftar kitchen and today's donor-funded orders.");
  return <RoleGate role="restaurant"><Dashboard /></RoleGate>;
}

const ACTIVE = ["open", "fully funded", "ready to cook", "cooking", "delivered"];

type RTab = "requests" | "orders" | "kitchen";

function Dashboard() {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const search = useSearch();
  const swap = useSessionSwap();
  const params = new URLSearchParams(search);
  const requestedTab = params.get("tab") as RTab | null;
  const focusId = Number(params.get("focus") || 0) || null;
  const [tab, setTab] = useState<RTab>(requestedTab === "orders" || requestedTab === "requests" || requestedTab === "kitchen" ? requestedTab : "orders");
  const [acceptedBanner, setAcceptedBanner] = useState<IftarNeed | null>(null);
  const [deliveredBanner, setDeliveredBanner] = useState<IftarNeed | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [switchingRestaurant, setSwitchingRestaurant] = useState(false);
  const [restaurantSwitchError, setRestaurantSwitchError] = useState("");
  const inited = useRef(false);
  const dash = useGetRestaurantDashboard({ query: { queryKey: getGetRestaurantDashboardQueryKey(), refetchInterval: 20000 } });
  useEffect(() => { if (errorStatus(dash.error) === 401 || errorStatus(dash.error) === 403) qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); }, [dash.error, qc]);
  const reqCount = dash.data?.orders.filter((o) => o.status === "awaiting restaurant").length;
  const selectRestaurant = async (event: ChangeEvent<HTMLSelectElement>) => {
    const restaurantId = Number(event.target.value);
    if (!Number.isSafeInteger(restaurantId) || switchingRestaurant) return;
    setSwitchingRestaurant(true);
    setRestaurantSwitchError("");
    try {
      const updated = await switchDemoRestaurant({ restaurantId });
      qc.setQueryData(getGetRestaurantDashboardQueryKey(), updated);
    } catch (error) {
      setRestaurantSwitchError(errorMessage(error));
    } finally {
      setSwitchingRestaurant(false);
    }
  };
  useEffect(() => {
    if (inited.current || reqCount == null) return;
    inited.current = true;
    if (requestedTab === "orders" || requestedTab === "requests" || requestedTab === "kitchen") {
      setTab(requestedTab);
    } else if (focusId && dash.data?.orders.some((o) => o.id === focusId && o.status !== "awaiting restaurant")) {
      setTab("orders");
    } else {
      setTab(reqCount > 0 ? "requests" : "orders");
    }
  }, [reqCount, requestedTab, focusId, dash.data]);

  const continueAsDonor = async (need: IftarNeed) => {
    if (switchingRole) return;
    setSwitchingRole(true);
    try { await signOut(); } catch { /* still switch */ }
    swap(null);
    setSwitchingRole(false);
    navigate("/give/" + need.id);
  };

  const continueAsCharity = async (need: IftarNeed) => {
    if (switchingRole) return;
    setSwitchingRole(true);
    try {
      const acc = await demoSignIn({ role: "charity" });
      swap(acc);
      navigate("/charity?focus=" + need.id);
    } finally {
      setSwitchingRole(false);
    }
  };

  if (dash.isLoading) return <DashboardSkeleton />;
  if (dash.isError || !dash.data) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message={errorMessage(dash.error)} onRetry={() => dash.refetch()} /></div>;
  const { kitchen, orders, demoRestaurants } = dash.data;
  const pct = Math.min(100, Math.round((kitchen.booked / Math.max(1, kitchen.dailyCapacity)) * 100));
  const requests = orders.filter((o) => o.status === "awaiting restaurant");
  const active = orders.filter((o) => ACTIVE.includes(o.status));
  const past = orders.filter((o) => !ACTIVE.includes(o.status) && o.status !== "awaiting restaurant");
  return (
    <div className="overflow-x-clip">
      <SpaceBanner role="restaurant">
        <div className="flex flex-wrap items-center gap-3">
          <SpaceTag role="restaurant">Restaurant · <span data-testid="text-org-name" className="mx-1">{kitchen.name}</span> · {kitchen.neighborhood}</SpaceTag>
          {demoRestaurants.length > 0 && (
            <label className="flex max-w-full flex-wrap items-center gap-2 text-xs text-[#FAF6EE]/80">
              <span>Switch restaurant</span>
              <select
                value={String(kitchen.id)}
                onChange={selectRestaurant}
                disabled={switchingRestaurant}
                aria-label="Switch restaurant"
                data-testid="select-demo-restaurant"
                className="max-w-full rounded-xl border border-[#FAF6EE]/30 bg-[#0F1B2D] px-3 py-2 text-sm text-[#FAF6EE] disabled:opacity-60"
              >
                {demoRestaurants.map((restaurant) => (
                  <option key={restaurant.id} value={String(restaurant.id)}>
                    {restaurant.name} · {restaurant.neighborhood} · {restaurant.pendingRequestCount} pending {restaurant.pendingRequestCount === 1 ? "request" : "requests"}
                  </option>
                ))}
              </select>
              {switchingRestaurant && <Loader2 className="h-4 w-4 animate-spin" aria-label="Switching restaurant" />}
            </label>
          )}
        </div>
        {restaurantSwitchError && <p role="alert" className="mt-2 text-sm text-[#FAF6EE]">{restaurantSwitchError}</p>}
        <p className="mt-4 text-base sm:text-lg" data-testid="text-capacity">Today: <span className="font-semibold text-[#C9A227] tabular-nums">{kitchen.booked}</span> of <span className="tabular-nums">{kitchen.dailyCapacity}</span> meals booked</p>
        <div className="mt-3 h-2 max-w-md overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#C9A227] transition-[width] duration-1000" style={{ width: pct + "%" }} /></div>
      </SpaceBanner>
      <div className="mx-auto max-w-3xl px-4 sm:px-5 py-8 space-y-6 min-w-0">
        {acceptedBanner && (
          <div className="rise rounded-[24px] border-2 border-[#C9A227] bg-[#FFFDF8] p-5 shadow-[var(--shadow-md)]" data-testid="panel-accepted-success">
            <p className="font-semibold text-[#0F1B2D]">Accepted ✓ <span className="tabular-nums">{acceptedBanner.referenceCode}</span> is now live for donors</p>
            <p className="mt-1 text-sm text-muted-foreground">{acceptedBanner.charityName} · {acceptedBanner.mealsTarget} {mealUnitLabel(acceptedBanner.mealName, acceptedBanner.mealsTarget)} ({peopleLabel(acceptedBanner.mealsTarget * acceptedBanner.feeds)})</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <GoldButton type="button" onClick={() => continueAsDonor(acceptedBanner)} disabled={switchingRole} data-testid="button-continue-donor">
                {switchingRole && <Loader2 className="h-4 w-4 animate-spin" />} Continue as donor →
              </GoldButton>
              <GhostButton type="button" onClick={() => { setAcceptedBanner(null); setTab("orders"); }}>Stay in restaurant</GhostButton>
            </div>
          </div>
        )}
        {deliveredBanner && (
          <div className="rise rounded-[24px] border-2 border-[#2E7D74] bg-[#FFFDF8] p-5 shadow-[var(--shadow-md)]" data-testid="panel-delivered-success">
            <p className="font-semibold text-[#0F1B2D]">Delivered ✓ <span className="tabular-nums">{deliveredBanner.referenceCode}</span> is ready for {deliveredBanner.charityName} to confirm</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <GoldButton type="button" onClick={() => continueAsCharity(deliveredBanner)} disabled={switchingRole} data-testid="button-continue-charity">
                {switchingRole && <Loader2 className="h-4 w-4 animate-spin" />} Continue as charity →
              </GoldButton>
              <GhostButton type="button" onClick={() => setDeliveredBanner(null)}>Stay in restaurant</GhostButton>
            </div>
          </div>
        )}
        <Tabs color="#B5533C" value={tab} onChange={(v) => setTab(v as RTab)} tabs={[
          { id: "requests", testId: "tab-requests", label: <>New requests {requests.length > 0 && <span className="rounded-full bg-[#C9A227] px-1.5 py-0.5 text-[11px] leading-none text-[#0F1B2D] tabular-nums">{requests.length}</span>}</> },
          { id: "orders", testId: "tab-orders", label: "Today's orders" },
          { id: "kitchen", testId: "tab-kitchen", label: "My kitchen" },
        ]} />
        {tab === "kitchen" && <KitchenForm key={kitchen.id} kitchen={kitchen} />}
        {tab === "requests" && (
          <section className="space-y-4">
            {requests.length === 0 ? (
              <div className="rounded-[22px] border border-dashed border-[#B5533C]/40 px-5 py-6 text-sm text-muted-foreground flex items-center gap-3" data-testid="empty-requests"><Inbox className="h-5 w-5 shrink-0 text-[#B5533C]" /> No requests waiting. Charities' bookings land here first.</div>
            ) : requests.map((o, i) => <RequestRow key={o.id} order={o} index={i} focused={focusId === o.id} onAccepted={(accepted) => { if (accepted.demoMode) setAcceptedBanner(accepted); }} />)}
          </section>
        )}
        {tab === "orders" && (
          <div className="space-y-10">
            <section className="space-y-4">
              {active.length === 0 ? (
                <div className="rounded-[26px] border border-dashed border-[#B5533C]/40 bg-[#FBF5E4] p-8 text-center" data-testid="empty-orders">
                  <ClipboardList className="mx-auto h-8 w-8 text-[#B5533C]" />
                  <p className="mt-3 font-semibold">No accepted orders yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">{kitchen.meals.length ? "Accept a request and donors can start funding it." : "Save at least one meal option so charities can book you."}</p>
                </div>
              ) : active.map((o, i) => <OrderRow key={o.id} order={o} index={i} focused={focusId === o.id} onDelivered={(delivered) => { if (delivered.demoMode) setDeliveredBanner(delivered); }} onContinueCharity={continueAsCharity} switchingRole={switchingRole} />)}
            </section>
            {past.length > 0 && (
              <section className="opacity-70">
                <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">Declined, cancelled & not funded</h2>
                <div className="mt-3 space-y-2">
                  {past.map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#C9A227]/20 px-4 py-3 text-sm" data-testid={"card-past-" + o.id}>
                      <span className="min-w-0 truncate">{o.referenceCode} · {o.charityName} · {o.mealName} · {o.mealsTarget} {mealUnitLabel(o.mealName, o.mealsTarget)}</span><StagePill need={o} />
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function KitchenForm({ kitchen }: { kitchen: Kitchen }) {
  const qc = useQueryClient();
  const [menu, setMenu] = useState<MealDraft[]>(() => kitchen.meals.length ? kitchen.meals.map(draftFrom) : [blankMeal()]);
  const [cap, setCap] = useState(String(kitchen.dailyCapacity || 100));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  const c = Math.floor(Number(cap));
  const capErr = c > 0 && c < kitchen.booked ? `You already have ${kitchen.booked} meals booked today. Capacity can't go below that.` : "";
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setOk(false);
    const meals = toInputs(menu);
    if (typeof meals === "string") return setErr(meals);
    if (!(c >= 1 && c <= 10000)) return setErr("Capacity must be between 1 and 10,000 meals.");
    if (capErr) return setErr(capErr);
    setBusy(true); setErr("");
    try {
      const k = await updateKitchen({ dailyCapacity: c, meals });
      qc.setQueryData(getGetRestaurantDashboardQueryKey(), (old: { kitchen: Kitchen } | undefined) => old ? { ...old, kitchen: k } : old);
      setMenu(k.meals.length ? k.meals.map(draftFrom) : [blankMeal()]);
      qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() });
      setOk(true);
    } catch (e2) { setErr(errorMessage(e2)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="rise min-w-0 w-full rounded-[26px] border border-[#C9A227]/40 bg-card p-5 sm:p-6 shadow-[var(--shadow-md)] space-y-4">
      <div>
        <h2 className="text-xl font-semibold">My kitchen</h2>
        <p className="mt-1 text-sm text-muted-foreground">Up to 3 iftar meals. Price changes apply to future needs only.</p>
      </div>
      {kitchen.meals.length === 0 && <p className="rounded-2xl border border-dashed border-[#C9A227]/60 bg-[#FBF5E4] px-4 py-3 text-sm" data-testid="text-kitchen-unset">Charities only see your kitchen once at least one meal and a daily capacity are saved.</p>}
      <MenuEditor meals={menu} onChange={(m) => { setMenu(m); setOk(false); }} />
      <Field label="Daily capacity (meals per day)" error={capErr || undefined} hint={"Meals booked today: " + kitchen.booked}>
        <TextInput type="number" inputMode="numeric" min={Math.max(1, kitchen.booked)} value={cap} onChange={(e) => { setCap(e.target.value); setOk(false); }} data-testid="input-capacity" />
      </Field>
      {err && <ErrorNote message={err} />}
      {ok && <p className="text-sm font-semibold text-[#8A6C0E]" data-testid="text-kitchen-saved">Kitchen saved.</p>}
      <GoldButton type="submit" disabled={busy || !!capErr} className="w-full" data-testid="button-save-kitchen">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save kitchen</GoldButton>
    </form>
  );
}

function useOrderPatch() {
  const qc = useQueryClient();
  const patch = (u: IftarNeed) => {
    qc.setQueryData(getGetRestaurantDashboardQueryKey(), (old: { orders: IftarNeed[] } | undefined) => old ? { ...old, orders: old.orders.map((x) => x.id === u.id ? u : x) } : old);
    qc.invalidateQueries({ queryKey: getGetRestaurantDashboardQueryKey() });
    qc.invalidateQueries({ queryKey: getListNeedsQueryKey() });
  };
  const refresh = () => qc.invalidateQueries({ queryKey: getGetRestaurantDashboardQueryKey() });
  return { patch, refresh };
}

function Meta({ order }: { order: IftarNeed }) {
  return (
    <>
      {order.isVisitorDemo && (
        <div className="mb-2.5">
          <span data-testid={"badge-visitor-demo-" + order.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A227] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F1B2D]">
            <Sparkles className="h-3 w-3" /> Your demo request {order.referenceCode}
          </span>
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {order.charityName}
            {!order.isVisitorDemo && <span className="ml-2 text-xs font-medium tabular-nums text-muted-foreground" data-testid={"text-ref-" + order.id}>{order.referenceCode}</span>}
          </p>
          <p className="text-xs text-muted-foreground">{order.neighborhood} · {order.mealName} · {egp(order.pricePerMeal)} / {mealPriceUnitLabel(order.mealName)}</p>
        </div>
        <StagePill need={order} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{order.deliveryPlace}</span>
        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{order.deliveryTime}</span>
      </div>
      {order.note && (order.status === "awaiting restaurant" || order.note !== "Demo request — accept this to begin the judges' journey") && <p className="mt-2 text-sm italic">{order.note}</p>}
    </>
  );
}

function RequestRow({ order, index, focused, onAccepted }: { order: IftarNeed; index: number; focused?: boolean; onAccepted: (o: IftarNeed) => void }) {
  const { patch, refresh } = useOrderPatch();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const run = async (kind: string, fn: () => Promise<IftarNeed>) => {
    if (busy) return; setBusy(kind); setErr("");
    try {
      const updated = await fn();
      patch(updated);
      if (kind === "accept") onAccepted(updated);
    } catch (e) { setErr(errorMessage(e)); if (errorStatus(e) === 409) refresh(); } finally { setBusy(""); }
  };
  return (
    <article className={"rise rounded-[24px] bg-[#FFFDF8] p-5 shadow-[var(--shadow-md)] " + (focused ? "border-4 border-[#C9A227]" : "border-2 border-[#C9A227]/60")} style={{ animationDelay: index * 70 + "ms" }} data-testid={"card-request-" + order.id}>
      <Meta order={order} />
       <p className="mt-3 text-sm"><span className="text-2xl font-semibold tabular-nums">{order.mealsTarget}</span> <span className="text-muted-foreground">{mealUnitLabel(order.mealName, order.mealsTarget)} · {peopleLabel(order.mealsTarget * order.feeds)} requested</span></p>
      {declining ? (
        <div className="mt-4 space-y-3">
          <Field label="Reason (optional)" hint="Shared with the charity."><TextInput value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Fully booked for that time" data-testid={"input-decline-reason-" + order.id} /></Field>
          <div className="flex gap-2">
            <GhostButton type="button" onClick={() => setDeclining(false)} className="flex-1">Back</GhostButton>
            <button type="button" onClick={() => run("decline", () => declineOrder(order.id, reason.trim() ? { reason: reason.trim() } : {}))} disabled={!!busy} data-testid={"button-confirm-decline-" + order.id}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-destructive px-5 py-3 text-sm font-semibold text-[#FAF6EE] disabled:opacity-50">{busy === "decline" && <Loader2 className="h-4 w-4 animate-spin" />} Confirm decline</button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex gap-2">
          <GhostButton type="button" onClick={() => setDeclining(true)} disabled={!!busy} className="flex-1" data-testid={"button-decline-" + order.id}><X className="h-4 w-4" /> Decline</GhostButton>
          <GoldButton type="button" onClick={() => run("accept", () => acceptOrder(order.id))} disabled={!!busy} className="flex-1" data-testid={"button-accept-" + order.id}>{busy === "accept" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Accept</GoldButton>
        </div>
      )}
      {err && <div className="mt-3"><ErrorNote message={err} testId={"text-error-" + order.id} /></div>}
    </article>
  );
}

const TYPES: UploadInputContentType[] = ["image/jpeg", "image/png", "image/webp"];

function OrderRow({ order, index, focused, onDelivered, onContinueCharity, switchingRole }: { order: IftarNeed; index: number; focused?: boolean; onDelivered: (o: IftarNeed) => void; onContinueCharity: (o: IftarNeed) => void; switchingRole: boolean }) {
  const { patch, refresh } = useOrderPatch();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isSamplePhoto, setIsSamplePhoto] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const isDemoOrder = isDemoNeed(order);
  const cookN = order.mealsToCook ?? order.mealsFunded;
  const cookPeople = cookN * order.feeds;

  const fail = (e: unknown) => { setErr(errorMessage(e)); if (errorStatus(e) === 409) refresh(); };
  const run = async (kind: string, fn: () => Promise<IftarNeed>) => {
    if (busy) return; setBusy(kind); setErr("");
    try { patch(await fn()); } catch (e) { fail(e); } finally { setBusy(""); }
  };
  const pick = (f: File | undefined, sample = false) => {
    setErr("");
    if (!f) return;
    if (!TYPES.includes(f.type as UploadInputContentType)) { setErr("Use a JPG, PNG or WebP photo."); return; }
    if (f.size > 5 * 1024 * 1024) { setErr("Photo must be 5 MB or smaller."); return; }
    setFile(f);
    setIsSamplePhoto(sample);
  };
  const useSamplePhoto = async () => {
    if (busy || sampleLoading || !isDemoOrder) return;
    setErr("");
    setSampleLoading(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}demo-delivery.jpg`);
      if (!response.ok) throw new Error("sample");
      const blob = await response.blob();
      const sample = new File([blob], "sample-meal-photo.jpg", { type: blob.type || "image/jpeg" });
      pick(sample, true);
    } catch {
      setErr("Couldn't load the sample photo. Please choose a photo instead.");
    } finally {
      setSampleLoading(false);
    }
  };
  const deliver = async () => {
    if (busy || !file) return; setErr("");
    try {
      setBusy("Preparing upload");
      const t = await requestUploadUrl({ purpose: isSamplePhoto ? "sample_delivery" : "delivery", needId: order.id, name: file.name.slice(0, 200) || "delivery", size: file.size, contentType: file.type as UploadInputContentType });
      setBusy("Uploading photo");
      const r = await fetch(t.uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!r.ok) throw new Error("upload");
      setBusy("Saving delivery");
      const updated = await markDelivered(order.id, { objectPath: t.objectPath, samplePhoto: isSamplePhoto });
      patch(updated);
      onDelivered(updated);
      setFile(null);
      setIsSamplePhoto(false);
    } catch (e) {
      if (e instanceof Error && e.message === "upload") setErr("The photo didn't upload. Check your connection and retry."); else fail(e);
    } finally { setBusy(""); }
  };

  return (
    <article className={"rise rounded-[24px] border bg-card p-5 shadow-[var(--shadow)] " + (focused || order.isVisitorDemo ? "border-2 border-[#C9A227] shadow-[var(--shadow-md)]" : "border-[#C9A227]/30")} style={{ animationDelay: index * 70 + "ms" }} data-testid={"card-order-" + order.id}>
      <Meta order={order} />
      <div className="mt-4"><Progress need={order} /></div>
      {order.status === "delivered" && <DeliverySummary need={order} />}
      {order.photoUrl && <a href={order.photoUrl} target="_blank" rel="noreferrer" aria-label="Open delivery photo full size" className="mt-4 block w-fit max-w-full">
        <img src={order.photoUrl} alt="Delivery proof" loading="lazy" className="max-h-[220px] max-w-full rounded-2xl border border-[#C9A227]/25 object-contain" data-testid={"img-photo-" + order.id} />
      </a>}
      {order.photoIsSample && <p className="mt-1.5 text-xs text-muted-foreground">Sample photo (demo)</p>}

      <div className="mt-4 space-y-3">
        {order.status === "open" && (
          <>
            <p className="text-sm text-muted-foreground" data-testid={"text-waiting-" + order.id}>Donors are funding. Funding closes {order.demoMode ? order.fundingClosesAt : `at ${order.fundingClosesAt}`}.</p>
            {order.mealsFunded >= 1 && (
              <GhostButton onClick={() => run("close", () => closeFundingEarly(order.id))} disabled={!!busy} className="w-full" data-testid={"button-close-funding-" + order.id}>
                {busy === "close" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} Close funding &amp; prepare {order.mealsFunded} {mealUnitLabel(order.mealName, order.mealsFunded)} ({order.mealsFunded * order.feeds} people)
              </GhostButton>
            )}
          </>
        )}
        {(order.status === "fully funded" || order.status === "ready to cook") && (
          <>
            <p className="text-sm font-medium" data-testid={"text-cook-count-" + order.id}>
              {cookN < order.mealsTarget ? `${cookPeople} of ${order.mealsTarget * order.feeds} people funded — prepare ${cookN} ${mealUnitLabel(order.mealName, cookN)} (${cookPeople} people)` : `Prepare ${cookN} ${mealUnitLabel(order.mealName, cookN)} for ${peopleLabel(cookPeople)}`}
            </p>
            <GoldButton onClick={() => run("cook", () => startCooking(order.id))} disabled={!!busy} className="w-full" data-testid={"button-start-cooking-" + order.id}>{busy === "cook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />} Start cooking</GoldButton>
          </>
        )}
        {order.status === "cooking" && (
          <div className="rounded-2xl bg-[#FBF5E4] p-4 space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-[#8A6C0E]" data-testid={"text-cooking-" + order.id}><Flame className="h-4 w-4" /> Cooking {cookN} {mealUnitLabel(order.mealName, cookN)} for {peopleLabel(cookPeople)}</p>
            <p className="text-sm font-medium">Proof of delivery photo</p>
            <p className="text-xs text-muted-foreground">This photo is public on the donor's tracking page. Photograph the meals, not people. No faces, names or addresses.</p>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} data-testid={"input-photo-" + order.id} />
            <div className={isDemoOrder ? "grid gap-2 sm:grid-cols-2" : ""}>
              <GhostButton type="button" onClick={() => fileRef.current?.click()} disabled={!!busy || sampleLoading} className="w-full" data-testid={"button-choose-photo-" + order.id}><Camera className="h-4 w-4" /> {file ? "Change photo" : "Choose photo"}</GhostButton>
              {isDemoOrder && <GhostButton type="button" onClick={useSamplePhoto} disabled={!!busy || sampleLoading} className="w-full" data-testid={"button-use-sample-photo-" + order.id}>
                {sampleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Use sample meal photo
              </GhostButton>}
            </div>
            {file && <p className="truncate text-xs" data-testid={"text-file-" + order.id}>{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p>}
            <GoldButton onClick={deliver} disabled={!file || !!busy} className="w-full" data-testid={"button-mark-delivered-" + order.id}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy || "Mark delivered"}</GoldButton>
          </div>
        )}
        {order.status === "delivered" && (
          <div className="space-y-2.5">
            {!order.receivedAt && <p className="text-sm text-muted-foreground">Waiting for the charity to confirm.</p>}
            {order.demoMode && !order.receivedAt && (
              <GoldButton type="button" onClick={() => onContinueCharity(order)} disabled={switchingRole} className="w-full" data-testid={"button-continue-charity-" + order.id}>
                {switchingRole && <Loader2 className="h-4 w-4 animate-spin" />} Continue as charity →
              </GoldButton>
            )}
          </div>
        )}
        {err && <ErrorNote message={err} onRetry={order.status === "cooking" && file ? deliver : undefined} testId={"text-error-" + order.id} />}
        {order.trackingToken && <Link href={"/track/" + order.trackingToken} data-testid={"link-track-" + order.id} className="inline-flex items-center gap-1 text-sm font-semibold text-[#8A6C0E] hover:underline">Public timeline <ArrowUpRight className="h-3.5 w-3.5" /></Link>}
      </div>
    </article>
  );
}
