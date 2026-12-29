import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

/** Klien untuk operator yang sudah login (memakai cookie sesi). */
export const browserClient = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
