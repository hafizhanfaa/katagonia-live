// Mesin gratis di browser sungguhan: pengenal suara dan MyMemory tiruan, tidak memakai jatah asli.
// Menjalankan aplikasinya sendiri di port 3003. Butuh Supabase lokal dan `npm run build`.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import path from "node:path";

const PORT = 3003, MEMORY = 4020, EMAIL = "jatah@example.test";
process.env.BASE = `http://localhost:${PORT}`;
const { browser, equal, register, status, step, BASE } = await import("./alat.mjs");

const server = { asked: [], quota: false };
const memory = createServer((req, res) => {
  const q = new URL(req.url, "http://x").searchParams;
  server.asked.push(q);
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(server.quota ? { responseStatus: 429, responseData: { translatedText: "MYMEMORY WARNING" } } : { responseStatus: 200, responseData: { translatedText: `lewat server: ${q.get("q")}` } }));
}).listen(MEMORY);
const app = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], {
  stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, ALLOW_TEST_PLANS: "1", NEXT_PUBLIC_SITE_URL: BASE, SAMPLE_VOICE: "", VOICE_ENGINE: "gratis", SONIOX_API_KEY: "kunci-tersimpan", SONIOX_ACCOUNTS: "*", MYMEMORY_EMAIL: EMAIL, MYMEMORY_TEST_URL: `http://127.0.0.1:${MEMORY}` },
});
for (let i = 0; i < 40 && !(await fetch(BASE).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 250));

const MIC = ",--use-fake-device-for-media-stream,--use-fake-ui-for-media-stream";
const fake = path.resolve("e2e/pengenal-tiruan.js");
const op = browser("gratis", MIC, ["--init-script", fake]), hp = browser("gratis-hp"), no = browser("tanpa", MIC, ["--init-script", path.resolve("e2e/tanpa-pengenal.js")]);
const lines = (n) => `document.querySelectorAll(".lines .line:not(.now)").length >= ${n}`;
const pairs = `[...document.querySelectorAll(".lines .line:not(.now)")].map((l) => [...l.querySelectorAll("p")].map((p) => p.textContent))`;
const send = (id, text) => `fetch("/acara/${id}/terjemahan", { method: "POST", body: ${JSON.stringify(text)}, redirect: "manual" }).then(async (r) => [r.status, await r.text()])`;

async function prepare(b, name, title) {
  await register(b, name);
  await b.open("/langganan");
  await b.click("button", "Coba paket Pro");
  await b.until(`document.querySelector(".quota")?.textContent.includes("Paket Pro")`);
  await b.open("/acara/baru");
  await b.fill("Nama acara", title);
  await b.click("button", "Simpan dan lanjut");
  await b.text("diterjemahkan oleh MyMemory");
  return b.js(`({ id: location.pathname.split("/").at(-1), code: document.querySelector('[aria-label="Tautan penonton"]').value.split("/").at(-1) })`);
}

async function free() {
  await op.size(1440, 900);
  const event = await prepare(op, "gratis", "Pidato Gratis");
  equal(await op.js(`document.body.innerText.includes("Browser ini belum bisa")`), false, "tidak ada peringatan di browser yang bisa");
  await op.shot("50-gratis-persiapan");
  equal((await op.js(send(event.id, "halo")))[0], 409, "acara belum mulai tidak memakai jatah");
  equal((await op.js(`fetch("/acara/${event.id}/suara", { method: "POST" }).then(async (r) => [r.status, ""])`))[0], 403, "saklar gratis tidak memakai saldo Soniox walau kuncinya tersimpan");
  await op.click("button", "Mulai acara");
  await op.url("**/langsung");
  await op.text("Mikrofon menyala");
  await hp.open(`/a/${event.code}`);
  await op.until(lines(2));
  equal((await op.js(pairs))[0], ["Selamat pagi bapak dan ibu", "Lewat server: Selamat pagi bapak dan ibu"], "terjemahan lewat server");
  equal([server.asked[0].get("de"), server.asked[0].get("langpair")], [EMAIL, "id|en"], "jatah email dan bahasa");
  equal(await op.js(`document.documentElement.innerHTML.includes("${EMAIL}")`), false, "email jatah tidak terlihat di browser");
  equal(await op.js(send(event.id, "a".repeat(600))), [413, "Teks terlalu panjang."], "teks panjang ditolak");
  equal(await status(`/acara/${event.id}/terjemahan`), 307, "tanpa login diarahkan ke halaman masuk");
  step("suara menjadi teks, diterjemahkan lewat server");

  server.quota = true;
  await op.until(`window.tiruan.direct >= 4`);
  await op.until(`document.body.innerText.includes("Today we meet doctor sari")`);
  await op.until(`document.body.innerText.includes('She brought the "delivery note"')`);
  const all = (await op.js(pairs)).filter(([, en]) => !en.startsWith("Lewat server"));
  const wanted = { "Selamat pagi bapak dan ibu": "Good morning ladies and gentlemen", "Hari ini kita bertemu dokter sari": "Today we meet doctor sari", "Beliau membawa surat jalan": 'She brought the "delivery note"' };
  for (const [id, en] of all) equal(en, wanted[id], `pasangan "${id}"`);
  const order = Object.keys(wanted), spoken = (await op.js(pairs)).map(([id]) => order.indexOf(id));
  equal(spoken, spoken.map((_, i) => i % 3), "urutan ucapan");
  await hp.until(`document.body.innerText.includes("Today we meet doctor sari")`);
  await op.shot("51-gratis-langsung");
  step("jatah server habis, pindah ke jatah operator, urutan tetap benar");

  await op.js(`window.tiruan.quota = true`);
  await op.text("terjemahan berhenti");
  const count = await op.js(`document.querySelectorAll(".lines .line:not(.now)").length`);
  await op.until(lines(count + 4));
  const asked = await op.js(`window.tiruan.direct`);
  await op.until(lines(count + 6));
  equal(await op.js(`window.tiruan.direct`), asked, "tidak meminta lagi setelah jatah habis");
  equal(await op.js(`document.body.innerText.includes("MYMEMORY")`), false, "peringatan MyMemory tidak tampil");
  await hp.until(`[...document.querySelectorAll("main p, main li")].some((e) => e.textContent.includes("Beliau membawa surat jalan"))`);
  equal(await hp.js(`[...document.querySelectorAll("main small")].at(-1).parentElement.innerText.split("\\n").filter(Boolean).length === new Set([...document.querySelectorAll("main small")].at(-1).parentElement.innerText.split("\\n").filter(Boolean)).size`), true, "kalimat tanpa terjemahan tidak tampil dua kali");
  await hp.size(390, 844);
  await Promise.all([op.shot("52-gratis-jatah-habis"), hp.shot("53-gratis-ponsel")]);
  step("jatah habis: teks asli tetap berjalan di laptop dan ponsel");

  await op.click("button", "Jeda");
  await op.text("Teks dijeda");
  const starts = await op.js(`window.tiruan.starts`);
  await new Promise((r) => setTimeout(r, 2500));
  equal(await op.js(`window.tiruan.starts`), starts, "mikrofon tidak menyala lagi saat dijeda");
  equal(starts >= 2, true, "sesi yang ditutup browser dibuka lagi");
  await op.js(`window.tiruan.quota = false`);
  await op.click("button", "Lanjutkan");
  await op.text("Mikrofon menyala");
  const before = await op.js(`document.querySelectorAll(".lines .line:not(.now)").length`);
  await op.until(lines(before + 2));

  // Ganti mikrofon di tengah acara, kabelnya dicabut, lalu kembali ke bawaan.
  const mics = `window.tiruan.tracks`, picker = "Mikrofon";
  equal(new Set(await op.js(mics)).size === 1 && (await op.js(mics))[0], "bawaan", "tanpa pilihan, browser membuka mikrofonnya sendiri");
  const pick = async (option) => { await op.click("combobox", picker); await op.click("option", option); };
  await op.click("combobox", picker);
  await op.shot("56-pilih-mikrofon");
  equal(await op.js(`(() => { const r = document.querySelector(".op-mic ul").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`), true, "daftar mikrofon tidak terpotong");
  await op.ab("press", "Escape");
  let have = await op.js(`document.querySelectorAll(".lines .line:not(.now)").length`);
  await pick("Fake Audio Input 2");
  await op.until(`${mics}.at(-1) === "Fake Audio Input 2"`);
  await op.until(lines(have + 5)); // melewati sesi yang ditutup browser
  equal(await op.js(`${mics}.at(-1)`), "Fake Audio Input 2", "sesi berikutnya tetap memakai pilihan");
  await op.js(`(window.tiruan.track.stop(), window.tiruan.track.onended(), true)`);
  await op.text("Mikrofon tidak terbaca");
  await op.js(`localStorage.setItem("katagonia-mikrofon", JSON.stringify({ id: "sudah-dicabut", label: "Mixer Lama" })), true`);
  await op.open(`/acara/${event.id}/langsung`);
  await op.text("Mikrofon tidak terbaca");
  await op.text("Tidak tersambung: Mixer Lama");
  await op.shot("57-mikrofon-dicabut");
  await op.size(390, 844);
  equal(await op.js(`document.documentElement.scrollWidth <= innerWidth`), true, "pilihan mikrofon melebar di ponsel");
  await op.size(1440, 900);
  await pick("Bawaan laptop");
  await op.text("Mikrofon menyala");
  equal([await op.js(`${mics}.at(-1)`), await op.js(`localStorage.getItem("katagonia-mikrofon")`)], ["bawaan", null], "kembali ke bawaan");
  const logs = await (await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/system_logs?select=code,detail&event_id=eq.${event.id}&code=like.voice.mic_*&order=at`, { headers: { apikey: process.env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}` } })).json();
  equal(logs, [{ code: "voice.mic_picked", detail: null }, { code: "voice.mic_standard", detail: null }], "pergantian mikrofon tercatat tanpa namanya");
  step("ganti mikrofon di tengah acara");

  await op.click("button", "Akhiri acara");
  await op.click("button", "Ya, akhiri acara");
  await op.url("**/transkrip");
  await op.text("Selamat pagi bapak dan ibu");
  step("jeda, lanjut, akhiri, transkrip");
}

async function without() {
  await prepare(no, "tanpa", "Pidato Tanpa Pengenal");
  await no.text("Browser ini belum bisa mengubah suara");
  await no.shot("54-tanpa-pengenal-persiapan");
  await no.click("button", "Mulai acara");
  await no.url("**/langsung");
  await no.text("Browser ini belum bisa mengenali suara");
  await no.shot("55-tanpa-pengenal-langsung");
  step("browser yang tidak bisa dijelaskan sebelum dan sesudah mulai");
}

try {
  const results = await Promise.allSettled([free(), without()]);
  const failed = results.filter((r) => r.status === "rejected");
  for (const { reason } of failed) console.error(reason.message);
  if (failed.length) {
    await Promise.all([op.shot("59-gratis-gagal"), no.shot("59-tanpa-gagal")]).catch(() => {});
    process.exitCode = 1;
  } else console.log("GRATIS lulus semua");
} finally {
  await Promise.all([op, hp, no].map((b) => b.close()));
  memory.close();
  app.kill();
}
