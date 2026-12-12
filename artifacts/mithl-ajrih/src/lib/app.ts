import type { DonationReceipt } from "@workspace/api-client-react";

export const RECEIPT_KEY = "mithl-ajrih:last-receipt";

export function saveReceipt(r: DonationReceipt) {
  try { sessionStorage.setItem(RECEIPT_KEY, JSON.stringify(r)); } catch { /* storage unavailable */ }
}

export function loadReceipt(): DonationReceipt | null {
  try {
    const raw = sessionStorage.getItem(RECEIPT_KEY);
    return raw ? (JSON.parse(raw) as DonationReceipt) : null;
  } catch { return null; }
}

export function appUrl() {
  return window.location.origin + import.meta.env.BASE_URL;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

export const egp = (n: number) => new Intl.NumberFormat("en-EG").format(n) + " EGP";

export function mealUnitLabel(mealName: string, count: number): string {
  const name = mealName.trim().toLowerCase();
  if (name === "family iftar tray") return count === 1 ? "family tray" : "family trays";
  if (count === 1) return name;
  if (name.endsWith("tray")) return name.slice(0, -1) + "ys";
  if (name.endsWith("box")) return name + "es";
  if (/[aeiou]y$/.test(name)) return name + "s";
  if (name.endsWith("y")) return name.slice(0, -1) + "ies";
  if (name.endsWith("s")) return name;
  return name + "s";
}

export function mealPriceUnitLabel(mealName: string): string {
  const name = mealName.trim().toLowerCase();
  if (name === "family iftar tray") return "family tray";
  if (name.split(/\s+/).includes("tray")) return "tray";
  return "meal";
}

export function peopleLabel(count: number): string {
  return count === 1 ? "1 fasting person" : `${count} fasting people`;
}

export function errorStatus(e: unknown): number | undefined {
  if (e && typeof e === "object" && "status" in e && typeof (e as { status: unknown }).status === "number") return (e as { status: number }).status;
  return undefined;
}
export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "data" in e) {
    const d = (e as { data: unknown }).data;
    if (d && typeof d === "object" && "error" in d && typeof (d as { error: unknown }).error === "string") return (d as { error: string }).error;
  }
  return "Something went wrong. Please try again.";
}
