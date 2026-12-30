// Uji banyak penonton. Setiap penonton tiruan memakai jalur yang sama dengan ponsel: siaran langsung dan pengecekan berkala.
// Pemakaian: npm run uji:penonton -- <jumlah> [detik]
// JALUR=cloudflare memakai perantara di folder siaran/, bukan Supabase.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL_)) throw new Error("Hanya untuk Supabase lokal.");
const PEOPLE = Number(process.argv[2] ?? 100), SECONDS = Number(process.argv[3] ?? 75);
const ARRIVE_MS = 20_000, SENTENCE_MS = 4000, INTERIM_MS = Number(process.env.JEDA ?? 400);
const RELAY = process.env.JALUR === "cloudflare" && "ws://127.0.0.1:8787/acara/";
const plain = { auth: { persistSession: false, autoRefreshToken: false } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY, plain), op = createClient(URL_, KEY, plain);
const email = `penonton-${randomUUID().slice(0, 8)}@example.test`, password = "Sandi1-penonton";
const { user } = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
must(await admin.from("profiles").update({ plan: "pro", plan_since: new Date().toISOString() }).eq("id", user.id));
const { session } = must(await op.auth.signInWithPassword({ email, password }));
const event = must(await op.from("events").insert({ title: "Uji banyak penonton", kind: "pidato", speaker_name: "", source_lang: "id", target_lang: "en" }).select("id,code").single());
must(await op.rpc("set_event_status", { p_event: event.id, p_action: "start" }));

const sentAt = new Map(); // nomor kalimat -> waktu dikirim
const people = [];
function join() {
  const db = createClient(URL_, KEY, { auth: { ...plain.auth, storageKey: randomUUID() } });
  const me = { id: randomUUID(), last: 0, delays: [], first: 0, came: Date.now(), interims: 0, drops: 0, errors: 0, status: "", state: "" };
  people.push(me);
  const add = (rows) => {
    for (const { seq } of rows) if (seq > me.last) {
      me.last = seq;
      if (me.first && sentAt.get(seq) > me.first) me.delays.push(Date.now() - sentAt.get(seq));
    }
  };
  let busy = null;
  const sync = () => (busy ??= db.rpc("watch_event", { p_code: event.code, p_viewer: me.id, p_after: me.last, p_screen: false }).then(({ data, error }) => {
    if (error) return void me.errors++;
    me.status = data.status;
    add(data.segments ?? []);
    if (!me.first && data.status === "live") me.first = Date.now();
  }).finally(() => { busy = null; }));
  const segment = ({ payload }) => { if (payload.seq === me.last + 1) add([payload]); else if (payload.seq > me.last) void sync(); };
  const changed = (state) => { if (me.state === "SUBSCRIBED" && state !== "SUBSCRIBED") me.drops++; me.state = state; void sync(); };
  if (RELAY) {
    connect([], ({ event: kind, payload }) => { if (kind === "segment") segment({ payload }); else if (kind === "interim") me.interims++; }, changed);
  } else {
    db.channel(`acara:${event.code}`, { config: { private: true } })
      .on("broadcast", { event: "segment" }, segment)
      .on("broadcast", { event: "interim" }, () => { me.interims++; })
      .subscribe(changed);
  }
  me.beat = setInterval(sync, 30_000 + Math.random() * 5000);
}

/** Menyambung sendiri lagi kalau putus, dengan jeda acak supaya tidak semuanya datang bersamaan. */
function connect(token, receive, changed) {
  let tries = 0;
  const line = { send: () => {} };
  const open = () => {
    const ws = new WebSocket(RELAY + event.code, ["katagonia", ...token]);
    ws.onopen = () => { tries = 0; changed("SUBSCRIBED"); };
    ws.onmessage = ({ data }) => receive(JSON.parse(data));
    // Node hanya memberi kabar "error" saat sambungan ditolak, sedangkan browser selalu memberi "close".
    let gone = false;
    ws.onclose = ws.onerror = () => {
      if (gone) return;
      gone = true;
      changed("CLOSED");
      setTimeout(open, Math.min(8000, 500 * 2 ** tries++) * (0.5 + Math.random()));
    };
    line.send = (message) => { if (ws.readyState === 1) ws.send(JSON.stringify(message)); };
  };
  open();
  return line;
}

let stage;
await new Promise((ok) => {
  const ready = (state) => { if (state === "SUBSCRIBED") ok(); };
  stage = RELAY ? connect([session.access_token], () => {}, ready) : op.channel(`acara:${event.code}`, { config: { private: true } }).subscribe(ready);
});
const arriving = setInterval(() => { for (let i = 0; i < Math.ceil(PEOPLE / (ARRIVE_MS / 100)) && people.length < PEOPLE; i++) join(); }, 100);
let seq = 1, interims = 0, failed = 0;
const talking = setInterval(() => { interims++; void stage.send({ type: "broadcast", event: "interim", payload: { s: "Bapak dan Ibu yang saya hormati, terima", t: "Ladies and gentlemen, thank you", n: seq } }); }, INTERIM_MS);
const speaking = setInterval(async () => {
  const n = seq++;
  sentAt.set(n, Date.now());
  const s = "Terima kasih atas kehadiran Bapak dan Ibu di acara ini.", t = "Thank you for attending this event today.";
  const { data, error } = await op.rpc("add_segment", { p_event: event.id, p_client: randomUUID(), p_source: s, p_target: t, p_duration_ms: 3000 });
  if (error) failed++;
  else if (RELAY) stage.send({ event: "segment", payload: { seq: data, s, t, at: new Date().toISOString() } });
}, SENTENCE_MS);
await sleep(ARRIVE_MS + SECONDS * 1000);
for (const t of [arriving, talking, speaking]) clearInterval(t);
await sleep(3000);

const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? `${(s[Math.min(s.length - 1, Math.floor(s.length * p))] / 1000).toFixed(1)}` : "-"; };
const inside = people.filter((p) => p.first), delays = inside.flatMap((p) => p.delays);
const slow = delays.filter((d) => d > 3000).length;
console.log(`${RELAY ? "Cloudflare" : "Supabase"}: ${PEOPLE} penonton, teks sementara tiap ${INTERIM_MS} ms, ${SECONDS} dtk
  masuk: ${inside.length} | kalimat lengkap: ${people.filter((p) => p.last === seq - 1).length} | tersambung di akhir: ${people.filter((p) => p.state === "SUBSCRIBED").length} | pernah putus: ${people.filter((p) => p.drops).length} (${people.reduce((n, p) => n + p.drops, 0)} kali) | permintaan gagal: ${people.reduce((n, p) => n + p.errors, 0)}
  teks tiba (dtk): tengah ${pct(delays, 0.5)}, 95% ${pct(delays, 0.95)}, 99% ${pct(delays, 0.99)}, terlama ${pct(delays, 1)} | lebih dari 3 dtk: ${(slow / delays.length * 100).toFixed(1)}%
  buka halaman sampai masuk (dtk): 95% ${pct(inside.map((p) => p.first - p.came), 0.95)} | kalimat gagal dikirim: ${failed}, terkirim: ${seq - 1} | teks sementara diterima: ${(people.reduce((n, p) => n + p.interims, 0) / people.length / interims * 100).toFixed(0)}%`);
await op.rpc("set_event_status", { p_event: event.id, p_action: "end" });
await admin.auth.admin.deleteUser(user.id);
process.exit(0);
