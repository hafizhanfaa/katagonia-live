import { useSyncExternalStore } from "react";
import type { AuthMessage } from "@/lib/auth-rules";

export type Lang = "en" | "id";

const KEY = "katagonia-lang"; // sama dengan web pemasaran, supaya pilihan bahasanya terbawa
const listeners = new Set<() => void>();
let chosen: Lang | null = null;

function current(): Lang {
  if (chosen) return chosen;
  try {
    return localStorage.getItem(KEY) === "id" ? "id" : "en";
  } catch {
    return "en";
  }
}
export function setLang(lang: Lang) {
  chosen = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Penyimpanan diblokir: pilihan berlaku sampai halaman ditutup.
  }
  listeners.forEach((run) => run());
}
export const useLang = () =>
  useSyncExternalStore<Lang>((run) => (listeners.add(run), () => listeners.delete(run)), current, () => "en");

const en = {
  back: "Back to home", home: "Katagonia Live, home", switchLang: "Ganti ke Bahasa Indonesia",
  a1: "Understand.", a2: "Communicate.", a3: "Better.",
  points: ["Live captions on every screen", "Real-time translation for your audience", "Transcripts you can download"],
  masuk: { title: "Welcome back", sub: "Log in to manage your live events.", submit: "Log in" },
  daftar: { title: "Create your account", sub: "Start adding live captions to your events.", submit: "Create account" },
  lupa: { title: "Forgot your password?", sub: "Enter your account email. We'll send a link to create a new password.", submit: "Send link" },
  ganti: { title: "Create a new password", sub: "For your account", submit: "Save password" },
  name: "Full name", email: "Email", password: "Password", newPassword: "New password", currentPassword: "Current password", confirmPassword: "Confirm password",
  show: "Show", hide: "Hide", hint: "At least 8 characters, with upper and lower case letters, a number, and a symbol such as ! or -.",
  strength: ["Too weak", "Weak", "Fair", "Good", "Strong"],
  remember: "Remember me", forgot: "Forgot password?", terms: "I agree to the Terms of Service and Privacy Policy.",
  noAccount: "Don't have an account?", toRegister: "Create one", haveAccount: "Already have an account?", toSettings: "Back to settings", toLogin: "Log in",
  working: "Please wait…", activated: "Your account is active. Log in with the email and password you chose.", deleted: "Your account has been deleted.",
  sentTitle: "Check your email", sentRegister: "We sent an activation link to", sentReset: "If the account exists, we sent a password link to",
  sentHint: "Open the link in this browser. Nothing there? Check your spam folder.",
  msg: {
    required: "This field is required.", name: "Please enter your name (at least 2 characters).", email: "Enter a valid email address.",
    password: "Use at least 8 characters, with upper and lower case letters, a number, and a symbol such as ! or -.", passwordLong: "Password is too long (max 72 bytes).",
    confirm: "Passwords don't match.", terms: "Please accept the terms to continue.",
    exists: "An account with this email already exists. Try logging in.", wrong: "Email or password is incorrect.",
    inactive: "Your account isn't active yet. Open the activation link in your email.",
    samePassword: "The new password must be different from the old one.", wrongCurrent: "Current password is incorrect.",
    rateLimited: "Too many attempts. Please try again later.",
    link: "This email link has expired or was already used. Try logging in, or request a new link.",
    noEmail: "We can't send email to this address yet, so nothing was changed. Contact Katagonia Live for help.",
    server: "Something went wrong. Check your internet connection and try again.",
  } satisfies Record<AuthMessage, string> as Record<AuthMessage, string>,
};

const id: typeof en = {
  back: "Kembali ke beranda", home: "Katagonia Live, halaman awal", switchLang: "Switch to English",
  a1: "Pahami.", a2: "Berkomunikasi.", a3: "Lebih baik.",
  points: ["Teks langsung di setiap layar", "Terjemahan langsung untuk audiens Anda", "Transkrip yang bisa diunduh"],
  masuk: { title: "Selamat datang kembali", sub: "Masuk untuk mengelola acara langsung Anda.", submit: "Masuk" },
  daftar: { title: "Buat akun Anda", sub: "Mulai tambahkan teks langsung ke acara Anda.", submit: "Buat akun" },
  lupa: { title: "Lupa kata sandi?", sub: "Tulis email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.", submit: "Kirim tautan" },
  ganti: { title: "Buat kata sandi baru", sub: "Untuk akun", submit: "Simpan kata sandi" },
  name: "Nama lengkap", email: "Email", password: "Kata sandi", newPassword: "Kata sandi baru", currentPassword: "Kata sandi sekarang", confirmPassword: "Konfirmasi kata sandi",
  show: "Lihat", hide: "Sembunyikan", hint: "Minimal 8 karakter, berisi huruf besar, huruf kecil, angka, dan simbol seperti ! atau -.",
  strength: ["Terlalu lemah", "Lemah", "Cukup", "Baik", "Kuat"],
  remember: "Ingat saya", forgot: "Lupa kata sandi?", terms: "Saya menyetujui Ketentuan Layanan dan Kebijakan Privasi.",
  noAccount: "Belum punya akun?", toRegister: "Daftar sekarang", haveAccount: "Sudah punya akun?", toSettings: "Kembali ke Pengaturan", toLogin: "Masuk",
  working: "Mohon tunggu…", activated: "Akun Anda sudah aktif. Masuk dengan email dan kata sandi yang tadi Anda buat.", deleted: "Akun Anda sudah dihapus.",
  sentTitle: "Cek email Anda", sentRegister: "Kami mengirim tautan aktivasi ke", sentReset: "Kalau akunnya terdaftar, kami mengirim tautan kata sandi ke",
  sentHint: "Buka tautannya di browser ini. Belum masuk? Periksa folder spam.",
  msg: {
    required: "Kolom ini wajib diisi.", name: "Masukkan nama Anda (minimal 2 karakter).", email: "Masukkan alamat email yang valid.",
    password: "Gunakan minimal 8 karakter, berisi huruf besar, huruf kecil, angka, dan simbol seperti ! atau -.", passwordLong: "Kata sandi terlalu panjang (maks 72 byte).",
    confirm: "Kata sandi tidak sama.", terms: "Setujui ketentuan untuk melanjutkan.",
    exists: "Email ini sudah terdaftar. Silakan masuk.", wrong: "Email atau kata sandi salah.",
    inactive: "Akun belum aktif. Buka tautan aktivasi di email Anda.",
    samePassword: "Kata sandi baru harus berbeda dari yang lama.", wrongCurrent: "Kata sandi sekarang salah.",
    rateLimited: "Terlalu banyak percobaan. Coba lagi nanti.",
    link: "Tautan dari email sudah kedaluwarsa atau sudah dipakai. Coba masuk, atau minta tautan baru.",
    noEmail: "Kami belum bisa mengirim email ke alamat ini, jadi belum ada yang berubah. Hubungi Katagonia Live untuk dibantu.",
    server: "Ada gangguan. Periksa koneksi internet Anda, lalu coba lagi.",
  },
};

export const TEXT = { en, id };
