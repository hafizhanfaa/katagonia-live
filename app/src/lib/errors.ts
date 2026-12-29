/** Pesan untuk kode error dari fungsi database. */
const MESSAGES: Record<string, string> = {
  unauthorized: "Sesi Anda sudah berakhir. Silakan masuk lagi.",
  not_found: "Acara tidak ditemukan.",
  no_plan: "Pilih paket dulu sebelum memulai acara.",
  plan_translation: "Paket Starter belum mencakup terjemahan. Matikan terjemahan di acara ini atau ganti paket.",
  other_live: "Masih ada acara lain yang berjalan. Akhiri acara itu dulu.",
  quota: "Jatah paket Anda sudah habis. Ganti paket untuk memulai acara lagi.",
  wrong_status: "Status acara sudah berubah. Muat ulang halaman ini.",
};

export function dbMessage(error: { message?: string } | null | undefined): string {
  return MESSAGES[error?.message ?? ""] ?? "Ada gangguan di server. Coba lagi sebentar lagi.";
}
