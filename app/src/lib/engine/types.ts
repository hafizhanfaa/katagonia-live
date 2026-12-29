export type Caption = { source: string; target: string | null };

export type EngineHandlers = {
  /** Kalimat yang masih berubah-ubah. */
  onInterim(caption: Caption): void;
  /** Kalimat yang sudah selesai dan siap disimpan. */
  onFinal(caption: Caption, durationMs: number): void;
};

/**
 * Sumber teks langsung. Tahap pertama memakai SampleEngine; mesin suara asli
 * cukup memenuhi bentuk ini tanpa mengubah layar operator.
 */
export interface CaptionEngine {
  start(): void;
  /** Berhenti mendengar. Kalimat yang sedang berjalan diselesaikan dulu lewat onFinal. */
  stop(): Promise<void>;
}
