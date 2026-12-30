type Log = { at: string; code: string; detail: string | null };
export type Cause = { code: string; at: string; detail: string | null; minutes: number; ongoing: boolean };

/** Kode yang menandakan masalahnya sudah lewat. Yang tidak ada di sini hanya sesaat, misalnya galat di browser. */
const ENDED_BY: [RegExp, RegExp][] = [
  [/^net\.offline$/, /^net\.online$/],
  [/^relay\.down$/, /^(relay\.up|event\.(ended|idle|abandoned))$/],
  [/^voice\.(reconnecting|denied|missing|refused|unsupported|key_failed)$/, /^(voice\.listening|translate\.\w+|event\.(paused|ended|idle|abandoned))$/],
  [/^translate\./, /^(voice\.\w+|event\.(paused|ended|idle|abandoned))$/],
  [/^action\.start_failed$/, /^event\.started$/],
  [/^action\.status_failed$/, /^event\.(paused|resumed|ended)$/],
  [/^action\.end_failed$/, /^event\.ended$/],
];
const NORMAL = /^event\.|^(voice\.(listening|mic_\w+)|net\.online|relay\.up|action\.taken_over)$/;
export const isNormal = (code: string) => NORMAL.test(code);
const MOST = 3;

/**
 * Dugaan dari catatan sebelum laporan, yang masih berlangsung lebih dulu. `logs` urut dari yang terlama.
 * Galat di satu ponsel penonton jarang menjelaskan keluhan operator, jadi ditaruh paling akhir kecuali penonton yang melapor.
 */
export function likelyCauses(logs: Log[], reportedAt: string, fromViewer = false): Cause[] {
  const aside = (c: Cause) => Number(!fromViewer && c.code.startsWith("viewer."));
  const known = logs.some((l) => l.code === "server.error"); // penyebab dari halaman atau formulir yang gagal
  const found = new Map<string, Cause>();
  logs.forEach((log, i) => {
    if (isNormal(log.code) || (known && /\.(broken|form_failed)$/.test(log.code) && /^\d+$/.test(log.detail ?? ""))) return;
    const end = ENDED_BY.find(([problem]) => problem.test(log.code))?.[1];
    found.delete(log.code); // yang terbaru dipakai
    found.set(log.code, {
      code: log.code, at: log.at, detail: log.detail,
      minutes: Math.max(0, Math.round((Date.parse(reportedAt) - Date.parse(log.at)) / 60_000)),
      ongoing: Boolean(end) && !logs.slice(i + 1).some((l) => end!.test(l.code)),
    });
  });
  return [...found.values()].reverse().sort((a, b) => aside(a) - aside(b) || Number(b.ongoing) - Number(a.ongoing)).slice(0, MOST);
}
