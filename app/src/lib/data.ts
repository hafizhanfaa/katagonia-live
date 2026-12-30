import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { sessionGone } from "@/lib/supabase/session";
import { EVENT_COLUMNS, type EventRow, type Lang, type PlanCode, type PlanLimits, type SegmentRow } from "@/lib/types";

export type Account = {
  id: string;
  email: string;
  name: string;
  sourceLang: Lang;
  plan: PlanCode | null;
  limits: PlanLimits | null;
  usedSeconds: number;
  usedEvents: number;
};

/** Satu-satunya pintu untuk mengetahui siapa yang login. Diperiksa ke server Auth, bukan cuma cookie. */
export const getAccount = cache(async (): Promise<Account> => {
  const db = await serverClient();
  const { data: auth, error } = await db.auth.getUser();
  if (!sessionGone(error)) throw error;
  if (!auth.user) redirect("/auth/keluar"); // membersihkan cookie sesi yang sudah tidak berlaku

  const [profile, usage] = await Promise.all([
    db.from("profiles").select("name,source_lang,plan,limits:plan_limits(*)").eq("id", auth.user.id).single(),
    db.rpc("my_usage").single<{ used_seconds: number; used_events: number }>(),
  ]);
  if (profile.error) throw profile.error;
  if (usage.error) throw usage.error;

  return {
    id: auth.user.id,
    email: auth.user.email ?? "",
    name: profile.data.name,
    sourceLang: profile.data.source_lang,
    plan: profile.data.plan,
    limits: profile.data.limits as unknown as PlanLimits | null,
    usedSeconds: usage.data.used_seconds,
    usedEvents: usage.data.used_events,
  };
});

/** Tanpa jawaban berarti bukan admin. Halaman lain tidak boleh ikut gagal karenanya. */
export const isAdmin = cache(async () => (await (await serverClient()).rpc("is_admin")).data === true);

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Acara milik orang lain sengaja dijawab 404, bukan 403. */
export async function getEvent(id: string): Promise<EventRow> {
  await getAccount();
  if (!UUID.test(id)) notFound();
  const db = await serverClient();
  const { data, error } = await db.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle<EventRow>();
  if (error) throw error;
  if (!data) notFound();
  return data;
}

export async function getSegments(eventId: string): Promise<SegmentRow[]> {
  const db = await serverClient();
  const rows: SegmentRow[] = [];
  // Supabase membatasi 1000 baris sekali ambil; acara panjang bisa lebih.
  for (;;) {
    const { data, error } = await db
      .from("segments")
      .select("seq,source_text,target_text,start_ms,end_ms,created_at")
      .eq("event_id", eventId)
      .gt("seq", rows.at(-1)?.seq ?? 0)
      .order("seq")
      .limit(1000)
      .returns<SegmentRow[]>();
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
