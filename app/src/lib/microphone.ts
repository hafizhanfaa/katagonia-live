import type { Voice } from "./engine/types";

export type MicProblem = "denied" | "missing";

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem);
  }
}

export type Microphone = { id: string; label: string };
const CHOICE = "katagonia-mikrofon";
let memory: Microphone | null = null; // untuk mode privat tanpa penyimpanan

/** Mikrofon yang dipilih di laptop ini. Kosong berarti ikut pengaturan laptop. */
export function chosenMicrophone(): Microphone | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CHOICE) ?? "null") as Microphone | null;
    return saved?.id ? saved : null;
  } catch {
    return memory;
  }
}
export function chooseMicrophone(next: Microphone | null) {
  memory = next;
  try {
    if (next) localStorage.setItem(CHOICE, JSON.stringify(next));
    else localStorage.removeItem(CHOICE);
  } catch { /* cukup diingat selama halaman terbuka */ }
}

/** Pengenal suara browser baru bisa diberi mikrofon tertentu di Chrome dan Edge 135 ke atas di laptop. Browser lain diam-diam memakai mikrofon bawaan. */
export function canPickMicrophone(voice: Voice): boolean {
  if (voice !== "browser") return true;
  const { userAgentData: ua } = navigator as { userAgentData?: { mobile: boolean; brands: { brand: string; version: string }[] } };
  return Boolean(ua && !ua.mobile && ua.brands.some((b) => b.brand === "Chromium" && Number(b.version) >= 135));
}
/** Mikrofon yang benar-benar dipakai mesin ini. */
export const microphoneFor = (voice: Voice) => (canPickMicrophone(voice) ? chosenMicrophone() : null);

/** Kosong sebelum mikrofon diizinkan. `preferred` adalah nama mikrofon bawaan, kalau browser memberitahukannya. */
export async function listMicrophones(): Promise<{ preferred: string; all: Microphone[] }> {
  const devices = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
  const inputs = devices.filter((d) => d.kind === "audioinput" && d.label);
  // Chrome menambahkan "default" dan "communications", yaitu salinan dari mikrofon yang sudah ada di daftar.
  const all = inputs.filter((d) => d.deviceId !== "default" && d.deviceId !== "communications");
  const group = inputs.find((d) => d.deviceId === "default")?.groupId;
  return { preferred: all.find((d) => d.groupId === group)?.label ?? "", all: all.map((d) => ({ id: d.deviceId, label: d.label })) };
}

/**
 * Dipakai oleh cek mikrofon dan oleh acara, supaya yang dicek sama dengan yang dipakai.
 * Penyaring suara browser dimatikan, karena dibuat untuk telepon dan merusak suara dari mixer.
 */
export async function openMicrophone(chosen: Microphone | null): Promise<MediaStream> {
  if (!navigator.mediaDevices) throw new MicError("missing");
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, ...(chosen && { deviceId: { exact: chosen.id } }) },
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
