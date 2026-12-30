import { relayAddress } from "./relay";

// Harus ditulis utuh (bukan process.env[nama]) supaya terbawa ke browser.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum diisi. Lihat .env.example.");

export const SUPABASE_URL: string = url;
export const SUPABASE_KEY: string = key;
/** Hanya dipakai di server. Di Vercel terisi sendiri dengan alamat utama aplikasi. */
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
/** Alamat perantara siaran, atau kosong untuk memakai siaran Supabase. Dikirim ke browser lewat halamannya. */
export const RELAY_URL = relayAddress(process.env.RELAY_URL);
export const viewerUrl = (code: string) => `${SITE_URL}/a/${code}`;
