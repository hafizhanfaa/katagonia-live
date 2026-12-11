/* =========================================================
   Katagonia Live — auth.js (login.html & register.html)

   ⚠ Demo authentication: there is no server yet, so accounts are
   stored in this browser's localStorage. Passwords are never stored
   as plain text — they are hashed with PBKDF2-SHA256 + a random salt.
   Replace saveUser()/findUser()/verify with real API calls once a
   backend exists.
   ========================================================= */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const USERS_KEY = "katagonia-users";
  const SESSION_KEY = "katagonia-session";
  const LANG_KEY = "katagonia-lang";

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
    "auth.note": "Mode demo: akun hanya disimpan di browser ini.",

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
      confirm: "Passwords don't match.",
      terms: "Please accept the terms to continue.",
      exists: "An account with this email already exists. Try logging in.",
      wrong: "Email or password is incorrect.",
      storage: "Your browser is blocking local storage, so the account can't be saved.",
      working: "Please wait…",
      strength: ["Too weak", "Weak", "Fair", "Good", "Strong"],
      created: "Account created! Redirecting…",
      loggedIn: "Logged in! Redirecting…"
    },
    id: {
      langAria: "Switch to English",
      show: "Lihat", hide: "Sembunyikan",
      required: "Kolom ini wajib diisi.",
      name: "Masukkan nama Anda (minimal 2 karakter).",
      email: "Masukkan alamat email yang valid.",
      password: "Gunakan minimal 8 karakter, berisi huruf dan angka.",
      confirm: "Kata sandi tidak sama.",
      terms: "Setujui ketentuan untuk melanjutkan.",
      exists: "Email ini sudah terdaftar. Silakan masuk.",
      wrong: "Email atau kata sandi salah.",
      storage: "Browser Anda memblokir penyimpanan lokal, jadi akun tidak bisa disimpan.",
      working: "Mohon tunggu…",
      strength: ["Terlalu lemah", "Lemah", "Cukup", "Baik", "Kuat"],
      created: "Akun berhasil dibuat! Mengalihkan…",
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
     Storage + password hashing
     --------------------------------------------------------- */
  function loadUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || []; } catch (_) { return []; }
  }
  function saveUsers(users) { localStorage.setItem(USERS_KEY, JSON.stringify(users)); }
  const findUser = (email) => loadUsers().find((u) => u.email === email);

  const toHex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const fromHex = (hex) => new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));

  async function hashPassword(password, saltHex) {
    const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
    if (window.crypto && crypto.subtle) {
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" }, key, 256);
      return { salt: toHex(salt), hash: toHex(bits), algo: "pbkdf2" };
    }
    // Fallback for very old browsers / insecure contexts (not cryptographically strong).
    let h = 2166136261;
    const str = toHex(salt) + password;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return { salt: toHex(salt), hash: h.toString(16), algo: "fnv" };
  }

  function startSession(user, remember) {
    const data = JSON.stringify({ name: user.name, email: user.email, plan: user.plan, at: Date.now() });
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, data);
    } catch (_) { /* ignore */ }
  }

  function goHome() {
    const back = new URLSearchParams(location.search).get("redirect");
    const safe = back && /^[\w\-./#?=&]+$/.test(back) && !back.includes("//") ? back : "index.html";
    location.href = safe + (safe.includes("?") ? "&" : "?") + "welcome=1";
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
    const plan = new URLSearchParams(location.search).get("plan");
    if (plan && $(`#plan option[value="${CSS.escape(plan)}"]`)) $("#plan").value = plan;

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
      const okPw = setError(password, !pw ? "required" : (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) ? "password" : null);
      const okConfirm = setError(confirm, !confirm.value ? "required" : confirm.value !== pw ? "confirm" : null);
      const okTerms = setError(terms, terms.checked ? null : "terms");

      if (!(okName && okEmail && okPw && okConfirm && okTerms)) {
        const firstBad = $(".field.has-error input", registerForm);
        if (firstBad) firstBad.focus();
        return;
      }

      const emailNorm = email.value.trim().toLowerCase();
      if (findUser(emailNorm)) { setError(email, "exists"); email.focus(); return; }

      lockForm(registerForm, true);
      try {
        const secret = await hashPassword(pw);
        const user = { name: name.value.trim(), email: emailNorm, plan: $("#plan").value, createdAt: new Date().toISOString(), ...secret };
        const users = loadUsers();
        users.push(user);
        saveUsers(users);
        startSession(user, true);
        toast(m("created"));
        setTimeout(goHome, 700);
      } catch (_) {
        setAlert("storage");
        lockForm(registerForm, false);
      }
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
      const user = findUser(email.value.trim().toLowerCase());
      let ok = false;
      if (user) {
        const attempt = await hashPassword(password.value, user.salt);
        ok = attempt.hash === user.hash;
      }
      if (!ok) {
        // Same message for unknown email and wrong password (don't reveal which accounts exist).
        setAlert("wrong");
        lockForm(loginForm, false);
        password.select();
        return;
      }
      startSession(user, $("#remember").checked);
      toast(m("loggedIn"));
      setTimeout(goHome, 600);
    });
  }

  /* ---------------------------------------------------------
     Init
     --------------------------------------------------------- */
  let initial = "en";
  try { initial = localStorage.getItem(LANG_KEY) || "en"; } catch (_) { /* ignore */ }
  applyLanguage(initial === "id" ? "id" : "en");
})();
