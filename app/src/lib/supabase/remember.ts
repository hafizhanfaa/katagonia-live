/**
 * "Ingat saya". Kalau tidak dicentang, cookie sesi dibuat tanpa masa berlaku
 * sehingga hilang saat browser ditutup. Pilihannya disimpan di cookie kecil
 * karena server ikut memperbarui cookie sesi.
 */
export const FORGET = "kl-lupakan";

export function sessionOptions<T extends { maxAge?: number; expires?: unknown }>(options: T, forget: boolean): T {
  if (!forget || options.maxAge === 0) return options; // 0 berarti menghapus cookie
  return { ...options, maxAge: undefined, expires: undefined };
}

export function rememberSession(remember: boolean) {
  document.cookie = `${FORGET}=1; path=/; samesite=lax${remember ? "; max-age=0" : ""}`;
}
