import { MicError, microphoneFor, openMicrophone } from "@/lib/microphone";
import type { Lang } from "@/lib/types";
import { QuotaError, split, type Translate } from "./mymemory";
import { recognitionFactory, SPEECH_LANG, type Recognition } from "./recognition";
import type { CaptionEngine, EngineHandlers, EngineState } from "../types";

/** Browser yang punya fiturnya tetapi tidak bisa memakainya kadang diam saja. */
const START_MS = 8000;
const STOP_MS = 3000;
const RETRY_MS = [300, 1000, 2000, 4000, 8000, 15_000];
/** Database menerima paling banyak 2000 huruf per kalimat. */
const LONGEST = 1500;

const FATAL: Record<string, EngineState["name"]> = {
  "not-allowed": "denied",
  "audio-capture": "missing",
  "service-not-allowed": "unsupported",
  "language-not-supported": "unsupported",
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Mesin gratis: pengenal suara bawaan browser, lalu terjemahan per kalimat.
 * Browser menutup sesinya sendiri setiap beberapa saat, jadi harus dibuka lagi terus.
 */
export class BrowserEngine implements CaptionEngine {
  /** Bertambah setiap mulai dan berhenti, supaya sisa proses lama tidak menyalakan mikrofon lagi. */
  private round = 0;
  private recognition: Recognition | null = null;
  /** Hanya terisi kalau operator memilih mikrofon. Tanpa pilihan, browser membukanya sendiri. */
  private track: MediaStreamTrack | null = null;
  private live = "";
  private liveSince = 0;
  /** Kalimat selesai yang terjemahannya masih ditunggu. */
  private waiting: string[] = [];
  private order: Promise<void> = Promise.resolve();
  private failures = 0;
  private listening = false;
  private everStarted = false;
  private heard = false;
  private untranslated = false;
  private quotaGone = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `translate` kosong berarti acara tanpa terjemahan. */
  constructor(private readonly lang: Lang, private readonly translate: Translate | null, private readonly handlers: EngineHandlers) {}

  start() {
    this.close();
    this.failures = 0;
    this.everStarted = this.heard = this.untranslated = this.quotaGone = false;
    this.handlers.onState?.({ name: "connecting" });
    void this.prepare(this.round);
  }

  async stop() {
    const round = ++this.round;
    clearTimeout(this.timer);
    const { recognition } = this;
    if (recognition) {
      let limit: ReturnType<typeof setTimeout> | undefined;
      await new Promise<void>((done) => {
        limit = setTimeout(done, STOP_MS);
        recognition.onend = () => done();
        recognition.stop(); // kata terakhir masih datang lewat onresult
      });
      clearTimeout(limit);
    }
    if (round !== this.round) return; // sudah dimulai lagi
    this.close();
    await this.order; // batas waktunya sudah diatur di setiap terjemahan
  }

  /** Menutup mikrofon tanpa menunggu. Ucapan yang sudah terdengar tetap disimpan. */
  private close() {
    this.round += 1;
    clearTimeout(this.timer);
    const { recognition } = this;
    this.recognition = null;
    this.listening = false;
    if (recognition) {
      recognition.onstart = recognition.onend = recognition.onerror = recognition.onresult = null;
      recognition.abort();
    }
    this.track?.stop();
    this.track = null;
    this.keepLive();
  }

  /** Izin mikrofon diminta lebih dulu, supaya "belum dijawab" bisa dibedakan dari "browser tidak bisa". */
  private async prepare(round: number) {
    if (!recognitionFactory()) return this.fail("unsupported");
    try {
      const chosen = microphoneFor("browser");
      const [track] = (await openMicrophone(chosen)).getTracks();
      if (chosen && round === this.round) {
        this.track = track;
        track.onended = () => { if (round === this.round) this.fail("missing"); }; // kabelnya dicabut
      } else track.stop();
    } catch (e) {
      if (round === this.round) this.fail((e as MicError).problem);
      return;
    }
    if (round === this.round) this.listen(round);
  }

  private listen(round: number) {
    const { track } = this;
    if (track?.readyState === "ended") return this.fail("missing");
    const recognition = new (recognitionFactory()!)();
    this.recognition = recognition;
    recognition.lang = SPEECH_LANG[this.lang];
    recognition.continuous = recognition.interimResults = true;
    const opened = Date.now();
    const done = new Set<number>();

    recognition.onstart = () => {
      clearTimeout(this.timer);
      this.listening = this.everStarted = true;
      this.report();
    };
    recognition.onresult = ({ results }) => {
      this.failures = 0;
      this.heard = true;
      const finished: string[] = [];
      let live = "";
      for (let i = 0; i < results.length; i++) {
        if (!results[i].isFinal) live += results[i][0].transcript;
        else if (!done.has(i)) {
          done.add(i);
          finished.push(results[i][0].transcript);
        }
      }
      const now = Date.now();
      const since = this.live ? this.liveSince : now;
      this.live = live.trim();
      this.liveSince = finished.length ? now : since;
      for (const text of finished) this.finish(text, now - since);
      this.show();
    };
    recognition.onerror = ({ error }) => {
      if (round !== this.round) return;
      if (FATAL[error]) return this.fail(FATAL[error]);
      if (error === "network") {
        this.listening = false;
        this.handlers.onState?.({ name: "reconnecting" });
      }
    };
    recognition.onend = () => {
      if (round !== this.round) return;
      this.recognition = null;
      this.keepLive();
      this.again(round, this.listening && Date.now() - opened > 1000);
    };

    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.everStarted) return this.fail("unsupported");
      recognition.onend = recognition.onresult = null;
      recognition.abort();
      this.recognition = null;
      this.again(round, false);
    }, START_MS);
    try {
      if (track) recognition.start(track);
      else recognition.start();
    } catch (e) {
      console.warn("Pengenal suara menolak mulai:", e);
      this.fail("unsupported");
    }
  }

  /** Sesi yang selesai wajar langsung dibuka lagi. Yang gagal ditunggu makin lama. */
  private again(round: number, healthy: boolean) {
    clearTimeout(this.timer);
    if (healthy) return this.listen(round);
    // Sebagian browser punya fiturnya, tetapi tidak punya layanannya.
    if (this.failures >= 4 && !this.heard && navigator.onLine) return this.fail("unsupported");
    if (this.failures >= 3) this.handlers.onState?.({ name: "reconnecting" });
    const wait = RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)];
    this.timer = setTimeout(() => this.listen(round), wait);
  }

  private fail(name: EngineState["name"]) {
    this.close();
    this.handlers.onState?.({ name } as EngineState);
  }

  private report() {
    if (this.listening) this.handlers.onState?.(this.untranslated ? { name: "untranslated", quota: this.quotaGone } : { name: "listening" });
  }

  /** Browser menutup sesi di tengah kalimat tanpa memastikan kata terakhirnya. */
  private keepLive() {
    const { live } = this;
    this.live = "";
    if (live) this.finish(live, Date.now() - this.liveSince);
  }

  /** Terjemahan diminta bersamaan, tetapi disimpan sesuai urutan ucapan. */
  private finish(spoken: string, durationMs: number) {
    for (const part of split(spoken, LONGEST)) {
      const source = capital(part);
      const target = this.target(source);
      this.waiting.push(source);
      this.order = this.order.then(async () => {
        const caption = { source, target: await target };
        this.waiting.shift();
        this.handlers.onFinal(caption, durationMs);
        this.show();
      });
    }
  }

  /** Terjemahan yang gagal menjadi null, supaya penonton melihat teks aslinya, bukan baris kosong. */
  private async target(source: string): Promise<string | null> {
    if (!this.translate || this.quotaGone) return null;
    try {
      const target = capital(await this.translate(source));
      if (this.untranslated && !this.quotaGone) {
        this.untranslated = false;
        this.report();
      }
      return target;
    } catch (e) {
      const newlyGone = e instanceof QuotaError && !this.quotaGone;
      if (newlyGone) this.quotaGone = true;
      if (!this.untranslated || newlyGone) {
        this.untranslated = true;
        this.report();
      }
      return null;
    }
  }

  private show() {
    const source = [...this.waiting, capital(this.live)].filter(Boolean).join(" ");
    if (source) this.handlers.onInterim({ source, target: this.translate && !this.quotaGone ? "" : null });
  }
}
