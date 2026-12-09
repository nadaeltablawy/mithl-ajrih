import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Clock, Flame, Camera, ArrowUpRight, ClipboardList, Save } from "lucide-react";
import {
  useGetRestaurantDashboard, getGetRestaurantDashboardQueryKey, getGetAccountQueryKey, getListAvailableRestaurantsQueryKey, getListNeedsQueryKey,
  updateKitchen, startCooking, markDelivered, requestUploadUrl, type IftarNeed, type Kitchen, type UploadInputContentType,
} from "@workspace/api-client-react";
import { RoleGate, Field, TextInput, TextArea, ErrorNote, DashboardSkeleton } from "@/components/portal";
import { StagePill, Progress } from "@/components/order-bits";
import { GoldButton, GhostButton } from "@/components/layout";
import { errorMessage, errorStatus } from "@/lib/app";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function RestaurantPage() {
  usePageMeta("Restaurant dashboard", "Manage your iftar kitchen and today's donor-funded orders.");
  return <RoleGate role="restaurant"><Dashboard /></RoleGate>;
}

function Dashboard() {
  const qc = useQueryClient();
  const dash = useGetRestaurantDashboard({ query: { queryKey: getGetRestaurantDashboardQueryKey(), refetchInterval: 20000 } });
  useEffect(() => { if (errorStatus(dash.error) === 401 || errorStatus(dash.error) === 403) qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); }, [dash.error, qc]);
  if (dash.isLoading) return <DashboardSkeleton />;
  if (dash.isError || !dash.data) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message={errorMessage(dash.error)} onRetry={() => dash.refetch()} /></div>;
  const { account, kitchen, orders } = dash.data;
  const pct = Math.min(100, Math.round((kitchen.booked / Math.max(1, kitchen.dailyCapacity)) * 100));
  return (
    <div>
      <section className="night-sky text-[#FAF6EE]">
        <div className="mx-auto max-w-5xl px-5 py-10 rise">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">Restaurant dashboard · {account.neighborhood}</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight" data-testid="text-org-name">{account.organizationName}</h1>
          <p className="mt-5 text-lg" data-testid="text-capacity">Today: <span className="font-semibold text-[#C9A227] tabular-nums">{kitchen.booked}</span> of <span className="tabular-nums">{kitchen.dailyCapacity}</span> meals booked</p>
          <div className="mt-3 h-2 max-w-md overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#C9A227] transition-[width] duration-1000" style={{ width: pct + "%" }} /></div>
        </div>
      </section>
      <div className="mx-auto max-w-5xl px-5 py-10 grid gap-8 md:grid-cols-[1fr_1.2fr] items-start">
        <KitchenForm kitchen={kitchen} />
        <section>
          <h2 className="text-xl font-semibold">Today's orders</h2>
          <div className="mt-4 space-y-4">
            {orders.length === 0 ? (
              <div className="rounded-[26px] border border-dashed border-[#C9A227]/50 bg-[#FBF5E4] p-8 text-center" data-testid="empty-orders">
                <ClipboardList className="mx-auto h-8 w-8 text-[#9A7B14]" />
                <p className="mt-3 font-semibold">No orders yet today</p>
                <p className="mt-1 text-sm text-muted-foreground">{kitchen.mealDescription ? "When a charity books your kitchen, the order lands here." : "Save your kitchen settings so charities can book you."}</p>
              </div>
            ) : orders.map((o, i) => <OrderRow key={o.id} order={o} index={i} />)}
          </div>
        </section>
      </div>
    </div>
  );
}

function KitchenForm({ kitchen }: { kitchen: Kitchen }) {
  const qc = useQueryClient();
  const [desc, setDesc] = useState(kitchen.mealDescription);
  const [price, setPrice] = useState(String(kitchen.pricePerMeal));
  const [cap, setCap] = useState(String(kitchen.dailyCapacity));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  const unset = !kitchen.mealDescription;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setOk(false);
    const p = Math.floor(Number(price)), c = Math.floor(Number(cap));
    if (desc.trim().length < 3) return setErr("Describe your iftar meal (at least 3 characters).");
    if (!(p >= 1 && p <= 100000)) return setErr("Price must be between 1 and 100,000 EGP.");
    if (!(c >= 1 && c <= 10000)) return setErr("Capacity must be between 1 and 10,000 meals.");
    setBusy(true); setErr("");
    try {
      const k = await updateKitchen({ mealDescription: desc.trim(), pricePerMeal: p, dailyCapacity: c });
      qc.setQueryData(getGetRestaurantDashboardQueryKey(), (old: { kitchen: Kitchen } | undefined) => old ? { ...old, kitchen: k } : old);
      qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() });
      setOk(true);
    } catch (e2) { setErr(errorMessage(e2)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="rise rounded-[26px] border border-[#C9A227]/40 bg-card p-6 shadow-[var(--shadow-md)] space-y-4 md:sticky md:top-28">
      <div>
        <h2 className="text-xl font-semibold">My kitchen</h2>
        <p className="mt-1 text-sm text-muted-foreground">Price changes apply to future needs only. Posted needs keep their price.</p>
      </div>
      {unset && <p className="rounded-2xl border border-dashed border-[#C9A227]/60 bg-[#FBF5E4] px-4 py-3 text-sm" data-testid="text-kitchen-unset">Save your kitchen once so charities can choose you.</p>}
      <Field label="Iftar meal"><TextArea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ful, taameya, rice, salad, dates and a juice" maxLength={500} data-testid="input-meal-description" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price per meal (EGP)"><TextInput type="number" inputMode="numeric" min={1} value={price} onChange={(e) => setPrice(e.target.value)} data-testid="input-price" /></Field>
        <Field label="Daily capacity"><TextInput type="number" inputMode="numeric" min={1} value={cap} onChange={(e) => setCap(e.target.value)} data-testid="input-capacity" /></Field>
      </div>
      {err && <ErrorNote message={err} />}
      {ok && <p className="text-sm font-semibold text-[#8A6C0E]" data-testid="text-kitchen-saved">Kitchen saved.</p>}
      <GoldButton type="submit" disabled={busy} className="w-full" data-testid="button-save-kitchen">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save kitchen</GoldButton>
    </form>
  );
}

const TYPES: UploadInputContentType[] = ["image/jpeg", "image/png", "image/webp"];

function OrderRow({ order, index }: { order: IftarNeed; index: number }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const funded = order.mealsFunded >= order.mealsTarget;

  const patch = (u: IftarNeed) => {
    qc.setQueryData(getGetRestaurantDashboardQueryKey(), (old: { orders: IftarNeed[] } | undefined) => old ? { ...old, orders: old.orders.map((x) => x.id === u.id ? u : x) } : old);
    qc.invalidateQueries({ queryKey: getListNeedsQueryKey() });
  };
  const fail = (e: unknown) => { setErr(errorMessage(e)); if (errorStatus(e) === 409) qc.invalidateQueries({ queryKey: getGetRestaurantDashboardQueryKey() }); };

  const cook = async () => {
    if (busy) return; setBusy("cook"); setErr("");
    try { patch(await startCooking(order.id)); } catch (e) { fail(e); } finally { setBusy(""); }
  };
  const pick = (f: File | undefined) => {
    setErr("");
    if (!f) return;
    if (!TYPES.includes(f.type as UploadInputContentType)) { setErr("Use a JPG, PNG or WebP photo."); return; }
    if (f.size > 5 * 1024 * 1024) { setErr("Photo must be 5 MB or smaller."); return; }
    setFile(f);
  };
  const deliver = async () => {
    if (busy || !file) return; setErr("");
    try {
      setBusy("Preparing upload");
      const t = await requestUploadUrl({ needId: order.id, name: file.name.slice(0, 200) || "delivery", size: file.size, contentType: file.type as UploadInputContentType });
      setBusy("Uploading photo");
      const r = await fetch(t.uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!r.ok) throw new Error("upload");
      setBusy("Saving delivery");
      patch(await markDelivered(order.id, { objectPath: t.objectPath }));
      setFile(null);
    } catch (e) {
      if (e instanceof Error && e.message === "upload") setErr("The photo didn't upload. Check your connection and retry."); else fail(e);
    } finally { setBusy(""); }
  };

  return (
    <article className="rise rounded-[24px] border border-[#C9A227]/30 bg-card p-5 shadow-[var(--shadow)]" style={{ animationDelay: index * 70 + "ms" }} data-testid={"card-order-" + order.id}>
      <div className="flex items-start justify-between gap-3">
        <div><p className="font-semibold">{order.charityName}</p><p className="text-xs text-muted-foreground">{order.neighborhood} · {order.pricePerMeal} EGP / meal</p></div>
        <StagePill need={order} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{order.deliveryPlace}</span>
        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{order.deliveryTime}</span>
      </div>
      {order.note && <p className="mt-2 text-sm italic">{order.note}</p>}
      <div className="mt-4"><Progress need={order} /></div>
      {order.photoUrl && <img src={order.photoUrl} alt="Delivery proof" loading="lazy" className="mt-4 max-h-52 w-full rounded-2xl object-cover border border-[#C9A227]/25" data-testid={"img-photo-" + order.id} />}

      <div className="mt-4 space-y-3">
        {order.status === "open" && !funded && <p className="text-sm text-muted-foreground" data-testid={"text-waiting-" + order.id}>Waiting for donors. You can start once it's fully funded.</p>}
        {(order.status === "fully funded" || (order.status === "open" && funded)) && (
          <GoldButton onClick={cook} disabled={!!busy} className="w-full" data-testid={"button-start-cooking-" + order.id}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />} Start cooking</GoldButton>
        )}
        {order.status === "cooking" && (
          <div className="rounded-2xl bg-[#FBF5E4] p-4 space-y-3">
            <p className="text-sm font-medium">Proof of delivery photo</p>
            <p className="text-xs text-muted-foreground">This photo is public on the donor's tracking page. Photograph the meals, not people. No faces, names or addresses.</p>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} data-testid={"input-photo-" + order.id} />
            <GhostButton type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} className="w-full" data-testid={"button-choose-photo-" + order.id}><Camera className="h-4 w-4" /> {file ? "Change photo" : "Choose photo"}</GhostButton>
            {file && <p className="truncate text-xs" data-testid={"text-file-" + order.id}>{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p>}
            <GoldButton onClick={deliver} disabled={!file || !!busy} className="w-full" data-testid={"button-mark-delivered-" + order.id}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy || "Mark delivered"}</GoldButton>
          </div>
        )}
        {order.status === "delivered" && <p className="text-sm text-muted-foreground">{order.receivedAt ? "The charity confirmed they received the meals." : "Delivered. Waiting for the charity to confirm."}</p>}
        {err && <ErrorNote message={err} onRetry={order.status === "cooking" && file ? deliver : undefined} testId={"text-error-" + order.id} />}
        {order.trackingToken && <Link href={"/track/" + order.trackingToken} data-testid={"link-track-" + order.id} className="inline-flex items-center gap-1 text-sm font-semibold text-[#8A6C0E] hover:underline">Public timeline <ArrowUpRight className="h-3.5 w-3.5" /></Link>}
      </div>
    </article>
  );
}
