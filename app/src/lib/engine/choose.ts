import type { Voice } from "./types";

type Settings = Record<string, string | undefined>;

/** Akun yang boleh memakai Soniox: daftar email dipisah koma, atau `*` untuk semua. */
function allowed(list: string | undefined, email: string): boolean {
  const names = (list ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return names.includes("*") || names.includes(email.toLowerCase());
}

/**
 * Saklar mesin suara. Hanya VOICE_ENGINE=soniox yang memakai saldo. Isian lain berarti gratis.
 *
 * Selama paket bisa diaktifkan tanpa bayar, siapa pun bisa menghabiskan saldo Soniox. Karena itu
 * akunnya juga harus ada di SONIOX_ACCOUNTS. SAMPLE_VOICE hanya untuk tes, yang tidak punya mikrofon.
 */
export function chooseVoice(settings: Settings, email: string): Voice {
  const paid = settings.VOICE_ENGINE?.trim().toLowerCase() === "soniox" && settings.SONIOX_API_KEY && allowed(settings.SONIOX_ACCOUNTS, email);
  if (paid) return "soniox";
  return settings.SAMPLE_VOICE === "1" ? "sample" : "browser";
}
