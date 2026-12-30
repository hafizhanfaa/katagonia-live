import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { FORGET, sessionOptions } from "./remember";
import { DB_TIMEOUT_MS } from "./session";

const readCookies = () => parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? "" }));

/** Klien untuk operator yang sudah login (memakai cookie sesi). */
export const browserClient = () =>
  createBrowserClient(SUPABASE_URL, SUPABASE_KEY, {
    db: { timeout: DB_TIMEOUT_MS },
    cookies: {
      getAll: readCookies,
      setAll(items) {
        const forget = readCookies().some((c) => c.name === FORGET);
        for (const { name, value, options } of items) document.cookie = serializeCookieHeader(name, value, sessionOptions(options, forget));
      },
    },
  });
