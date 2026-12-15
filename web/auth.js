/* =========================================================
   Katagonia Live — auth.js (login.html & register.html)
   Talks to the PHP + MySQL API in api/ (register.php, login.php).
   The session lives in an HttpOnly cookie set by the server; this
   file never stores passwords or session tokens.
   ========================================================= */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const LANG_KEY = "katagonia-lang";
  const PREFILL_KEY = "katagonia-registered-email"; // hanya email, dibaca sekali di login.html

  /* ---------------------------------------------------------
     Translations (English lives in the HTML)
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
    "f.plan": "Paket",
    "f.show": "Lihat",
    "f.pwHint": "Minimal 8 karakter, berisi huruf dan angka.",
    "plan.starter": "Dasar — acara satu kali",
    "plan.pro": "Pro — acara rutin",
    "plan.enterprise": "Bisnis — acara besar"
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
      network: "Can't reach the server. Check your connection and try again.",
      working: "Please wait…",
      strength: ["Too weak", "Weak", "Fair", "Good", "Strong"],
      created: "Account created! Taking you to log in…",
      pleaseLogin: "Your account is ready. Please log in.",
      loggedIn: "Logged in! Redirecting…"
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
      network: "Tidak dapat menghubungi server. Periksa koneksi Anda lalu coba lagi.",
      working: "Mohon tunggu…",
      strength: ["Terlalu lemah", "Lemah", "Cukup", "Baik", "Kuat"],
      created: "Akun berhasil dibuat! Mengalihkan ke halaman masuk…",
      pleaseLogin: "Akun Anda sudah siap. Silakan masuk.",
      loggedIn: "Berhasil masuk! Mengalihkan…"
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
    // re-translate visible errors
    $$(".field-error").forEach((p) => { if (p.dataset.key) p.textContent = m(p.dataset.key); });
    const alertEl = $("#formAlert");
    if (alertEl.dataset.key) alertEl.textContent = m(alertEl.dataset.key);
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
     API
     --------------------------------------------------------- */
  async function api(path, body) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body)
    });
    let data = null;
    try { data = await res.json(); } catch (_) { /* non-JSON body */ }
    return { status: res.status, data: data || {} };
  }

  // Map a failed API response onto the form.
  function showApiError(res, inputs) {
    const { status, data } = res;
    if (status === 409 && data.error === "exists") {
      setError(inputs.email, "exists"); inputs.email.focus();
    } else if (status === 422 && data.error === "validation" && inputs[data.field]) {
      setError(inputs[data.field], data.field); inputs[data.field].focus();
    } else if (status === 401 && data.error === "wrong") {
      setAlert("wrong");
    } else if (status === 429) {
      setAlert("rateLimited");
    } else {
      setAlert("server");
    }
  }

  function goHome() {
    const back = new URLSearchParams(location.search).get("redirect");
    const safe = back && /^[\w\-./#?=&]+$/.test(back) && !back.includes("//") ? back : "index.html";
    location.href = safe + (safe.includes("?") ? "&" : "?") + "welcome=1";
  }

  // Setelah daftar: ke halaman login (parameter redirect ikut diteruskan).
  function goLogin() {
    const next = new URLSearchParams({ registered: "1" });
    const back = new URLSearchParams(location.search).get("redirect");
    if (back) next.set("redirect", back);
    location.href = "login.html?" + next.toString();
  }

  /* ---------------------------------------------------------
     Field helpers
     --------------------------------------------------------- */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setError(input, key) {
    const field = input.closest(".field");
    const p = $(".field-error", field);
    field.classList.toggle("has-error", !!key);
    input.setAttribute("aria-invalid", key ? "true" : "false");
    p.dataset.key = key || "";
    p.textContent = key ? m(key) : "";
    return !key;
  }

  function setAlert(key) {
    const el = $("#formAlert");
    el.dataset.key = key || "";
    el.textContent = key ? m(key) : "";
    el.hidden = !key;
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

  // Clear an error as soon as the user edits the field.
  $$(".field input, .field select").forEach((input) => {
    input.addEventListener("input", () => { setError(input, null); setAlert(null); });
    input.addEventListener("change", () => { setError(input, null); setAlert(null); });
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

  /* ---------------------------------------------------------
     Register
     --------------------------------------------------------- */
  const registerForm = $("#registerForm");
  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert(null);
      const name = $("#name");
      const email = $("#email");
      const password = $("#password");
      const confirm = $("#confirm");
      const terms = $("#terms");

      const okName = setError(name, name.value.trim().length < 2 ? (name.value.trim() ? "name" : "required") : null);
      const okEmail = setError(email, !email.value.trim() ? "required" : !EMAIL_RE.test(email.value.trim()) ? "email" : null);
      const pw = password.value;
      const okPw = setError(password, !pw ? "required" : new TextEncoder().encode(pw).length > 72 ? "passwordLong" : (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) ? "password" : null);
      const okConfirm = setError(confirm, !confirm.value ? "required" : confirm.value !== pw ? "confirm" : null);
      const okTerms = setError(terms, terms.checked ? null : "terms");

      if (!(okName && okEmail && okPw && okConfirm && okTerms)) {
        const firstBad = $(".field.has-error input", registerForm);
        if (firstBad) firstBad.focus();
        return;
      }

      lockForm(registerForm, true);
      try {
        const res = await api("api/register.php", {
          name: name.value.trim(),
          email: email.value.trim().toLowerCase(),
          password: pw
        });
        if (res.status === 201) {
          try { sessionStorage.setItem(PREFILL_KEY, email.value.trim().toLowerCase()); } catch (_) { /* ignore */ }
          toast(m("created"));
          setTimeout(goLogin, 900);
          return;
        }
        showApiError(res, { name, email, password });
      } catch (_) {
        setAlert("network");
      }
      lockForm(registerForm, false);
    });
  }

  /* ---------------------------------------------------------
     Login
     --------------------------------------------------------- */
  const loginForm = $("#loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert(null);
      const email = $("#email");
      const password = $("#password");
      const okEmail = setError(email, !email.value.trim() ? "required" : !EMAIL_RE.test(email.value.trim()) ? "email" : null);
      const okPw = setError(password, password.value ? null : "required");
      if (!(okEmail && okPw)) {
        const firstBad = $(".field.has-error input", loginForm);
        if (firstBad) firstBad.focus();
        return;
      }

      lockForm(loginForm, true);
      try {
        const res = await api("api/login.php", {
          email: email.value.trim().toLowerCase(),
          password: password.value,
          remember: $("#remember").checked
        });
        if (res.status === 200) {
          toast(m("loggedIn"));
          setTimeout(goHome, 600);
          return;
        }
        showApiError(res, { email, password });
        if (res.status === 401) password.select();
      } catch (_) {
        setAlert("network");
      }
      lockForm(loginForm, false);
    });
  }

  /* ---------------------------------------------------------
     Init
     --------------------------------------------------------- */
  // Hapus data demo lama (login lewat localStorage sudah diganti API server).
  try {
    localStorage.removeItem("katagonia-users");
    localStorage.removeItem("katagonia-session");
    sessionStorage.removeItem("katagonia-session");
  } catch (_) { /* storage blocked */ }
  let initial = "en";
  try { initial = localStorage.getItem(LANG_KEY) || "en"; } catch (_) { /* ignore */ }
  applyLanguage(initial === "id" ? "id" : "en");

  // Baru selesai mendaftar: isi email otomatis dan minta pengguna masuk.
  if (loginForm) {
    const params = new URLSearchParams(location.search);
    if (params.has("registered")) {
      let prefill = null;
      try { prefill = sessionStorage.getItem(PREFILL_KEY); sessionStorage.removeItem(PREFILL_KEY); } catch (_) { /* ignore */ }
      if (prefill) $("#email").value = prefill;
      toast(m("pleaseLogin"));
      (prefill ? $("#password") : $("#email")).focus();
      params.delete("registered");
      const qs = params.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
  }
})();
