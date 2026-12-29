import type { Lang } from "./types";
import { LANG_NAME } from "./types";

const TZ = "Asia/Jakarta";

export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function duration(seconds: number): string {
  const minutes = Math.ceil(Math.max(0, seconds) / 60);
  if (minutes < 60) return `${minutes} menit`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} jam ${rest} menit` : `${minutes / 60} jam`;
}

export const dateText = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));

export const timeText = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));

export const langPair = (source: Lang, target: Lang | null) =>
  target ? `${LANG_NAME[source]} ke ${LANG_NAME[target]}` : LANG_NAME[source];

/** 00:01:02,345 seperti yang diminta format SRT. */
export function srtTime(ms: number): string {
  const v = Math.max(0, Math.round(ms));
  return `${clock(v / 1000)},${String(v % 1000).padStart(3, "0")}`;
}
