import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";

const NEXT = { email: "/dashboard", recovery: "/ganti-sandi" } as const;

/**
 * Tautan dari email aktivasi dan lupa kata sandi. Tujuannya tetap, tidak dibaca dari alamat.
 * `token_hash` datang dari email buatan kita dan bisa dibuka di perangkat mana pun.
 * `code` datang dari email bawaan Supabase dan hanya berlaku di browser yang meminta.
 */
export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (token_hash && (type === "email" || type === "recovery")) {
    const db = await serverClient();
    const { error } = await db.auth.verifyOtp({ type, token_hash });
    if (!error) redirect(NEXT[type]);
  }
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const db = await serverClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) redirect(NEXT[type === "recovery" ? "recovery" : "email"]);
  }
  redirect("/masuk?pesan=tautan");
}
