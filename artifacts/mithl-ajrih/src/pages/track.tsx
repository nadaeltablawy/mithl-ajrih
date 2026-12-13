import { Link, useParams } from "wouter";
import { Check, MapPin, Clock, ChefHat } from "lucide-react";
import { useTrackIftar, getTrackIftarQueryKey } from "@workspace/api-client-react";
import { NightPanel, ErrorNote, Skel, VerifiedBadge } from "@/components/portal";
import { Reflection } from "@/components/reflection";
import { egp, errorStatus, mealPriceUnitLabel } from "@/lib/app";
import { usePageMeta } from "@/hooks/use-page-meta";

const fmt = (iso?: string | null) => iso ? new Date(iso).toLocaleTimeString("en-EG", { hour: "numeric", minute: "2-digit" }) : null;

export default function Track() {
  usePageMeta("Track this iftar", "Follow an iftar from funding to the charity's table.");
  const { token = "" } = useParams<{ token: string }>();
  const q = useTrackIftar(token, { query: { queryKey: getTrackIftarQueryKey(token), enabled: !!token, refetchInterval: 20000, retry: (n, e) => errorStatus(e) !== 404 && n < 2 } });

  if (q.isLoading) return <div className="mx-auto max-w-xl px-5 py-12 space-y-4" data-testid="status-loading"><Skel className="h-32" /><Skel className="h-72" /></div>;
  if (q.isError || !q.data) {
    if (errorStatus(q.error) === 404 || !q.isError) return (
      <NightPanel eyebrow="Track this iftar" title="We couldn't find this iftar">
        <p>The tracking link may be incomplete. Your gift is still safe with the charity.</p>
        <Link href="/give" data-testid="link-track-home" className="mt-8 inline-flex rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D]">See today's needs</Link>
      </NightPanel>
    );
    return <div className="mx-auto max-w-xl px-5 py-16"><ErrorNote message="We couldn't load this iftar right now." onRetry={() => q.refetch()} /></div>;
  }
  const n = q.data;
  const stopped = n.status === "declined" || n.status === "cancelled";
  const accepted = !!n.acceptedAt || (n.status !== "awaiting restaurant" && !stopped);
  const funded = ["fully funded", "ready to cook", "cooking", "delivered"].includes(n.status);
  const cookingDone = !!n.cookingAt || n.status === "cooking" || n.status === "delivered";
  const deliveredDone = !!n.deliveredAt || n.status === "delivered";
  const receivedDone = !!n.receivedAt;
  const fundedPeople = n.mealsFunded * n.feeds;
  const targetPeople = n.mealsTarget * n.feeds;
  const deliveredPeople = (n.mealsToCook ?? n.mealsFunded) * n.feeds;
  const fundedAmount = n.mealsFunded * n.pricePerMeal;
  const requestedAmount = n.mealsTarget * n.pricePerMeal;

  const acceptedBody = n.status === "declined"
    ? (n.declineReason || "The kitchen couldn't take this order.")
    : n.status === "cancelled"
      ? "The charity withdrew this need."
      : accepted
        ? `${n.restaurantName} confirmed the order.`
        : "Waiting for the restaurant to accept.";

  const fundedBody = n.status === "not funded"
    ? "Funding closed before anyone was funded."
    : `${fundedPeople} of ${targetPeople} people funded${funded ? "" : " so far"} · ${egp(fundedAmount)} funded of ${egp(requestedAmount)} requested`;

  const cookingBody = cookingDone
    ? n.status === "cooking" ? "Your meals are being prepared." : "The kitchen prepared your meals."
    : "Waiting for the kitchen to start.";

  const deliveredBody = deliveredDone
    ? `Meals delivered at ${n.deliveryPlace}.`
    : "Awaiting delivery.";

  const receivedBody = receivedDone
    ? `${n.charityName} confirmed the meals arrived.`
    : "Awaiting charity confirmation.";

  const steps = [
    { key: "accepted", title: n.status === "declined" ? "Declined by restaurant" : n.status === "cancelled" ? "Cancelled by charity" : accepted ? "Accepted by restaurant" : "Awaiting restaurant", done: accepted, at: n.acceptedAt, body: acceptedBody },
    { key: "funded", title: "Funded", done: funded, at: n.fundedAt ?? n.fundingClosedAt, body: fundedBody },
    { key: "cooking", title: "Cooking", done: cookingDone, at: n.cookingAt, body: cookingBody },
    { key: "delivered", title: "Delivered", done: deliveredDone, at: n.deliveredAt, body: deliveredBody },
    { key: "received", title: "Received by charity", done: receivedDone, at: n.receivedAt, body: receivedBody },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <div>
      <section className="night-sky text-[#FAF6EE]">
        <div className="mx-auto max-w-xl px-5 py-12 rise">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C9A227]">Track this iftar</p>
            <span className="rounded-full border border-[#C9A227]/45 bg-[#C9A227]/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#C9A227]" data-testid="text-track-ref">{n.referenceCode}</span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight" data-testid="text-track-charity">{n.charityName}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#FAF6EE]/70"><span>{n.neighborhood}</span>{n.verified && <VerifiedBadge verified small />}</div>
          <div className="mt-5 grid gap-1.5 text-sm text-[#FAF6EE]/80">
            <span className="flex gap-2" data-testid="text-track-meal"><ChefHat className="h-4 w-4 text-[#C9A227]" />{n.mealName} · {egp(n.pricePerMeal)} / {mealPriceUnitLabel(n.mealName)} · {n.restaurantName}</span>
            <span className="flex gap-2"><MapPin className="h-4 w-4 text-[#C9A227]" />{n.deliveryPlace}</span>
            <span className="flex gap-2"><Clock className="h-4 w-4 text-[#C9A227]" />{n.deliveryTime}</span>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-xl px-5 py-10">
        {receivedDone && (
          <article className="mb-8 overflow-hidden rounded-[26px] border border-[#C9A227]/45 bg-gradient-to-br from-[#0F1B2D] to-[#182840] px-5 py-6 text-center text-[#FAF6EE] shadow-[var(--shadow-md)] sm:px-7" data-testid="panel-completion">
            <p className="font-amiri text-2xl leading-relaxed text-[#E0BC4A]" dir="rtl" lang="ar">🌙 الحمد لله، وصلت صدقتك</p>
            <p className="mt-3 text-sm leading-relaxed text-[#FAF6EE]/90">Your generosity helped provide iftar for {deliveredPeople} fasting people today.</p>
            <p className="mt-3 font-amiri text-xl leading-relaxed text-[#E0BC4A]" dir="rtl" lang="ar">تقبّل الله منكم صالح الأعمال 🤍</p>
          </article>
        )}
        <ol className="relative">
          {steps.map((s, i) => (
            <li key={s.key} className="rise relative flex gap-4 pb-8 last:pb-0" style={{ animationDelay: i * 110 + "ms" }} data-testid={"step-" + s.key}>
              {i < steps.length - 1 && <span className={"absolute left-[15px] top-8 bottom-0 w-px " + (s.done ? "bg-[#C9A227]" : "bg-[#C9A227]/25")} />}
              <span className={"relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border " + (s.done ? "bg-[#C9A227] border-[#C9A227] text-[#0F1B2D]" : i === current ? "border-[#C9A227] bg-[#FBF5E4]" : "border-[#C9A227]/30 bg-card")}>
                {s.done ? <Check className="h-4 w-4" /> : i === current ? <span className="h-2 w-2 rounded-full bg-[#C9A227] twinkle" /> : null}
              </span>
              <div className="flex-1 pt-1">
                <div className="flex items-baseline justify-between gap-3"><h2 className={"font-semibold " + (s.done || i === current ? "" : "text-muted-foreground")}>{s.title}</h2>{fmt(s.at) && <span className="text-xs tabular-nums text-muted-foreground">{fmt(s.at)}</span>}</div>
                <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
                {s.key === "delivered" && n.photoUrl && <div className="mt-3">
                  <a href={n.photoUrl} target="_blank" rel="noreferrer" aria-label="Open delivery photo full size" className="block w-full max-w-full cursor-zoom-in">
                    <img src={n.photoUrl} alt={"Delivery of iftar meals to " + n.charityName} data-testid="img-delivery" className="h-auto w-full max-h-none rounded-2xl border border-[#C9A227]/30 object-contain" loading="lazy" />
                  </a>
                  {n.photoIsSample && <p className="mt-1.5 text-xs text-muted-foreground">Sample photo (demo)</p>}
                </div>}
              </div>
            </li>
          ))}
        </ol>
        {(n.status === "delivered" || !!n.receivedAt) && (
          <Reflection
            className="mt-7"
            arabic="وَيُطْعِمُونَ الطَّعَامَ عَلَىٰ حُبِّهِ مِسْكِينًا وَيَتِيمًا وَأَسِيرًا"
            ornament="quran"
            english="And they give food, despite their love for it, to the poor, the orphan and the captive."
            source="سورة الإنسان، الآية ٨"
          />
        )}
        <p className="mt-8 text-center text-xs text-muted-foreground">Updates every 20 seconds.</p>
        <div className="mt-6 text-center"><Link href="/give" data-testid="link-track-give" className="inline-flex rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D]">Give another iftar</Link></div>
      </section>
    </div>
  );
}
