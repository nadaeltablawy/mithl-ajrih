import { useRef, useState } from "react";
import { Camera, Loader2, Plus, Trash2, X } from "lucide-react";
import { requestUploadUrl, type MealOption, type MealOptionInput, type UploadInputContentType } from "@workspace/api-client-react";
import { Field, TextInput, TextArea } from "./portal";

export type MealDraft = { key: string; id?: number; name: string; description: string; price: string; feeds: number; photoObjectPath: string | null; preview: string | null };

const TYPES: UploadInputContentType[] = ["image/jpeg", "image/png", "image/webp"];
let seq = 0;
export const blankMeal = (): MealDraft => ({ key: "m" + ++seq, name: "", description: "", price: "", feeds: 1, photoObjectPath: null, preview: null });
export const draftFrom = (m: MealOption): MealDraft => ({
  key: "m" + ++seq, id: m.id, name: m.name, description: m.description, price: String(m.pricePerMeal),
  feeds: m.feeds,
  photoObjectPath: m.photoUrl ? m.photoUrl.replace(/^\/api\/storage/, "") : null, preview: m.photoUrl,
});

/** Validates drafts; returns error string or mapped inputs. */
export function toInputs(drafts: MealDraft[]): string | MealOptionInput[] {
  if (drafts.length < 1) return "Add at least one meal option.";
  const out: MealOptionInput[] = [];
  for (const [i, d] of drafts.entries()) {
    const p = Math.floor(Number(d.price));
    if (d.name.trim().length < 2) return `Meal ${i + 1}: add a name (at least 2 characters).`;
    if (d.description.trim().length < 3) return `Meal ${i + 1}: describe what's included.`;
    if (!(p >= 1 && p <= 100000)) return `Meal ${i + 1}: price must be between 1 and 100,000 EGP.`;
    out.push({ ...(d.id ? { id: d.id } : {}), name: d.name.trim(), description: d.description.trim(), pricePerMeal: p, feeds: d.feeds, photoObjectPath: d.photoObjectPath });
  }
  return out;
}

export function MenuEditor({ meals, onChange }: { meals: MealDraft[]; onChange: (m: MealDraft[]) => void }) {
  const update = (key: string, patch: Partial<MealDraft>) => onChange(meals.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  return (
    <div className="space-y-4">
      {meals.map((m, i) => (
        <MealCard key={m.key} meal={m} index={i} canRemove={meals.length > 1} onPatch={(p) => update(m.key, p)} onRemove={() => onChange(meals.filter((x) => x.key !== m.key))} />
      ))}
      {meals.length < 3 && (
        <button type="button" onClick={() => onChange([...meals, blankMeal()])} data-testid="button-add-meal"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#C9A227]/60 bg-[#FBF5E4] px-4 py-3 text-sm font-semibold text-[#8A6C0E] transition-colors hover:border-[#C9A227]">
          <Plus className="h-4 w-4" /> Add another meal option <span className="text-xs font-normal text-muted-foreground">({meals.length} of 3)</span>
        </button>
      )}
    </div>
  );
}

function MealCard({ meal, index, canRemove, onPatch, onRemove }: { meal: MealDraft; index: number; canRemove: boolean; onPatch: (p: Partial<MealDraft>) => void; onRemove: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const upload = async (f: File | undefined) => {
    setErr("");
    if (!f) return;
    if (!TYPES.includes(f.type as UploadInputContentType)) return setErr("Use a JPG, PNG or WebP photo.");
    if (f.size > 5 * 1024 * 1024) return setErr("Photo must be 5 MB or smaller.");
    setBusy(true);
    try {
      const t = await requestUploadUrl({ purpose: "meal", name: f.name.slice(0, 200) || "meal", size: f.size, contentType: f.type as UploadInputContentType });
      const r = await fetch(t.uploadURL, { method: "PUT", body: f, headers: { "Content-Type": f.type } });
      if (!r.ok) throw new Error("upload");
      onPatch({ photoObjectPath: t.objectPath, preview: URL.createObjectURL(f) });
    } catch { setErr("The photo didn't upload. Try again."); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-[22px] border border-[#C9A227]/30 bg-[#FFFDF8] p-4 space-y-3" data-testid={"card-meal-" + index}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8A6C0E]">Meal option {index + 1}</p>
        {canRemove && <button type="button" onClick={onRemove} data-testid={"button-remove-meal-" + index} className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /> Remove</button>}
      </div>
      <Field label="Meal name"><TextInput value={meal.name} onChange={(e) => onPatch({ name: e.target.value })} placeholder="Standard iftar box" maxLength={80} data-testid={"input-meal-name-" + index} /></Field>
      <Field label="What's included"><TextArea rows={2} value={meal.description} onChange={(e) => onPatch({ description: e.target.value })} placeholder="Rice, chicken, molokhia, salad, dates and juice" maxLength={300} data-testid={"input-meal-desc-" + index} /></Field>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <Field label="Price per meal (EGP)"><TextInput type="number" inputMode="numeric" min={1} value={meal.price} onChange={(e) => onPatch({ price: e.target.value })} placeholder="85" data-testid={"input-meal-price-" + index} /></Field>
        <div className="flex shrink-0 items-center gap-2">
          {meal.preview ? (
            <span className="relative">
              <img src={meal.preview} alt="" className="h-[50px] w-[50px] rounded-xl object-cover border border-[#C9A227]/30" />
              <button type="button" aria-label="Remove photo" onClick={() => onPatch({ photoObjectPath: null, preview: null })} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#0F1B2D] text-[#C9A227]"><X className="h-3 w-3" /></button>
            </span>
          ) : null}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} data-testid={"input-meal-photo-" + index} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} data-testid={"button-meal-photo-" + index}
            className="inline-flex h-[50px] items-center gap-1.5 rounded-2xl border border-[#C9A227]/50 px-3 text-xs font-semibold hover:bg-[#C9A227]/10 disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} {meal.preview ? "Change" : "Photo"}
          </button>
        </div>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}
