// Mesin suara di browser sungguhan: mikrofon tiruan Chrome dan Soniox tiruan.
// Menjalankan aplikasinya sendiri di port 3001. Butuh Supabase lokal dan `npm run build`.
import { spawn } from "node:child_process";
import path from "node:path";
import { fakeSoniox, SPEECH } from "./soniox-tiruan.mjs";

const PORT = 3001, SONIOX = 4010, KEY = "kunci-utama-rahasia";
process.env.BASE = `http://localhost:${PORT}`;
const { browser, equal, register, stamp, status, step, BASE } = await import("./alat.mjs");

const soniox = await fakeSoniox(SONIOX, KEY);
const app = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], {
  stdio: ["ignore", "ignore", "inherit"],
  env: {
    ...process.env, ALLOW_TEST_PLANS: "1", NEXT_PUBLIC_SITE_URL: BASE,
    VOICE_ENGINE: "soniox", SONIOX_API_KEY: KEY, SONIOX_TEST_URL: `http://127.0.0.1:${SONIOX}`,
    SONIOX_ACCOUNTS: `e2e-suara-${stamp}@example.test, e2e-tolak-${stamp}@example.test`,
  },
});
for (let i = 0; i < 40 && !(await fetch(BASE).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 250));

const MIC = ",--use-fake-device-for-media-stream,--use-fake-ui-for-media-stream";
const op = browser("suara", MIC, ["--init-script", path.resolve("e2e/catat-mikrofon.js")]), hp = browser("suara-hp"), no = browser("tolak", ",--use-fake-device-for-media-stream,--deny-permission-prompts"), lain = browser("lain-suara");
const lines = (n) => `document.querySelectorAll(".lines .line:not(.now)").length >= ${n}`;
const call = (id) => `fetch("/acara/${id}/suara", { method: "POST", redirect: "manual" }).then(async (r) => [r.status, await r.text()])`;

async function prepare(b, name, plan, title) {
  await register(b, name);
  await b.open("/langganan");
  await b.click("button", `Coba paket ${plan}`);
  await b.until(`document.querySelector(".quota")?.textContent.includes("Paket ${plan}")`);
  if (plan === "Pro") {
    await b.open("/glosarium");
    await b.text("Istilah baru dipakai");
    await b.fill("Istilah Indonesia", "surat jalan");
    await b.fill("Terjemahan Inggris", "delivery note");
    await b.click("button", "Tambah istilah");
    await b.text("1 istilah");
  }
  await b.open("/acara/baru");
  await b.fill("Nama acara", title);
  if (plan === "Pro") await b.fill("Nama pembicara (boleh dikosongkan)", "Dr. Sari");
  await b.click("button", "Simpan dan lanjut");
  await b.text("Cek mikrofon");
  return b.js(`({ id: location.pathname.split("/").at(-1), code: document.querySelector('[aria-label="Tautan penonton"]').value.split("/").at(-1) })`);
}

async function voice() {
  await op.size(1440, 900);
  const event = await prepare(op, "suara", "Pro", "Pidato Uji Suara");
  await op.text("Mesin suara: Soniox");
  await op.click("button", "Cek mikrofon");
  await op.text("Suara terdengar");
  equal(await op.js(`+document.querySelector("[role=meter]").getAttribute("aria-valuenow") > 0`), true, "bar mikrofon naik");
  await op.click("combobox", "Mikrofon");
  await op.shot("42-pilih-mikrofon");
  await op.click("option", "Fake Audio Input 1");
  await op.text("Suara terdengar"); // pengecekan langsung diulang dengan mikrofon baru
  equal(await op.js(`window.__mikrofon.at(-1)`), "Fake Audio Input 1", "mikrofon pilihan yang dicek");
  await op.click("button", "Selesai mengecek");
  equal((await op.js(call(event.id)))[0], 409, "acara belum mulai tidak mendapat izin");
  step("cek mikrofon");

  await op.click("button", "Mulai acara");
  await op.url("**/langsung");
  await op.text("Mikrofon menyala");
  equal(await op.js(`window.__mikrofon.at(-1)`), "Fake Audio Input 1", "acara memakai mikrofon yang dicek");
  await hp.open(`/a/${event.code}`);
  await op.until(lines(2 * SPEECH.length));
  const pairs = await op.js(`[...document.querySelectorAll(".lines .line:not(.now)")].slice(0, ${2 * SPEECH.length}).map((l) => [...l.querySelectorAll("p")].map((p) => p.textContent))`);
  equal(pairs, [...SPEECH, ...SPEECH], "kalimat asli dan terjemahannya berpasangan, juga setelah pembicara berhenti sejenak");
  await hp.until(`document.body.innerText.includes("Today we meet Dr. Sari.")`);
  await op.shot("40-suara-langsung");
  equal(soniox.seen.bytes > 1000, true, "suara mikrofon terkirim");
  const { translation, context, language_hints } = soniox.seen.configs[0];
  equal([translation, context.translation_terms, context.terms, language_hints], [
    { type: "one_way", target_language: "en" }, [{ source: "surat jalan", target: "delivery note" }], ["Dr. Sari", "surat jalan"], ["id", "en"],
  ], "bahasa dan glosarium terkirim");
  step("ucapan menjadi teks dan terjemahan, sampai ke penonton");

  const [code, body] = await op.js(call(event.id));
  equal([code, body.includes(KEY), body.includes("temp-")], [200, false, true], "browser hanya menerima kunci sementara");
  equal(await status(`/acara/${event.id}/suara`), 307, "tanpa login diarahkan ke halaman masuk");

  soniox.mode("mati");
  await op.text("Sambungan ke mesin suara terputus");
  await op.shot("41-suara-terputus");
  const before = await op.js(`document.querySelectorAll(".lines .line:not(.now)").length`);
  await new Promise((r) => setTimeout(r, 4000));
  soniox.mode("ok");
  await op.text("Mikrofon menyala");
  await op.until(lines(before + 2));
  equal(soniox.seen.reused, 0, "setiap sambungan memakai kunci baru");
  step("putus lalu tersambung lagi sendiri");

  soniox.mode("putus-akhir");
  await op.click("button", "Jeda");
  await op.text("Teks dijeda");
  const keys = soniox.seen.keys;
  await new Promise((r) => setTimeout(r, 3000));
  equal(soniox.seen.keys, keys, "mikrofon tidak menyala lagi saat dijeda, walau sambungan putus");
  soniox.mode("saldo");
  await op.click("button", "Lanjutkan");
  await op.text("Kode 402");
  await op.shot("42-suara-ditolak");
  soniox.mode("ok");
  await op.click("button", "Coba lagi");
  await op.text("Mikrofon menyala");
  step("jeda, ditolak, lalu coba lagi");

  const saved = await op.js(`document.querySelectorAll(".lines .line:not(.now)").length`);
  await op.until(`${lines(saved + 1)} && document.querySelector(".line.now p")?.textContent.length > 5`); // ada kalimat setengah jalan
  await op.ab("set", "offline", "on");
  soniox.mode("mati");
  await op.click("button", "Akhiri acara");
  await op.click("button", "Ya, akhiri acara");
  await op.text("Acara belum diakhiri");
  await op.ab("set", "offline", "off");
  soniox.mode("ok");
  await op.text("Mikrofon menyala");
  await op.click("button", "Akhiri acara");
  await op.click("button", "Ya, akhiri acara");
  await op.url("**/transkrip");
  await op.text("Beliau membawa surat jalan nomor 1.250.");
  const kept = await op.js(`document.querySelector("main").innerText.split("Selamat pagi, Bapak").length - 1`);
  equal(kept >= 3, true, "kalimat sebelum internet mati tetap ada di transkrip");
  step("akhiri saat internet mati tidak menggantung, dan bisa diulang");
  return event;
}

async function denied() {
  const event = await prepare(no, "tolak", "Starter", "Pidato Tanpa Izin");
  await no.click("button", "Mulai acara");
  await no.url("**/langsung");
  await no.text("Mikrofon belum diizinkan");
  await no.shot("43-mikrofon-ditolak");
  step("izin mikrofon ditolak dijelaskan ke operator");
  await register(lain, "lain-suara");
  equal((await lain.js(call(event.id)))[0], 404, "acara orang lain");
}

try {
  const results = await Promise.allSettled([voice(), denied()]);
  const failed = results.filter((r) => r.status === "rejected");
  for (const { reason } of failed) console.error(reason.message);
  if (failed.length) {
    await Promise.all([op.shot("49-suara-gagal"), no.shot("49-tolak-gagal")]).catch(() => {});
    process.exitCode = 1;
  } else console.log("SUARA lulus semua");
} finally {
  await Promise.all([op, hp, no, lain].map((b) => b.close()));
  soniox.close();
  app.kill();
}
