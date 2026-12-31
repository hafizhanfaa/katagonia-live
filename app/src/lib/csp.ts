import { RELAY_URL, SUPABASE_URL } from "./env";

const TRANSLATE = "https://api.mymemory.translated.net";
const YOUTUBE = "https://www.youtube.com";

type Rules = { script: string[]; connect: string[]; frame?: string[] };

/**
 * Hanya kode dari aplikasi ini yang boleh jalan, dan data hanya boleh dikirim ke alamat yang didaftar.
 * Gaya tetap boleh ditulis langsung karena React memakai atribut `style`.
 */
const policy = ({ script, connect, frame = ["'none'"] }: Rules) => [
  "default-src 'self'",
  `script-src 'self' ${script.join(" ")}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${connect.join(" ")}`,
  `frame-src ${frame.join(" ")}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** Web pemasaran: tanpa skrip di dalam halaman, dengan pemutar YouTube. */
export const homePolicy = () => policy({ script: [YOUTUBE], connect: [TRANSLATE], frame: [YOUTUBE] });

/** Aplikasi. Next memasang `nonce` sendiri ke skripnya. Tambahkan alamat baru di sini kalau browser perlu menghubunginya. */
export function appPolicy(nonce: string) {
  const dev = process.env.NODE_ENV === "development";
  const test = process.env.SONIOX_TEST_URL;
  return policy({
    script: [`'nonce-${nonce}'`, ...(dev ? ["'unsafe-eval'"] : [])],
    connect: [
      SUPABASE_URL, SUPABASE_URL.replace(/^http/, "ws"), RELAY_URL, TRANSLATE,
      "https://*.soniox.com", "wss://*.soniox.com",
      ...(test ? [test, test.replace(/^http/, "ws")] : []), ...(dev ? ["ws:"] : []),
    ].filter(Boolean),
  });
}
