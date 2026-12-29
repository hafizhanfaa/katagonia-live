import { afterEach, expect, it } from "vitest";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { act, anon, event, say, user } from "./helpers";

const open: Array<[SupabaseClient, RealtimeChannel]> = [];
afterEach(async () => { await Promise.all(open.splice(0).map(([db, ch]) => db.removeChannel(ch))); });

async function join(db: SupabaseClient, code: string, seen: string[] = []) {
  await db.realtime.setAuth();
  const channel = db.channel(`acara:${code}`, { config: { private: true } });
  open.push([db, channel]);
  for (const name of ["segment", "interim", "status"]) {
    channel.on("broadcast", { event: name }, ({ payload }) => { seen.push(`${name}:${payload.s ?? payload.status}`); });
  }
  const state = await new Promise<string>((resolve) => channel.subscribe((s) => resolve(s)));
  return { channel, seen, state };
}
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 80 && !ok(); i++) await new Promise((r) => setTimeout(r, 50));
  expect(ok()).toBe(true);
};

it("penonton menerima teks, tetapi tidak bisa menyiarkan teks palsu", async () => {
  const u = await user();
  const e = await event(u.db);
  await join(anon(), e.code);
  await new Promise((r) => setTimeout(r, 1500)); // layanan siaran lokal butuh waktu saat baru bangun
  const viewer = await join(anon(), e.code);
  expect(viewer.state).toBe("SUBSCRIBED");
  await act(u.db, e.id, "start");
  await until(() => viewer.seen.includes("status:live"));

  const operator = await join(u.db, e.code);
  const intruder = await join(anon(), e.code);
  const stranger = await join((await user()).db, e.code);
  for (const x of [intruder, stranger]) await x.channel.send({ type: "broadcast", event: "interim", payload: { s: "PALSU" } });
  await operator.channel.send({ type: "broadcast", event: "interim", payload: { s: "Halo se" } });
  await say(u.db, e.id, "Halo semua");
  await act(u.db, e.id, "end");
  await until(() => viewer.seen.length >= 4);
  // Potongan kalimat dan kalimat utuh lewat jalur berbeda, jadi urutannya tidak dijamin.
  expect([...viewer.seen].sort()).toEqual(["interim:Halo se", "segment:Halo semua", "status:ended", "status:live"]);

  expect((await join(anon(), e.code)).state).toBe("CHANNEL_ERROR");
});

it("kode yang salah tidak bisa didengarkan", async () => {
  expect((await join(anon(), "zzzzzzzzzz")).state).toBe("CHANNEL_ERROR");
});
