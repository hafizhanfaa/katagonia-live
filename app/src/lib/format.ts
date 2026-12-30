import type { Lang } from "./types";
import { UI, type UiLang } from "./ui";

const TZ = "Asia/Jakarta";

export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function duration(seconds: number, ui: UiLang): string {
  const t = UI[ui];
  const minutes = Math.ceil(Math.max(0, seconds) / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return t.minutes(rest);
  return rest ? `${t.hours(hours)} ${t.minutes(rest)}` : t.hours(hours);
}

const LOCALE: Record<UiLang, string> = { id: "id-ID", en: "en-GB" };

export const dateText = (iso: string, ui: UiLang) =>
  new Intl.DateTimeFormat(LOCALE[ui], { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));

export const timeText = (iso: string, ui: UiLang) =>
  new Intl.DateTimeFormat(LOCALE[ui], { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));

export const langPair = (source: Lang, target: Lang | null, ui: UiLang) => {
  const { lang, pair } = UI[ui];
  return target ? pair(lang[source], lang[target]) : lang[source];
};

/** 00:01:02,345 seperti yang diminta format SRT. */
export function srtTime(ms: number): string {
  const v = Math.max(0, Math.round(ms));
  return `${clock(v / 1000)},${String(v % 1000).padStart(3, "0")}`;
}
