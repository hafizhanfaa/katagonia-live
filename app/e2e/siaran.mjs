// Jalur siaran lewat perantara di folder siaran/, di browser sungguhan. Butuh Supabase lokal, `npm run build`, dan `npm install` di siaran/.
// Menjalankan aplikasi di port 3004 dan perantara di port 8787, lalu mematikan perantaranya di tengah acara.
import { spawn } from "node:child_process";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const PORT = 3004, RELAY = "http://127.0.0.1:8787";
process.env.BASE = `http://localhost:${PORT}`;
const { browser, equal, signIn, stamp, step, BASE } = await import("./alat.mjs");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const up = async (url) => { for (let i = 0; i < 80; i++) { if (await fetch(url).catch(() => null)) return; await sleep(250); } throw new Error(`${url} tidak menyala`); };
let relay;
const startRelay = async () => {
  relay = spawn("node_modules/.bin/wrangler", ["dev", "--ip", "127.0.0.1", "--port", "8787"], { cwd: path.resolve("../siaran"), stdio: "ignore", detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  await up(RELAY);
};
const stopRelay = async () => { try { process.kill(-relay.pid, "SIGKILL"); } catch { /* sudah mati */ } while (await fetch(RELAY).catch(() => null)) await sleep(100); };

if (await fetch(RELAY).catch(() => null)) throw new Error("Port 8787 sedang dipakai.");
const app = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, SAMPLE_VOICE: "1", NEXT_PUBLIC_SITE_URL: BASE, RELAY_URL: RELAY } });
await Promise.all([up(BASE), startRelay()]);

const spy = ["--init-script", path.resolve("e2e/catat-ws.js")], open = [], users = [];
const tab = (name) => { const b = browser(name, "", spy); open.push(b); return b; };
async function begin(name) {
  const email = `siaran-${name}-${stamp}@example.test`, password = `Sandi1-${stamp}`;
  const { user } = must(await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Uji siaran" } }));
  users.push(user.id);
  must(await db.from("profiles").update({ plan: "pro", plan_since: new Date().toISOString() }).eq("id", user.id).select());
  const event = must(await db.from("events").insert({ owner_id: user.id, title: `Siaran ${name}`, kind: "pidato", speaker_name: "", source_lang: "id", target_lang: "en" }).select("id,code").single());
  const op = tab(`${name}-op`), hp = tab(`${name}-hp`);
  await signIn(op, email, password, "/masuk");
  await op.url("**/dashboard");
  await Promise.all([op.open(`/acara/${event.id}`), hp.open(`/a/${event.code}`)]);
  return { event, op, hp };
}
const start = async ({ op }) => { await op.click("button", "Mulai acara"); await op.url("**/langsung"); };
const count = `document.querySelectorAll("ol li").length`;
const more = async (b, n = 1) => b.until(`${count} >= ${await b.js(count) + n}`);
const onlyRelay = async (b, who) => {
  const seen = await b.js(`window.__ws`);
  equal([seen.some((u) => u.includes(":8787/acara/")), seen.some((u) => u.includes("/realtime/"))], [true, false], `jalur siaran di ${who}`);
};
/** Kejadian jalur siaran yang tercatat untuk admin. */
const relayLogs = async (event) => must(await db.from("system_logs").select("code").eq("event_id", event.id).like("code", "relay.%").order("at")).map((l) => l.code);
const logged = async (event, wanted, what) => {
  for (let i = 0; i < 40 && (await relayLogs(event)).length < wanted.length; i++) await sleep(250);
  equal(await relayLogs(event), wanted, what);
};
const ended = { hp: `document.body.innerText.includes("The event has ended")`, obs: `!document.querySelector(".overlay p")` };
const timed = async (what, limit, ...waits) => {
  const from = Date.now();
  await Promise.all(waits.map((w) => w()));
  const took = (Date.now() - from) / 1000;
  if (took > limit) throw new Error(`${what}: ${took.toFixed(1)} dtk, seharusnya paling lama ${limit} dtk`);
  step(`${what} (${took.toFixed(1)} dtk)`);
};
const same = async (event, hp) => {
  await sleep(1500);
  const rows = must(await db.from("segments").select("target_text").eq("event_id", event.id).order("seq")).map((r) => r.target_text);
  const seen = await hp.js(`[...document.querySelectorAll("ol li")].map((e) => e.firstChild.textContent)`);
  equal(seen, rows.slice(0, seen.length), "teks di ponsel sama dengan yang tersimpan");
  if (rows.length - seen.length > 1) throw new Error(`ponsel tertinggal: ${seen.length} dari ${rows.length}`);
};

/** Semua layar, jeda, operator tanpa internet, dan tombol Akhiri. */
async function main() {
  const run = await begin("utama"), { event, op, hp } = run, led = tab("utama-led"), obs = tab("utama-obs");
  await Promise.all([led.open(`/a/${event.code}/layar?bahasa=en`), obs.open(`/a/${event.code}/siaran?bahasa=en`)]);
  await hp.text("The event will start soon");
  await start(run);
  await timed("acara mulai, teks tampil di semua layar", 12, () => hp.until(`${count} >= 1`), () => led.until(`document.querySelector(".led-text .cur")?.textContent.length > 5 && !document.querySelector("[role=status]")`), () => obs.until(`document.querySelector(".overlay p")?.textContent.length > 5`));
  await hp.until(`document.querySelector(".view-now")`);
  for (const [who, b] of Object.entries({ operator: op, ponsel: hp, "layar LED": led, "video siaran": obs })) await onlyRelay(b, who);

  await op.click("button", "Jeda");
  await op.until(`[...document.querySelectorAll("button")].some((b) => b.textContent.includes("Lanjutkan"))`);
  await timed("jeda sampai ke semua layar", 2, () => hp.text("Captions are paused"), () => led.text("Captions are paused"), () => obs.until(ended.obs));
  await op.click("button", "Lanjutkan");
  await more(hp);

  const before = await hp.js(count);
  await op.ab("set", "offline", "on");
  await sleep(15_000);
  await op.ab("set", "offline", "off");
  await timed("operator 15 dtk tanpa internet, kalimatnya menyusul", 20, () => hp.until(`${count} >= ${before + 3}`));
  await same(event, hp);
  await hp.until(`document.querySelector(".view-now")`);

  await op.click("button", "Akhiri acara");
  await op.click("button", "Ya, akhiri acara");
  await op.url("**/transkrip");
  await timed("Akhiri acara menghentikan semua layar", 2, () => hp.until(ended.hp), () => led.text("The event has ended. Thank you."), () => obs.until(ended.obs));
  equal(await hp.js(count), 0, "teks tersisa di ponsel");
  await logged(event, ["relay.up"], "internet operator yang putus tidak dicatat sebagai gangguan perantara");
}

/** Lama tanpa teks, lalu acara ditutup server karena laptop operator hilang. */
async function quiet() {
  const run = await begin("sepi"), { event, op, hp } = run;
  await start(run);
  await hp.until(`${count} >= 1`);
  await op.click("button", "Jeda");
  await hp.text("Captions are paused");
  const sockets = await hp.js(`window.__ws.length`);
  await sleep(65_000);
  equal(await hp.js(`window.__ws.length`), sockets, "sambungan ponsel bertahan selama sepi");
  await op.click("button", "Lanjutkan");
  await timed("teks jalan lagi setelah 65 dtk sepi", 12, () => more(hp));
  await op.close();
  must(await db.from("events").update({ last_activity_at: new Date(Date.now() - 31 * 60_000).toISOString() }).eq("id", event.id).select());
  must(await db.rpc("close_idle_events"));
  await timed("selesai otomatis sampai ke ponsel", 13, () => hp.until(ended.hp));
}

/** Perantara mati di tengah acara, lalu menyala lagi. */
async function outage() {
  const run = await begin("mati"), { event, op, hp } = run;
  await start(run);
  await hp.until(`${count} >= 1`);
  await stopRelay();
  await hp.text("Connection lost");
  step("perantara mati, ponsel memberi tahu");
  const before = await hp.js(count);
  const late = `${count} >= ${before + 3}`; // pengecekan berkala jalan tiap 30 sampai 35 dtk, lebih lama dari satu kali tunggu
  await hp.until(late).catch(() => hp.until(late));
  step("tanpa perantara, teks tetap masuk lewat pengecekan berkala");
  equal(await op.js(`document.querySelectorAll(".lines .line").length > ${before}`), true, "layar operator tetap jalan");
  await logged(event, ["relay.up", "relay.down"], "perantara mati tercatat sekali");
  await startRelay();
  const back = await hp.js(`window.__ws.length`);
  await hp.until(`window.__ws.length > ${back} || document.querySelector(".view-now")`);
  await hp.until(`document.querySelector(".view-now")`);
  await same(event, hp);
  await logged(event, ["relay.up", "relay.down", "relay.up"], "perantara menyala lagi tercatat");
  await op.open(`/acara/${event.id}/langsung`);
  await logged(event, ["relay.up", "relay.down", "relay.up", "relay.up"], "halaman yang dimuat ulang mencatat jalurnya tersambung");
  step("perantara menyala lagi, kata demi kata kembali dan tidak ada yang hilang");
}

let failed;
try {
  const only = process.argv[2]; // satu bagian saja: utama, sepi, atau mati
  await Promise.all([(!only || only === "utama") && main(), (!only || only === "sepi") && quiet()]);
  if (!only || only === "mati") await outage();
  for (const b of open) {
    const errors = await b.ab("errors").catch(() => "");
    equal(/No page errors|^$/i.test(errors) ? "" : errors, "", "kesalahan JavaScript");
  }
  step("LULUS semua");
} catch (e) {
  failed = e;
  await Promise.all(open.map((b, i) => b.shot(`gagal-siaran-${i}`).catch(() => {})));
} finally {
  await Promise.all(open.map((b) => b.close()));
  await stopRelay();
  app.kill();
  for (const id of users) await db.auth.admin.deleteUser(id);
}
if (failed) {
  console.error(failed.message);
  process.exitCode = 1;
}
