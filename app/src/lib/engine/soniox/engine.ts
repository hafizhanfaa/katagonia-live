import type { AudioSource, AudioSourceHandlers, Recording } from "@soniox/client";
import { MicError, microphoneFor, openMicrophone } from "@/lib/microphone";
import { CaptionAssembler, type Finished } from "./captions";
import type { SpeechGrant } from "./session";
import type { CaptionEngine, EngineHandlers } from "../types";

const CHUNK_MS = 60;
/** Setelah pembicara berhenti, terjemahannya dianggap lengkap kalau tidak bertambah selama ini. */
const QUIET_MS = 800;
/** Paling lama menunggu, supaya terjemahan kalimat berikutnya tidak ikut terbawa. */
const LATE_MS = 2500;
/** Akhiri dan Jeda tidak boleh menggantung kalau internet mati. */
const STOP_MS = 4000;
const RETRY_MS = [1000, 2000, 4000, 8000, 15_000];

/** Kesalahan yang tidak akan hilang dengan mencoba lagi sendiri. */
class RefusedError extends Error {
  constructor(readonly status: number) {
    super(`Mesin suara menolak sambungan (${status}).`);
  }
}

/**
 * Merekam dari mikrofon yang sudah terbuka. Mikrofonnya sengaja tidak ditutup di setiap
 * sambungan ulang, supaya browser tidak menanyakan izin lagi di tengah acara.
 */
class OpenMicrophone implements AudioSource {
  private recorder: MediaRecorder | null = null;
  constructor(private readonly stream: MediaStream) {}

  async start({ onData, onError }: AudioSourceHandlers) {
    const recorder = new MediaRecorder(this.stream);
    let order = Promise.resolve();
    recorder.ondataavailable = (e) => {
      if (e.data.size) order = order.then(async () => onData(await e.data.arrayBuffer())).catch(onError);
    };
    recorder.onerror = () => onError(new Error("Perekam suara berhenti."));
    recorder.start(CHUNK_MS);
    this.recorder = recorder;
  }

  stop() {
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    this.recorder = null;
  }
}

/** Mesin suara asli. Suara dikirim dari browser operator langsung ke Soniox. */
export class SonioxEngine implements CaptionEngine {
  /** Bertambah setiap mulai dan berhenti, supaya sisa proses lama tidak ikut campur. */
  private round = 0;
  private stream: MediaStream | null = null;
  private recording: Recording | null = null;
  private words: CaptionAssembler;
  private late: ReturnType<typeof setTimeout> | undefined;
  private lateLimit = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;

  constructor(private readonly eventId: string, private readonly translated: boolean, private readonly handlers: EngineHandlers) {
    this.words = new CaptionAssembler(translated);
  }

  start() {
    this.release();
    this.failures = 0;
    this.handlers.onState?.({ name: "connecting" });
    void this.open(this.round);
  }

  async stop() {
    // Mulai sekarang, sambungan yang putus tidak boleh menyalakan mikrofon lagi.
    const round = ++this.round;
    const { recording } = this;
    clearTimeout(this.retry);
    if (recording) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<void>((done) => { timer = setTimeout(done, STOP_MS); });
      await Promise.race([recording.stop().catch(() => {}), limit]);
      clearTimeout(timer);
    }
    if (round !== this.round) return; // sudah dimulai lagi
    this.save(this.words.flush());
    this.release();
  }

  /** Menutup semuanya tanpa menunggu. */
  private release() {
    this.round += 1;
    clearTimeout(this.retry);
    this.settle();
    const { recording, stream } = this;
    this.recording = this.stream = null;
    recording?.cancel();
    stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  }

  private async open(round: number) {
    try {
      const [{ SonioxClient }, stream] = await Promise.all([import("@soniox/client"), this.stream ?? openMicrophone(microphoneFor("soniox"))]);
      if (round !== this.round) {
        if (stream !== this.stream) stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      for (const track of stream.getTracks()) track.onended = () => this.lost(round, new MicError("missing"));

      let grant: SpeechGrant;
      const client = new SonioxClient({
        config: async () => {
          grant = await this.permission();
          return { api_key: grant.apiKey, stt_ws_url: grant.url };
        },
      });
      const recording = client.realtime.record({ model: "", session_config: () => grant.config, source: new OpenMicrophone(stream) });
      this.recording = recording;
      const now = (run: () => void) => () => { if (recording === this.recording) run(); };
      recording
        .on("result", ({ tokens }) => now(() => this.show(this.words.add(tokens), tokens.some((t) => t.is_final && t.translation_status === "translation")))())
        .on("endpoint", now(() => this.show(this.words.pause())))
        .on("connected", now(() => this.handlers.onState?.({ name: "listening" })))
        .on("reconnecting", now(() => this.handlers.onState?.({ name: "reconnecting" })))
        .on("reconnected", now(() => this.handlers.onState?.({ name: "listening" })))
        .on("error", (e) => now(() => this.lost(round, e))());
    } catch (e) {
      this.lost(round, e);
    }
  }

  private async permission(): Promise<SpeechGrant> {
    const res = await fetch(`/acara/${this.eventId}/suara`, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(12_000) });
    if (res.type === "opaqueredirect") throw new RefusedError(401); // sesi login berakhir
    if (!res.ok) throw res.status < 500 ? new RefusedError(res.status) : new Error("Mesin suara belum menjawab.");
    return res.json();
  }

  private lost(round: number, error: unknown) {
    if (round !== this.round) return;
    this.settle();
    this.save(this.words.flush());
    const status = error instanceof RefusedError ? error.status : (error as { statusCode?: number }).statusCode;
    if (error instanceof MicError || error instanceof RefusedError || status === 400 || status === 402) {
      this.release();
      return this.handlers.onState?.(error instanceof MicError ? { name: error.problem } : { name: "refused", code: status });
    }
    console.warn("Mesin suara terputus:", error);
    const recording = this.recording;
    this.recording = null;
    recording?.cancel();
    this.handlers.onState?.({ name: "reconnecting" });
    const wait = RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)];
    this.retry = setTimeout(() => void this.open(round), wait);
  }

  private show(done: Finished[], translated = false) {
    this.failures = 0; // teks sudah masuk, jadi sambungannya memang sehat
    this.save(done);
    const current = this.words.current;
    if (current) this.handlers.onInterim(current);
    if (!this.words.waiting) return this.settle();
    const now = Date.now();
    if (!this.lateLimit) this.lateLimit = now + LATE_MS;
    else if (!translated) return;
    clearTimeout(this.late);
    const wait = this.words.current?.target ? Math.min(QUIET_MS, this.lateLimit - now) : this.lateLimit - now;
    this.late = setTimeout(() => {
      this.settle();
      this.show(this.words.release());
    }, wait);
  }

  private settle() {
    clearTimeout(this.late);
    this.lateLimit = 0;
  }

  private save(done: Finished[]) {
    for (const { caption, durationMs } of done) this.handlers.onFinal(caption, durationMs);
  }
}
