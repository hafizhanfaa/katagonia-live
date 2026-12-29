// Alur lengkap di browser sungguhan memakai agent-browser (Vercel).
// Butuh: Supabase lokal, aplikasi di BASE, dan ALLOW_TEST_PLANS=1.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const BASE = process.env.BASE ?? "http://localhost:3000";
const MAIL = process.env.MAIL ?? "http://127.0.0.1:54324";
const SHOTS = path.resolve(process.env.SHOTS ?? "e2e/hasil");
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(BASE)) throw new Error("Tes ini hanya untuk aplikasi lokal.");
mkdirSync(SHOTS, { recursive: true });

const run = promisify(execFile);
const bin = path.resolve("node_modules/.bin/agent-browser");
const stamp = randomUUID().slice(0, 8);

function browser(name) {
  const ab = async (...args) => {
    try {
      const { stdout } = await run(bin, ["--session", `${name}-${stamp}`, "--args", "--no-sandbox", ...args], { timeout: 40_000 });
      return stdout.trim();
    } catch (e) {
      throw new Error(`[${name}] agent-browser ${args.join(" ")}\n${e.stdout ?? ""}${e.stderr ?? e.message}`);
    }
  };
  return {
    ab,
    open: (url) => ab("open", url.startsWith("http") ? url : BASE + url),
    size: (w, h) => ab("set", "viewport", String(w), String(h)),
    fill: (label, value) => ab("find", "label", label, "fill", value),
    click: (role, name) => ab("find", "role", role, "click", "--name", name),
    text: (t) => ab("wait", "--text", t),
    url: (glob) => ab("wait", "--url", glob),
    until: (js) => ab("wait", "--fn", js),
    js: async (code) => JSON.parse(await ab("eval", code)),
    shot: (file) => ab("screenshot", path.join(SHOTS, `${file}.png`)),
    close: () => ab("close").catch(() => {}),
  };
}
const status = async (url) => (await fetch(BASE + url, { redirect: "manual" })).status;
function equal(actual, wanted, what) {
  if (JSON.stringify(actual) !== JSON.stringify(wanted)) throw new Error(`${what}: dapat ${JSON.stringify(actual)}, seharusnya ${JSON.stringify(wanted)}`);
}
const step = (t) => console.log(`${((Date.now() - began) / 1000).toFixed(0).padStart(3)} dtk  ${t}`);
const began = Date.now();

async function activationLink(email) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (messages?.length) {
      const mail = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json();
      return mail.HTML.match(/href="([^"]+\/auth\/confirm[^"]+)"/)[1].replaceAll("&amp;", "&");
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Email aktivasi tidak datang.");
}
async function register(b, name) {
  const email = `e2e-${name}-${stamp}@example.test`;
  const password = `Sandi-${stamp}`;
  await b.open("/daftar");
  await b.fill("Nama", `Uji ${name}`);
  await b.fill("Email", email);
  await b.ab("find", "label", "Kata sandi", "fill", password, "--exact");
  await b.fill("Ulangi kata sandi", password);
  await b.click("button", "Buat akun");
  await b.text("Cek email Anda");
  await b.open(await activationLink(email));
  await b.url("**/dashboard");
  return { email, password };
}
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
const all = [op, hp, led, obs, other];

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
  await hp.fill("Pertanyaan", "Apakah materinya dibagikan?");
  await hp.shot("08-pertanyaan");
  await hp.click("button", "Kirim pertanyaan");
  await hp.text("sudah terkirim");
  await hp.click("button", "Kembali ke teks");
  await op.text("Apakah materinya dibagikan?");
  step("pilih bahasa dan pertanyaan penonton");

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
  await op.shot("14-pencarian");
  await op.open("/dashboard");
  await op.shot("15-dashboard");
  await op.open("/glosarium");
  await op.fill("Istilah Indonesia", "surat jalan");
  await op.fill("Terjemahan Inggris", "delivery note");
  await op.click("button", "Tambah istilah");
  await op.text("“surat jalan” ditambahkan.");
  await op.shot("16-glosarium");
  await op.open("/pengaturan");
  await op.fill("Nama", "Budi Uji");
  await op.click("button", "Simpan pengaturan");
  await op.text("Pengaturan disimpan.");
  await op.until(`document.querySelector(".quota").textContent.includes("Budi Uji")`);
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

let failed;
try {
  equal(await status("/a/zzzzzzzzzz"), 404, "kode acara salah");
  equal(await status("/halaman-tidak-ada"), 307, "alamat asing tanpa login");
  equal(await status("/dashboard"), 307, "dashboard tanpa login");
  const [main] = await Promise.all([mainFlow(), starterFlow()]);
  equal(await other.js(`Promise.all(["", "/transkrip", "/langsung", "/unduh/pdf"].map(async (p) => (await fetch("/acara/${main.event.id}" + p)).status))`), [404, 404, 404, 404], "acara milik orang lain");
  equal(await other.js(`fetch("/halaman-tidak-ada").then((r) => r.status)`), 404, "halaman tidak ada");
  await other.open(`/acara/${main.event.id}`);
  await other.shot("23-bukan-milik");
  step("acara orang lain 404");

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
  await op.url("**/masuk");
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
