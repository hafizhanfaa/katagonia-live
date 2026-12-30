import type { Instrumentation } from "next";
import { SUPABASE_URL } from "@/lib/env";
import { serverDetail } from "@/lib/log-code";

/**
 * Galat server masuk ke catatan sistem. Pesan galat, alamat lengkap, dan header tidak dicatat,
 * karena bisa memuat kata pencarian, tautan aktivasi, atau cookie.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _, context) => {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/write_log`, {
      method: "POST",
      headers: { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_code: "server.error", p_detail: serverDetail(error, context.routePath) }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Catatan yang gagal tidak boleh menambah gangguan.
  }
};
