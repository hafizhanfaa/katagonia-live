// Pelanggan melapor dari layar operator, lalu admin membaca laporan beserta catatannya.
import { BASE, browser, equal, register, step } from "./alat.mjs";

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ops = browser("pelapor"), boss = browser("admin"), phone = browser("penonton-lapor"), guest = browser("pendaftar");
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
  const viewerPath = await ops.js(`new URL(document.querySelector('[aria-label="Tautan penonton"]').value).pathname`);
  await ops.click("button", "Mulai acara");
  await ops.url("**/langsung");
  await ops.until(`document.querySelectorAll(".lines .line").length > 1`);
  await ops.ab("set", "offline", "on");
  await ops.text("Internet terputus");
  await ops.click("button", "Laporkan masalah");
  await ops.js(`(document.querySelector("dialog.report input[type=file]").scrollIntoView({ block: "center" }), true)`);
  await ops.shot("57-kolom-gambar");
  await ops.fill("Apa yang terjadi?", "     ");
  await ops.click("button", "Kirim laporan");
  await ops.text("Lampirkan gambar masalahnya dulu.");
  // Gambar besar dari browser sendiri, ditempel seperti tangkapan layar dari papan klip.
  const paste = (color) => ops.js(`(async () => { const c = document.createElement("canvas"); c.width = 3000; c.height = 1800; const p = c.getContext("2d"); p.fillStyle = "${color}"; p.fillRect(0, 0, 3000, 1800); for (let i = 0; i < 400; i++) { p.fillStyle = "hsl(" + i * 7 + " 70% 60%)"; p.fillRect((i * 151) % 3000, 200 + (i * 97) % 1600, 260, 160); } const b = await new Promise((r) => c.toBlob(r)); const d = new DataTransfer(); d.items.add(new File([b], "layar.png", { type: "image/png" })); document.querySelector("dialog.report textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); return true; })()`);
  await paste("#ff0000");
  // Dikirim saat gambarnya masih dikecilkan: isian lima spasi yang ditolak, bukan gambarnya.
  await ops.click("button", "Kirim laporan");
  await ops.text("Tulis minimal 5 huruf.");
  await ops.text("Hapus gambar");
  await ops.fill("Apa yang terjadi?", "Teks macet. Penonton menunggu lama.");
  await ops.click("button", "Kirim laporan");
  await ops.text("Internet terputus. Periksa sambungan");
  equal(await ops.js(`Boolean(document.querySelector("dialog.report .attached img"))`), true, "gambar tetap ada setelah gagal terkirim");
  await ops.ab("set", "offline", "off");
  const [{ id: owner }] = await rest(`profiles?select=id&name=eq.${encodeURIComponent(name)}`);
  for (let i = 0; ; i++) {
    const codes = (await rest(`system_logs?select=code&owner_id=eq.${owner}&order=at`)).map((l) => l.code);
    if (codes.includes("net.online")) { equal(codes, ["event.started", "net.offline", "net.online"], "catatan saat internet putus"); break; }
    if (i > 40) throw new Error(`Catatan internet tidak datang: ${codes}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  // Gambar kedua lewat kolom berkas, lalu langsung dikirim tanpa menunggu dikecilkan.
  const picture = join(tmpdir(), `lapor-${owner}.png`);
  const drawn = await ops.js(`document.querySelector("dialog.report .attached img").src`);
  writeFileSync(picture, Buffer.from(drawn.split(",")[1], "base64"));
  await ops.shot("50-formulir-laporan");
  await ops.click("button", "Hapus gambar");
  await ops.ab("upload", "dialog.report input[type=file]", picture);
  await ops.click("button", "Kirim laporan");
  await ops.text("terkirim. Terima kasih.");
  equal(await ops.js(`document.querySelectorAll("dialog.report textarea").length`), 0, "formulir tertutup setelah terkirim");
  await ops.click("button", "Tutup");
  equal(await ops.js(`location.pathname.endsWith("/langsung") && Boolean(document.querySelector(".op-main"))`), true, "acara tetap berjalan");
  step("laporan bergambar dari layar operator, juga setelah internet putus");

  await phone.size(390, 844);
  await phone.open(viewerPath);
  await phone.until(`document.querySelectorAll(".view-body li").length > 0`);
  await phone.js(`(setTimeout(() => { throw new TypeError("Isi pidato rahasia"); }, 0), true)`);
  await phone.click("button", "Bahasa Indonesia");
  await phone.click("button", "Laporkan masalah");
  await phone.fill("Apa yang terjadi?", "Aplikasi g0bl0k");
  await phone.click("button", "Kirim laporan");
  await phone.text("Ada kata yang tidak pantas.");
  await phone.fill("Apa yang terjadi?", "Hurufnya terpotong di ponsel saya.");
  await phone.shot("55-penonton-lapor");
  await phone.click("button", "Kirim laporan");
  await phone.text("Laporan terkirim. Terima kasih.");
  equal(await phone.js(`document.documentElement.scrollWidth <= innerWidth`), true, "halaman penonton muat di ponsel");
  step("laporan dari ponsel penonton tanpa akun");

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
  const [{ id }] = await rest(`reports?select=id&viewer_id=is.null&owner_id=eq.${owner}`);
  await boss.open(`/laporan?lihat=baru&nomor=${id}`);
  await boss.text(`Nomor ${id}: Teks macet.`);
  const card = await boss.js(`document.querySelector(".tickets .logs").closest("li").innerText`);
  for (const part of ["Penonton menunggu lama.", name, "Layar operator", "Chrome", "Acara dimulai", "Internet operator terputus", "Internet operator tersambung lagi", "Kemungkinan penyebab", "Masalahnya di internet operator", "Acara Bermasalah", "Suara contoh", "Bagian: Internet", "Versi aplikasi\n1.0\n"]) {
    if (!card.includes(part)) throw new Error(`Laporan tidak memuat "${part}": ${card}`);
  }
  if (card.includes("@")) throw new Error(`Laporan memuat email: ${card}`);
  await boss.until(`document.querySelector(".tickets .shot img")?.naturalWidth === 1600`);
  step("admin melihat dugaan penyebab, nama acara, dan gambarnya");
  const [{ id: fromPhone }] = await rest(`reports?select=id&viewer_id=not.is.null&owner_id=eq.${owner}`);
  await boss.open(`/laporan?lihat=baru&nomor=${fromPhone}`);
  await boss.text("Dikirim penonton");
  await boss.text("Galat program di layar penonton");
  equal((await rest(`system_logs?select=detail&code=eq.viewer.script_error&owner_id=eq.${owner}`)).every((l) => /^TypeError,\/a\/\[code\]/.test(l.detail)), true, "galat penonton tanpa pesannya");
  await boss.shot("56-laporan-penonton");
  await boss.open(`/laporan?lihat=baru&nomor=${id}`);
  await boss.text(`Nomor ${id}: Teks macet.`);
  await boss.shot("51-laporan-masuk");

  // Kode galat yang sama bisa berulang di hari dan akun lain. Hanya yang dekat dengan laporan ini yang boleh ikut.
  const digest = String(Date.now()), sentAt = Date.parse((await rest(`reports?select=created_at&id=eq.${id}`))[0].created_at);
  const at = (minutes) => new Date(sentAt + minutes * 60_000).toISOString();
  await rest("system_logs", "POST", [
    { owner_id: owner, code: "page.broken", detail: digest, at: at(-1) },
    { owner_id: owner, code: "page.broken", detail: "TypeError,/acara/[id]/langsung,0a-b_1.js:12:345", at: at(-2) },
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

  // Pencarian menemukan laporan yang sudah selesai, dan hasilnya tetap terbuka setelah statusnya diubah.
  const found = () => boss.js(`[...document.querySelectorAll(".tickets > li > h2")].map((h) => Number(h.innerText.match(/\\d+/)[0]))`);
  const hunt = async (words, wanted) => {
    await boss.fill("Cari isi, acara, akun, atau nomor", words);
    await boss.click("button", "Cari");
    await boss.until(`new URL(location).searchParams.get("cari") === ${JSON.stringify(words)} && document.querySelector(".capped")?.innerText.includes(${JSON.stringify(words)})`);
    if (wanted) equal(await found(), wanted, `hasil pencarian ${words}`);
  };
  await hunt(name, [fromPhone, id]);
  await boss.shot("59-cari-laporan");
  await hunt(`#${id}`);
  equal((await found()).includes(id), true, "mencari nomor laporan");
  await hunt("tidak ada yang cocok %_", []);
  await boss.text("Tidak ada laporan yang cocok");
  await hunt(name, [fromPhone, id]);
  await boss.js(`([...document.querySelectorAll(".tickets h2 a")].find((a) => a.innerText.startsWith("Nomor ${id}:")).click(), true)`);
  await boss.until(`location.search.includes("nomor=${id}")`);
  await boss.click("button", "Kerjakan lagi");
  await boss.until(`[...document.querySelectorAll(".report-end .btn")].some((b) => b.innerText === "Tandai selesai")`);
  equal([await found(), (await rest(`reports?select=status&id=eq.${id}`))[0].status], [[fromPhone, id], "working"], "hasil pencarian setelah status diubah");
  await boss.click("button", "Tandai selesai");
  await boss.until(`[...document.querySelectorAll(".report-end .btn")].some((b) => b.innerText === "Kerjakan lagi")`);
  await boss.click("link", "Tampilkan semua laporan");
  await boss.until(`location.pathname + location.search === "/laporan"`);
  step("admin mencari laporan di semua status");

  await boss.open(`/laporan?lihat=selesai&nomor=${id}`);
  await boss.text(`Nomor ${id}: Teks macet.`);
  const left = () => rest(`reports?select=id&id=eq.${id}`);
  const end = `document.querySelector('.report-end')`;
  await boss.click("button", "Hapus laporan");
  await boss.text("Hapus laporan ini?");
  await boss.shot("58-hapus-laporan");
  await boss.js(`(${end}.querySelector("dialog .plain").click(), true)`);
  equal((await left()).length, 1, "Batal tidak menghapus laporan");
  await boss.click("button", "Hapus laporan");
  await boss.js(`(${end}.querySelector("dialog .danger").click(), true)`);
  await boss.until(`location.search === "?lihat=selesai" && !document.body.innerText.includes("Nomor ${id}:")`);
  equal([(await left()).length, (await rest(`report_images?select=report_id&report_id=eq.${id}`)).length], [0, 0], "laporan dan gambarnya terhapus");
  equal(await boss.js(`fetch("/laporan/gambar/${id}").then((r) => r.status)`), 404, "alamat gambarnya tidak bisa dibuka lagi");
  step("admin menghapus laporan beserta gambarnya");

  // Supabase menolak mengirim email. Salah kata sandi adalah salah ketik biasa, jadi tidak dicatat.
  const since = new Date().toISOString();
  await guest.open("/masuk");
  await guest.fill("Email", `tidak-ada-${owner}@example.test`);
  await guest.ab("find", "label", "Password", "fill", "Salah1-sandi", "--exact");
  await guest.click("button", "Log in");
  await guest.until(`document.querySelector("[role=alert]")`);
  await guest.open("/daftar");
  await guest.js(`(() => { const real = window.fetch; window.fetch = (url, ...rest) => String(url?.url ?? url).includes("/auth/v1/signup") ? Promise.resolve(new Response(JSON.stringify({ code: "email_address_not_authorized", message: "Email rahasia@example.test ditolak" }), { status: 400, headers: { "Content-Type": "application/json", "x-supabase-api-version": "2024-01-01" } })) : real(url, ...rest); return true; })()`);
  await guest.fill("Full name", "Pendaftar Uji");
  await guest.fill("Email", `baru-${owner}@example.test`);
  await guest.ab("find", "label", "Password", "fill", "Sandi1-kuat-sekali", "--exact");
  await guest.fill("Confirm password", "Sandi1-kuat-sekali");
  await guest.ab("check", "[name=terms]");
  await guest.click("button", "Create account");
  await guest.text("We can't send email to this address yet");
  const authLogs = () => rest(`system_logs?select=code,detail&code=like.auth.*&saved_at=gte.${since}`);
  for (let i = 0; i < 20 && !(await authLogs()).length; i++) await new Promise((r) => setTimeout(r, 250));
  equal(await authLogs(), [{ code: "auth.register_failed", detail: "email_address_not_authorized" }], "pendaftaran gagal tercatat, salah sandi tidak");
  step("pendaftaran yang gagal tercatat");
  await boss.click("link", "Catatan sistem");
  await boss.text("Pendaftaran gagal");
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
  await Promise.all([ops, boss, phone, guest].map((b) => b.close()));
}
if (failed) { console.error(`${BASE}: ${failed.message}`); process.exitCode = 1; }
