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
let bad = 0;
const check = (name, ok) => { console.log(ok ? "OK   " : "GAGAL", name); if (!ok) bad++; };
try {
  const owner = await account(), other = await account();
  const make = async ({ db }) => must(await db.from("events").insert({ title: "Uji", kind: "pidato", speaker_name: "", source_lang: "id", target_lang: "en" }).select("id,code").single());
  const [a, b] = [await make(owner), await make(other)];
  must(await owner.db.rpc("set_event_status", { p_event: a.id, p_action: "start" }));
  must(await other.db.rpc("set_event_status", { p_event: b.id, p_action: "start" }));
  const [stage, one, two, elsewhere] = [await open(a.code, owner.token), await open(a.code), await open(a.code), await open(b.code)];
  check("operator dan penonton bisa masuk", stage && one && two && elsewhere);
  stage.send("asli"); await sleep(300);
  check("teks operator sampai ke semua penonton", one.got.join() === "asli" && two.got.join() === "asli");
  check("teks tidak bocor ke acara lain", elsewhere.got.length === 0);
  one.send("palsu"); await sleep(300);
  check("penonton tidak bisa mengirim teks", two.got.length === 1 && stage.got.length === 0);
  check("akun lain ditolak sebagai operator", await open(a.code, other.token) === null);
  check("token palsu ditolak", await open(a.code, "palsu.palsu.palsu") === null);
  check("kode yang tidak ada ditolak", await open("tidak-ada-kode") === null);
  must(await owner.db.rpc("set_event_status", { p_event: a.id, p_action: "end" }));
  check("acara selesai: penonton baru ditolak", await open(a.code) === null);
  check("acara selesai: operator baru ditolak", await open(a.code, owner.token) === null);
} finally { for (const id of users) await admin.auth.admin.deleteUser(id); }
process.exit(bad ? 1 : 0);
