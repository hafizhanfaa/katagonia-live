import type { Lang } from "@/lib/types";
import type { CaptionEngine, EngineHandlers } from "./types";

/** Pidato contoh. Isinya sengaja umum, bukan pernyataan orang sungguhan. */
export const SAMPLE_SPEECH: ReadonlyArray<Record<Lang, string>> = [
  { id: "Selamat pagi, Bapak dan Ibu sekalian.", en: "Good morning, ladies and gentlemen." },
  { id: "Terima kasih sudah hadir di acara hari ini.", en: "Thank you for joining us at today's event." },
  { id: "Teks yang Anda baca sekarang adalah pidato contoh.", en: "The text you are reading now is a sample speech." },
  { id: "Setiap kalimat muncul saat pembicara mengucapkannya.", en: "Each sentence appears as the speaker says it." },
  { id: "Penonton bisa membaca di layar besar atau di ponsel masing-masing.", en: "The audience can read it on the big screen or on their own phones." },
  { id: "Anda tidak perlu memasang aplikasi apa pun.", en: "You do not need to install any app." },
  { id: "Cukup pindai kode QR, lalu pilih bahasa.", en: "Just scan the QR code, then choose a language." },
  { id: "Kalau tulisannya terlalu kecil, perbesar hurufnya di ponsel.", en: "If the text is too small, make it larger on your phone." },
  { id: "Kalau ada pertanyaan, tulis lewat halaman yang sama.", en: "If you have a question, write it on the same page." },
  { id: "Setelah acara selesai, teks di ponsel Anda juga ditutup.", en: "When the event ends, the text on your phone closes too." },
];

const WORD_MS = 260;
const GAP_MS = 900;
/** Terjemahan selalu sedikit tertinggal dari ucapan aslinya. */
const LAG_WORDS = 2;

export class SampleEngine implements CaptionEngine {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private line = 0;
  private word = 0;

  constructor(
    private readonly source: Lang,
    private readonly target: Lang | null,
    private readonly handlers: EngineHandlers,
    startLine = 0,
  ) {
    this.line = startLine % SAMPLE_SPEECH.length;
  }

  start() {
    if (this.timer === undefined) this.timer = setTimeout(() => this.tick(), GAP_MS);
  }

  async stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.word > 0) this.finish();
  }

  private tick() {
    const words = SAMPLE_SPEECH[this.line][this.source].split(" ");
    this.word += 1;
    if (this.word > words.length) {
      this.finish();
      this.timer = setTimeout(() => this.tick(), GAP_MS);
      return;
    }
    let target: string | null = null;
    if (this.target) {
      const all = SAMPLE_SPEECH[this.line][this.target].split(" ");
      const done = Math.max(0, this.word - LAG_WORDS) / words.length;
      target = all.slice(0, Math.floor(done * all.length)).join(" ");
    }
    this.handlers.onInterim({ source: words.slice(0, this.word).join(" "), target });
    this.timer = setTimeout(() => this.tick(), WORD_MS);
  }

  private finish() {
    const sentence = SAMPLE_SPEECH[this.line];
    const duration = sentence[this.source].split(" ").length * WORD_MS;
    this.word = 0;
    this.line = (this.line + 1) % SAMPLE_SPEECH.length;
    this.handlers.onFinal({ source: sentence[this.source], target: this.target && sentence[this.target] }, duration);
  }
}
