/* =========================================================
   Katagonia Live — script.js
   ========================================================= */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---------------------------------------------------------
     1. TRANSLATIONS
     English lives in the HTML (captured on load). Indonesian copy
     comes from the Figma frame "MacBook Pro 14 - 2 · Bahasa Indonesia".
     --------------------------------------------------------- */
  const ID = {
    "nav.service": "Layanan",
    "nav.solutions": "Solusi",
    "nav.pricing": "Harga",
    "nav.contact": "Hubungi Kami",
    "nav.login": "Masuk",
    "nav.logout": "Keluar",

    "tl.ready": "SIAP",
    "tl.from": "Terjemahkan dari",
    "tl.to": "Terjemahkan ke",
    "tl.speak": "Bicara",
    "tl.inputLabel": "Teks yang akan diterjemahkan",
    "tl.translated": "TERJEMAHAN",
    "tl.listen": "🔊 Dengarkan",
    "tl.copy": "Salin",
    "tl.foot": "Terjemahan suara langsung",

    "hero.l1": "Pahami.",
    "hero.l2": "Berkomunikasi.",
    "hero.better": "Lebih baik.",
    "hero.sub": 'Rekam, terjemahkan, dan tampilkan<br>teks secara langsung untuk <span class="c-red">acara</span> <span class="c-p3">Anda.</span>',

    "feat.t1": "BANTU",
    "feat.t2": "LANCARKAN",
    "feat.t3": "Percakapan.",
    "feat.sub": 'Agar informasi<br>mudah dipahami<span class="c-p2">!</span>',
    "feat.c1.title": "TEKS<br>LANGSUNG.",
    "feat.c1.tag": '<span class="c-gray">Jangan lewatkan</span><br><span class="c-p1">sepatah kata pun!</span>',
    "feat.c2.title": "TERJEMAH<br>LANGSUNG.",
    "feat.c2.tag": '<span class="c-redd">Atasi</span><br><span class="c-white">kendala bahasa</span>',
    "feat.c3.title": "SIMPAN<br>TIAP DETAIL.",
    "feat.c3.tag": '<span class="c-orange-l">Dokumentasikan</span><br><span class="c-white">suara Anda</span>',

    "live.title": "TEKS<br>LANGSUNG.",
    "live.accent": "Di Layar Anda!",
    "live.lead": "Ikuti setiap percakapan dengan teks langsung.",
    "live.capLang": "Bahasa terjemahan",

    "tr.title": 'TERJEMAH<br><span class="c-orange-text">LANGSUNG.</span>',
    "tr.lead": "Terjemahkan suara menjadi teks seketika agar percakapan lintas bahasa tetap lancar.",

    "keep.title": "SIMPAN<br>TIAP DETAIL.",
    "keep.accent": "Dokumentasikan <br>Suara Anda",
    "keep.lead": "Ubah rekaman Anda menjadi dokumen yang tertata.",
    "keep.hello": "Sapa kami!",
    "keep.label": "Catatan Anda",

    "uc.title": "SERBAGUNA",
    "uc.sub": "Di mana pun ide muncul.",
    "uc.1": "KONFERENSI",
    "uc.2": "RAPAT BISNIS",
    "uc.3": "WAWANCARA",
    "uc.4": "GELAR WICARA &amp; PODKAS",
    "uc.5": "WEBINAR",
    "uc.6": "KELAS DAN KULIAH",
    "uc.7": "LOKAKARYA",
    "uc.8": "ACARA INTERNASIONAL",
    "uc.9": "JEJARING",
    "uc.10": "DISKUSI PUBLIK",

    "faq.title": "YUK, CARI TAHU!",
    "faq.sub": "Hal yang perlu Anda ketahui sebelum menggunakan Katagonia Live.",
    "faq.c.title": "Masih ada pertanyaan?",
    "faq.c.text": "Ceritakan rencana Anda dan kami akan membantu menemukan pengaturan yang tepat.",
    "faq.c.btn": "Hubungi kami &nbsp;↗",
    "faq.cat.general": "Umum",
    "faq.cat.language": "Bahasa &amp; Terjemahan",
    "faq.cat.technical": "Teknis",
    "faq.cat.pricing": "Harga",

    "price.title": '<span class="c-p2">PAKET TEPAT</span> UNTUK SETIAP KATA!',
    "price.annual": "Tahunan",
    "price.monthly": "Bulanan",
    "price.s.aud": "ACARA SATU KALI",
    "price.s.name": "Dasar",
    "price.s.desc": "Untuk acara kecil yang baru mulai menggunakan teks langsung.",
    "price.s.f1": "Teks langsung",
    "price.s.f2": "Transkrip sesi",
    "price.s.f3": "Alur kerja untuk satu acara",
    "price.s.btn": "Pilih Paket Dasar &nbsp;↗",
    "price.p.aud": "ACARA RUTIN",
    "price.p.badge": "Unggulan",
    "price.p.desc": "Untuk tim acara yang menjangkau audiens dalam lebih dari satu bahasa.",
    "price.p.f1": "Semua fitur Paket Dasar",
    "price.p.f2": "Terjemahan langsung",
    "price.p.f3": "Alur kerja acara multibahasa",
    "price.p.btn": "Pilih Pro &nbsp;↗",
    "price.e.aud": "ACARA BESAR",
    "price.e.name": "Bisnis",
    "price.e.desc": "Untuk organisasi yang merencanakan acara yang lebih besar atau kompleks.",
    "price.e.price": "Harga khusus",
    "price.e.f1": "Semua fitur Paket Pro",
    "price.e.f2": "Pengaturan sesuai kebutuhan acara",
    "price.e.f3": "Koordinasi khusus",
    "price.e.btn": "Hubungi tim penjualan &nbsp;↗",
    "price.note.b": "Bingung memilih?",
    "price.note": "Ceritakan acara Anda dan kami akan membantu membandingkan pilihannya.",

    "footer.top": "Ke atas"
  };

  /* Strings used by JS-rendered UI */
  const UI = {
    en: {
      langAria: "Ganti ke Bahasa Indonesia",
      perMonth: "/ month",
      perMonthAnnual: "/ month, billed yearly",
      playVideo: "Play video",
      videoError: "The video couldn't load. Check your internet connection and try again.",
      recStart: "Start recording",
      recStop: "Stop recording",
      recListening: "Recording… speak now. Click the microphone again to stop.",
      recStopped: "Recording stopped.",
      noSpeech: "Speech recognition isn't supported in this browser. Try Chrome or Edge — you can still type your notes.",
      micDenied: "Microphone access was blocked. Allow it in your browser settings and try again.",
      speechError: "Speech recognition stopped unexpectedly. Please try again.",
      emptyDownload: "Nothing to download yet — say hello or type something first.",
      downloaded: "Transcript downloaded.",
      download: "Download as .txt",
      filePrefix: "katagonia-transcript",
      welcome: (name) => `Welcome, ${name}!`,
      loggedOut: "You have been logged out.",
      tlPlaceholder: "Type or speak something to translate…",
      tlListening: "LISTENING",
      tlTranslating: "TRANSLATING",
      tlReady: "READY",
      tlError: "Translation failed. Check your internet connection and try again.",
      tlLimit: "Daily free translation limit reached. Please try again later.",
      tlSame: "Choose two different languages.",
      tlCopied: "Translation copied.",
      tlNoVoice: "Text-to-speech isn't available for this language in your browser.",
      tlSpeak: "Speak",
      tlStop: "Stop",
      tlWait: "Wait",
      tlWords: "words",
      tlMaxTime: "60-second recording limit reached.",
      tlMaxWords: "50-word limit reached.",
      langs: { en: "English", id: "Indonesian", es: "Spanish", fr: "French", de: "German", ja: "Japanese", ko: "Korean", "zh-CN": "Chinese", ar: "Arabic", pt: "Portuguese" }
    },
    id: {
      langAria: "Switch to English",
      perMonth: "/ bulan",
      perMonthAnnual: "/ bulan, ditagih tahunan",
      playVideo: "Putar video",
      videoError: "Video gagal dimuat. Periksa koneksi internet lalu coba lagi.",
      recStart: "Mulai merekam",
      recStop: "Hentikan rekaman",
      recListening: "Merekam… silakan bicara. Klik mikrofon lagi untuk berhenti.",
      recStopped: "Rekaman dihentikan.",
      noSpeech: "Browser ini belum mendukung pengenalan suara. Gunakan Chrome atau Edge — Anda tetap bisa mengetik catatan.",
      micDenied: "Akses mikrofon diblokir. Izinkan di pengaturan browser lalu coba lagi.",
      speechError: "Pengenalan suara berhenti tiba-tiba. Silakan coba lagi.",
      emptyDownload: "Belum ada isi untuk diunduh — sapa kami atau ketik sesuatu dulu.",
      downloaded: "Transkrip berhasil diunduh.",
      download: "Unduh sebagai .txt",
      filePrefix: "transkrip-katagonia",
      welcome: (name) => `Selamat datang, ${name}!`,
      loggedOut: "Anda telah keluar.",
      tlPlaceholder: "Ketik atau ucapkan sesuatu untuk diterjemahkan…",
      tlListening: "MENDENGARKAN",
      tlTranslating: "MENERJEMAHKAN",
      tlReady: "SIAP",
      tlError: "Terjemahan gagal. Periksa koneksi internet lalu coba lagi.",
      tlLimit: "Batas terjemahan gratis harian tercapai. Silakan coba lagi nanti.",
      tlSame: "Pilih dua bahasa yang berbeda.",
      tlCopied: "Terjemahan disalin.",
      tlNoVoice: "Suara untuk bahasa ini belum tersedia di browser Anda.",
      tlSpeak: "Bicara",
      tlStop: "Berhenti",
      tlWait: "Tunggu",
      tlWords: "kata",
      tlMaxTime: "Batas rekaman 60 detik tercapai.",
      tlMaxWords: "Batas 50 kata tercapai.",
      langs: { en: "Inggris", id: "Indonesia", es: "Spanyol", fr: "Prancis", de: "Jerman", ja: "Jepang", ko: "Korea", "zh-CN": "Mandarin", ar: "Arab", pt: "Portugis" }
    }
  };

  /* FAQ content (EN + ID). Categories control which tab shows each item. */
  const FAQ = [
    {
      cats: ["general"],
      q: { en: "What is Katagonia Live?", id: "Apa itu Katagonia Live?" },
      a: {
        en: "Katagonia Live transcribes and translates speech in real time, so your audience can follow along with live captions during an event.",
        id: "Katagonia Live mentranskripsikan dan menerjemahkan ucapan secara langsung, sehingga audiens dapat mengikuti acara melalui teks di layar."
      }
    },
    {
      cats: ["general"],
      q: { en: "What kinds of events can I use it for?", id: "Untuk jenis acara apa layanan ini bisa digunakan?" },
      a: {
        en: "Conferences, business meetings, interviews, talk shows and podcasts, webinars, classes, workshops, international events, networking events and public discussions — anywhere people speak and others need to follow along.",
        id: "Konferensi, rapat bisnis, wawancara, gelar wicara dan podkas, webinar, kelas, lokakarya, acara internasional, jejaring, hingga diskusi publik — di mana pun ada yang berbicara dan audiens perlu mengikutinya."
      }
    },
    {
      cats: ["general", "language", "technical"],
      q: { en: "How do live captions and translation work?", id: "Bagaimana cara kerja teks dan terjemahan langsung?" },
      a: {
        en: "Katagonia Live listens to the speaker’s microphone, turns speech into text within moments and shows it as captions on screen. With translation on, each caption is also shown in the language your audience chooses.",
        id: "Katagonia Live mendengarkan mikrofon pembicara, mengubah ucapan menjadi teks dalam hitungan detik, lalu menampilkannya di layar. Saat terjemahan aktif, setiap teks juga ditampilkan dalam bahasa pilihan audiens."
      }
    },
    {
      cats: ["general", "language"],
      q: { en: "Which languages can I use at my event?", id: "Bahasa apa saja yang bisa saya gunakan di acara saya?" },
      a: {
        en: "You choose the spoken language and the caption languages when you set up your event. Contact us to confirm the languages you need.",
        id: "Anda memilih bahasa pembicara dan bahasa teks saat menyiapkan acara. Hubungi kami untuk memastikan bahasa yang Anda butuhkan tersedia."
      }
    },
    {
      cats: ["general", "technical"],
      q: { en: "What should I prepare before going live?", id: "Apa yang perlu saya siapkan sebelum acara dimulai?" },
      a: {
        en: "A stable internet connection, a good microphone close to the speaker, and a screen or link where your audience can see the captions. A short test before the event helps everything run smoothly.",
        id: "Koneksi internet yang stabil, mikrofon yang baik di dekat pembicara, serta layar atau tautan tempat audiens melihat teks. Uji coba singkat sebelum acara membantu semuanya berjalan lancar."
      }
    },
    {
      cats: ["general", "pricing"],
      q: { en: "How do I choose a plan for my event?", id: "Bagaimana cara memilih paket untuk acara saya?" },
      a: {
        en: "Starter fits a single event, Pro suits teams running recurring or multilingual events, and Enterprise is for larger or more complex events. Still unsure? Tell us about your event and we’ll help you compare.",
        id: "Paket Dasar cocok untuk satu acara, Pro untuk tim dengan acara rutin atau multibahasa, dan Bisnis untuk acara yang lebih besar atau kompleks. Masih ragu? Ceritakan acara Anda dan kami bantu membandingkan."
      }
    }
  ];

  /* Prices — annual = price per month when billed yearly (20% off). */
  const PRICES = {
    starter: { monthly: { IDR: 299000, USD: 19 }, annual: { IDR: 239000, USD: 15 } },
    pro:     { monthly: { IDR: 899000, USD: 59 }, annual: { IDR: 719000, USD: 47 } }
  };

  const state = {
    lang: "en",
    period: "monthly",
    currency: "IDR",
    faqCat: "general",
    faqOpen: 0 // index into FAQ, or -1
  };

  const t = (key) => UI[state.lang][key];

  /* ---------------------------------------------------------
     Toast
     --------------------------------------------------------- */
  const toastEl = $("#toast");
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 3800);
  }

  /* ---------------------------------------------------------
     2. LANGUAGE SWITCH
     --------------------------------------------------------- */
  const i18nEls = $$("[data-i18n]");
  i18nEls.forEach((el) => { el.dataset.en = el.innerHTML; });

  function applyLanguage(lang) {
    state.lang = lang;
    document.documentElement.lang = lang;
    i18nEls.forEach((el) => {
      const key = el.dataset.i18n;
      el.innerHTML = lang === "id" && ID[key] != null ? ID[key] : el.dataset.en;
    });
    $("#langCode").textContent = lang.toUpperCase();
    $("#langToggle").setAttribute("aria-label", t("langAria"));
    $("#recDownload").setAttribute("aria-label", t("download"));
    renderPrices();
    renderFaq();
    renderTranslatorLabels();
    renderCaptionLangs();
    syncMicButton();
    try { localStorage.setItem("katagonia-lang", lang); } catch (_) { /* storage blocked */ }
  }

  $("#langToggle").addEventListener("click", () => {
    stopAllSpeech();
    applyLanguage(state.lang === "en" ? "id" : "en");
  });

  /* ---------------------------------------------------------
     3. NAVBAR (mobile menu) + misc buttons
     --------------------------------------------------------- */
  const burger = $("#navBurger");
  const navMenu = $("#navMenu");
  function setMenu(open) {
    burger.setAttribute("aria-expanded", String(open));
    navMenu.classList.toggle("is-open", open);
  }
  burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
  navMenu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
  document.addEventListener("click", (e) => {
    if (navMenu.classList.contains("is-open") && !e.target.closest(".nav-panel")) setMenu(false);
  });

  /* Session (set by login.html / register.html via auth.js) */
  const SESSION_KEY = "katagonia-session";
  function readSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }
  const userMenu = $("#userMenu");
  const userDrop = $("#userDrop");
  const userBtn = $("#userBtn");
  function renderSession() {
    const s = readSession();
    $("#loginBtn").hidden = !!s;
    userMenu.hidden = !s;
    if (s) {
      const first = (s.name || s.email || "").trim().split(/\s+/)[0] || "User";
      $("#userName").textContent = first;
      $("#userAvatar").textContent = first.charAt(0).toUpperCase();
      $("#userEmail").textContent = s.email || "";
    }
  }
  userBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = userDrop.hidden;
    userDrop.hidden = !open;
    userBtn.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", (e) => {
    if (!userDrop.hidden && !e.target.closest("#userMenu")) {
      userDrop.hidden = true;
      userBtn.setAttribute("aria-expanded", "false");
    }
  });
  $("#logoutBtn").addEventListener("click", () => {
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (_) { /* ignore */ }
    userDrop.hidden = true;
    renderSession();
    toast(t("loggedOut"));
  });

  let lenis = null; // diisi di bagian MOTION
  $("#backTop").addEventListener("click", () => {
    if (lenis) lenis.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* ---------------------------------------------------------
     4. PRICING TOGGLES
     --------------------------------------------------------- */
  function formatPrice(value, currency) {
    if (currency === "USD") return "$" + value;
    if (state.lang === "id") return "Rp" + value.toLocaleString("id-ID");
    return "Rp " + Math.round(value / 1000) + "k";
  }

  function renderPrices() {
    $$(".plan-amount[data-plan]").forEach((el) => {
      el.textContent = formatPrice(PRICES[el.dataset.plan][state.period][state.currency], state.currency);
    });
    $$("[data-period-label]").forEach((el) => {
      el.textContent = state.period === "annual" ? t("perMonthAnnual") : t("perMonth");
    });
  }

  function bindSegment(attr, key) {
    const buttons = $$(`[data-${attr}]`);
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        state[key] = btn.dataset[attr];
        buttons.forEach((b) => {
          const on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-pressed", String(on));
        });
        renderPrices();
      });
    });
  }
  bindSegment("period", "period");
  bindSegment("currency", "currency");

  /* ---------------------------------------------------------
     5. FAQ — tabs + accordion
     --------------------------------------------------------- */
  const accordion = $("#accordion");

  function renderFaq() {
    const items = FAQ.map((item, i) => ({ item, i })).filter(({ item }) => item.cats.includes(state.faqCat));
    if (!items.some(({ i }) => i === state.faqOpen)) state.faqOpen = items.length ? items[0].i : -1;

    accordion.innerHTML = items.map(({ item, i }, n) => {
      const open = i === state.faqOpen;
      const num = String(n + 1).padStart(2, "0");
      return `
        <div class="acc-item${open ? " is-open" : ""}" data-index="${i}">
          <button class="acc-q" type="button" aria-expanded="${open}" aria-controls="faq-a-${i}" id="faq-q-${i}">
            <span class="acc-num">${num}</span>
            <span class="acc-title">${item.q[state.lang]}</span>
            <span class="acc-icon" aria-hidden="true">${open ? "−" : "+"}</span>
          </button>
          <div class="acc-panel" id="faq-a-${i}" role="region" aria-labelledby="faq-q-${i}">
            <div><p class="acc-a">${item.a[state.lang]}</p></div>
          </div>
        </div>`;
    }).join("");
  }

  accordion.addEventListener("click", (e) => {
    const btn = e.target.closest(".acc-q");
    if (!btn) return;
    const item = btn.parentElement;
    const index = Number(item.dataset.index);
    const willOpen = !item.classList.contains("is-open");
    state.faqOpen = willOpen ? index : -1;
    $$(".acc-item", accordion).forEach((el) => {
      const on = Number(el.dataset.index) === state.faqOpen;
      el.classList.toggle("is-open", on);
      $(".acc-q", el).setAttribute("aria-expanded", String(on));
      $(".acc-icon", el).textContent = on ? "−" : "+";
    });
  });

  $$(".faq-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.faqCat = tab.dataset.cat;
      $$(".faq-tab").forEach((t2) => {
        const on = t2 === tab;
        t2.classList.toggle("is-active", on);
        t2.setAttribute("aria-selected", String(on));
      });
      renderFaq();
    });
  });

  /* ---------------------------------------------------------
     6. SPEECH RECOGNITION (shared by recorder + translator)
     --------------------------------------------------------- */
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let activeRec = null;     // the running SpeechRecognition instance
  let activeOwner = null;   // "recorder" | "translator"

  function startSpeech(owner, { onResult, onStop, lang }) {
    if (!SpeechRec) { toast(t("noSpeech")); return false; }
    stopAllSpeech();
    const rec = new SpeechRec();
    rec.lang = lang || (state.lang === "id" ? "id-ID" : "en-US");
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let finalText = "";
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      onResult(finalText, interim);
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast(t("micDenied"));
        rec._failed = true;
        if (activeRec === rec) stopAllSpeech(); // otherwise onend keeps restarting
      }
      else if (event.error !== "no-speech" && event.error !== "aborted") toast(t("speechError"));
    };
    rec.onend = () => {
      // Chrome ends sessions after silence; keep going while the user hasn't stopped.
      if (activeRec === rec) {
        try { rec.start(); return; } catch (_) { /* fall through */ }
        activeRec = null; activeOwner = null; onStop();
      }
    };
    try { rec.start(); } catch (_) { toast(t("speechError")); return false; }
    rec._onStop = onStop;
    activeRec = rec;
    activeOwner = owner;
    return true;
  }

  function stopAllSpeech() {
    if (!activeRec) return;
    const rec = activeRec;
    activeRec = null;
    activeOwner = null;
    try { rec.stop(); } catch (_) { /* already stopped */ }
    if (rec._onStop) rec._onStop(!!rec._failed);
  }

  /* ---------------------------------------------------------
     7. LIVE CAPTION STAGE
     --------------------------------------------------------- */
  // Company-profile video with a translation line in the chosen language
  // (the English is burned into the video). Before play, the "Hello" line
  // shows in both. Lines and timings live in captions.js.
  const VIDEO = window.KATAGONIA_VIDEO;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const captionStage = $("#captionStage");
  const captionSrc = $("#captionSrc");
  const captionText = $("#captionText");
  const capLang = $("#capLang");
  const stagePlay = $("#stagePlay");
  const CAP_LANG_KEY = "katagonia-cap-lang";
  let capLangValue = "id";
  try {
    const saved = localStorage.getItem(CAP_LANG_KEY);
    if (VIDEO.langs.includes(saved)) capLangValue = saved;
  } catch (_) { /* storage blocked */ }
  let ytPlayer = null;
  let videoStarted = false; // false → show the "Hello" line
  let capClock = null;
  let shownKey = "";

  function currentLine() {
    if (!videoStarted || !ytPlayer || !ytPlayer.getCurrentTime) return VIDEO.hello;
    // Only while someone is speaking; during pauses the caption hides.
    const time = ytPlayer.getCurrentTime();
    return VIDEO.lines.find((line) => time >= line.t && time < line.e) || null;
  }

  function renderCaption() {
    const line = currentLine();
    const key = (line ? line.en : "") + "|" + capLangValue;
    if (key === shownKey) return; // keep screen readers from repeating the line
    shownKey = key;
    captionStage.classList.toggle("has-caption", !!line);
    if (!line) return; // keep the last words while the bar fades out
    captionSrc.textContent = line.en;
    captionText.textContent = line[capLangValue];
    captionText.dir = VIDEO.rtl.includes(capLangValue) ? "rtl" : "ltr";
  }

  // Styled dropdown over the native <select> (which stays the source of
  // truth, hidden): a pill button and a rounded listbox panel.
  function customSelect(select) {
    const box = document.createElement("div");
    box.className = "cselect";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cselect-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    const label = document.createElement("span");
    label.className = "cselect-label";
    btn.append(label);
    btn.insertAdjacentHTML("beforeend", '<svg class="cselect-chev" viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    const list = document.createElement("ul");
    list.className = "cselect-list";
    list.setAttribute("role", "listbox");
    list.tabIndex = -1;
    list.id = select.id + "List";
    btn.setAttribute("aria-controls", list.id);
    select.hidden = true;
    select.after(box);
    box.append(select, btn, list);

    // The <label for> pointed at the hidden select: point it at the button.
    const lab = document.querySelector(`label[for="${select.id}"]`);
    if (lab) {
      lab.id = lab.id || select.id + "Label";
      lab.htmlFor = "";
      lab.addEventListener("click", () => btn.focus());
      btn.setAttribute("aria-labelledby", lab.id + " " + (label.id = select.id + "Value"));
      list.setAttribute("aria-labelledby", lab.id);
    }

    let active = 0;
    const items = () => Array.from(list.children);
    const isOpen = () => box.classList.contains("is-open");

    function setActive(i) {
      const all = items();
      active = (i + all.length) % all.length;
      all.forEach((li, n) => li.classList.toggle("is-active", n === active));
      list.setAttribute("aria-activedescendant", all[active].id);
      all[active].scrollIntoView({ block: "nearest" });
    }
    function open() {
      box.classList.add("is-open");
      btn.setAttribute("aria-expanded", "true");
      setActive(select.selectedIndex);
      list.focus({ preventScroll: true });
    }
    function close(refocus) {
      if (!isOpen()) return;
      box.classList.remove("is-open");
      btn.setAttribute("aria-expanded", "false");
      if (refocus) btn.focus({ preventScroll: true });
    }
    function choose(i) {
      if (select.selectedIndex !== i) {
        select.selectedIndex = i;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      sync();
      close(true);
    }
    function sync() {
      const opts = Array.from(select.options);
      list.innerHTML = opts.map((o, i) =>
        `<li role="option" id="${list.id}-${i}" aria-selected="${o.selected}">` +
        `<span>${o.textContent}</span>` +
        '<svg class="cselect-check" viewBox="0 0 12 10" width="12" height="10" aria-hidden="true"><path d="M1 5.2l3.4 3.3L11 1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></li>'
      ).join("");
      label.textContent = select.selectedIndex >= 0 ? select.options[select.selectedIndex].textContent : "";
    }

    btn.addEventListener("click", () => (isOpen() ? close(true) : open()));
    btn.addEventListener("keydown", (e) => {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); open(); }
    });
    list.addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (li) choose(items().indexOf(li));
    });
    list.addEventListener("mousemove", (e) => {
      const li = e.target.closest("li");
      if (li && !li.classList.contains("is-active")) setActive(items().indexOf(li));
    });
    list.addEventListener("keydown", (e) => {
      const n = items().length;
      const keys = {
        ArrowDown: () => setActive(active + 1),
        ArrowUp: () => setActive(active - 1),
        Home: () => setActive(0),
        End: () => setActive(n - 1),
        Enter: () => choose(active),
        " ": () => choose(active),
        Escape: () => close(true),
        Tab: () => close(false),
      };
      if (keys[e.key]) {
        if (e.key !== "Tab") e.preventDefault();
        keys[e.key]();
        return;
      }
      // Type a letter to jump to the next language starting with it.
      if (e.key.length === 1) {
        const k = e.key.toLowerCase();
        const all = items();
        for (let s = 1; s <= n; s++) {
          const i = (active + s) % n;
          if (all[i].textContent.trim().toLowerCase().startsWith(k)) { setActive(i); break; }
        }
      }
    });
    document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) close(false); });
    list.addEventListener("focusout", (e) => { if (!box.contains(e.relatedTarget)) close(false); });

    sync();
    return { sync };
  }
  const capLangUI = customSelect(capLang);

  function renderCaptionLangs() {
    const names = t("langs");
    capLang.innerHTML = VIDEO.langs.map((c) => `<option value="${c}">${names[c]}</option>`).join("");
    capLang.value = capLangValue;
    capLangUI.sync();
    stagePlay.setAttribute("aria-label", t("playVideo"));
    renderCaption();
  }

  capLang.addEventListener("change", () => {
    capLangValue = capLang.value;
    try { localStorage.setItem(CAP_LANG_KEY, capLangValue); } catch (_) { /* storage blocked */ }
    renderCaption();
  });

  // The player uses YouTube's own controls; captions refresh while it plays.
  function setCapClock(on) {
    clearInterval(capClock);
    capClock = on ? setInterval(renderCaption, 100) : null;
  }

  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  // The video already has English burned in; YouTube's auto captions would
  // only add a third line. Its captions module loads
  // after playback starts, so it is switched off then (and again shortly after).
  function hideYouTubeCaptions(player) {
    const off = () => {
      try { player.setOption("captions", "track", {}); } catch (_) { /* not loaded yet */ }
      try { player.unloadModule("captions"); player.unloadModule("cc"); } catch (_) { /* not loaded yet */ }
    };
    off();
    setTimeout(off, 1500);
  }

  // The Play button loads the YouTube player (and its ~1 MB of scripts);
  // from then on YouTube's own controls take over.
  stagePlay.addEventListener("click", async () => {
    if (ytPlayer) return;
    stagePlay.disabled = true;
    captionStage.classList.add("is-loading");
    try {
      await loadYouTubeApi();
    } catch (_) {
      stagePlay.disabled = false;
      captionStage.classList.remove("is-loading");
      toast(t("videoError"));
      return;
    }
    const mount = document.createElement("div");
    $("#stageVideo").appendChild(mount);
    ytPlayer = new window.YT.Player(mount, {
      videoId: VIDEO.id,
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, cc_load_policy: 0, iv_load_policy: 3, hl: state.lang },
      events: {
        onReady(e) {
          stagePlay.disabled = false;
          captionStage.classList.remove("is-loading");
          captionStage.classList.add("is-playing");
          e.target.playVideo();
        },
        onStateChange(e) {
          const S = window.YT.PlayerState;
          if (e.data === S.PLAYING) {
            videoStarted = true;
            hideYouTubeCaptions(e.target);
          }
          if (e.data === S.ENDED) videoStarted = false;
          setCapClock(e.data === S.PLAYING);
          renderCaption();
        }
      }
    });
  });

  /* ---------------------------------------------------------
     8. "SAY HELLO!" RECORDER  — speech → text → .txt download
     --------------------------------------------------------- */
  const recorder = $("#recorder");
  const recText = $("#recText");
  const recMic = $("#recMic");
  const recDownload = $("#recDownload");
  const recStatus = $("#recStatus");
  let recording = false;

  function syncRecorderState() {
    recorder.classList.toggle("has-text", recText.value.length > 0);
  }
  recText.addEventListener("input", syncRecorderState);
  recText.addEventListener("focus", () => recorder.classList.add("is-focused"));
  recText.addEventListener("blur", () => recorder.classList.remove("is-focused"));

  function syncMicButton() {
    recMic.setAttribute("aria-pressed", String(recording));
    recMic.setAttribute("aria-label", recording ? t("recStop") : t("recStart"));
  }

  recMic.addEventListener("click", () => {
    if (recording) { stopAllSpeech(); return; }
    let base = recText.value;
    const ok = startSpeech("recorder", {
      onResult(finalText, interim) {
        if (finalText) {
          const sep = base && !/\s$/.test(base) ? " " : "";
          base = base + sep + finalText.trim();
        }
        const sep2 = base && interim && !/\s$/.test(base) ? " " : "";
        recText.value = base + sep2 + interim;
        recText.scrollTop = recText.scrollHeight;
        syncRecorderState();
      },
      onStop() {
        recording = false;
        recText.value = base;
        syncRecorderState();
        syncMicButton();
        recStatus.textContent = t("recStopped");
      }
    });
    if (ok) {
      recording = true;
      syncMicButton();
      recStatus.textContent = t("recListening");
    }
  });

  recDownload.addEventListener("click", () => {
    const content = recText.value.trim();
    if (!content) {
      toast(t("emptyDownload"));
      recDownload.classList.remove("shake");
      void recDownload.offsetWidth;
      recDownload.classList.add("shake");
      return;
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const blob = new Blob([content + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t("filePrefix")}-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t("downloaded"));
  });

  /* ---------------------------------------------------------
     9. LIVE TRANSLATOR  — type or speak → translated text
     Uses the free MyMemory API (no key, ~5,000 chars/day per IP).
     --------------------------------------------------------- */
  const TL_LANGS = ["en", "id", "es", "fr", "de", "ja", "ko", "zh-CN", "ar", "pt"];
  const SPEECH_CODES = { en: "en-US", id: "id-ID", es: "es-ES", fr: "fr-FR", de: "de-DE", ja: "ja-JP", ko: "ko-KR", "zh-CN": "zh-CN", ar: "ar-SA", pt: "pt-BR" };
  const translator = $("#translator");
  const tlFrom = $("#tlFrom");
  const tlTo = $("#tlTo");
  const tlInput = $("#tlInput");
  const tlOutput = $("#tlOutput");
  const tlMic = $("#tlMic");
  const tlCount = $("#tlCount");
  const tl = { from: "en", to: "id", live: false, busy: false, timer: null, ctrl: null, cache: new Map() };

  // The default sample is already translated — no request needed on page load.
  tl.cache.set("en|id|" + tlInput.value.trim(), tlOutput.textContent.trim());

  function renderTranslatorLabels() {
    const names = t("langs");
    [[tlFrom, tl.from], [tlTo, tl.to]].forEach(([sel, value]) => {
      sel.innerHTML = TL_LANGS.map((c) => `<option value="${c}">${names[c]}</option>`).join("");
      sel.value = value;
    });
    tlInput.placeholder = t("tlPlaceholder");
    syncTlMic();
    syncTlStatus();
    updateCount();
  }

  function syncTlStatus() {
    translator.classList.toggle("is-live", tl.live);
    translator.classList.toggle("is-busy", tl.busy && !tl.live);
    $("#tlLiveText").textContent = tl.live ? t("tlListening") : tl.busy ? t("tlTranslating") : t("tlReady");
  }

  // Voice limits: one recording lasts at most TL_REC_SECONDS, then the mic rests.
  // Client-side only — clearing browser storage resets the cooldown.
  const TL_MAX_WORDS = 50;
  const TL_REC_SECONDS = 60;
  const TL_COOLDOWN_SECONDS = 60;
  const TL_COOLDOWN_KEY = "katagonia-tl-cooldown";
  let tlRecEnd = 0;   // when the running recording must stop (ms)
  let tlCoolEnd = 0;  // when the mic unlocks again (ms)
  let tlClock = null;
  const secondsLeft = (end) => Math.max(0, Math.ceil((end - Date.now()) / 1000));

  function syncTlMic() {
    const wait = secondsLeft(tlCoolEnd);
    const label = tl.live ? `${t("tlStop")} (${secondsLeft(tlRecEnd)}s)`
      : wait ? `${t("tlWait")} ${wait}s` : t("tlSpeak");
    tlMic.disabled = !tl.live && wait > 0;
    tlMic.classList.toggle("is-timing", tl.live || wait > 0);
    tlMic.setAttribute("aria-pressed", String(tl.live));
    tlMic.setAttribute("aria-label", label);
    $(".tl-mic-label", tlMic).textContent = label;
  }

  function tickTlClock() {
    if (tl.live && !secondsLeft(tlRecEnd)) {
      toast(t("tlMaxTime"));
      stopAllSpeech(); // onStop starts the cooldown
    }
    syncTlMic();
    if (!tl.live && !secondsLeft(tlCoolEnd)) { clearInterval(tlClock); tlClock = null; }
  }
  function runTlClock() { if (!tlClock) tlClock = setInterval(tickTlClock, 250); }

  function saveCooldown(end) {
    try { localStorage.setItem(TL_COOLDOWN_KEY, String(end)); } catch (_) { /* storage blocked */ }
  }
  function startCooldown() {
    tlCoolEnd = Date.now() + TL_COOLDOWN_SECONDS * 1000;
    saveCooldown(tlCoolEnd);
    runTlClock();
  }
  // Reloading or leaving mid-recording must not skip the cooldown.
  window.addEventListener("pagehide", () => { if (tl.live) saveCooldown(Date.now() + TL_COOLDOWN_SECONDS * 1000); });
  try {
    tlCoolEnd = Math.min(Number(localStorage.getItem(TL_COOLDOWN_KEY)) || 0, Date.now() + TL_COOLDOWN_SECONDS * 1000);
  } catch (_) { /* storage blocked */ }
  if (secondsLeft(tlCoolEnd)) runTlClock();

  // End position of every word. Japanese and Chinese have no spaces.
  function wordEnds(text) {
    if (/^(ja|zh)/.test(tl.from) && window.Intl && Intl.Segmenter) {
      return Array.from(new Intl.Segmenter(tl.from, { granularity: "word" }).segment(text))
        .filter((s) => s.isWordLike).map((s) => s.index + s.segment.length);
    }
    return Array.from(text.matchAll(/\S+/g), (m) => m.index + m[0].length);
  }
  function clampWords(text) {
    const ends = wordEnds(text);
    return ends.length > TL_MAX_WORDS ? text.slice(0, ends[TL_MAX_WORDS - 1]) : text;
  }

  function updateCount() { tlCount.textContent = `${wordEnds(tlInput.value).length}/${TL_MAX_WORDS} ${t("tlWords")}`; }

  const entityBox = document.createElement("textarea");
  function decodeEntities(str) { entityBox.innerHTML = str; return entityBox.value; }

  function showOutput(text, isError = false) {
    tlOutput.textContent = text;
    tlOutput.classList.toggle("is-error", isError);
  }

  async function translateNow() {
    const text = tlInput.value.trim();
    if (tl.ctrl) tl.ctrl.abort();
    tl.ctrl = null;
    tl.busy = false;
    syncTlStatus();
    if (!text) { showOutput(""); return; }
    if (tl.from === tl.to) { showOutput(t("tlSame"), true); return; }

    const key = `${tl.from}|${tl.to}|${text}`;
    if (tl.cache.has(key)) { showOutput(tl.cache.get(key)); return; }

    const ctrl = new AbortController();
    tl.ctrl = ctrl;
    tl.busy = true;
    syncTlStatus();
    try {
      const url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text) +
        "&langpair=" + encodeURIComponent(`${tl.from}|${tl.to}`);
      const res = await fetch(url, { signal: ctrl.signal });
      const data = await res.json();
      const status = Number(data.responseStatus);
      const out = decodeEntities((data.responseData && data.responseData.translatedText) || "");
      if (status === 429 || /MYMEMORY WARNING|QUOTA/i.test(out + " " + (data.responseDetails || ""))) throw new Error("limit");
      if (status !== 200 || !out) throw new Error("failed");
      tl.cache.set(key, out);
      if (ctrl === tl.ctrl) showOutput(out);
    } catch (err) {
      if (err.name === "AbortError") return;
      if (ctrl === tl.ctrl) showOutput(err.message === "limit" ? t("tlLimit") : t("tlError"), true);
    } finally {
      if (ctrl === tl.ctrl) { tl.busy = false; tl.ctrl = null; syncTlStatus(); }
    }
  }

  function scheduleTranslate(delay = 600) {
    clearTimeout(tl.timer);
    tl.timer = setTimeout(translateNow, delay);
  }

  tlInput.addEventListener("input", () => {
    const clamped = clampWords(tlInput.value);
    if (clamped !== tlInput.value) {
      const caret = Math.min(tlInput.selectionStart, clamped.length);
      tlInput.value = clamped;
      tlInput.setSelectionRange(caret, caret);
    }
    updateCount();
    scheduleTranslate();
  });

  tlFrom.addEventListener("change", () => {
    tl.from = tlFrom.value;
    if (tl.live) stopAllSpeech(); // restart needed for the new spoken language
    scheduleTranslate(0);
  });
  tlTo.addEventListener("change", () => { tl.to = tlTo.value; scheduleTranslate(0); });

  $("#tlSwap").addEventListener("click", () => {
    if (tl.live) stopAllSpeech();
    [tl.from, tl.to] = [tl.to, tl.from];
    tlFrom.value = tl.from;
    tlTo.value = tl.to;
    if (!tlOutput.classList.contains("is-error") && tlOutput.textContent.trim()) {
      const prevIn = tlInput.value;
      tlInput.value = clampWords(tlOutput.textContent.trim().slice(0, 500));
      showOutput(prevIn);
      tl.cache.set(`${tl.from}|${tl.to}|${tlInput.value.trim()}`, prevIn.trim());
    }
    updateCount();
    scheduleTranslate(0);
  });

  tlMic.addEventListener("click", () => {
    if (tl.live) { stopAllSpeech(); return; }
    if (secondsLeft(tlCoolEnd)) return;
    let committed = "";
    const ok = startSpeech("translator", {
      lang: SPEECH_CODES[tl.from],
      onResult(finalText, interim) {
        if (finalText) committed = (committed + " " + finalText).trim();
        const heard = (committed + " " + interim).trim();
        tlInput.value = clampWords(heard.slice(0, 500));
        updateCount();
        scheduleTranslate(finalText ? 150 : 700);
        // A 51st word, or a finished 50th, fills the quota.
        const words = wordEnds(heard).length;
        if (tl.live && (words > TL_MAX_WORDS || (finalText && words === TL_MAX_WORDS))) {
          toast(t("tlMaxWords"));
          stopAllSpeech();
        }
      },
      onStop(failed) {
        tl.live = false;
        if (!failed) startCooldown(); // a blocked mic recorded nothing
        syncTlMic();
        syncTlStatus();
        scheduleTranslate(0);
      }
    });
    if (ok) {
      tl.live = true;
      tlRecEnd = Date.now() + TL_REC_SECONDS * 1000;
      runTlClock();
      tlInput.value = "";
      showOutput("");
      updateCount();
      syncTlMic();
      syncTlStatus();
    }
  });

  $("#tlListen").addEventListener("click", () => {
    const text = tlOutput.textContent.trim();
    if (!text || tlOutput.classList.contains("is-error")) return;
    if (!("speechSynthesis" in window)) { toast(t("tlNoVoice")); return; }
    const voices = speechSynthesis.getVoices();
    const prefix = tl.to.slice(0, 2).toLowerCase();
    if (voices.length && !voices.some((v) => v.lang.toLowerCase().startsWith(prefix))) toast(t("tlNoVoice"));
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = SPEECH_CODES[tl.to];
    speechSynthesis.speak(utter);
  });

  $("#tlCopy").addEventListener("click", async () => {
    const text = tlOutput.textContent.trim();
    if (!text || tlOutput.classList.contains("is-error")) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const tmp = document.createElement("textarea");
      tmp.value = text;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      tmp.remove();
    }
    toast(t("tlCopied"));
  });

  updateCount();

  /* ---------------------------------------------------------
     MOTION — reveal-on-scroll, navbar shadow, pause offscreen demo
     --------------------------------------------------------- */
  // Smooth scroll (Lenis). Skipped for reduced motion, or if the CDN fails.
  // allowNestedScroll keeps the textareas scrollable on their own.
  if (window.Lenis && !reduceMotion) {
    lenis = new window.Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true });
  }

  const navbar = $("#navbar");
  const onScroll = () => navbar.classList.toggle("is-scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if ("IntersectionObserver" in window) {
    if (!reduceMotion) {
      // Hero: fixed, staggered entrance on load.
      const heroOrder = [".ht-1", ".ht-2", ".hero-better", ".hero-sub", ".btn-go", ".hero-visual"];
      heroOrder.forEach((sel, i) => {
        const el = $(sel);
        if (!el) return;
        el.classList.add("reveal");
        el.style.setProperty("--d", (sel === ".hero-visual" ? 0.25 : i * 0.09) + "s");
      });

      // Everything else: revealed as it scrolls into view.
      const revealSel = [
        ".features-intro", ".fcard",
        ".split-copy", ".stage-col", ".recorder",
        ".translator", ".translate-copy",
        ".uc-title", ".uc-card",
        ".faq-intro", ".faq-main",
        ".pricing-title", ".pricing-controls", ".plan", ".pricing-note",
        ".footer-links", ".footer-side"
      ].join(",");
      $$(revealSel).forEach((el) => el.classList.add("reveal"));
      document.documentElement.classList.add("motion");

      const io = new IntersectionObserver((entries) => {
        // Items that enter together are staggered a little, in reading order.
        entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
          .forEach((e, i) => {
            const el = e.target;
            if (!el.style.getPropertyValue("--d")) el.style.setProperty("--d", Math.min(i * 0.08, 0.48) + "s");
            el.classList.add("is-in");
            io.unobserve(el);
          });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
      $$(".reveal").forEach((el) => io.observe(el));
    }
  }

  /* ---------------------------------------------------------
     10. INIT
     --------------------------------------------------------- */
  let initial = "en";
  const param = new URLSearchParams(location.search).get("lang");
  if (param === "id" || param === "en") initial = param;
  else {
    try { initial = localStorage.getItem("katagonia-lang") || "en"; } catch (_) { /* storage blocked */ }
  }
  applyLanguage(initial === "id" ? "id" : "en");
  syncRecorderState();
  renderSession();

  // Coming back from login/register → greet the user once.
  const params = new URLSearchParams(location.search);
  const session = readSession();
  if (params.has("welcome") && session) {
    toast(UI[state.lang].welcome((session.name || "").split(/\s+/)[0] || session.email));
    params.delete("welcome");
    const qs = params.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }
})();
