import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { FORGET, sessionOptions } from "./remember";

export async function serverClient() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(items) {
        try {
          for (const { name, value, options } of items) store.set(name, value, sessionOptions(options, store.has(FORGET)));
        } catch {
          // Server Component tidak boleh menulis cookie; proxy.ts yang memperbarui sesi.
        }
      },
    },
  });
}

/** Mencocokkan kata sandi tanpa menyentuh sesi yang sedang dipakai. */
export async function checkPassword(email: string, password: string) {
  const { auth } = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await auth.signInWithPassword({ email, password });
  if (!error) await auth.signOut({ scope: "local" });
  return error;
}

/** Melewati semua izin RLS. Hanya untuk mengubah paket dan menghapus akun dari server. */
export function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY belum diisi.");
  return createClient(SUPABASE_URL, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
