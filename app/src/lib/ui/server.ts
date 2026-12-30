import "server-only";
import { cache } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { UI, UI_COOKIE, uiLang, type Text } from "./index";

/** Bahasa pilihan di browser ini. Tanpa pilihan, aplikasi berbahasa Indonesia. */
export const getUi = cache(async () => {
  const chosen = uiLang((await cookies()).get(UI_COOKIE)?.value);
  const lang = chosen ?? "id";
  return { lang, chosen: chosen !== null, t: UI[lang] };
});

export const pageTitle = (pick: (t: Text) => string) => async (): Promise<Metadata> => ({ title: pick((await getUi()).t) });
