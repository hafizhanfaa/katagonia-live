export type MicProblem = "denied" | "missing";

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem);
  }
}

/**
 * Dipakai oleh cek mikrofon dan oleh acara, supaya yang dicek sama dengan yang dipakai.
 * Penyaring suara browser dimatikan, karena dibuat untuk telepon dan merusak suara dari mixer.
 */
export async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices) throw new MicError("missing");
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
  } catch (e) {
    throw new MicError((e as DOMException).name === "NotAllowedError" ? "denied" : "missing");
  }
}

/** Kerasnya suara dari 0 sampai 100, dari -60 desibel (senyap) sampai -6 desibel (keras). */
export function loudness(samples: Float32Array): number {
  const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
  return Math.round(Math.min(100, Math.max(0, ((20 * Math.log10(rms || 1e-9) + 60) / 54) * 100)));
}
