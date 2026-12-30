import { isAuthSessionMissingError, type AuthError } from "@supabase/supabase-js";

/**
 * Sesinya memang tidak berlaku lagi. Kalau bukan, server login yang sedang terganggu,
 * dan orangnya tidak boleh dikeluarkan karena acaranya mungkin sedang berjalan.
 */
export const sessionGone = (error: AuthError | null) =>
  !error || isAuthSessionMissingError(error) || [400, 401, 403, 404].includes(error.status ?? 0);

/** Permintaan yang tidak pernah dijawab dianggap gagal setelah ini. Tanpa batas, layarnya menunggu selamanya. */
export const DB_TIMEOUT_MS = 30_000;
