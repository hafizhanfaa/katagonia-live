import { isOffline } from "./errors";
import { pageName } from "./page-name";

const MOST = 5;
const seen = new Set<string>();
const SIGNED_OUT = /^\/(masuk|daftar|lupa-sandi)$/;

/** Jenis galat, halaman, dan letaknya di kode. Pesannya tidak ikut, karena bisa memuat isi pidato. */
export function errorPlace(error: Error, path: string) {
  const [, file, line, column] = /([\w.~-]+\.js)[^\s:)]*:(\d+):(\d+)/.exec(error.stack ?? "") ?? [];
  return [error.name, pageName(path), file && `${file}:${line}:${column}`].filter(Boolean).join(",");
}

/**
 * `broken`: seluruh halaman gagal. `form_failed`: kiriman formulir gagal. `script_error`: galat lain di browser.
 * Galat dari server hanya membawa `digest`, yang mempertemukannya dengan `server.error`.
 */
export function logError(kind: "broken" | "form_failed" | "script_error", error: unknown) {
  if (!(error instanceof Error) || error.name === "AbortError" || isOffline(error)) return;
  if (/-extension:\/\//.test(error.stack ?? "")) return; // galat milik ekstensi browser
  const path = window.location.pathname;
  const detail = (error as Error & { digest?: string }).digest ?? errorPlace(error, path);
  if (seen.has(detail) || seen.size >= MOST) return;
  seen.add(detail);
  const [, first, code] = path.split("/");
  // Pencatatnya baru dimuat saat dibutuhkan, supaya halaman penonton tetap ringan.
  if (first === "a") void import("./log-public").then(({ logPublic }) => logPublic(`viewer.${kind}`, { detail, event: code })).catch(() => {});
  else if (SIGNED_OUT.test(path)) void import("./log-public").then(({ logPublic }) => logPublic(`auth.${kind}`, { detail })).catch(() => {});
  else void import("./log").then(({ log }) => log(`page.${kind}`, { detail })).catch(() => {});
}
