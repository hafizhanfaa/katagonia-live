import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { DB_TIMEOUT_MS } from "./session";

let client: SupabaseClient | undefined;

/** Klien penonton: selalu anonim, walaupun operator membukanya di browser yang sama. */
export function viewerClient(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: "katagonia-penonton" },
    db: { timeout: DB_TIMEOUT_MS },
  });
  return client;
}
