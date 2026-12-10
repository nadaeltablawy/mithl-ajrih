import { useEffect, useState } from "react";

const MAGHRIB_MIN = 17 * 60;

function cairoMinutes(d: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function useMaghrib(demoMinutesUntilDelivery?: number | null) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(t); }, []);
  if (demoMinutesUntilDelivery != null) {
    const elapsed = Math.max(0, Math.floor((Date.now() - now.getTime()) / 60000));
    const left = Math.max(0, demoMinutesUntilDelivery - elapsed);
    const h = Math.floor(left / 60), m = left % 60;
    return { passed: false, label: "Maghrib in " + (h ? h + "h " : "") + m + "m" };
  }
  const mins = cairoMinutes(now);
  const left = MAGHRIB_MIN - mins;
  if (left <= 0) return { passed: true, label: "Maghrib has passed in Cairo" };
  const h = Math.floor(left / 60), m = left % 60;
  return { passed: false, label: "Maghrib in " + (h ? h + "h " : "") + m + "m" };
}
