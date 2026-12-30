import { en } from "./en";
import { id } from "./id";

/** Bahasa menu dan pesan aplikasi. Tidak berhubungan dengan bahasa teks acara. */
export type UiLang = "id" | "en";
export type Text = typeof id;
export const UI: Record<UiLang, Text> = { id, en };

/** Nama tiap bahasa ditulis dalam bahasanya sendiri, supaya tetap bisa dikenali. */
export const UI_LANGS: { value: UiLang; label: string }[] = [
  { value: "id", label: "Bahasa Indonesia" },
  { value: "en", label: "English" },
];
export const UI_COOKIE = "katagonia-bahasa";
export const uiLang = (value: unknown): UiLang | null => (value === "id" || value === "en" ? value : null);
