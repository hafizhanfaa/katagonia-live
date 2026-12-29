export type Caption = { source: string; target: string | null };

export type EngineState =
  | { name: "connecting" | "listening" | "reconnecting" | "denied" | "missing" }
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

/**
 * Sumber teks langsung: SonioxEngine untuk suara asli, SampleEngine untuk pidato contoh.
 */
export interface CaptionEngine {
  /** Boleh dipanggil lagi setelah stop() atau setelah gagal. */
  start(): void;
  /** Berhenti mendengar. Kalimat yang sedang berjalan diselesaikan dulu lewat onFinal. */
  stop(): Promise<void>;
}
