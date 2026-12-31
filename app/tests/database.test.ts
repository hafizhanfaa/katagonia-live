import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { act, admin, anon, event, say, setPlan, user, watch } from "./helpers";

type User = Awaited<ReturnType<typeof user>>;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
/** Gambar terkecil yang diterima. Setiap laporan pelanggan wajib membawanya. */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400)]);
const IMAGE = JPEG.toString("base64");
let budi: User;
let sari: User;
beforeAll(async () => { [budi, sari] = await Promise.all([user(), user()]); });

describe("izin", () => {
  it("paket tidak bisa diubah sendiri dari browser", async () => {
    expect((await budi.db.from("profiles").update({ plan: "enterprise" }).eq("id", budi.id)).error?.code).toBe("42501");
    expect((await budi.db.from("plan_limits").update({ seconds_quota: null }).eq("plan", "pro")).error?.code).toBe("42501");
  });

  it("status, kode, dan durasi acara tidak bisa diubah langsung", async () => {
    const e = await event(budi.db);
    for (const change of [{ status: "live" }, { code: "aaaaaaaaaa" }, { active_seconds: 0 }, { owner_id: sari.id }]) {
      expect((await budi.db.from("events").update(change).eq("id", e.id)).error?.code).toBe("42501");
    }
    expect((await budi.db.from("events").delete().eq("id", e.id)).error?.code).toBe("42501");
  });

  it("acara orang lain tidak terlihat dan tidak bisa dijalankan", async () => {
    const e = await event(budi.db);
    expect((await sari.db.from("events").select("id").eq("id", e.id)).data).toEqual([]);
    expect((await act(sari.db, e.id, "start")).error?.message).toBe("not_found");
    expect((await say(sari.db, e.id, "sisipan")).error?.message).toBe("not_found");
    expect((await sari.db.rpc("delete_event", { p_event: e.id })).error?.message).toBe("not_found");
    expect((await sari.db.rpc("event_elapsed", { p_event: e.id })).data).toBeNull();
  });

  it("pengunjung tanpa akun tidak bisa membaca tabel atau memakai fungsi pemilik", async () => {
    const db = anon();
    for (const table of ["profiles", "events", "segments", "questions", "event_viewers", "glossary_terms"]) {
      expect((await db.from(table).select("*")).error?.code, table).toBe("42501");
    }
    const e = await event(budi.db);
    expect((await act(db, e.id, "start")).error?.code).toBe("42501");
    for (const [fn, args] of [["close_event", { p_event: e.id, p_reason: "operator" }], ["usage_of", { p_owner: budi.id }], ["close_idle_events", {}]] as const) {
      expect((await db.rpc(fn, args)).error, fn).not.toBeNull();
      expect((await budi.db.rpc(fn, args)).error, fn).not.toBeNull();
    }
  });
});

describe("paket dan jatah", () => {
  it("menolak tanpa paket, terjemahan di Starter, dan dua acara sekaligus", async () => {
    const u = await user(null);
    const translated = await event(u.db);
    expect((await act(u.db, translated.id, "start")).error?.message).toBe("no_plan");
    await setPlan(u.id, "starter");
    expect((await act(u.db, translated.id, "start")).error?.message).toBe("plan_translation");
    expect((await u.db.from("glossary_terms").insert({ term_id: "a", term_en: "b" })).error?.code).toBe("42501");
    const [a, b] = [await event(u.db, null), await event(u.db, null)];
    const results = await Promise.all([act(u.db, a.id, "start"), act(u.db, b.id, "start")]);
    expect(results.map((r) => r.error?.message ?? "ok").sort()).toEqual(["ok", "other_live"]);
  });

  it("menolak acara baru saat jatah habis, dan menghapus transkrip tidak mengembalikan jatah", async () => {
    const u = await user("starter");
    const e = await event(u.db, null);
    await act(u.db, e.id, "start");
    await say(u.db, e.id, "Halo", null);
    await admin.from("events").update({ running_since: ago(181) }).eq("id", e.id);
    // Jatah lewat di tengah acara: teks tetap diterima.
    expect((await say(u.db, e.id, "Masih jalan", null)).error).toBeNull();
    await act(u.db, e.id, "end");
    expect((await u.db.rpc("delete_event", { p_event: e.id })).error).toBeNull();
    expect((await u.db.from("events").select("id")).data).toEqual([]);
    expect((await admin.from("segments").select("seq").eq("event_id", e.id)).data).toEqual([]);
    const next = await event(u.db, null);
    expect((await act(u.db, next.id, "start")).error?.message).toBe("quota");
  });

  it("paket per acara hanya untuk satu acara", async () => {
    const u = await user("per_acara");
    const first = await event(u.db);
    await act(u.db, first.id, "start");
    await act(u.db, first.id, "end");
    expect((await act(u.db, (await event(u.db)).id, "start")).error?.message).toBe("quota");
  });

  it("jeda tidak bisa dipakai untuk mengirim teks tanpa memotong jatah", async () => {
    const u = await user();
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    await admin.from("events").update({ running_since: new Date(Date.now() - 30_000).toISOString() }).eq("id", e.id);
    await act(u.db, e.id, "pause");
    // 30 detik berjalan: 2000 + 40 x 30 = 3200 huruf boleh menyusul.
    expect((await say(u.db, e.id, "a".repeat(1900))).error).toBeNull();
    expect((await say(u.db, e.id, "b".repeat(1200))).error).toBeNull();
    expect((await say(u.db, e.id, "c".repeat(200))).error?.message).toBe("wrong_status");
    await act(u.db, e.id, "resume");
    expect((await say(u.db, e.id, "c".repeat(200))).error).toBeNull();
  });

  it("membatasi 100 draf per akun, juga kalau dikirim sekaligus", async () => {
    const u = await user();
    const drafts = (n: number) => Array.from({ length: n }, () => ({ title: "Draf tes", kind: "pidato", source_lang: "id" }));
    expect((await u.db.from("events").insert(drafts(101))).error?.message).toBe("draft_limit");
    expect((await u.db.from("events").insert(drafts(99))).error).toBeNull();
    const both = await Promise.all([u.db.from("events").insert(drafts(1)), u.db.from("events").insert(drafts(1))]);
    expect(both.map((r) => r.error?.message ?? "ok").sort()).toEqual(["draft_limit", "ok"]);
  });

  it("jeda tidak memotong jatah", async () => {
    const u = await user();
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    await admin.from("events").update({ running_since: ago(10) }).eq("id", e.id);
    await act(u.db, e.id, "pause");
    await admin.from("events").update({ last_activity_at: ago(60) }).eq("id", e.id);
    await act(u.db, e.id, "resume");
    const { data } = await u.db.rpc("event_elapsed", { p_event: e.id });
    expect(data).toBeGreaterThanOrEqual(600);
    expect(data).toBeLessThan(605);
  });
});

describe("teks dan penonton", () => {
  it("kiriman ulang tidak dobel, urutan terjaga, penonton bisa mengejar", async () => {
    const u = await user();
    const e = await event(u.db);
    expect((await watch(e.code)).status).toBe("draft");
    await act(u.db, e.id, "start");
    const id = randomUUID();
    await say(u.db, e.id, "Satu", "One", id);
    expect((await say(u.db, e.id, "Satu", "One", id)).data).toBe(1);
    await say(u.db, e.id, "Dua", "Two");
    const all = await watch(e.code);
    expect(all.segments.map((s: { t: string }) => s.t)).toEqual(["One", "Two"]);
    expect((await watch(e.code, randomUUID(), 1)).segments).toHaveLength(1);
  });

  it("setelah diakhiri, teks tertutup untuk penonton tetapi ada untuk pemilik", async () => {
    const u = await user();
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    await say(u.db, e.id, "Rahasia");
    await act(u.db, e.id, "end");
    expect(await watch(e.code)).toEqual({ status: "ended" });
    expect((await say(u.db, e.id, "Telat")).error?.message).toBe("wrong_status");
    expect((await act(u.db, e.id, "resume")).error?.message).toBe("wrong_status");
    expect((await u.db.from("segments").select("source_text").eq("event_id", e.id)).data).toEqual([{ source_text: "Rahasia" }]);
  });

  it("menolak penonton baru saat penuh, tetapi tidak mengeluarkan yang sudah masuk", async () => {
    const u = await user("starter");
    const e = await event(u.db, null);
    await act(u.db, e.id, "start");
    const inside = randomUUID();
    await watch(e.code, inside);
    await admin.from("event_viewers").insert(Array.from({ length: 99 }, () => ({ event_id: e.id, viewer_id: randomUUID() })));
    expect((await watch(e.code)).status).toBe("full");
    expect((await watch(e.code, inside)).status).toBe("live");
    expect((await watch(e.code, randomUUID(), 0, true)).status).toBe("live");
    expect((await u.db.rpc("count_viewers", { p_event: e.id })).data).toBe(100);
  });

  it("satu jaringan tidak bisa membuat acara penuh untuk orang dari jaringan lain", async () => {
    const u = await user("starter");
    const e = await event(u.db, null);
    await act(u.db, e.id, "start");
    const from = async (ip: string, viewer = randomUUID()) => {
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false }, global: { headers: { "cf-connecting-ip": ip } } });
      return (await db.rpc("watch_event", { p_code: e.code, p_viewer: viewer, p_after: 0, p_screen: false })).data.status;
    };
    const crowd = (ip: string, count: number) => Promise.all(Array.from({ length: count }, () => from(ip)));
    await crowd("203.0.113.5", 100);
    expect(await from("203.0.113.5")).toBe("full");
    // Gedungnya tetap muat sampai batas paket, lalu jumlah sebenarnya berhenti di dua kali batas.
    expect((await crowd("198.51.100.7", 100)).every((s) => s === "live")).toBe(true);
    expect(await from("198.51.100.7")).toBe("full");
    expect(await from("192.0.2.9")).toBe("full");
    const { data } = await admin.from("event_viewers").select("network").eq("event_id", e.id);
    expect(new Set(data!.map((v) => v.network)).size).toBe(2);
    expect(JSON.stringify(data)).not.toContain("203.0.113.5");
  });

  it("menganggap alamat IPv6 satu rumah sebagai satu jaringan, dan tidak gagal karena alamat yang aneh", () => {
    const hash = (ip: string) => execFileSync("docker", ["exec", "supabase_db_katagonia-live", "psql", "-U", "postgres", "-At",
      "-c", `select set_config('request.headers', '{"cf-connecting-ip":"${ip}"}', false)`,
      "-c", "select coalesce(public.viewer_network('00000000-0000-0000-0000-000000000000'), 'kosong')"]).toString().trim().split("\n").at(-1);
    expect(hash("2001:db8:1:200::1")).toBe(hash("2001:db8:1:2ff::9"));
    expect(hash("2001:db8:1:200::1")).not.toBe(hash("2001:db8:1:300::1"));
    expect(hash("bukan alamat")).toBe("kosong");
  });

  it("membatasi pertanyaan", async () => {
    const u = await user();
    const e = await event(u.db);
    const viewer = randomUUID();
    const ask = async (body: string) =>
      (await anon().rpc("ask_question", { p_code: e.code, p_viewer: viewer, p_body: body, p_name: "", p_lang: "id" })).data;
    expect(await ask("Belum mulai?")).toBe("ended");
    await act(u.db, e.id, "start");
    expect(await ask("x")).toBe("invalid");
    expect(await ask("Kapan istirahat?")).toBe("ok");
    expect(await ask("Lagi?")).toBe("too_fast");
    expect((await sari.db.from("questions").select("id").eq("event_id", e.id)).data).toEqual([]);
  });

  it("menolak kata kasar dan tautan dari penonton, tanpa menolak kalimat wajar", async () => {
    const e = await event(budi.db);
    await act(budi.db, e.id, "start");
    const ask = async (body: string, name = "") =>
      (await anon().rpc("ask_question", { p_code: e.code, p_viewer: randomUUID(), p_body: body, p_name: name, p_lang: "id" })).data;
    const all = async (list: string[], answer: string) => expect(await Promise.all(list.map(async (x) => [x, await ask(x)]))).toEqual(list.map((x) => [x, answer]));
    await all(["Panitianya goblok!", "g0bl0knya", "k o n t o l", "k.o.n.t.o.l", "k*ntol", "KOOONTOL", "Ｋｏｎｔｏｌ", "kon\u200btol", "f**k this", "ANJING!!!", "dasar babi", "monyet kau"], "rude");
    await all(["Buka https://contoh.test", "cek www.contoh.test", "wa.me/628123"], "link");
    await all(["Apakah vaksin anjing gratis?", "Cacar monyet menular lewat apa?", "Berapa premi asuransi?", "Ass. wr. wb. izin bertanya", "Apa bahaya bakteri E. coli?", "Apakah sertifikasi ITIL diakui?",
      "Pendidikan seks untuk remaja?", "Niger dan Nigeria?", "Materinya di kemkes.go.id ya?", "Yang *penting* apa?"], "ok");
    expect(await ask("Kapan istirahat?", "Bangsat")).toBe("rude");
    const tell = async (body: string) => (await anon().rpc("send_viewer_report", { p_code: e.code, p_viewer: randomUUID(), p_body: body, p_browser: "" })).data;
    expect(await Promise.all([tell("Teksnya macet, tolol"), tell("Lihat https://contoh.test"), tell("Teksnya macet di layar.")])).toEqual(["rude", "link", "ok"]);
    expect((await admin.from("reports").select("body").eq("event_id", e.id)).data).toEqual([{ body: "Teksnya macet di layar." }]);
    expect((await anon().rpc("check_words", { p_text: "halo" })).error?.code).toBe("42501");
  });
});

describe("satu operator", () => {
  it("laptop kedua harus mengambil alih dulu, lalu teks laptop pertama ditolak", async () => {
    const u = await user();
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    const [first, second] = [randomUUID(), randomUUID()];
    const claim = (operator: string, force = false, db = u.db) => db.rpc("claim_event", { p_event: e.id, p_operator: operator, p_force: force });
    expect((await claim(first)).data).toBe(true);
    expect((await claim(first)).data).toBe(true);
    expect((await say(u.db, e.id, "Satu", "One", randomUUID(), first)).data).toBe(1);
    expect((await claim(second)).data).toBe(false);
    expect((await say(u.db, e.id, "Dobel", "Twice", randomUUID(), second)).error?.message).toBe("not_operator");
    expect((await claim(second, true)).data).toBe(true);
    expect((await say(u.db, e.id, "Dobel", "Twice", randomUUID(), first)).error?.message).toBe("not_operator");
    expect((await say(u.db, e.id, "Dua", "Two", randomUUID(), second)).data).toBe(2);
    expect((await say(u.db, e.id, "Versi lama", "Old page")).data).toBe(3);
    // Laptop yang sudah lama tidak terlihat tidak menghalangi.
    await admin.from("events").update({ operator_seen_at: ago(2) }).eq("id", e.id);
    expect((await claim(first)).data).toBe(true);
    // Hanya pemilik.
    expect((await claim(second, true, sari.db)).error?.message).toBe("not_found");
    expect((await claim(second, true, anon())).error?.code).toBe("42501");
    expect((await anon().rpc("add_segment", { p_event: e.id, p_client: randomUUID(), p_source: "x", p_target: "x", p_duration_ms: 1 })).error?.code).toBe("42501");
  });
});

describe("acara yang ditinggal", () => {
  it("ditutup setelah 30 menit tanpa teks, kecuali sedang dijeda", async () => {
    const [a, b] = await Promise.all([user(), user()]);
    const [quiet, paused] = [await event(a.db), await event(b.db)];
    await act(a.db, quiet.id, "start");
    await act(b.db, paused.id, "start");
    await act(b.db, paused.id, "pause");
    await admin.from("events").update({ last_activity_at: ago(31) }).in("id", [quiet.id, paused.id]);
    await admin.rpc("close_idle_events");
    const status = async (id: string) => (await admin.from("events").select("status,end_reason").eq("id", id).single()).data;
    expect(await status(quiet.id)).toEqual({ status: "ended", end_reason: "idle" });
    expect(await status(paused.id)).toEqual({ status: "paused", end_reason: null });
  });
  it("tugas otomatis terpasang", () => {
    const out = execFileSync("docker", ["exec", "supabase_db_katagonia-live", "psql", "-U", "postgres", "-Atc", "select jobname, schedule, active from cron.job order by jobname"]).toString();
    expect(out.trim()).toBe("hapus-catatan-lama|17 20 * * *|t\ntutup-acara-ditinggal|* * * * *|t");
  });
});

describe("laporan dan catatan sistem", () => {
  const report = (u: User, body = "Terjemahan berhenti di tengah pidato.", eventId?: string) =>
    u.db.rpc("send_report", { p_body: body, p_page: "/acara/[id]/langsung", p_browser: "Chrome 140, Windows", p_event: eventId, p_image: IMAGE });
  const log = (u: User, code: string, detail?: string, more = {}) => u.db.rpc("write_log", { p_code: code, p_detail: detail, ...more });
  const logsOf = async (u: User) => (await admin.from("system_logs").select("at,event_id,code,detail").eq("owner_id", u.id).order("id")).data!;

  it("pelanggan tidak bisa menjadi admin, membaca, atau mengubah", async () => {
    const u = await user();
    expect((await u.db.from("profiles").update({ is_admin: true }).eq("id", u.id)).error?.code).toBe("42501");
    expect((await u.db.rpc("is_admin")).data).toBe(false);
    const { data: id } = await report(u);
    await log(u, "net.offline");
    for (const table of ["reports", "system_logs"]) {
      expect((await u.db.from(table).select("*")).data).toEqual([]);
      expect((await anon().from(table).select("*")).error?.code).toBe("42501");
    }
    expect((await u.db.from("system_logs").delete().eq("id", id)).error?.code).toBe("42501");
    expect((await anon().from("reports").delete().eq("id", id)).error?.code).toBe("42501");
    expect((await u.db.from("reports").delete().eq("id", id).select("id")).data).toEqual([]);
    expect((await u.db.from("reports").insert({ owner_id: u.id, account_name: "x", body: "Titipan" })).error?.code).toBe("42501");
    expect((await u.db.from("system_logs").insert({ code: "net.offline" })).error?.code).toBe("42501");
    expect((await u.db.from("reports").update({ status: "done" }).eq("id", id).select("id")).data).toEqual([]);
    expect((await admin.from("reports").select("status").eq("id", id).single()).data?.status).toBe("new");
    for (const [fn, args] of [["send_report", { p_body: "Halo semua", p_page: "/", p_browser: "" }], ["write_log", { p_code: "net.offline" }], ["is_admin", {}]] as const) {
      expect((await anon().rpc(fn, args)).error?.code).toBe("42501");
    }
    expect((await u.db.rpc("delete_old_logs")).error?.code).toBe("42501");
  });

  it("admin membaca laporan dan catatan, lalu hanya bisa mengubah statusnya", async () => {
    const [u, boss] = await Promise.all([user(), user()]);
    await admin.from("profiles").update({ is_admin: true }).eq("id", boss.id);
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    await say(u.db, e.id, "Isi pidato rahasia");
    const { data: id } = await report(u, "Teksnya macet.", e.id);
    expect((await boss.db.from("reports").select("account_name,event_id,page,status").eq("id", id).single()).data)
      .toEqual({ account_name: "Tes", event_id: e.id, page: "/acara/[id]/langsung", status: "new" });
    expect((await boss.db.from("system_logs").select("code").eq("owner_id", u.id)).data).toEqual([{ code: "event.started" }]);
    expect((await boss.db.from("reports").update({ status: "working" }).eq("id", id).select("status")).data).toEqual([{ status: "working" }]);
    expect((await boss.db.from("reports").update({ body: "Diubah isinya" }).eq("id", id)).error?.code).toBe("42501");
    // Admin tetap tidak bisa membuka acara, teks, atau profil pelanggan.
    expect((await boss.db.from("events").select("id").eq("id", e.id)).data).toEqual([]);
    expect((await boss.db.from("segments").select("seq").eq("event_id", e.id)).data).toEqual([]);
    expect((await boss.db.from("profiles").select("id").eq("id", u.id)).data).toEqual([]);
  });

  it("catatan menolak kalimat, email, dan kode milik server", async () => {
    const u = await user();
    const other = await event(sari.db);
    for (const [code, detail] of [["net.offline", "Isi pidato rahasia"], ["net.offline", "nama@contoh.test"], ["Isi pidato", undefined]] as const) {
      expect((await log(u, code, detail)).error).not.toBeNull();
    }
    expect((await log(u, "server.error")).error?.message).toBe("wrong_code");
    expect((await log(u, "event.ended")).error?.message).toBe("wrong_code");
    expect(await logsOf(u)).toEqual([]);
    expect((await log(u, "voice.refused", "402", { p_event: other.id, p_age_ms: 60_000 })).error).toBeNull();
    const [row] = await logsOf(u);
    expect(row).toMatchObject({ code: "voice.refused", detail: "402", event_id: null });
    expect(Date.now() - Date.parse(row.at)).toBeGreaterThan(55_000);
  });

  it("jumlahnya dibatasi, juga kalau waktunya dimundurkan", async () => {
    const u = await user();
    for (let i = 0; i < 5; i++) expect((await report(u)).error).toBeNull();
    expect((await report(u)).error?.message).toBe("report_limit");
    await Promise.all(Array.from({ length: 110 }, () => log(u, "net.offline", undefined, { p_age_ms: 3_600_000 })));
    expect(await logsOf(u)).toHaveLength(100);
    const v = await user();
    expect((await report(v, "x")).error?.code).toBe("23514");
  });

  const withImage = (u: User, image: Buffer | string) => u.db.rpc("send_report", {
    p_body: "Lihat gambarnya.", p_page: "/dashboard", p_browser: "", p_image: typeof image === "string" ? image : image.toString("base64"),
  });

  it("menyimpan nama acara, versi, dan mesin suara, dan membuang isian karangan", async () => {
    const u = await user();
    const e = await event(u.db);
    const other = await event(sari.db);
    const send = async (more: object) => {
      const { data: id } = await u.db.rpc("send_report", { p_body: "Teksnya macet.", p_page: "/", p_browser: "", p_image: IMAGE, ...more });
      return (await admin.from("reports").select("event_id,event_title,version,engine,viewer_id").eq("id", id).single()).data;
    };
    const { data: own } = await admin.from("events").select("title").eq("id", e.id).single();
    expect(await send({ p_event: e.id, p_version: "1.0", p_engine: "soniox" }))
      .toEqual({ event_id: e.id, event_title: own!.title, version: "1.0", engine: "soniox", viewer_id: null });
    expect(await send({ p_event: other.id, p_version: "<b>", p_engine: "karangan" }))
      .toEqual({ event_id: null, event_title: null, version: null, engine: null, viewer_id: null });
  });

  it("gambar hanya terbaca admin, harus JPEG kecil, dan terhapus setelah 30 hari", async () => {
    const [u, boss] = await Promise.all([user(), user()]);
    await admin.from("profiles").update({ is_admin: true }).eq("id", boss.id);
    const { data: id, error } = await withImage(u, JPEG);
    expect(error).toBeNull();
    const read = (db: User["db"]) => db.from("report_images").select("jpeg").eq("report_id", id);
    expect((await read(u.db)).data).toEqual([]);
    expect((await read(anon())).error?.code).toBe("42501");
    expect((await read(boss.db)).data).toEqual([{ jpeg: `\\x${JPEG.toString("hex")}` }]);
    expect((await u.db.from("report_images").insert({ report_id: id, jpeg: "\\xffd8ff" })).error?.code).toBe("42501");
    for (const bad of [Buffer.from("<svg onload=alert(1)>"), Buffer.concat([JPEG, Buffer.alloc(500_000)]), "bukan base64 !!", "A".repeat(700_004)]) {
      expect((await withImage(u, bad)).error?.message).toBe("image_invalid");
    }
    for (const none of ["", undefined]) {
      expect((await u.db.rpc("send_report", { p_body: "Tanpa gambar.", p_page: "/", p_browser: "", p_image: none })).error?.message).toBe("image_required");
    }
    expect((await admin.from("reports").select("id").eq("owner_id", u.id)).data).toEqual([{ id }]); // yang ditolak tidak tersimpan separuh
    await admin.from("report_images").update({ created_at: ago(31 * 24 * 60) }).eq("report_id", id);
    await admin.rpc("delete_old_logs");
    expect((await read(boss.db)).data).toEqual([]);
    expect((await admin.from("reports").select("id").eq("id", id)).data).toHaveLength(1);
  });

  it("menyimpan 20 gambar terbaru per akun tanpa pernah menolak laporan", async () => {
    const [u, other] = await Promise.all([user(), user()]);
    const { data: kept } = await withImage(other, JPEG);
    const ids: number[] = [];
    for (let i = 0; i < 22; i++) {
      if (i % 5 === 0) await admin.from("reports").update({ created_at: ago(120) }).eq("owner_id", u.id); // batas 5 laporan per jam
      const { data, error } = await withImage(u, JPEG);
      expect(error).toBeNull();
      ids.push(data as number);
    }
    const left = (await admin.from("report_images").select("report_id").in("report_id", [...ids, kept]).order("report_id")).data!.map((i) => i.report_id);
    expect(left).toEqual([kept, ...ids.slice(2)]);
    expect((await admin.from("reports").select("id").eq("owner_id", u.id)).data).toHaveLength(22);
  });

  it("admin mencari laporan dari isi, acara, akun, atau nomor, dan pelanggan tidak mendapat apa pun", async () => {
    const [u, boss] = await Promise.all([user(), user()]);
    await admin.from("profiles").update({ is_admin: true }).eq("id", boss.id);
    const word = randomUUID().slice(0, 8);
    await admin.from("profiles").update({ name: `Panitia ${word}` }).eq("id", u.id);
    const e = await event(u.db);
    const [{ data: first }, { data: second }] = [await report(u, `Macet 50% kode_${word}`, e.id), await report(u, "Layar proyektor gelap.")];
    await admin.from("reports").update({ status: "done" }).eq("id", second);
    const find = async (q: string, db = boss.db) => {
      const { data } = await db.rpc("search_reports", { p_query: q }).select("id,report_images(report_id)");
      return (data as unknown as { id: number }[]).map((r) => r.id);
    };
    expect(await find(`KODE_${word}`)).toEqual([first]);
    expect(await find(`50% kode_${word}`)).toEqual([first]);
    expect(await find(`kode%${word}`)).toEqual([]);
    expect(await find(`panitia ${word}`)).toEqual([second, first]); // status selesai ikut ditemukan
    for (const q of [`${second}`, `#${second}`, `Nomor ${second}`, `number ${second}`, `no. ${second}`, `00${second}`]) expect(await find(q)).toContain(second);
    expect(await find("9".repeat(100))).toEqual([]);
    expect(await find(word, u.db)).toEqual([]);
    expect((await anon().rpc("search_reports", { p_query: word })).error?.code).toBe("42501");
  });

  it("admin menghapus laporan beserta gambarnya", async () => {
    const [u, boss] = await Promise.all([user(), user()]);
    await admin.from("profiles").update({ is_admin: true }).eq("id", boss.id);
    const [{ data: id }, { data: kept }] = [await withImage(u, JPEG), await withImage(u, JPEG)];
    expect((await boss.db.from("reports").delete().eq("id", id).select("id")).data).toEqual([{ id }]);
    expect((await admin.from("report_images").select("report_id").in("report_id", [id, kept])).data).toEqual([{ report_id: kept }]);
    expect((await admin.from("reports").select("id").eq("owner_id", u.id)).data).toEqual([{ id: kept }]);
  });

  it("penonton melapor tanpa akun, dengan batas, dan tidak menghabiskan jatah pemilik acara", async () => {
    const u = await user();
    const e = await event(u.db);
    const tell = async (viewer: string, body = "Teksnya tidak bergerak.", code = e.code) =>
      (await anon().rpc("send_viewer_report", { p_code: code, p_viewer: viewer, p_body: body, p_browser: "Safari 26, iPhone" })).data;
    const viewer = crypto.randomUUID();
    expect(await tell(viewer)).toBe("ok");
    expect(await tell(viewer)).toBe("too_fast");
    expect(await tell(crypto.randomUUID(), "x")).toBe("invalid");
    expect(await tell(crypto.randomUUID(), undefined, "tidakada00")).toBe("ended");
    const answers = await Promise.all(Array.from({ length: 24 }, () => tell(crypto.randomUUID())));
    expect(answers.filter((a) => a === "ok")).toHaveLength(19);
    expect((await admin.from("reports").select("owner_id,event_id,page,viewer_id").eq("viewer_id", viewer).single()).data)
      .toEqual({ owner_id: u.id, event_id: e.id, page: "/a/[code]", viewer_id: viewer });
    expect((await report(u)).error).toBeNull();
    await act(u.db, e.id, "start");
    await act(u.db, e.id, "end");
    expect(await tell(crypto.randomUUID())).toBe("ended");
  });

  it("catatan dari orang luar tidak menghabiskan jatah operator", async () => {
    const u = await user();
    const e = await event(u.db);
    const outside = (code: string, eventCode?: string) => anon().rpc("write_public_log", { p_code: code, p_detail: "TypeError", p_event_code: eventCode });
    for (const code of ["net.offline", "server.error", "event.ended", "viewer.karangan", "auth.karangan"]) expect((await outside(code, e.code)).error?.message).toBe("wrong_code");
    expect((await outside("viewer.broken", "tidakada00")).error).toBeNull();
    await Promise.all(Array.from({ length: 30 }, () => outside("viewer.script_error", e.code)));
    expect(await logsOf(u)).toHaveLength(20);
    await Promise.all(Array.from({ length: 85 }, () => log(u, "voice.listening")));
    expect((await logsOf(u)).filter((l) => l.code === "voice.listening")).toHaveLength(85);
    for (const code of ["auth.login_failed", "viewer.broken"]) expect((await log(u, code)).error?.message).toBe("wrong_code");
  });

  it("mencatat perjalanan acara, dan menghapusnya setelah 30 hari", async () => {
    const u = await user();
    const e = await event(u.db);
    for (const action of ["start", "pause", "resume", "end"]) await act(u.db, e.id, action);
    expect((await logsOf(u)).map((l) => l.code)).toEqual(["event.started", "event.paused", "event.resumed", "event.ended"]);
    await admin.from("system_logs").update({ saved_at: ago(31 * 24 * 60) }).eq("owner_id", u.id).neq("code", "event.ended");
    expect((await admin.rpc("delete_old_logs")).error).toBeNull();
    expect((await logsOf(u)).map((l) => l.code)).toEqual(["event.ended"]);
  });
});

describe("pencarian", () => {
  it("menemukan kata di transkrip sendiri dan memperlakukan % sebagai huruf biasa", async () => {
    const u = await user();
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    await say(u.db, e.id, "Target naik 20% tahun depan", "Up 20%");
    await act(u.db, e.id, "end");
    const find = async (db: User["db"], q: string) => (await db.rpc("search_events", { p_query: q })).data;
    expect(await find(u.db, "20%")).toHaveLength(1);
    expect(await find(u.db, "2%0")).toHaveLength(0);
    expect((await find(sari.db, "20%"))).toHaveLength(0);
  });
});

describe("hapus akun", () => {
  it("tidak menyisakan data di tabel mana pun, dan akun lain tidak tersentuh", async () => {
    const [u, other] = await Promise.all([user(), user()]);
    const kept = await event(other.db);
    const words = `rahasia${randomUUID().replaceAll("-", "")}`;
    const e = await event(u.db);
    await act(u.db, e.id, "start");
    expect((await say(u.db, e.id, words)).error).toBeNull();
    await act(u.db, e.id, "end");
    expect((await u.db.from("glossary_terms").insert({ term_id: words, term_en: "x" })).error).toBeNull();
    expect((await u.db.rpc("send_report", { p_body: words, p_page: "/", p_browser: "", p_image: IMAGE })).error).toBeNull();
    const psql = (q: string) => execFileSync("docker", ["exec", "supabase_db_katagonia-live", "psql", "-U", "postgres", "-Atc", q]).toString().trim();
    // Semua tabel dicari, supaya tabel baru yang lupa disambungkan ke akun langsung ketahuan.
    const find = (needles: string[]) => psql(`
      select string_agg(t, ',' order by t) from (
        select format('%I.%I', n.nspname, c.relname) t from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind = 'r' and n.nspname in ('public', 'auth', 'realtime')
          and (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I r where r::text ~ %L', n.nspname, c.relname, '${needles.join("|")}'), false, true, '')))[1]::text::int > 0
      ) x`);
    const all = [words, u.id, u.email, e.id, e.code];
    expect(find(all)).toMatch(/public\.segments/);
    expect(find(all)).toMatch(/realtime\.messages/);
    expect((await admin.auth.admin.deleteUser(u.id)).error).toBeNull();
    expect(find(all).split(",").filter((t) => t && t !== "auth.audit_log_entries")).toEqual([]);
    expect((await other.db.from("events").select("id")).data).toEqual([{ id: kept.id }]);
  });
});
