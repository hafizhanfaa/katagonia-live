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

/** Pesan untuk error login/daftar dari Supabase Auth. */
export function authMessage(error: { code?: string; status?: number; message?: string }): string {
  if (error.status === 429) return "Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.";
  switch (error.code) {
    case "invalid_credentials":
      return "Email atau kata sandi salah.";
    case "email_not_confirmed":
      return "Akun belum aktif. Buka email dari kami dan klik tautan aktivasi.";
    case "weak_password":
      return "Kata sandi terlalu lemah. Pakai minimal 8 karakter.";
    case "same_password":
      return "Kata sandi baru harus berbeda dari yang lama.";
    case "email_address_invalid":
    case "validation_failed":
      return "Alamat email tidak valid.";
    default:
      return "Tidak bisa terhubung ke server. Periksa internet Anda, lalu coba lagi.";
  }
}
