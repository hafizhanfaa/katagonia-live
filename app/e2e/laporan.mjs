// Pelanggan melapor dari layar operator, lalu admin membaca laporan beserta catatannya.
import { BASE, browser, equal, register, step } from "./alat.mjs";

const ops = browser("pelapor"), boss = browser("admin");
const SECRET = process.env.SUPABASE_SECRET_KEY;
async function rest(path, method = "GET", body) {
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" },
  });
  if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
  return method === "GET" ? r.json() : null;
}
const name = `Panitia ${crypto.randomUUID().slice(0, 8)}`;
let failed;
try {
  await Promise.all([register(ops, "pelapor", false, name), register(boss, "admin", false, `Admin ${name}`)]);
  await rest(`profiles?name=eq.${encodeURIComponent(name)}`, "PATCH", { plan: "pro", plan_since: new Date().toISOString() });
  await rest(`profiles?name=eq.${encodeURIComponent(`Admin ${name}`)}`, "PATCH", { is_admin: true });

  await ops.open("/acara/baru");
  await ops.fill("Nama acara", "Acara Bermasalah");
  await ops.click("button", "Simpan dan lanjut");
  await ops.text("Cek mikrofon");
  await ops.click("button", "Mulai acara");
  await ops.url("**/langsung");
  await ops.until(`document.querySelectorAll(".lines .line").length > 1`);
  await ops.ab("set", "offline", "on");
  await ops.text("Internet terputus");
  await ops.click("button", "Laporkan masalah");
  await ops.fill("Apa yang terjadi?", "Teks macet. Penonton menunggu lama.");
  await ops.click("button", "Kirim laporan");
  await ops.text("Internet terputus. Periksa sambungan");
  await ops.ab("set", "offline", "off");
  const [{ id: owner }] = await rest(`profiles?select=id&name=eq.${encodeURIComponent(name)}`);
  for (let i = 0; ; i++) {
    const codes = (await rest(`system_logs?select=code&owner_id=eq.${owner}&order=at`)).map((l) => l.code);
    if (codes.includes("net.online")) { equal(codes, ["event.started", "net.offline", "net.online"], "catatan saat internet putus"); break; }
    if (i > 40) throw new Error(`Catatan internet tidak datang: ${codes}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  await ops.shot("50-formulir-laporan");
  await ops.click("button", "Kirim laporan");
  await ops.text("terkirim. Terima kasih.");
  equal(await ops.js(`document.querySelectorAll("dialog.report textarea").length`), 0, "formulir tertutup setelah terkirim");
  await ops.click("button", "Tutup");
  equal(await ops.js(`location.pathname.endsWith("/langsung") && Boolean(document.querySelector(".op-main"))`), true, "acara tetap berjalan");
  step("laporan dari layar operator, juga setelah internet putus");

  await boss.open("/dashboard");
  await boss.url("**/laporan");
  await boss.text("Hanya admin yang bisa membuka halaman ini.");
  equal(await boss.js(`[...document.querySelectorAll(".side nav a")].map((a) => a.textContent)`), ["Laporan masuk", "Pengaturan"], "menu admin");
  equal(await boss.js(`/Laporkan masalah|Pilih paket/.test(document.querySelector(".side").innerText)`), false, "sisa menu pelanggan di akun admin");
  await boss.click("link", "Pengaturan");
  await boss.text("Masuk sebagai");
  equal(await boss.js(`document.querySelector("main").innerText.includes("acara baru")`), false, "pilihan acara di pengaturan admin");
  await boss.click("button", "Simpan pengaturan");
  await boss.text("Pengaturan disimpan.");
  await boss.shot("54-pengaturan-admin");
  await boss.click("link", "Katagonia Live");
  await boss.url("**/laporan");
  step("akun admin langsung ke Laporan masuk dengan menu sendiri");
  const [{ id }] = await rest(`reports?select=id&owner_id=eq.${owner}`);
  await boss.open(`/laporan?lihat=baru&nomor=${id}`);
  await boss.text(`Nomor ${id}: Teks macet.`);
  const card = await boss.js(`document.querySelector(".tickets .logs").closest("li").innerText`);
  for (const part of ["Penonton menunggu lama.", name, "Layar operator", "Chrome", "Acara dimulai", "Internet operator terputus", "Internet operator tersambung lagi"]) {
    if (!card.includes(part)) throw new Error(`Laporan tidak memuat "${part}": ${card}`);
  }
  if (card.includes("@") || card.includes("Acara Bermasalah")) throw new Error(`Laporan memuat email atau judul acara: ${card}`);
  await boss.shot("51-laporan-masuk");

  // Kode galat yang sama bisa berulang di hari dan akun lain. Hanya yang dekat dengan laporan ini yang boleh ikut.
  const digest = String(Date.now()), sentAt = Date.parse((await rest(`reports?select=created_at&id=eq.${id}`))[0].created_at);
  const at = (minutes) => new Date(sentAt + minutes * 60_000).toISOString();
  await rest("system_logs", "POST", [
    { owner_id: owner, code: "page.broken", detail: digest, at: at(-1) },
    { owner_id: null, code: "server.error", detail: `${digest},Error,42501,/dekat`, at: at(-1) },
    { owner_id: null, code: "server.error", detail: `${digest},Error,42501,/dua-hari-lalu`, at: at(-2880) },
    { owner_id: null, code: "server.error", detail: `${digest},Error,42501,/sesudahnya`, at: at(5) },
    { owner_id: null, code: "server.error", detail: "1,Error,42501,/kode-lain", at: at(-1) },
  ]);
  await boss.open(`/laporan?lihat=baru&nomor=${id}`);
  await boss.text("Galat di server");
  equal(await boss.js(`[...document.querySelectorAll(".tickets .logs li")].filter((l) => l.innerText.includes("Galat di server")).map((l) => l.innerText.match(/\\/[a-z-]+/)[0])`), ["/dekat"], "galat server di laporan");
  step("hanya galat yang berkaitan yang ikut di laporan");
  await boss.click("button", "Mulai kerjakan");
  await boss.url("**/laporan?lihat=dikerjakan*");
  await boss.text(`Nomor ${id}: Teks macet.`);
  await boss.click("button", "Tandai selesai");
  await boss.url("**/laporan?lihat=selesai*");
  await boss.text(`Nomor ${id}: Teks macet.`);
  equal((await rest(`reports?select=status&id=eq.${id}`))[0].status, "done", "status laporan");
  step("admin membaca laporan dan mengubah statusnya");

  await boss.click("link", "Catatan sistem");
  await boss.text("Kejadian dari semua akun");
  await boss.shot("52-catatan-sistem");
  await boss.size(390, 844);
  for (const view of ["catatan", "selesai"]) {
    await boss.open(`/laporan?lihat=${view}`);
    await boss.shot(`53-ponsel-${view}`);
    equal(await boss.js(`document.documentElement.scrollWidth <= innerWidth`), true, `${view} muat di ponsel`);
  }
  step("catatan sistem, juga di layar ponsel");
  console.log("LAPORAN lulus semua");
} catch (e) {
  failed = e;
  await Promise.all([ops.shot("gagal-laporan-pelapor"), boss.shot("gagal-laporan-admin")]).catch(() => {});
} finally {
  await Promise.all([ops.close(), boss.close()]);
}
if (failed) { console.error(`${BASE}: ${failed.message}`); process.exitCode = 1; }
