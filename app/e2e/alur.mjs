// Alur lengkap di browser sungguhan memakai agent-browser (Vercel).
// Butuh: Supabase lokal, aplikasi di BASE, dan ALLOW_TEST_PLANS=1.
import { randomUUID } from "node:crypto";
import { activationLink, BASE, browser, equal, register, signIn, stamp, status, step } from "./alat.mjs";

async function createEvent(b, title) {
  await b.open("/acara/baru");
  await b.fill("Nama acara", title);
  await b.click("button", "Simpan dan lanjut");
  await b.text("Cek mikrofon");
  return b.js(`({ id: location.pathname.split("/").at(-1), code: document.querySelector('[aria-label="Tautan penonton"]').value.split("/").at(-1) })`);
}
const plan = async (b, name) => {
  await b.open("/langganan");
  await b.click("button", `Coba paket ${name}`);
  await b.text(`Paket ${name}`);
  await b.until(`document.querySelector(".quota").textContent.includes("Paket ${name}")`);
};

const op = browser("op"), hp = browser("hp"), led = browser("led"), obs = browser("obs"), other = browser("lain");
const net = browser("net"), phone = browser("hp2"), late = browser("hp3"), second = browser("laptop2");
const en = browser("en");
const all = [op, hp, led, obs, other, net, phone, late, second, en];

async function mainFlow() {
  await op.size(1440, 900);
  await op.open("/dashboard");
  await op.url("**/masuk?lanjut=**");
  const { email } = await register(op, "budi");
  step("daftar dan aktivasi lewat email");
  await op.text("belum punya paket");
  await op.shot("01-dashboard-kosong");
  await plan(op, "Pro");
  await op.shot("02-langganan");
  await op.open("/dashboard");
  await op.until(`document.querySelector("[name=nama]")?.checkVisibility()`);
  await op.fill("Nama acara", "Pidato dari dashboard");
  await op.click("button", "Buat acara");
  await op.until(`document.querySelector("[name=title]")?.value === "Pidato dari dashboard"`);

  const event = await createEvent(op, "Seminar Uji Katagonia");
  await op.shot("03-persiapan");
  step("buat acara");

  await Promise.all([hp.size(390, 844), led.size(1920, 1080), obs.size(1280, 720)]);
  await Promise.all([hp.open(`/a/${event.code}`), led.open(`/a/${event.code}/layar?bahasa=en`), obs.open(`/a/${event.code}/siaran?bahasa=en`)]);
  // Browser tes berbahasa Inggris, seperti ponsel tamu asing.
  await hp.text("The event will start soon");
  await led.text("The event will start soon");
  equal(await status(`/acara/${event.id}/langsung`), 307, "layar operator tanpa login");

  await op.click("button", "Mulai acara");
  await op.url("**/langsung");
  const words = `document.body.innerText`;
  await Promise.all([
    hp.until(`document.querySelectorAll("ol li").length >= 2`),
    led.until(`${words}.includes("Good morning") || ${words}.includes("Thank you")`),
    obs.until(`(document.querySelector(".overlay p")?.textContent ?? "").length > 5`),
    op.until(`document.querySelectorAll(".lines .line").length >= 3`),
  ]);
  equal(await obs.js(`getComputedStyle(document.body).backgroundColor`), "rgba(0, 0, 0, 0)", "latar video siaran transparan");
  await Promise.all([hp.shot("05-ponsel"), led.shot("06-led"), obs.shot("07-siaran"), op.shot("04-operator")]);
  step("teks tampil di ponsel, layar LED, dan video siaran");

  await hp.click("button", "Bahasa Indonesia");
  await hp.until(`document.querySelector("ol li").firstChild.textContent.startsWith("Selamat pagi")`);
  await hp.click("button", "Perbesar huruf");
  await hp.click("button", "Ajukan pertanyaan");
  await hp.fill("Pertanyaan", "Kapan mulai, goblok?");
  await hp.click("button", "Kirim pertanyaan");
  await hp.text("Ada kata yang tidak pantas.");
  await hp.shot("08-kata-kasar");
  equal(await hp.js(`document.querySelector("dialog[open] textarea").value`), "Kapan mulai, goblok?", "isian tetap ada supaya bisa diubah");
  await hp.fill("Pertanyaan", "Apakah materinya dibagikan?");
  await hp.shot("08-pertanyaan");
  await hp.click("button", "Kirim pertanyaan");
  await hp.text("sudah terkirim");
  await hp.click("button", "Kembali ke teks");
  await op.text("Apakah materinya dibagikan?");
  await op.until(`document.querySelector(".op-questions .count")?.textContent === "1"`);
  equal(await op.js(`[...document.querySelectorAll(".screen a")].map((a) => [a.textContent, a.pathname.split("/").at(-1) + a.search])`),
    [["IDLayar LED, Bahasa Indonesia", "layar?bahasa=id"], ["ENLayar LED, English", "layar?bahasa=en"], ["IDVideo siaran, Bahasa Indonesia", "siaran?bahasa=id"], ["ENVideo siaran, English", "siaran?bahasa=en"]], "tautan layar di bilah samping");
  await op.click("button", "Perbesar QR");
  await op.text("Ajak penonton membaca");
  await op.click("button", "Tutup");
  // Banyak pertanyaan di laptop kecil tidak boleh mendorong tombol layar keluar.
  await rest("questions", "POST", ["Will there be a recording?", "Bagaimana cara mendaftar untuk sesi berikutnya?", "Berapa lama acara ini berlangsung?", "Where can I get the slides?", "Apakah ada sertifikat untuk peserta yang hadir sampai selesai?"]
    .map((body, i) => ({ event_id: event.id, viewer_id: randomUUID(), body, name: i % 2 ? "Rina" : null, lang: i % 3 ? "id" : "en" })));
  await op.until(`document.querySelector(".op-questions .count")?.textContent === "6"`);
  await op.shot("09-bilah-samping");
  await op.size(1366, 650);
  equal(await op.js(`[document.querySelector(".op-screens").getBoundingClientRect().bottom <= innerHeight, document.querySelector(".op-questions").scrollHeight > document.querySelector(".op-questions").clientHeight]`), [true, true], "bilah samping di laptop kecil");
  await op.shot("09-bilah-samping-pendek");
  await op.size(390, 844);
  equal(await op.js(`document.documentElement.scrollWidth <= innerWidth`), true, "layar operator melebar di ponsel");
  await op.js(`document.querySelector(".op-side").scrollIntoView(), true`);
  await op.shot("09-bilah-samping-ponsel");
  await op.size(1440, 900);
  await op.ab("find", "role", "button", "click", "--name", "Selesai", "--exact");
  await op.until(`document.querySelector(".op-questions .count")?.textContent === "5"`);
  step("pilih bahasa, pertanyaan penonton, dan bilah samping");

  await op.click("button", "Jeda");
  await hp.text("Teks dijeda sebentar");
  await led.text("Captions are paused");
  await obs.until(`!document.querySelector(".overlay p")`);
  await op.click("button", "Lanjutkan");
  const before = await hp.js(`document.querySelectorAll("ol li").length`);
  await hp.until(`document.querySelectorAll("ol li").length > ${before}`);
  step("jeda dan lanjut");

  // Operator memuat ulang halaman: teks lama tetap ada dan nomor urut lanjut.
  await op.open(`/acara/${event.id}/langsung`);
  await op.until(`document.querySelectorAll(".lines .line").length > ${before}`);
  await op.shot("09-operator-setelah-muat-ulang");

  await op.click("button", "Akhiri acara");
  await op.text("Akhiri acara untuk semua penonton?");
  await op.shot("10-konfirmasi-akhiri");
  await op.click("button", "Ya, akhiri acara");
  await Promise.all([
    op.url("**/transkrip"), hp.text("Acara sudah selesai"), led.text("The event has ended. Thank you."),
    obs.until(`!document.querySelector(".overlay p")`),
  ]);
  equal(await hp.js(`document.querySelectorAll("ol li").length`), 0, "teks tersisa di ponsel");
  await Promise.all([hp.shot("11-ponsel-selesai"), led.shot("12-led-selesai"), op.shot("13-transkrip")]);
  equal(await status(`/a/${event.code}`), 410, "tautan acara yang selesai");
  equal(await status(`/a/${event.code}/layar`), 410, "layar LED acara yang selesai");
  step("acara diakhiri, teks hilang dari semua layar, tautan 410");

  // Unduhan diambil dari dalam browser karena butuh login.
  const files = await op.js(`Promise.all(["pdf","docx","srt?bahasa=id","srt?bahasa=en"].map(async (f) => {
    const r = await fetch("/acara/${event.id}/unduh/" + f); const b = new Uint8Array(await r.arrayBuffer());
    return [r.status, String.fromCharCode(...b.slice(0, 2)), b.length > 200];
  }))`);
  equal(files, [[200, "%P", true], [200, "PK", true], [200, "1\r", true], [200, "1\r", true]], "unduhan");
  await op.open("/transkrip?cari=ponsel");
  equal(await op.js(`document.querySelector(".history .quote").textContent.includes("ponsel")`), true, "hasil pencarian menunjukkan kalimat yang cocok");
  await op.shot("14-pencarian");
  await op.open("/dashboard");
  await op.until(`document.querySelector(".history li")?.checkVisibility()`);
  equal(await op.js(`document.querySelectorAll(".history .quote").length`), 0, "tanpa cuplikan kalimat di dashboard");
  await op.shot("15-dashboard");
  await op.open("/glosarium");
  await op.fill("Istilah Indonesia", "surat jalan");
  await op.fill("Terjemahan Inggris", "delivery note");
  await op.click("button", "Tambah istilah");
  await op.text("“surat jalan” ditambahkan.");
  await op.shot("16-glosarium");
  await op.open("/pengaturan");
  await op.fill("Nama", "B");
  await op.click("button", "Simpan pengaturan");
  await op.text("Tulis minimal 2 huruf.");
  equal(await op.js(`document.activeElement.name`), "name", "kolom yang salah langsung aktif");
  await op.fill("Nama", "  B  ");
  await op.click("button", "Simpan pengaturan");
  await op.text("Nama harus 2 sampai 60 huruf."); // jawaban server tampil di kolomnya
  equal(await op.js(`document.querySelector(".field .field-error").closest(".field").querySelector("input").name`), "name", "pesan server di bawah kolom");
  await op.fill("Nama", "Budi Uji");
  await op.until(`!document.querySelector(".field-error")`);
  const choice = `document.querySelector("[name=source]").value + document.querySelector("[role=combobox]").getAttribute("aria-expanded")`;
  await op.click("combobox", "Bahasa pembicara untuk acara baru");
  await op.shot("17-dropdown");
  await op.click("option", "English");
  equal(await op.js(choice), "enfalse", "dropdown dengan mouse");
  for (const key of ["ArrowDown", "ArrowUp", "Enter"]) await op.ab("press", key);
  equal(await op.js(choice), "idfalse", "dropdown dengan papan ketik");
  for (const key of ["Space", "ArrowDown", "Escape"]) await op.ab("press", key);
  equal(await op.js(choice), "idfalse", "Escape menutup tanpa mengubah");
  for (const key of ["e", "Enter"]) await op.ab("press", key);
  equal(await op.js(choice), "enfalse", "dropdown dengan huruf awal");
  await op.click("button", "Simpan pengaturan");
  await op.text("Pengaturan disimpan.");
  await op.until(`document.querySelector(".quota").textContent.includes("Budi Uji")`);
  await op.open("/acara/baru");
  equal(await op.js(`document.querySelector("[name=source]:checked").value`), "en", "bahasa dari pengaturan dipakai di acara baru");
  step("unduhan, pencarian, glosarium, pengaturan");
  return { event, email };
}

async function starterFlow() {
  await other.size(390, 844);
  await other.open("/daftar");
  await other.shot("20-daftar-ponsel");
  await register(other, "sari");
  await plan(other, "Starter");
  await other.open("/acara/baru");
  equal(await other.js(`document.querySelector('[name="translate"]').disabled`), true, "terjemahan terkunci di Starter");
  await other.shot("21-buat-acara-ponsel");
  const event = await createEvent(other, "Acara Starter");
  equal(await status(`/a/${event.code}/siaran`), 403, "video siaran di Starter");
  equal(await status(`/a/${event.code}`), 200, "halaman penonton Starter");
  await other.click("button", "Hapus acara");
  await other.shot("22-hapus-acara");
  await other.click("button", "Hapus");
  await other.url("**/dashboard");
  equal(await status(`/a/${event.code}`), 404, "tautan acara yang dihapus");
  step("batas paket Starter dan hapus acara");
}

async function rest(table, method, body, query = "") {
  const key = process.env.SUPABASE_SECRET_KEY;
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${table}${query}`, {
    method, headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${table}: ${await r.text()}`);
}
const count = `document.querySelectorAll("ol li").length`;
const texts = (b, selector) => b.js(`[...document.querySelectorAll("${selector}")].map((e) => e.firstChild.textContent)`);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function networkFlow() {
  const account = await register(net, "tono", true);
  const { email } = account;
  await plan(net, "Starter");

  await net.open("/acara/baru");
  await net.fill("Nama acara", "Acara Tanpa Internet");
  await net.ab("set", "offline", "on");
  await net.click("button", "Simpan dan lanjut");
  await net.text("Internet terputus. Periksa sambungan");
  equal(await net.js(`document.querySelector("[name=title]").value`), "Acara Tanpa Internet", "isian tetap ada saat internet putus");
  await net.ab("set", "offline", "off");
  step("menyimpan acara tanpa internet tidak menghilangkan isian");

  const event = await createEvent(net, "Acara Jaringan");
  await phone.open(`/a/${event.code}`);
  await phone.text("This event is being transcribed");
  await phone.size(390, 844);
  await net.click("button", "Mulai acara");
  await net.url("**/langsung");
  await phone.until(`${count} >= 1`);

  await phone.ab("set", "offline", "on");
  await phone.text("Connection lost");
  await pause(3500);
  await phone.ab("set", "offline", "off");
  await phone.until(`!document.body.innerText.includes("Connection lost")`);

  await net.ab("set", "offline", "on");
  await net.text("Internet terputus");
  await net.js(`window.berkedip = 0, new MutationObserver(() => { if (!document.querySelector(".op-foot").innerText.includes("Internet terputus")) window.berkedip++; }).observe(document.querySelector(".op-foot"), { subtree: true, childList: true, characterData: true }), true`);
  await pause(5000);
  equal(await net.js(`window.berkedip`), 0, "peringatan internet tidak berkedip");
  await net.ab("set", "offline", "off");
  await net.until(`!document.body.innerText.includes("Internet terputus")`);
  step("ponsel dan operator putus lalu tersambung lagi");

  // Tombol Kembali tidak boleh memakai data lama.
  await phone.shot("40-ponsel-tamu-asing");
  const seen = await phone.js(count);
  await net.js(`history.back(), true`);
  await net.text("Keluar dari acara?");
  await net.shot("41-keluar-dari-acara");
  await net.click("button", "Tetap di sini");
  await net.url("**/langsung");
  await phone.until(`${count} > ${seen}`);
  await net.js(`history.back(), true`);
  await net.text("Keluar dari acara?");
  await net.click("button", "Keluar");
  await net.url("**/dashboard");
  await net.text("Sedang berlangsung");
  await net.click("link", "Buka acara");
  await net.url("**/langsung");
  await net.open(`/acara/${event.id}/langsung`);
  await net.until(`document.querySelector(".lines .line")`);
  await phone.until(`${count} > ${seen}`);
  await phone.until(`document.querySelector(".view-now")`); // kata demi kata tetap jalan
  equal((await net.js(`document.querySelectorAll(".lines .line").length`)) > seen, true, "teks operator lengkap setelah Kembali");
  step("tombol Kembali di layar operator bertanya dulu");

  await signIn(second, account.email, account.password, "/masuk");
  await second.url("**/dashboard");
  await second.open(`/acara/${event.id}/langsung`);
  await second.text("Acara ini sedang dijalankan di laptop lain");
  await second.shot("42-laptop-lain");
  await second.click("button", "Ambil alih di sini");
  await second.until(`document.querySelector(".op-main")`);
  await net.text("Acara ini sedang dijalankan di laptop lain");
  const moved = await phone.js(count);
  await phone.until(`${count} > ${moved}`);
  await net.click("button", "Ambil alih di sini");
  await net.until(`document.querySelector(".op-main")`);
  await second.text("Acara ini sedang dijalankan di laptop lain");
  step("hanya satu laptop yang mengirim teks");

  await rest("event_viewers", "POST", Array.from({ length: 100 }, () => ({ event_id: event.id, viewer_id: randomUUID() })));
  await late.open(`/a/${event.code}`);
  await late.text("Phone captions are full");
  await pause(4000);
  equal(await late.js(`document.querySelector("h1").textContent`), "Phone captions are full", "penonton ke-101 tetap di luar");
  step("penonton melebihi batas tetap ditolak");

  await net.click("button", "Jeda");
  await phone.text("Captions are paused");
  const onPhone = await texts(phone, "ol li");
  await net.click("button", "Akhiri acara");
  await net.click("button", "Ya, akhiri acara");
  await net.url("**/transkrip");
  await late.text("The event has ended");
  await phone.text("The event has ended");
  equal(onPhone, await texts(net, ".lines .line p"), "teks di ponsel sama dengan transkrip, tanpa hilang atau dobel");
  step("tidak ada kalimat hilang atau dobel");

  await rest("segments", "POST", Array.from({ length: 1100 }, (_, i) => ({
    event_id: event.id, seq: 1000 + i, client_id: randomUUID(), source_text: `Kalimat panjang ${i + 1}`, start_ms: 60_000 + i * 1000, end_ms: 60_900 + i * 1000,
  })));
  equal(await net.js(`fetch("/acara/${event.id}/unduh/srt?bahasa=id").then((r) => r.text()).then((t) => t.includes("Kalimat panjang 1100"))`), true, "transkrip lebih dari 1000 kalimat utuh");

  // Lupa kata sandi, dari ponsel lain yang belum login.
  await late.open("/lupa-sandi");
  await late.click("button", "Ganti ke Bahasa Indonesia");
  await late.fill("Email", email);
  await late.click("button", "Kirim tautan");
  await late.text("Cek email Anda");
  await late.open(await activationLink(email, "type=recovery"));
  await late.url("**/ganti-sandi");
  const password = `Baru1-${stamp}`;
  await late.fill("Kata sandi baru", password);
  await late.fill("Konfirmasi kata sandi", password);
  await late.click("button", "Simpan kata sandi");
  await late.url("**/dashboard");
  await phone.open("/masuk?lanjut=/transkrip");
  await phone.click("button", "Log in");
  await phone.text("This field is required.");
  await phone.fill("Email", email);
  await phone.ab("find", "label", "Password", "fill", "salah", "--exact");
  await phone.click("button", "Log in");
  await phone.text("Email or password is incorrect.");
  await phone.ab("find", "label", "Password", "fill", password, "--exact");
  await phone.ab("uncheck", "[name=remember]");
  await phone.click("button", "Log in");
  await phone.until(`location.pathname === "/transkrip"`);
  const kept = JSON.parse(await phone.ab("cookies", "get", "--json")).data.cookies.filter((c) => c.name.startsWith("sb-"));
  equal([kept.length > 0, kept.every((c) => c.session ?? c.expires <= 0)], [true, true], "tanpa Ingat saya, sesi hilang saat browser ditutup");
  step("transkrip panjang dan lupa kata sandi");
}

/** Semua tulisan di halaman, termasuk yang tersembunyi, kecuali isi acara yang memang berbahasa lain. */
const leftovers = `(() => {
  const words = /\\b(acara|akun|anda|atau|belum|berhasil|bisa|coba|dan|dari|dengan|di|hapus|halaman|ini|istilah|jam|jatah|jeda|ke|keluar|kembali|langganan|layar|lihat|menit|mikrofon|nama|paket|pembicara|pengaturan|penonton|pilih|sampai|sedang|simpan|suara|sudah|tautan|teks|terjemahan|tidak|transkrip|unduh|untuk|yang)\\b/i;
  const found = [document.title];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('script, style, [lang="id"]')) found.push(walk.currentNode.textContent);
  for (const el of document.querySelectorAll(":is([aria-label], [placeholder], [alt]):not(.auth-lang)")) for (const a of ["aria-label", "placeholder", "alt"]) found.push(el.getAttribute(a) ?? "");
  return found.filter((t) => words.test(t));
})()`;

async function englishFlow() {
  await en.size(1440, 900);
  await register(en, "emma");
  await en.open("/langganan");
  await en.click("button", "Coba paket Pro");
  await en.until(`document.querySelector(".quota").textContent.includes("Paket Pro")`);
  await en.open("/pengaturan");
  await en.click("combobox", "Bahasa menu dan pesan");
  await en.click("option", "English");
  await en.click("button", "Ganti bahasa");
  await en.text("The app language has been changed.");
  await en.until(`document.documentElement.lang === "en"`);
  await en.shot("60-pengaturan-inggris");
  const clean = async (what) => equal(await en.js(leftovers), [], `tulisan Indonesia tertinggal di ${what}`);
  await clean("pengaturan setelah ganti bahasa");
  await en.fill("Name", "E");
  await en.click("button", "Save settings");
  await en.text("Write at least 2 characters.");
  await en.open("/glosarium");
  await en.fill("Indonesian term", "nota");
  await en.fill("English translation", "note");
  await en.click("button", "Add term");
  await en.text("“nota” added.");

  await en.open("/acara/baru");
  await clean("buat acara");
  await en.fill("Event name", "English Test");
  await en.click("button", "Save and continue");
  await en.text("Check microphone");
  await clean("persiapan");
  await en.shot("61-persiapan-inggris");
  const id = await en.js(`location.pathname.split("/").at(-1)`);
  await en.click("link", "Back to Events");
  await en.url("**/dashboard");
  await en.text("Ready to start");
  await clean("dashboard");
  await en.open(`/acara/${id}`);
  await en.click("button", "Start event");
  await en.url("**/langsung");
  await en.until(`document.querySelectorAll(".lines .line").length >= 2`);
  await clean("acara langsung");
  await en.shot("62-langsung-inggris");
  await en.click("button", "End event");
  await en.click("button", "Yes, end event");
  await en.url("**/transkrip");
  await en.text("Download PDF");
  await clean("transkrip satu acara");
  await en.shot("63-transkrip-inggris");
  equal(await en.js(`fetch("/halaman-tidak-ada").then((r) => r.status)`), 404, "halaman tidak ada");
  for (const page of ["/dashboard", "/transkrip", "/transkrip?cari=zzz", "/glosarium", "/langganan", "/pengaturan", "/ganti-sandi", "/halaman-tidak-ada"]) {
    await en.open(page);
    await en.until(`document.documentElement.lang === "en" || document.querySelector("main[lang=en]")`);
    await clean(page);
  }
  await en.size(360, 740);
  for (const page of ["/dashboard", "/transkrip", "/glosarium", "/langganan", "/pengaturan", "/acara/baru", `/acara/${id}/transkrip`]) {
    await en.open(page);
    equal(await en.js(`document.documentElement.scrollWidth <= innerWidth`), true, `${page} melebar di ponsel, bahasa Inggris`);
  }
  await en.shot("64-ponsel-transkrip-inggris");
  await en.click("link", "Back to Transcripts");
  await en.url("**/transkrip");
  step("aplikasi berbahasa Inggris dan tombol kembali");

  await en.size(1440, 900);
  await en.open("/dashboard");
  await en.until(`document.querySelector(".history li")?.offsetParent`); // sudah tampil, bukan baru tiba di halaman
  await en.click("button", "Delete English Test");
  await en.text("Delete this event?");
  await en.shot("65-hapus-riwayat");
  await en.click("button", "Cancel");
  equal(await en.js(`document.querySelectorAll(".history li").length`), 1, "Batal tidak menghapus");
  await en.click("button", "Delete English Test");
  await en.js(`document.querySelector("dialog[open] .btn.danger").click(), true`);
  await en.until(`!document.querySelector(".history li")`);
  equal(await en.js(`fetch("/acara/${id}/transkrip").then((r) => r.status)`), 404, "transkrip yang dihapus dari daftar");
  await clean("dashboard setelah dihapus");
  step("hapus riwayat acara dari daftar");
}

let failed;
try {
  equal(await status("/a/zzzzzzzzzz"), 404, "kode acara salah");
  const home = await (await fetch(`${BASE}/`)).text();
  equal([home.includes('href="/masuk"'), home.includes('href="/daftar"'), /\{\{|\.php/.test(home)], [true, true, false], "halaman awal tanpa login");
  const files = [...new Set(home.match(/\/beranda\/[\w./-]+/g))];
  equal((await Promise.all(files.map(status))).filter((s) => s !== 200), [], "berkas halaman awal");
  equal(home.match(/(?:src|href)="https?:[^"]*"/g), null, "halaman awal memuat berkas dari situs lain");
  equal(await status("/halaman-tidak-ada"), 307, "alamat asing tanpa login");
  equal(await status("/dashboard"), 307, "dashboard tanpa login");
  const [main] = await Promise.all([mainFlow(), starterFlow(), networkFlow(), englishFlow()]);
  equal(await other.js(`Promise.all(["", "/transkrip", "/langsung", "/unduh/pdf"].map(async (p) => (await fetch("/acara/${main.event.id}" + p)).status))`), [404, 404, 404, 404], "acara milik orang lain");
  equal(await other.js(`fetch("/halaman-tidak-ada").then((r) => r.status)`), 404, "halaman tidak ada");
  await other.open(`/acara/${main.event.id}`);
  await other.shot("23-bukan-milik");
  step("acara orang lain 404");

  // Halaman awal mengenali pengguna yang sudah masuk.
  await op.open("/?lang=id");
  equal(await op.js(`[document.querySelector("#userName").textContent, document.querySelector(".plan-btn").pathname]`), ["Uji", "/langganan"], "halaman awal setelah masuk");
  // Web pemasaran harus ringan: tidak ada yang bergerak sendiri, dan isinya langsung terlihat.
  equal(await op.js(`[document.getAnimations().filter((a) => a.effect.getTiming().iterations === Infinity).length, [...document.querySelectorAll("section *")].filter((el) => getComputedStyle(el).opacity === "0" && !el.closest(".caption-bar, .cselect-list")).map((el) => el.className)]`), [0, []], "animasi di halaman awal");
  equal(await op.js(`performance.getEntriesByType("resource").map((r) => new URL(r.name).host).filter((h) => h !== location.host)`), [], "berkas dari situs lain saat dibuka");
  const hero = `[document.querySelector("#heroApp").currentSrc.match(/aplikasi-(..)/)[1], document.querySelector("#heroApp").alt.slice(0, 5)]`;
  equal(await op.js(hero), ["id", "Layar"], "gambar aplikasi berbahasa Indonesia");
  await op.js(`document.querySelector("#langToggle").click(), true`);
  await op.until(`document.querySelector("#heroApp").currentSrc.includes("aplikasi-en")`);
  equal(await op.js(hero), ["en", "The K"], "gambar aplikasi berbahasa Inggris");
  await op.open("/");
  equal(await op.js(`performance.getEntriesByType("resource").filter((r) => r.name.includes("aplikasi-id")).length`), 0, "gambar bahasa lain ikut dimuat");
  await op.js(`document.querySelector("#langToggle").click(), true`);
  const prices = `[...document.querySelectorAll(".plan-amount")].map((el) => el.textContent)`;
  equal(await op.js(prices), ["Rp299.000", "Rp899.000", "Harga khusus", "Rp499.000"], "harga bulanan");
  await op.js(`document.querySelector("[data-period=annual]").click(), true`);
  equal(await op.js(prices), ["Rp239.000", "Rp719.000", "Harga khusus", "Rp499.000"], "harga tahunan");
  await op.js(`document.querySelector("[data-currency=USD]").click(), true`);
  equal(await op.js(prices), ["$15", "$47", "Harga khusus", "Rp499.000"], "harga dolar");
  await op.js(`document.querySelector('.nav-links a[href="#pricing"]').click(), true`);
  await op.until(`Math.abs(document.querySelector("#pricing").getBoundingClientRect().top - document.querySelector("#navbar").offsetHeight) < 3`);
  await op.shot("25-halaman-awal-harga");
  for (const width of [1200, 900, 600, 360]) {
    await op.size(width, 900);
    equal(await op.js(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".plan")].every((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)`), true, `paket terpotong di lebar ${width}`);
  }
  await op.size(1440, 900);
  await op.js(`document.querySelector("#backTop").click(), true`);
  await op.until(`scrollY === 0`);
  await op.ab("click", "#userBtn");
  await op.shot("24-halaman-awal-sudah-masuk");
  await op.ab("click", "#userDrop a");
  await op.url("**/dashboard");
  step("halaman awal ke dashboard");

  // Lebar ponsel tidak boleh bisa digeser ke samping.
  await op.size(360, 740);
  for (const page of ["/dashboard", "/transkrip", "/glosarium", "/langganan", "/pengaturan", `/acara/${main.event.id}/transkrip`]) {
    await op.open(page);
    equal(await op.js(`document.documentElement.scrollWidth <= innerWidth`), true, `${page} melebar di ponsel`);
    await op.shot(`30-ponsel${page.replaceAll("/", "-").slice(0, 14)}`);
  }
  step("semua halaman muat di layar ponsel");
  await op.click("button", "Menu");
  await op.shot("31-menu-ponsel");
  await op.click("button", "Keluar");
  await op.until(`document.querySelector("#toast.is-visible")?.textContent.length > 0 && location.pathname === "/"`);
  equal(await op.js(`document.querySelector("#loginBtn")?.pathname`), "/masuk", "tombol masuk setelah keluar");
  equal(await op.js(`document.documentElement.scrollWidth <= innerWidth`), true, "halaman awal melebar di ponsel");
  step("keluar kembali ke halaman awal");
  for (const b of all) {
    const errors = await b.ab("errors");
    equal(/No page errors|^$/i.test(errors) ? "" : errors, "", "kesalahan JavaScript");
  }
  step("LULUS semua");
} catch (e) {
  failed = e;
  await Promise.all(all.map((b, i) => b.shot(`gagal-${i}`).catch(() => {})));
} finally {
  await Promise.all(all.map((b) => b.close()));
}
if (failed) {
  console.error(failed.message);
  process.exitCode = 1;
}
