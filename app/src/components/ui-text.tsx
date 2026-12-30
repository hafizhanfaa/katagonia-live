"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { setLang } from "@/components/auth/text";
import { UI, UI_COOKIE, uiLang, type UiLang } from "@/lib/ui";

const Current = createContext<UiLang>("id");

export function useUi() {
  const lang = useContext(Current);
  return { lang, t: UI[lang] };
}

/** `chosen`: pengguna memilih bahasanya sendiri di Pengaturan, jadi halaman akun dan web pemasaran ikut. */
export function UiProvider({ lang, chosen, children }: { lang: UiLang; chosen: boolean; children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = lang;
    if (chosen) setLang(lang);
  }, [lang, chosen]);
  return <Current value={lang}>{children}</Current>;
}

/** Untuk halaman galat, yang tampil di luar UiProvider. */
export function useCookieUi() {
  const read = () => uiLang(document.cookie.match(new RegExp(`(?:^|; )${UI_COOKIE}=(\\w+)`))?.[1]) ?? "id";
  const lang = useSyncExternalStore<UiLang>(() => () => {}, read, () => "id");
  return { lang, t: UI[lang] };
}

export function Loading() {
  return <p role="status">{useUi().t.loading}</p>;
}
