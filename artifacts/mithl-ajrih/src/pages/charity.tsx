import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Clock, ChefHat, CheckCheck, ArrowUpRight, Soup } from "lucide-react";
import {
  useGetCharityDashboard, getGetCharityDashboardQueryKey, useListAvailableRestaurants, getListAvailableRestaurantsQueryKey,
  getListNeedsQueryKey, getGetAccountQueryKey, postNeed, confirmReceived, type IftarNeed,
} from "@workspace/api-client-react";
import { RoleGate, VerifiedBadge, Field, TextInput, TextArea, ErrorNote, DashboardSkeleton, selectCls, Skel } from "@/components/portal";
import { StagePill, Progress } from "@/components/order-bits";
import { GoldButton } from "@/components/layout";
import { egp, errorMessage, errorStatus } from "@/lib/app";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function CharityPage() {
  usePageMeta("Charity dashboard", "Post today's iftar need and follow every meal to your table.");
  return <RoleGate role="charity"><Dashboard /></RoleGate>;
}

function Dashboard() {
  const qc = useQueryClient();
  const dash = useGetCharityDashboard({ query: { queryKey: getGetCharityDashboardQueryKey(), refetchInterval: 20000 } });
  useEffect(() => { if (errorStatus(dash.error) === 401 || errorStatus(dash.error) === 403) qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); }, [dash.error, qc]);
  if (dash.isLoading) return <DashboardSkeleton />;
  if (dash.isError || !dash.data) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message={errorMessage(dash.error)} onRetry={() => dash.refetch()} /></div>;
  const { account, needs } = dash.data;
  return (
    <div>
      <section className="night-sky text-[#FAF6EE]">
        <div className="mx-auto max-w-5xl px-5 py-10 rise">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">Charity dashboard · {account.neighborhood}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight" data-testid="text-org-name">{account.organizationName}</h1>
            <span className="rounded-full bg-[#FAF6EE] p-0.5"><VerifiedBadge verified={account.verified} /></span>
          </div>
          {!account.verified && <p className="mt-3 max-w-lg text-sm text-[#FAF6EE]/70">You can post needs now. They appear to donors once your charity is verified.</p>}
        </div>
      </section>
      <div className="mx-auto max-w-5xl px-5 py-10 grid gap-8 md:grid-cols-[1fr_1.15fr] items-start">
        <PostForm />
        <section>
          <h2 className="text-xl font-semibold">My needs</h2>
          <div className="mt-4 space-y-4">
            {needs.length === 0 ? (
              <div className="rounded-[26px] border border-dashed border-[#C9A227]/50 bg-[#FBF5E4] p-8 text-center" data-testid="empty-needs">
                <Soup className="mx-auto h-8 w-8 text-[#9A7B14]" />
                <p className="mt-3 font-semibold">No needs posted yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Post today's iftar need and donors will start funding meals right away.</p>
              </div>
            ) : needs.map((n, i) => <NeedRow key={n.id} need={n} index={i} />)}
          </div>
        </section>
      </div>
    </div>
  );
}

function NeedRow({ need, index }: { need: IftarNeed; index: number }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const confirm = async () => {
    if (busy) return; setBusy(true); setErr("");
    try { const u = await confirmReceived(need.id); qc.setQueryData(getGetCharityDashboardQueryKey(), (old: { needs: IftarNeed[] } | undefined) => old ? { ...old, needs: old.needs.map((x) => x.id === u.id ? u : x) } : old); }
    catch (e) { setErr(errorMessage(e)); qc.invalidateQueries({ queryKey: getGetCharityDashboardQueryKey() }); } finally { setBusy(false); }
  };
  return (
    <article className="rise rounded-[24px] border border-[#C9A227]/30 bg-card p-5 shadow-[var(--shadow)]" style={{ animationDelay: index * 70 + "ms" }} data-testid={"card-my-need-" + need.id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold flex items-center gap-2"><ChefHat className="h-4 w-4 text-[#9A7B14]" />{need.restaurantName}</p>
          <p className="mt-1 text-xs text-muted-foreground">{egp(need.pricePerMeal)} / meal · {egp(need.pricePerMeal * need.mealsTarget)} total</p>
        </div>
        <StagePill need={need} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{need.deliveryPlace}</span>
        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{need.deliveryTime}</span>
      </div>
      {need.note && <p className="mt-2 text-sm italic">{need.note}</p>}
      <div className="mt-4"><Progress need={need} /></div>
      {need.photoUrl && <img src={need.photoUrl} alt="Delivery proof" loading="lazy" data-testid={"img-photo-" + need.id} className="mt-4 max-h-56 w-full rounded-2xl object-cover border border-[#C9A227]/25" />}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {need.trackingToken ? <Link href={"/track/" + need.trackingToken} data-testid={"link-track-" + need.id} className="inline-flex items-center gap-1 text-sm font-semibold text-[#8A6C0E] hover:underline">Public timeline <ArrowUpRight className="h-3.5 w-3.5" /></Link> : <span />}
        {need.status === "delivered" && !need.receivedAt && (
          <GoldButton onClick={confirm} disabled={busy} className="px-5 py-2.5" data-testid={"button-confirm-" + need.id}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />} Confirm received</GoldButton>
        )}
        {need.receivedAt && <span className="text-sm font-semibold text-[#8A6C0E]">Received. <span dir="rtl" lang="ar" className="font-amiri">الحمد لله</span></span>}
      </div>
      {err && <div className="mt-3"><ErrorNote message={err} /></div>}
    </article>
  );
}

function PostForm() {
  const qc = useQueryClient();
  const rest = useListAvailableRestaurants({ query: { queryKey: getListAvailableRestaurantsQueryKey(), refetchInterval: 20000 } });
  const [restaurantId, setRestaurantId] = useState("");
  const [meals, setMeals] = useState("50");
  const [place, setPlace] = useState("");
  const [time, setTime] = useState("16:30");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const kitchens = rest.data ?? [];
  const k = kitchens.find((x) => String(x.id) === restaurantId);
  const m = Math.floor(Number(meals) || 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setOkMsg("");
    if (!k) return setErr("Choose a restaurant.");
    if (m < 1) return setErr("Enter at least 1 meal.");
    if (m > k.remainingCapacity) return setErr(k.name + " has room for " + k.remainingCapacity + " more meals today.");
    if (place.trim().length < 3) return setErr("Add a delivery place.");
    if (!/^(0[0-9]|1[0-6]):[0-5][0-9]$/.test(time)) return setErr("Delivery must be before Maghrib (by 16:59).");
    setBusy(true); setErr("");
    try {
      await postNeed({ restaurantId: k.id, meals: m, deliveryPlace: place.trim(), deliveryTime: time, note: note.trim() });
      setOkMsg("Posted. Donors can fund it now."); setPlace(""); setNote(""); setMeals("50");
      qc.invalidateQueries({ queryKey: getGetCharityDashboardQueryKey() });
      qc.invalidateQueries({ queryKey: getListNeedsQueryKey() });
      qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() });
    } catch (e2) {
      setErr(errorMessage(e2));
      if (errorStatus(e2) === 409) qc.invalidateQueries({ queryKey: getListAvailableRestaurantsQueryKey() });
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="rise rounded-[26px] border border-[#C9A227]/40 bg-card p-6 shadow-[var(--shadow-md)] space-y-4 md:sticky md:top-28">
      <div>
        <h2 className="text-xl font-semibold">Post today's iftar need</h2>
        <p className="mt-1 text-sm text-muted-foreground">You can post more than one need today.</p>
      </div>
      {rest.isLoading ? <Skel className="h-12" /> : rest.isError ? <ErrorNote message="Couldn't load kitchens." onRetry={() => rest.refetch()} /> : kitchens.length === 0 ? (
        <p className="rounded-2xl bg-[#F3ECDD] px-4 py-3 text-sm" data-testid="empty-kitchens">Every kitchen is fully booked for today. Check back soon.</p>
      ) : (
        <Field label="Restaurant" hint={k ? k.mealDescription : "Only kitchens with room left today are listed."}>
          <select value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)} className={selectCls} data-testid="select-restaurant">
            <option value="">Choose a kitchen</option>
            {kitchens.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.neighborhood} · {x.remainingCapacity} left · {x.pricePerMeal} EGP</option>)}
          </select>
        </Field>
      )}
      <Field label="Meals" hint={k ? "Up to " + k.remainingCapacity + " today" : undefined}>
        <TextInput type="number" inputMode="numeric" min={1} max={k?.remainingCapacity} value={meals} onChange={(e) => setMeals(e.target.value)} data-testid="input-meals" />
      </Field>
      <Field label="Delivery place"><TextInput value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Shubra shelter, Street 12" maxLength={200} data-testid="input-place" /></Field>
      <Field label="Delivery time" hint="Before Maghrib."><TextInput type="time" max="16:59" value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-time" /></Field>
      <Field label="Short note (optional)"><TextArea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Families at Shubra shelter" maxLength={500} data-testid="input-note" /></Field>
      <div className="flex items-baseline justify-between rounded-2xl bg-[#FBF5E4] px-4 py-3" data-testid="text-total">
        <span className="text-sm text-muted-foreground">{k ? egp(k.pricePerMeal) + " × " + m : "Total needed"}</span>
        <span className="text-lg font-semibold tabular-nums">{k ? egp(k.pricePerMeal * m) : "—"}</span>
      </div>
      {err && <ErrorNote message={err} />}
      {okMsg && <p className="text-sm font-semibold text-[#8A6C0E]" data-testid="text-posted">{okMsg}</p>}
      <GoldButton type="submit" disabled={busy || kitchens.length === 0} className="w-full" data-testid="button-post-need">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Post need</GoldButton>
    </form>
  );
}
