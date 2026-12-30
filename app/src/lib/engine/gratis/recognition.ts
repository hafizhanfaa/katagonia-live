import type { Lang } from "@/lib/types";

/** Bagian Web Speech API yang dipakai. */
export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
};
type Factory = {
  new (): Recognition;
  available?(options: { langs: string[] }): Promise<string>;
};

export const SPEECH_LANG: Record<Lang, string> = { id: "id-ID", en: "en-US" };

export function recognitionFactory(): Factory | undefined {
  const w = window as unknown as { SpeechRecognition?: Factory; webkitSpeechRecognition?: Factory };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Perkiraan saja. Kepastiannya baru ada saat mikrofon dinyalakan. */
export async function canRecognize(lang: Lang): Promise<boolean> {
  const factory = recognitionFactory();
  if (!factory) return false;
  try {
    return (await factory.available?.({ langs: [SPEECH_LANG[lang]] })) !== "unavailable";
  } catch {
    return true;
  }
}
