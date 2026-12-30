/** Yang tidak boleh masuk catatan dibuang di sini. Database menolaknya sekali lagi. */
export const logDetail = (text: string) => text.replace(/@.*$/, "").replace(/[^A-Za-z0-9_,./:()[\]-]/g, "").slice(0, 160) || undefined;

/** Kode dari database, bukan pesannya, karena pesannya bisa memuat data. */
export const errorCode = (error: { code?: string; message?: string }) =>
  /^[a-z_]{3,40}$/.test(error.message ?? "") ? error.message : error.code || "offline";

/** Kode halaman galat, jenis galat, kode database, dan alamat halamannya. Next membungkus galat database menjadi pesan JSON. */
export function serverDetail(error: unknown, route: string) {
  const { name, code, digest, message } = (error ?? {}) as { name?: string; code?: string; digest?: string; message?: string };
  const inside = /"code":"([A-Za-z0-9_]{3,20})"/.exec(String(message))?.[1];
  return [String(digest ?? "").split("@")[0], name, code ?? inside, route]
    .map((part) => logDetail(String(part ?? "").replaceAll(",", ""))?.slice(0, 50)).filter(Boolean).join(",") || null;
}
