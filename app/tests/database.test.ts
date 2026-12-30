import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";
import { act, admin, anon, event, say, setPlan, user, watch } from "./helpers";

type User = Awaited<ReturnType<typeof user>>;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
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
  it("pengecekan otomatis terpasang tiap menit", () => {
    const out = execFileSync("docker", ["exec", "supabase_db_katagonia-live", "psql", "-U", "postgres", "-Atc", "select schedule, active from cron.job"]).toString();
    expect(out.trim()).toBe("* * * * *|t");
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
