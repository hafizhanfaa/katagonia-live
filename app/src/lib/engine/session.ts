import type { SttSessionConfig } from "@soniox/client";
import type { Lang } from "@/lib/types";

/** Yang dikirim server ke layar operator untuk satu sambungan. Kuncinya sekali pakai. */
export type SpeechGrant = { apiKey: string; url: string; config: SttSessionConfig };

type Input = {
  event: { id: string; title: string; speaker_name: string; source_lang: Lang; target_lang: Lang | null };
  glossary: { term_id: string; term_en: string }[];
};

/** Soniox menolak konteks di atas sekitar 10.000 huruf. */
const CONTEXT_LETTERS = 8000;

export function sessionConfig({ event, glossary }: Input): SttSessionConfig {
  const other: Lang = event.source_lang === "id" ? "en" : "id";
  let room = CONTEXT_LETTERS;
  const terms = glossary
    .map((g) => ({ source: g[`term_${event.source_lang}`], target: g[`term_${other}`] }))
    .filter((t) => (room -= t.source.length * 2 + t.target.length) >= 0);
  const general = [{ key: "topic", value: event.title }];
  if (event.speaker_name) general.push({ key: "speaker", value: event.speaker_name });
  return {
    model: "stt-rt-v6",
    language_hints: [event.source_lang, other],
    enable_endpoint_detection: true,
    enable_reconnect: true,
    client_reference_id: event.id,
    context: {
      general,
      terms: [...(event.speaker_name ? [event.speaker_name] : []), ...terms.map((t) => t.source)],
      ...(event.target_lang && { translation_terms: terms }),
    },
    ...(event.target_lang && { translation: { type: "one_way", target_language: event.target_lang } }),
  };
}

/** Akun yang boleh memakai mesin suara asli: daftar email dipisah koma, atau `*` untuk semua. */
export function allowed(list: string | undefined, email: string): boolean {
  const names = (list ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return names.includes("*") || names.includes(email.toLowerCase());
}
