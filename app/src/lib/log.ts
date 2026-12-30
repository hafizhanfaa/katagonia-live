import { logDetail } from "./log-code";
import { SendQueue } from "./send-queue";
import { browserClient } from "./supabase/browser";

type Entry = { code: string; detail?: string; event?: string; at: number };

// Internet putus adalah penyebab yang paling sering dicari, jadi catatannya ditahan sampai tersambung.
const queue = new SendQueue<Entry>(async ({ code, detail, event, at }) => {
  const { error } = await browserClient().rpc("write_log", { p_code: code, p_detail: detail, p_event: event, p_age_ms: Date.now() - at });
  return error && !error.code ? "retry" : "ok"; // berkode berarti sampai ke server tetapi ditolak
}, undefined, 5000);

/**
 * Menulis ke catatan sistem yang dibaca admin. Hanya kode, tidak pernah isi pidato, email, atau pesan galat.
 * Arti setiap kode ada di `report.logs` di `ui/id.ts` dan `ui/en.ts`.
 */
export const log = (code: string, options: { detail?: string | number; event?: string } = {}) =>
  queue.push({ code, event: options.event, at: Date.now(), detail: options.detail === undefined ? undefined : logDetail(String(options.detail)) });
