import { getEvent } from "@/lib/data";
import { ask, MAX_BYTES, QuotaError } from "@/lib/engine/gratis/mymemory";

/** Terjemahan dengan jatah MyMemory yang lebih besar. Emailnya hanya ada di server. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  const email = process.env.MYMEMORY_EMAIL;
  if (!email || !event.target_lang) return new Response(null, { status: 404 });
  if (event.status !== "live") return new Response("Acara tidak sedang berjalan.", { status: 409 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return new Response("Teks terlalu panjang.", { status: 413 });
  const text = (await request.text()).trim();
  if (!text || new TextEncoder().encode(text).length > MAX_BYTES) return new Response("Teks kosong atau terlalu panjang.", { status: 400 });
  try {
    const out = await ask(text, event.source_lang, event.target_lang, AbortSignal.timeout(4000), { email, base: process.env.MYMEMORY_TEST_URL });
    return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof QuotaError) return new Response(null, { status: 429 });
    console.error("MyMemory gagal:", (e as Error).name);
    return new Response(null, { status: 502 });
  }
}
