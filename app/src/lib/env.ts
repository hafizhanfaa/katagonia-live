// Harus ditulis utuh (bukan process.env[nama]) supaya terbawa ke browser.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum diisi. Lihat .env.example.");

export const SUPABASE_URL: string = url;
export const SUPABASE_KEY: string = key;
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const viewerUrl = (code: string) => `${SITE_URL}/a/${code}`;
