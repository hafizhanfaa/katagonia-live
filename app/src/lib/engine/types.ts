export type Caption = { source: string; target: string | null };

export type EngineState =
  | { name: "connecting" | "listening" | "reconnecting" | "denied" | "missing" }
  /** Mikrofon berjalan, tetapi terjemahannya tidak datang. */
  | { name: "untranslated"; quota: boolean }
  /** Browser ini tidak bisa mengubah suara menjadi teks. */
  | { name: "unsupported" }
  /** Ditolak, misalnya karena saldo habis. Kodenya membantu mencari penyebab. */
  | { name: "refused"; code?: number };

export type EngineHandlers = {
  /** Kalimat yang masih berubah-ubah. */
  onInterim(caption: Caption): void;
  /** Kalimat yang sudah selesai dan siap disimpan. */
  onFinal(caption: Caption, durationMs: number): void;
  /** Keadaan mikrofon dan sambungan. Tidak dipakai oleh suara contoh. */
  onState?(state: EngineState): void;
};

/** Mesin yang dipakai sebuah acara. */
export type Voice = "soniox" | "browser" | "sample";

/**
 * Sumber teks langsung: BrowserEngine gratis, SonioxEngine berbayar, SampleEngine untuk tes.
 */
export interface CaptionEngine {
  /** Boleh dipanggil lagi setelah stop() atau setelah gagal. */
  start(): void;
  /** Berhenti mendengar. Kalimat yang sedang berjalan diselesaikan dulu lewat onFinal. */
  stop(): Promise<void>;
}
