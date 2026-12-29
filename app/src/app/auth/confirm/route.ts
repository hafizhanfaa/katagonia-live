import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";

const NEXT = { email: "/dashboard", recovery: "/ganti-sandi" } as const;

/** Tautan dari email aktivasi dan lupa kata sandi. Tujuannya tetap, tidak dibaca dari alamat. */
export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (token_hash && (type === "email" || type === "recovery")) {
    const db = await serverClient();
    const { error } = await db.auth.verifyOtp({ type, token_hash });
    if (!error) redirect(NEXT[type]);
  }
  redirect("/masuk?pesan=tautan");
}
