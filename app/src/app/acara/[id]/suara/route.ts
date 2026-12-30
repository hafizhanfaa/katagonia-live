import { getAccount, getEvent } from "@/lib/data";
import { sessionConfig, type SpeechGrant } from "@/lib/engine/soniox/session";
import { temporaryKey } from "@/lib/engine/soniox/key";
import { voiceFor } from "@/lib/speech";
import { serverClient } from "@/lib/supabase/server";

/** Izin sekali pakai supaya browser operator bisa menyambung langsung ke mesin suara. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [event, account] = await Promise.all([getEvent(id), getAccount()]);
  if (voiceFor(account.email) !== "soniox") return new Response("Akun ini memakai mesin gratis.", { status: 403 });
  // Saat acara dilanjutkan, statusnya sudah "live" sebelum mikrofon dinyalakan.
  if (event.status !== "live") return new Response("Acara tidak sedang berjalan.", { status: 409 });

  let glossary: { term_id: string; term_en: string }[] = [];
  if (account.limits?.can_glossary) {
    const db = await serverClient();
    const { data } = await db.from("glossary_terms").select("term_id,term_en").order("created_at", { ascending: false }).limit(300);
    glossary = data ?? []; // tanpa glosarium, acara tetap harus bisa berjalan
  }
  try {
    const grant: SpeechGrant = { ...(await temporaryKey(event.id)), config: sessionConfig({ event, glossary }) };
    return Response.json(grant, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    await (await serverClient()).rpc("write_log", { p_code: "voice.key_failed", p_event: event.id });
    return new Response("Mesin suara tidak menjawab.", { status: 502 });
  }
}
