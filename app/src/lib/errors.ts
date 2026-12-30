import type { Text } from "./ui";

/** Pesan Chrome, Firefox, dan Safari kalau permintaannya tidak pernah sampai ke server atau tidak dijawab. */
const UNREACHED = /failed to fetch|networkerror|load failed|network connection|aborterror|timeouterror/i;
export const isOffline = (error: unknown) =>
  typeof window !== "undefined" && (!navigator.onLine || UNREACHED.test(String((error as Error | null)?.message)));

/** Pesan untuk kode error dari fungsi database. */
export function dbMessage(error: { message?: string } | null | undefined, t: Text): string {
  const code = error?.message ?? "";
  if (Object.hasOwn(t.error, code)) return t.error[code as keyof Text["error"]];
  return isOffline(error) ? t.error.offline : t.error.server;
}
