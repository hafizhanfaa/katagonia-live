import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";

/** Tombol Keluar. */
export async function POST() {
  const db = await serverClient();
  await db.auth.signOut({ scope: "local" });
  redirect("/?bye=1");
}

/** Dipakai saat cookie sesi masih ada tetapi akunnya sudah tidak berlaku. */
export async function GET() {
  const db = await serverClient();
  const { data } = await db.auth.getUser();
  if (data.user) redirect("/dashboard");
  await db.auth.signOut({ scope: "local" });
  redirect("/masuk");
}
