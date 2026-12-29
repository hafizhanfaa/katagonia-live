import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { serverClient } from "@/lib/supabase/server";

/**
 * Tautan dari email aktivasi dan lupa kata sandi. Tujuannya tetap, tidak dibaca dari alamat.
 * `token_hash` datang dari email buatan kita dan bisa dibuka di perangkat mana pun.
 * `code` datang dari email bawaan Supabase, yang sudah memeriksa tautannya lebih dulu.
 *
 * Aktivasi sengaja tidak membuat orang langsung masuk. Supabase memakai sandi dari pendaftaran
 * pertama, jadi orang lain bisa mendaftarkan email ini lebih dulu dengan sandinya sendiri.
 * Dengan wajib masuk, pemilik email akan tahu sandinya tidak cocok lalu menggantinya.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");

  if (type === "recovery" && (token_hash || code)) {
    const { auth } = await serverClient();
    const { error } = token_hash ? await auth.verifyOtp({ type, token_hash }) : await auth.exchangeCodeForSession(code!);
    if (!error) redirect("/ganti-sandi");
  } else if (type === "email" && token_hash) {
    const { auth } = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await auth.verifyOtp({ type, token_hash });
    if (!error) {
      await auth.signOut({ scope: "local" });
      redirect("/masuk?pesan=aktif");
    }
  } else if (code) {
    redirect("/masuk?pesan=aktif");
  }
  redirect("/masuk?pesan=tautan");
}
