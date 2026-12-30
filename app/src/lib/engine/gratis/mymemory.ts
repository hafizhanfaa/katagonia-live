import type { Lang } from "@/lib/types";

/** MyMemory menolak permintaan di atas 500 byte. */
export const MAX_BYTES = 480;
const WAIT_MS = 5000;

/** Jatah gratis harian habis. */
export class QuotaError extends Error {}

const bytes = (text: string) => new TextEncoder().encode(text).length;

/** Memotong teks di antara kata, tanpa ada potongan yang melebihi `max` byte. */
export function split(text: string, max: number): string[] {
  const parts: string[] = [];
  let part = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = part ? `${part} ${word}` : word;
    if (part && bytes(longer) > max) {
      parts.push(part);
      part = word;
    } else part = longer;
  }
  if (part) parts.push(part);
  return parts;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decode = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) =>
    name ? (NAMED[name.toLowerCase()] ?? whole) : String.fromCodePoint(Math.min(0x10ffff, dec ? +dec : parseInt(hex, 16))));

type Answer = { responseStatus?: number | string; responseDetails?: string; responseData?: { translatedText?: string | null } };

/** Satu permintaan ke MyMemory. Peringatan jatah habis datang sebagai teks terjemahan, jadi harus disaring. */
export async function ask(text: string, from: Lang, to: Lang, signal: AbortSignal, options: { base?: string; email?: string } = {}): Promise<string> {
  const query = new URLSearchParams({ q: text, langpair: `${from}|${to}`, ...(options.email && { de: options.email }) });
  const res = await fetch(`${options.base ?? "https://api.mymemory.translated.net"}/get?${query}`, { signal, cache: "no-store", credentials: "omit" });
  if (res.status === 429) throw new QuotaError();
  const data = (await res.json()) as Answer;
  const out = decode(data.responseData?.translatedText ?? "").trim();
  if (Number(data.responseStatus) === 429 || out.startsWith("MYMEMORY WARNING") || /MYMEMORY WARNING|QUOTA/i.test(data.responseDetails ?? "")) throw new QuotaError();
  if (!res.ok || Number(data.responseStatus) !== 200 || !out) throw new Error("MyMemory tidak memberi terjemahan.");
  return out;
}

/** Lewat server kita, yang menambahkan email untuk jatah lebih besar tanpa menunjukkannya ke browser. */
async function askServer(eventId: string, text: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(`/acara/${eventId}/terjemahan`, { method: "POST", body: text, redirect: "manual", signal });
  if (res.status === 429) throw new QuotaError();
  if (!res.ok) throw new Error("Server tidak memberi terjemahan.");
  return res.text();
}

export type Translate = (text: string) => Promise<string>;

/** Jatah besar lewat server dipakai dulu. Setelah habis, pindah ke jatah milik alamat internet operator. */
export function translator(event: { id: string; source_lang: Lang; target_lang: Lang }, viaServer: boolean): Translate {
  let server = viaServer;
  const one = async (text: string, signal: AbortSignal): Promise<string> => {
    if (server) {
      try {
        return await askServer(event.id, text, signal);
      } catch (e) {
        if (!(e instanceof QuotaError)) throw e;
        server = false;
      }
    }
    return ask(text, event.source_lang, event.target_lang, signal);
  };
  return async (text) => {
    const signal = AbortSignal.timeout(WAIT_MS);
    return (await Promise.all(split(text, MAX_BYTES).map((part) => one(part, signal)))).join(" ");
  };
}
