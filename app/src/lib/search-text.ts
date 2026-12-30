/** Kata pencarian dari alamat halaman. Huruf kendali ditolak database, dan emoji tidak boleh terpotong setengah. */
export const searchText = (value: unknown) =>
  [...(typeof value === "string" ? value : "").replace(/\p{Cc}+/gu, " ").trim()].slice(0, 100).join("").trim();
