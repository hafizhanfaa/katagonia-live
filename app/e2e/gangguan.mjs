// Gangguan di tengah acara: kiriman menggantung, halaman dimuat ulang, dan jaringan ponsel lemah. Butuh aplikasi di BASE dengan SAMPLE_VOICE=1.
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { BASE, browser, equal, signIn, stamp, step } from "./alat.mjs";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fake = ["--init-script", path.resolve("e2e/gangguan-tiruan.js")];
const op = browser("gangguan", ",--use-fake-device-for-media-stream,--use-fake-ui-for-media-stream", fake), hp = browser("gangguan-hp", "", fake);
const email = `gangguan-${stamp}@example.test`, password = `Sandi1-${stamp}`;
let failed;
try {
  const { user } = must(await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Uji gangguan" } }));
  must(await db.from("profiles").update({ plan: "pro", plan_since: new Date().toISOString() }).eq("id", user.id).select());
  const add = async (title, more = {}) => must(await db.from("events").insert({ owner_id: user.id, title, kind: "pidato", speaker_name: "", source_lang: "id", target_lang: "en", ...more }).select("id,code").single());
  const now = new Date().toISOString();
  const [draft, live] = await Promise.all([add("Belum dimulai"), add("Sedang berjalan", { status: "live", started_at: now, running_since: now, last_activity_at: now })]);
  must(await db.from("segments").insert(Array.from({ length: 60 }, (_, i) => ({ event_id: live.id, seq: i + 1, client_id: crypto.randomUUID(), source_text: `Kalimat nomor ${i + 1}.`, target_text: `Sentence number ${i + 1}.`, start_ms: i * 1000, end_ms: i * 1000 + 900 }))).select("seq"));
  await signIn(op, email, password, "/masuk");
  await op.url("**/dashboard");

  await op.open(`/acara/${draft.id}`);
  await op.click("button", "Cek mikrofon");
  await op.click("link", "Transkrip");
  await op.url("**/transkrip");
  await op.until(`window.__aliran.length === 1`);
  await sleep(300);
  equal(await op.js(`window.__aliran[0].getTracks().map((t) => t.readyState)`), ["ended"], "mikrofon setelah halamannya ditinggalkan");
  step("mikrofon tidak menyala sendiri setelah halaman ditinggalkan");

  await op.open(`/acara/${live.id}/langsung`);
  await op.until(`document.querySelectorAll(".lines .line").length > 61`);
  const gap = `(() => { const m = document.querySelector(".op-main"); return m.scrollHeight - m.scrollTop - m.clientHeight; })()`;
  equal(await op.js(`${gap} < 260`), true, "layar operator mengikuti teks terbaru setelah dimuat ulang");
  await op.js(`(document.querySelector(".op-main").scrollTo({ top: 0 }), true)`);
  const shown = await op.js(`document.querySelectorAll(".lines .line").length`);
  await op.until(`document.querySelectorAll(".lines .line").length > ${shown}`);
  equal(await op.js(`document.querySelector(".op-main").scrollTop`), 0, "operator yang membaca teks lama tidak ditarik ke bawah");
  step("layar operator mulai dari teks terakhir setelah dimuat ulang");

  const from = Date.now();
  await hp.open(`/a/${live.code}`);
  await hp.until(`document.querySelectorAll(".view-body li").length >= 60`);
  if (Date.now() - from > 12_000) throw new Error(`Teks pertama di ponsel datang setelah ${Date.now() - from} ms`);
  step(`teks muncul di ponsel ${((Date.now() - from) / 1000).toFixed(1)} dtk setelah permintaan pertamanya gagal`);

  await op.js(`(window.__diam = "add_segment", true)`);
  await op.text("Internet terputus");
  await op.js(`(window.__diam = "", true)`);
  await op.until(`!document.querySelector(".op-foot").innerText.includes("Internet terputus")`);
  await op.click("button", "Akhiri");
  await op.js(`([...document.querySelectorAll("dialog[open] button")].at(-1).click(), true)`);
  await op.url("**/transkrip");
  const saved = must(await db.from("segments").select("seq,client_id").eq("event_id", live.id).order("seq"));
  equal(saved.map((s) => s.seq), saved.map((_, i) => i + 1), "urutan kalimat");
  equal(saved.length > 65, true, "kalimat selama gangguan ikut tersimpan");
  step(`kiriman yang menggantung diulang, ${saved.length - 60} kalimat baru tersimpan semua`);
  await db.auth.admin.deleteUser(user.id);
  console.log("GANGGUAN lulus semua");
} catch (e) {
  failed = e;
  await op.shot("gagal-gangguan").catch(() => {});
} finally {
  await Promise.all([op, hp].map((b) => b.close()));
}
if (failed) { console.error(`${BASE}: ${failed.message}`); process.exitCode = 1; }
