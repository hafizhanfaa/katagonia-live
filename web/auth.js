/* =========================================================
   Katagonia Live — auth.js (login.php & register.php)
   Hanya untuk tampilan: ganti bahasa, lihat/sembunyikan password,
   meter kekuatan, kunci tombol saat submit, dan toast.
   Validasi dan login dikerjakan server (PHP); file ini tidak pernah
   menyimpan password atau token sesi.
   ========================================================= */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const LANG_KEY = "katagonia-lang";

  /* ---------------------------------------------------------
     Translations (English lives in the HTML / server/messages.php)
     --------------------------------------------------------- */
  const ID = {
    "auth.back": "Kembali ke beranda",
    "auth.a1": "Pahami.",
    "auth.a2": "Berkomunikasi.",
    "auth.a3": "Lebih baik.",
    "auth.p1": "Teks langsung di setiap layar",
    "auth.p2": "Terjemahan langsung untuk audiens Anda",
    "auth.p3": "Transkrip yang bisa diunduh",

    "login.title": "Selamat datang kembali",
    "login.sub": "Masuk untuk mengelola acara langsung Anda.",
    "login.remember": "Ingat saya",
    "login.submit": "Masuk",
    "login.noAccount": "Belum punya akun?",
    "login.toRegister": "Daftar sekarang",

    "reg.title": "Buat akun Anda",
    "reg.sub": "Mulai tambahkan teks langsung ke acara Anda.",
    "reg.terms": "Saya menyetujui Ketentuan Layanan dan Kebijakan Privasi.",
    "reg.submit": "Buat akun",
    "reg.haveAccount": "Sudah punya akun?",
    "reg.toLogin": "Masuk",

    "f.name": "Nama lengkap",
    "f.email": "Email",
    "f.password": "Kata sandi",
    "f.confirm": "Konfirmasi kata sandi",
    "f.show": "Lihat",
    "f.pwHint": "Minimal 8 karakter, berisi huruf dan angka."
  };

  const MSG = {
    en: {
      langAria: "Ganti ke Bahasa Indonesia",
      show: "Show", hide: "Hide",
      required: "This field is required.",
      name: "Please enter your name (at least 2 characters).",
      email: "Enter a valid email address.",
      password: "Use at least 8 characters, with letters and numbers.",
      passwordLong: "Password is too long (max 72 bytes).",
      confirm: "Passwords don't match.",
      terms: "Please accept the terms to continue.",
      exists: "An account with this email already exists. Try logging in.",
      wrong: "Email or password is incorrect.",
      rateLimited: "Too many attempts. Please try again later.",
      server: "Something went wrong on our side. Please try again.",
      csrf: "Your session expired. Please try again.",
      working: "Please wait…",
      strength: ["Too weak", "Weak", "Fair", "Good", "Strong"],
      pleaseLogin: "Your account is ready. Please log in.",
      welcome: "Logged in! Welcome back.",
      loggedOut: "You have been logged out."
    },
    id: {
      langAria: "Switch to English",
      show: "Lihat", hide: "Sembunyikan",
      required: "Kolom ini wajib diisi.",
      name: "Masukkan nama Anda (minimal 2 karakter).",
      email: "Masukkan alamat email yang valid.",
      password: "Gunakan minimal 8 karakter, berisi huruf dan angka.",
      passwordLong: "Kata sandi terlalu panjang (maks 72 byte).",
      confirm: "Kata sandi tidak sama.",
      terms: "Setujui ketentuan untuk melanjutkan.",
      exists: "Email ini sudah terdaftar. Silakan masuk.",
      wrong: "Email atau kata sandi salah.",
      rateLimited: "Terlalu banyak percobaan. Coba lagi nanti.",
      server: "Terjadi kesalahan di server kami. Silakan coba lagi.",
      csrf: "Sesi Anda kedaluwarsa. Silakan coba lagi.",
      working: "Mohon tunggu…",
      strength: ["Terlalu lemah", "Lemah", "Cukup", "Baik", "Kuat"],
      pleaseLogin: "Akun Anda sudah siap. Silakan masuk.",
      welcome: "Berhasil masuk! Selamat datang kembali.",
      loggedOut: "Anda telah keluar."
    }
  };

  let lang = "en";
  const m = (key) => MSG[lang][key];

  const i18nEls = $$("[data-i18n]");
  i18nEls.forEach((el) => { el.dataset.en = el.innerHTML; });

  function applyLanguage(next) {
    lang = next;
    document.documentElement.lang = next;
    i18nEls.forEach((el) => {
      const key = el.dataset.i18n;
      el.innerHTML = next === "id" && ID[key] != null ? ID[key] : el.dataset.en;
    });
    $("#langCode").textContent = next.toUpperCase();
    $("#langToggle").setAttribute("aria-label", m("langAria"));
    // keep "Show/Hide" in sync with the field state
    $$(".pw-toggle").forEach((btn) => {
      const input = document.getElementById(btn.dataset.target);
      btn.textContent = input.type === "text" ? m("hide") : m("show");
    });
    // pesan error dari server membawa data-key: terjemahkan ulang
    $$(".field-error").forEach((p) => { if (p.dataset.key) p.textContent = m(p.dataset.key); });
    const alertEl = $("#formAlert");
    if (alertEl && alertEl.dataset.key) alertEl.textContent = m(alertEl.dataset.key);
    updateStrength();
    try { localStorage.setItem(LANG_KEY, next); } catch (_) { /* ignore */ }
  }

  $("#langToggle").addEventListener("click", () => applyLanguage(lang === "en" ? "id" : "en"));

  /* ---------------------------------------------------------
     Toast
     --------------------------------------------------------- */
  const toastEl = $("#toast");
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    setTimeout(() => toastEl.classList.remove("is-visible"), 3000);
  }

  /* ---------------------------------------------------------
     Field helpers
     --------------------------------------------------------- */
  // Hapus pesan error sebuah field (dipakai saat pengguna mengetik lagi).
  function clearError(input) {
    const field = input.closest(".field");
    if (!field) return;
    const p = $(".field-error", field);
    field.classList.remove("has-error");
    input.setAttribute("aria-invalid", "false");
    if (p) { delete p.dataset.key; p.textContent = ""; }
  }

  function clearAlert() {
    const el = $("#formAlert");
    if (!el) return;
    delete el.dataset.key;
    el.textContent = "";
    el.hidden = true;
  }

  $$(".pw-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? m("hide") : m("show");
      input.focus();
    });
  });

  $$(".field input").forEach((input) => {
    input.addEventListener("input", () => { clearError(input); clearAlert(); });
    input.addEventListener("change", () => { clearError(input); clearAlert(); });
  });

  /* Password strength (register page) */
  const pwBar = $("#pwBar");
  function scorePassword(pw) {
    let s = 0;
    if (pw.length >= 8) s++;
    if (pw.length >= 12) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/\d/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw)) s++;
    if (!(/[A-Za-z]/.test(pw) && /\d/.test(pw)) || pw.length < 8) s = Math.min(s, 1);
    return Math.min(s, 4);
  }
  function updateStrength() {
    if (!pwBar) return;
    const pw = $("#password").value;
    const hint = $("#pwHint");
    if (!pw) {
      pwBar.style.width = "0";
      hint.innerHTML = lang === "id" ? ID["f.pwHint"] : hint.dataset.en;
      return;
    }
    const s = scorePassword(pw);
    const colors = ["#e81018", "#e8590c", "#ee833b", "#3b82f6", "#16a34a"];
    pwBar.style.width = ((s + 1) / 5) * 100 + "%";
    pwBar.style.background = colors[s];
    hint.textContent = m("strength")[s];
  }
  if (pwBar) $("#password").addEventListener("input", updateStrength);

  function lockForm(form, locked) {
    const btn = $(".auth-submit", form);
    btn.disabled = locked;
    if (locked) { btn.dataset.label = btn.innerHTML; btn.textContent = m("working"); }
    else if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
  }

  // Saat form dikirim ke server, kunci tombol agar tidak terkirim dua kali.
  $$(".auth-form").forEach((form) => {
    form.addEventListener("submit", () => lockForm(form, true));
  });
  // Tombol "kembali" browser memulihkan halaman dari cache: buka kunci lagi.
  window.addEventListener("pageshow", () => $$(".auth-form").forEach((f) => lockForm(f, false)));

  /* ---------------------------------------------------------
     Init
     --------------------------------------------------------- */
  // Hapus data demo lama (login lewat localStorage sudah diganti server).
  try {
    localStorage.removeItem("katagonia-users");
    localStorage.removeItem("katagonia-session");
    sessionStorage.removeItem("katagonia-session");
  } catch (_) { /* storage blocked */ }
  let initial = "en";
  try { initial = localStorage.getItem(LANG_KEY) || "en"; } catch (_) { /* ignore */ }
  applyLanguage(initial === "id" ? "id" : "en");

  // Pesan sekali-baca dari server (mis. pleaseLogin setelah daftar) -> toast.
  const flash = document.body.dataset.flash;
  if (flash && MSG.en[flash]) toast(m(flash));

  // Fokus ke kolom pertama yang salah (setelah server merender ulang form).
  const firstBad = $(".field.has-error input");
  if (firstBad) firstBad.focus();
})();
