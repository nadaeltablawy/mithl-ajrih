import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ShieldCheck, Loader2, MapPin, Clock } from "lucide-react";
import { useListNeeds, getListNeedsQueryKey, getGetSummaryQueryKey, useCreateDonation } from "@workspace/api-client-react";
import { GoldButton, GhostButton } from "@/components/layout";
import { Reflection } from "@/components/reflection";
import { egp, errorMessage, errorStatus, mealPriceUnitLabel, mealUnitLabel, peopleLabel, saveReceipt } from "@/lib/app";
import { usePageMeta } from "@/hooks/use-page-meta";
import { mealImageFor } from "@/components/need-card";

const QUICK = [1, 5, 10, 25];
const STEPS = ["Meals", "Name", "Pay"];
const DEDICATION_OPTIONS = [
  { value: "myself", label: "Myself" },
  { value: "my_parents", label: "My parents" },
  { value: "deceased_loved_one", label: "A loved one who has passed away" },
  { value: "someone_special", label: "Someone special" },
] as const;
type DedicationType = (typeof DEDICATION_OPTIONS)[number]["value"];
type DedicationDraft = { name: string; message: string };

export default function Give() {
  usePageMeta("Give iftar", "Choose how many iftar meals to fund, add your name or give anonymously, and confirm a demo payment.");
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [, navigate] = useLocation();
  const search = useSearch();
  const completeMode = new URLSearchParams(search).get("complete") === "1";
  const qc = useQueryClient();
  const needs = useListNeeds({ query: { queryKey: getListNeedsQueryKey(), refetchInterval: 30000 } });
  const need = needs.data?.find((n) => n.id === id);
  const remaining = need ? Math.max(0, need.mealsTarget - need.mealsFunded) : 0;
  const quickChoices = Array.from(new Set([...QUICK.filter((q) => q <= remaining), remaining]))
    .filter((q) => q >= 1)
    .sort((a, b) => a - b);

  const [step, setStep] = useState(0);
  const [meals, setMeals] = useState(1);
  const [custom, setCustom] = useState("");
  const [capMsg, setCapMsg] = useState("");
  const [name, setName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [dedicationType, setDedicationType] = useState<DedicationType>("myself");
  const [dedicationDrafts, setDedicationDrafts] = useState<Record<DedicationType, DedicationDraft>>({
    myself: { name: "", message: "" },
    my_parents: { name: "", message: "" },
    deceased_loved_one: { name: "", message: "" },
    someone_special: { name: "", message: "" },
  });
  const [error, setError] = useState("");
  const requestId = useRef<string>(crypto.randomUUID());
  const initializedCompleteNeed = useRef<number | null>(null);
  const create = useCreateDonation();
  const customValue = custom === "" ? null : Number(custom);
  const customValid = custom === "" || (/^\d+$/.test(custom) && Number.isSafeInteger(customValue) && customValue! >= 1 && customValue! <= remaining);
  const selectedMeals = custom === "" ? meals : customValid ? customValue : null;
  const total = selectedMeals === null || !need ? null : selectedMeals * need.pricePerMeal;
  const activeDedication = dedicationDrafts[dedicationType];
  const recipientLabel = DEDICATION_OPTIONS.find((option) => option.value === dedicationType)?.label ?? "Myself";

  useEffect(() => {
    if (!completeMode || !need || initializedCompleteNeed.current === need.id) return;
    initializedCompleteNeed.current = need.id;
    if (need.status === "open" && !need.fundingClosed && remaining > 0) {
      setMeals(remaining);
      setCustom("");
      setCapMsg("");
      setStep(1);
    }
  }, [completeMode, need?.id, need?.status, need?.fundingClosed, remaining]);

  const choose = (n: number) => {
    if (!Number.isSafeInteger(n) || n < 1 || n > remaining) return;
    setMeals(n);
    setCustom("");
    setCapMsg("");
  };

  useEffect(() => {
    if (remaining < 1) return;
    if (meals > remaining) setMeals(remaining);
    if (custom !== "" && Number.isSafeInteger(Number(custom)) && Number(custom) > remaining) {
      setCustom(String(remaining));
    }
  }, [remaining]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (s: number) => { setStep(s); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const confirm = () => {
    if (!need || selectedMeals === null) return;
    setError("");
    const trimmed = name.trim();
    const cleanDedicationName = activeDedication.name.trim();
    const cleanDedicationMessage = activeDedication.message.trim();
    create.mutate({ data: {
      needId: need.id,
      meals: selectedMeals,
      anonymous,
      requestId: requestId.current,
      ...(dedicationType !== "myself" ? { dedicationType } : {}),
      ...(!anonymous && trimmed ? { donorName: trimmed } : {}),
      ...(dedicationType !== "myself" && cleanDedicationName ? { dedicationName: cleanDedicationName } : {}),
      ...(dedicationType !== "myself" && cleanDedicationMessage ? { dedicationMessage: cleanDedicationMessage } : {}),
    } }, {
      onSuccess: (receipt) => {
        saveReceipt(receipt);
        qc.invalidateQueries({ queryKey: getListNeedsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
        requestId.current = crypto.randomUUID();
        navigate("/thank-you");
      },
      onError: (e) => {
        setError(errorMessage(e));
        if (errorStatus(e) === 409) {
          requestId.current = crypto.randomUUID();
          qc.invalidateQueries({ queryKey: getListNeedsQueryKey() });
          qc.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
          setStep(0);
        }
      },
    });
  };

  if (needs.isLoading) return (
    <div className="mx-auto max-w-lg px-5 py-12 space-y-4">
      <div className="h-6 w-40 rounded bg-muted animate-pulse" /><div className="h-40 rounded-[26px] bg-muted animate-pulse" /><div className="h-64 rounded-[26px] bg-muted animate-pulse" />
    </div>
  );

  if (needs.isError || !need || remaining === 0 || need.status !== "open" || need.fundingClosed) {
    const msg = needs.isError ? "We couldn't load this need." : !need ? "We couldn't find this iftar need." : (remaining === 0 || need.status === "fully funded") ? "This need is fully funded — الحمد لله" : "Funding for this iftar has closed";
    return (
      <div className="mx-auto max-w-lg px-5 py-20 text-center rise">
        <p className="text-xl font-semibold" data-testid="text-give-unavailable">{msg}</p>
        <p className="mt-2 text-sm text-muted-foreground">Other charities still need meals today.</p>
        <div className="mt-8 flex justify-center gap-3">
          {needs.isError && <GhostButton onClick={() => needs.refetch()} data-testid="button-retry-need">Try again</GhostButton>}
          <Link href="/give" data-testid="link-back-needs" className="inline-flex items-center rounded-full bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F1B2D]">See today's needs</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-5 py-8 sm:py-12">
      <button onClick={() => (step === 0 ? navigate("/give") : go(step - 1))} data-testid="button-back" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> {step === 0 ? "Today's needs" : "Back"}
      </button>

      <div className="mt-6 rounded-[26px] night-sky p-5 text-[#FAF6EE] border border-[#C9A227]/30">
        <div className="mb-4 flex items-center gap-3">
          <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#C9A227]/30 bg-[#FAF6EE]">
            <img src={need.mealPhotoUrl || mealImageFor(need.mealName)} alt={need.mealName} className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#FAF6EE]">{need.mealName}</p>
            {!need.mealPhotoUrl && <p className="mt-0.5 text-[10px] text-[#FAF6EE]/60">Illustrative photo</p>}
          </div>
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#C9A227] text-lg font-semibold text-[#0F1B2D]">{need.logoInitial}</span>
            <div className="min-w-0">
              <p className="font-semibold" data-testid="text-give-charity">{need.charityName}</p>
              <p className="text-sm text-[#FAF6EE]/60">{need.neighborhood}</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-[#C9A227]/45 bg-[#C9A227]/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#C9A227]" data-testid="text-give-ref">{need.referenceCode}</span>
        </div>
        <p className="mt-4 text-sm font-medium text-[#C9A227]" data-testid="text-give-meal">{need.mealName} · {egp(need.pricePerMeal)} / {mealPriceUnitLabel(need.mealName)} · {need.restaurantName}</p>
        {need.mealDescription && <p className="mt-1 text-xs text-[#FAF6EE]/60">{need.mealDescription}</p>}
        <div className="mt-3 grid gap-1.5 text-xs text-[#FAF6EE]/70">
          <p className="flex gap-2"><MapPin className="h-3.5 w-3.5 text-[#C9A227]" />{need.deliveryPlace}</p>
          <p className="flex gap-2"><Clock className="h-3.5 w-3.5 text-[#C9A227]" />{need.deliveryTime} · {need.fundingClosed ? "Funding closed" : need.demoMode ? `Funding closes ${need.fundingClosesAt}` : `Funding closes at ${need.fundingClosesAt}`}</p>
        </div>
      </div>

      <ol className="mt-8 flex items-center gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={"grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-all duration-300 " + (i < step ? "bg-[#C9A227] text-[#0F1B2D]" : i === step ? "bg-[#0F1B2D] text-[#C9A227] ring-4 ring-[#C9A227]/20" : "bg-muted text-muted-foreground")}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={"text-xs font-medium " + (i === step ? "text-foreground" : "text-muted-foreground")}>{s}</span>
            {i < 2 && <span className={"h-px flex-1 transition-colors duration-500 " + (i < step ? "bg-[#C9A227]" : "bg-border")} />}
          </li>
        ))}
      </ol>

      {error && (
        <div role="alert" data-testid="text-donation-error" className="mt-6 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
      )}

      <div key={step} className="rise mt-6 rounded-[26px] border border-[#C9A227]/30 bg-card p-6 shadow-[var(--shadow)]">
        {step === 0 && (
          <div>
            <h1 className="text-xl font-semibold">How many {mealUnitLabel(need.mealName, 2)}?</h1>
            <p className="mt-1 text-sm text-muted-foreground">{egp(need.pricePerMeal)} per {mealUnitLabel(need.mealName, 1)} · {remaining} {mealUnitLabel(need.mealName, remaining)} left today</p>
            <p className="mt-1 text-xs text-muted-foreground">Each {mealUnitLabel(need.mealName, 1)} feeds {need.feeds} {need.feeds === 1 ? "person" : "people"}; {selectedMeals === null ? "enter a valid quantity below" : `this gift reaches ${peopleLabel(selectedMeals * need.feeds)}.`}</p>
            <div className={"mt-6 grid gap-2.5 " + (quickChoices.length > 2 ? "grid-cols-3" : "grid-cols-2")}>
              {quickChoices.map((q) => {
                const active = meals === q && custom === "";
                return (
                  <button key={q} onClick={() => { setCustom(""); choose(q); }} data-testid={"button-meals-" + q}
                    className={"rounded-2xl border py-4 text-lg font-semibold tabular-nums transition-all duration-200 active:scale-95 " + (active ? "border-[#C9A227] bg-[#0F1B2D] text-[#C9A227]" : "border-[#C9A227]/30 hover:border-[#C9A227] hover:bg-[#C9A227]/5")}>
                    {q}
                  </button>
                );
              })}
            </div>
            <Reflection
              className="mt-3"
              compact
              arabic="اتَّقُوا النارَ ولو بشِقِّ تمرةٍ"
              ornament="hadith"
              english="Protect yourselves from the Fire, even with half a date. (Every meal counts.)"
              source="متفق عليه"
            />
            <label className="mt-5 block text-sm font-medium" htmlFor="custom-meals">Or a custom number</label>
            <input id="custom-meals" type="number" inputMode="numeric" min={1} max={remaining} step={1} value={custom} placeholder="e.g. 12" data-testid="input-custom-meals"
              onChange={(e) => {
                const v = e.target.value;
                setCustom(v);
                const n = Number(v);
                if (/^\d+$/.test(v) && Number.isSafeInteger(n) && n >= 1 && n <= remaining) {
                  setMeals(n);
                  setCapMsg("");
                } else {
                  setCapMsg("Enter a whole number from 1 to " + remaining + ".");
                }
              }}
              className="mt-2 w-full rounded-2xl border border-input bg-background px-4 py-3 text-base tabular-nums outline-none transition-shadow focus:border-[#C9A227] focus:ring-4 focus:ring-[#C9A227]/15" />
            {!customValid && <p className="mt-3 rounded-xl bg-[#C9A227]/12 px-3.5 py-2.5 text-sm font-medium text-[#7A5F0C]" data-testid="text-cap-message">{capMsg || `Enter a whole number from 1 to ${remaining}.`}</p>}
            <div className="mt-6 flex items-baseline justify-between border-t border-dashed border-[#C9A227]/30 pt-5">
              <span className="text-sm text-muted-foreground">{selectedMeals === null ? "Quantity unavailable" : `${selectedMeals} ${mealUnitLabel(need.mealName, selectedMeals)} · ${peopleLabel(selectedMeals * need.feeds)}`}</span>
              <span className="text-2xl font-semibold tabular-nums" data-testid="text-total">{total === null ? "—" : egp(total)}</span>
            </div>
            <GoldButton className="mt-6 w-full" onClick={() => go(1)} disabled={!customValid || selectedMeals === null} data-testid="button-next-name">Continue</GoldButton>
          </div>
        )}

        {step === 1 && (
          <div>
            <h1 className="text-xl font-semibold">Your name</h1>
            <p className="mt-1 text-sm text-muted-foreground">Optional. Shown to the charity with your gift.</p>
            {selectedMeals !== null && total !== null && (
              <p className="mt-4 rounded-xl bg-[#FBF5E4] px-4 py-3 text-sm font-medium text-[#6E5714]" data-testid="text-selected-gift">
                {selectedMeals} {mealUnitLabel(need.mealName, selectedMeals)} · {peopleLabel(selectedMeals * need.feeds)} · {egp(total)}
              </p>
            )}
            <input type="text" maxLength={80} value={name} disabled={anonymous} onChange={(e) => setName(e.target.value)} placeholder="Your name" data-testid="input-donor-name"
              className="mt-5 w-full rounded-2xl border border-input bg-background px-4 py-3 text-base outline-none transition-all focus:border-[#C9A227] focus:ring-4 focus:ring-[#C9A227]/15 disabled:opacity-45" />
            <button type="button" role="switch" aria-checked={anonymous} onClick={() => setAnonymous((a) => !a)} data-testid="toggle-anonymous"
              className={"mt-4 flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-left transition-all " + (anonymous ? "border-[#C9A227] bg-[#C9A227]/8" : "border-[#C9A227]/30 hover:border-[#C9A227]/60")}>
              <span className="text-sm font-medium">Give anonymously</span>
              <span className={"relative h-6 w-11 rounded-full transition-colors duration-300 " + (anonymous ? "bg-[#C9A227]" : "bg-muted")}>
                <span className={"absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-[#FAF6EE] shadow transition-transform duration-300 " + (anonymous ? "translate-x-5" : "")} />
              </span>
            </button>
            <fieldset className="mt-6">
              <legend className="text-sm font-medium">Give on behalf of</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {DEDICATION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={dedicationType === option.value}
                    onClick={() => setDedicationType(option.value)}
                    data-testid={"button-dedication-" + option.value}
                    className={"min-h-11 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors " + (dedicationType === option.value ? "border-[#C9A227] bg-[#FBF5E4] font-semibold text-[#6E5714]" : "border-[#C9A227]/25 hover:border-[#C9A227]/60")}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>
            {dedicationType !== "myself" && (
              <div className="mt-4 space-y-3 rounded-2xl border border-[#C9A227]/25 bg-[#FBF5E4]/60 p-4" data-testid="panel-private-dedication">
                <p className="text-xs leading-relaxed text-muted-foreground">Private: this dedication won&apos;t appear on public tracking pages or to other donors.</p>
                <label className="block text-sm font-medium" htmlFor="dedication-name">Their name (optional)</label>
                <input id="dedication-name" type="text" maxLength={80} value={activeDedication.name} onChange={(e) => setDedicationDrafts((drafts) => ({ ...drafts, [dedicationType]: { ...drafts[dedicationType], name: e.target.value } }))} placeholder="Name" data-testid="input-dedication-name"
                  className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none transition-shadow focus:border-[#C9A227] focus:ring-4 focus:ring-[#C9A227]/15" />
                <label className="block text-sm font-medium" htmlFor="dedication-message">Short private dedication (optional)</label>
                <textarea id="dedication-message" rows={3} maxLength={240} value={activeDedication.message} onChange={(e) => setDedicationDrafts((drafts) => ({ ...drafts, [dedicationType]: { ...drafts[dedicationType], message: e.target.value } }))} placeholder="A few words, just for you" data-testid="input-dedication-message"
                  className="w-full resize-y rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none transition-shadow focus:border-[#C9A227] focus:ring-4 focus:ring-[#C9A227]/15" />
              </div>
            )}
            <GoldButton className="mt-7 w-full" onClick={() => go(2)} data-testid="button-next-pay">Continue to payment</GoldButton>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-3.5 py-2.5 text-xs font-semibold text-[#C9A227]" data-testid="text-demo-label">
              <ShieldCheck className="h-4 w-4 shrink-0" /> Demo payment — no real money is charged
            </div>
            <h1 className="mt-6 text-xl font-semibold">Pay</h1>
            <dl className="mt-4 divide-y divide-[#C9A227]/20 text-sm">
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">Meals</dt><dd className="font-medium tabular-nums">{selectedMeals} × {egp(need.pricePerMeal)}</dd></div>
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">Restaurant</dt><dd className="font-medium text-right">{need.mealName} · {need.restaurantName}</dd></div>
              <div className="flex justify-between py-3"><dt className="text-muted-foreground">From</dt><dd className="font-medium">{anonymous ? "Anonymous" : name.trim() || "Anonymous"}</dd></div>
              {dedicationType !== "myself" && (
                <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid="row-payment-dedication">
                  <p className="min-w-0 break-words text-sm font-medium" data-testid="text-payment-dedication">
                    <span className="text-muted-foreground">On behalf of:</span> {recipientLabel}{activeDedication.name.trim() ? ` — ${activeDedication.name.trim()}` : ""}
                  </p>
                  <button type="button" onClick={() => go(1)} data-testid="button-edit-dedication" className="self-start text-sm font-semibold text-[#8A6C0E] underline-offset-4 hover:underline">Edit</button>
                </div>
              )}
              <div className="flex justify-between py-4"><dt className="font-semibold">Total</dt><dd className="text-2xl font-semibold tabular-nums" data-testid="text-pay-total">{total === null ? "—" : egp(total)}</dd></div>
            </dl>
            <GoldButton className="mt-4 w-full" onClick={confirm} disabled={create.isPending} data-testid="button-confirm-payment">
              {create.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Confirming</> : "Confirm demo payment"}
            </GoldButton>
          </div>
        )}
      </div>
    </div>
  );
}
