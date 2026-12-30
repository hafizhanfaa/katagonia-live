import type { Text } from "./ui";

/** Pesan untuk kode error dari fungsi database. */
export function dbMessage(error: { message?: string } | null | undefined, t: Text): string {
  const code = error?.message ?? "";
  return Object.hasOwn(t.error, code) ? t.error[code as keyof Text["error"]] : t.error.server;
}
