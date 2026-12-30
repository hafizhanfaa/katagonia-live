import "server-only";
import { allowed } from "./engine/session";
import type { Voice } from "./engine/types";

/**
 * Selama paket bisa diaktifkan tanpa bayar, siapa pun bisa menghabiskan saldo Soniox.
 * Karena itu mesin suara asli hanya untuk akun di SONIOX_ACCOUNTS. Akun lain memakai mesin gratis di browser.
 */
export const speechReady = (email: string) => Boolean(process.env.SONIOX_API_KEY) && allowed(process.env.SONIOX_ACCOUNTS, email);

/** SAMPLE_VOICE hanya untuk tes otomatis, yang tidak punya mikrofon. */
export const voiceFor = (email: string): Voice =>
  speechReady(email) ? "soniox" : process.env.SAMPLE_VOICE === "1" ? "sample" : "browser";

function addresses() {
  const test = process.env.SONIOX_TEST_URL;
  if (test) return { api: test, socket: `${test.replace(/^http/, "ws")}/transcribe-websocket` };
  const region = process.env.SONIOX_REGION;
  const domain = region ? `${region}.soniox.com` : "soniox.com";
  return { api: `https://api.${domain}`, socket: `wss://stt-rt.${domain}/transcribe-websocket` };
}

/** Kunci sementara untuk browser. Kunci utama tidak pernah keluar dari server. */
export async function temporaryKey(reference: string): Promise<{ apiKey: string; url: string }> {
  const { api, socket } = addresses();
  const res = await fetch(`${api}/v1/auth/temporary-api-key`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.SONIOX_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      usage_type: "transcribe_websocket", expires_in_seconds: 60, single_use: true,
      max_session_duration_seconds: 18_000, client_reference_id: reference,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Soniox menolak membuat kunci sementara (${res.status}).`);
  const { api_key } = (await res.json()) as { api_key: string };
  return { apiKey: api_key, url: socket };
}
