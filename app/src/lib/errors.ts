import type { Text } from "./ui";

/** Browser memberi TypeError kalau permintaannya tidak pernah sampai ke server. */
export const isOffline = (error: unknown) =>
  typeof window !== "undefined" && (!navigator.onLine || error instanceof TypeError || String((error as Error | null)?.message).startsWith("TypeError"));

/** Pesan untuk kode error dari fungsi database. */
export function dbMessage(error: { message?: string } | null | undefined, t: Text): string {
  const code = error?.message ?? "";
  if (Object.hasOwn(t.error, code)) return t.error[code as keyof Text["error"]];
  return isOffline(error) ? t.error.offline : t.error.server;
}
