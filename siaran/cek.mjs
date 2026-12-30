// Memeriksa bahwa penonton tidak bisa mengirim teks dan orang lain tidak bisa menjadi operator.
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const app = new URL("../app/", import.meta.url).pathname;
const { createClient } = createRequire(app)("@supabase/supabase-js");
process.loadEnvFile(`${app}.env.local`);
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, SUPABASE_SECRET_KEY: secret } = process.env;
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error("Hanya untuk Supabase lokal.");
const auth = { auth: { persistSession: false } }, admin = createClient(url, secret, auth);
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const users = [];
async function account() {
  const email = `siaran-${randomUUID().slice(0, 8)}@example.test`, password = "Sandi1-siaran", db = createClient(url, key, auth);
  const { user } = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
  users.push(user.id);
  must(await admin.from("profiles").update({ plan: "pro", plan_since: new Date().toISOString() }).eq("id", user.id));
  return { db, token: must(await db.auth.signInWithPassword({ email, password })).session.access_token };
}
const open = (code, token) => new Promise((done) => {
  const ws = new WebSocket(`ws://127.0.0.1:8787/acara/${code}`, token ? ["katagonia", token] : ["katagonia"]);
  ws.got = [];
  ws.onmessage = ({ data }) => ws.got.push(data);
  ws.onopen = () => done(ws);
  ws.onerror = () => done(null);
});
const last = (ws) => { const { event, payload } = JSON.parse(ws.got.findLast((m) => m.startsWith("{")) ?? "{}"); return event === "status" && payload.status; };
let bad = 0;
const check = (name, ok) => { console.log(ok ? "OK   " : "GAGAL", name); if (!ok) bad++; };
try {
  const owner = await account(), other = await account();
  const make = async ({ db }) => must(await db.from("events").insert({ title: "Uji", kind: "pidato", speaker_name: "", source_lang: "id", target_lang: "en" }).select("id,code").single());
  const [a, b] = [await make(owner), await make(other)];
  must(await owner.db.rpc("set_event_status", { p_event: a.id, p_action: "start" }));
  must(await other.db.rpc("set_event_status", { p_event: b.id, p_action: "start" }));
  const [one, two, stage, elsewhere] = [await open(a.code), await open(a.code), await open(a.code, owner.token), await open(b.code)];
  check("operator dan penonton bisa masuk", stage && one && two && elsewhere);
  await sleep(500);
  check("status dari database diumumkan", last(one) === "live" && last(two) === "live");
  for (const ws of [one, two, stage, elsewhere]) ws.got.length = 0;
  const text = (s) => JSON.stringify({ event: "segment", payload: { seq: 1, s, t: null, at: "" } });
  stage.send(text("asli")); await sleep(300);
  check("teks operator sampai ke semua penonton", one.got.join() === text("asli") && two.got.join() === text("asli"));
  check("teks tidak bocor ke acara lain", elsewhere.got.length === 0);
  for (const wrong of ["asal", "{}", JSON.stringify({ event: "status", payload: { status: "ended" } }), JSON.stringify({ event: "segment", payload: { seq: "1", s: 5 } }), text("x".repeat(30_000))]) stage.send(wrong);
  await sleep(300);
  check("kiriman operator yang bukan teks dibuang, termasuk status buatan", two.got.length === 1);
  one.send("ping"); await sleep(200);
  check("ping dijawab", one.got.at(-1) === "pong");
  one.send(text("palsu")); await sleep(300);
  check("penonton yang mengirim teks diputus dan teksnya tidak sampai", two.got.length === 1 && stage.got.length === 0 && one.readyState === 3);
  check("akun lain ditolak sebagai operator", await open(a.code, other.token) === null);
  check("token palsu ditolak", await open(a.code, "palsu.palsu.palsu") === null);
  check("kode yang tidak ada ditolak", await open("zzzzzzzzzz") === null && await open("tidak-ada-kode") === null);
  must(await owner.db.rpc("set_event_status", { p_event: a.id, p_action: "pause" }));
  stage.send("cek"); await sleep(400);
  check("jeda langsung diumumkan", last(two) === "paused");
  must(await owner.db.rpc("set_event_status", { p_event: a.id, p_action: "end" }));
  stage.send("cek"); await sleep(400);
  check("selesai langsung diumumkan dan semua sambungan ditutup", last(two) === "ended" && two.readyState >= 2 && stage.readyState >= 2);
  must(await other.db.rpc("set_event_status", { p_event: b.id, p_action: "end" }));
  const began = Date.now();
  while (last(elsewhere) !== "ended" && Date.now() - began < 15_000) await sleep(200);
  check(`selesai tanpa kabar dari laptop: diumumkan dalam ${((Date.now() - began) / 1000).toFixed(0)} dtk`, last(elsewhere) === "ended");
  check("acara selesai: penonton baru ditolak", await open(a.code) === null);
  check("acara selesai: operator baru ditolak", await open(a.code, owner.token) === null);
} finally { for (const id of users) await admin.auth.admin.deleteUser(id); }
process.exit(bad ? 1 : 0);
