import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_SPEECH, SampleEngine } from "@/lib/engine/sample";
import { authMessage, emailRule, nameRule, newPasswordRule, passwordScore } from "@/lib/auth-rules";
import { clock, dateText, duration, srtTime, timeText, zoneName } from "@/lib/format";
import { UI } from "@/lib/ui";
import { SendQueue } from "@/lib/send-queue";
import { srt } from "@/lib/srt";

afterEach(() => vi.useRealTimers());

describe("format", () => {
  it("menulis jam dan durasi", () => {
    expect(clock(3725)).toBe("01:02:05");
    expect(duration(0, "id")).toBe("0 menit");
    expect(duration(61, "id")).toBe("2 menit");
    expect(duration(7200, "id")).toBe("2 jam");
    expect(duration(7260, "id")).toBe("2 jam 1 menit");
    expect([duration(0, "en"), duration(60, "en"), duration(7260, "en")]).toEqual(["0 minutes", "1 minute", "2 hours 1 minute"]);
    expect(srtTime(62_345)).toBe("00:01:02,345");
  });
  it("menulis jam menurut zona waktu perangkat", () => {
    const at = "2026-12-30T18:30:00Z";
    const show = (zone: string) => [dateText(at, "id", zone), timeText(at, "id", zone), zoneName(zone)];
    expect(show("Asia/Jakarta")).toEqual(["31 Des 2026", "01.30", "WIB"]);
    expect(show("Asia/Makassar")).toEqual(["31 Des 2026", "02.30", "WITA"]);
    expect(show("Asia/Jayapura")).toEqual(["31 Des 2026", "03.30", "WIT"]);
    expect(show("Europe/London")[1]).toBe("18.30");
  });
});

it("kedua bahasa aplikasi punya tulisan yang sama lengkapnya", () => {
  const keys = (value: unknown, at = ""): string[] =>
    value !== null && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [value === "" ? `${at} kosong` : at];
  expect(keys(UI.en)).toEqual(keys(UI.id));
});

describe("isian akun", () => {
  it("memakai aturan yang sama dengan Supabase", () => {
    expect([nameRule(" "), nameRule("A"), nameRule("Budi")]).toEqual(["required", "name", null]);
    expect([emailRule(""), emailRule("a@b"), emailRule("a@b.id")]).toEqual(["required", "email", null]);
    expect(["", "Pen-1", "Tanpa-Angka", "sandi123", "Sandi1234", "Sandi123€", "aA1-".repeat(19), "Sandi-12"].map(newPasswordRule)).toEqual(["required", "password", "password", "password", "password", "password", "passwordLong", null]);
    expect(["abc", "sandi123", "Sandi-12", "Sandi-12345", "Sandi-Kuat-2026"].map(passwordScore)).toEqual([0, 1, 2, 3, 4]);
    expect([authMessage({ code: "current_password_required" }), authMessage({ code: "current_password_invalid" })]).toEqual(["wrongCurrent", "wrongCurrent"]);
    expect([authMessage({ status: 429 }), authMessage({ code: "invalid_credentials" }), authMessage({})]).toEqual(["rateLimited", "wrong", "server"]);
  });
});

describe("srt", () => {
  const seg = (seq: number, start_ms: number, end_ms: number, target_text: string | null = "x") =>
    ({ seq, start_ms, end_ms, source_text: `asli ${seq}`, target_text, created_at: "" });
  it("tidak menumpuk waktu dan melewati terjemahan kosong", () => {
    const out = srt([seg(1, 0, 3000), seg(2, 2000, 5000), seg(3, 5000, 6000, null)], false);
    expect(out).toBe("1\r\n00:00:00,000 --> 00:00:03,000\r\nx\r\n\r\n2\r\n00:00:03,000 --> 00:00:05,000\r\nx\r\n");
    expect(srt([seg(3, 0, 1000, null)], true)).toContain("asli 3");
  });
});

describe("antrean kirim", () => {
  it("menjaga urutan dan mengulang saat gagal", async () => {
    const sent: number[] = [];
    let fails = 2;
    const q = new SendQueue<number>(async (n) => {
      if (n === 2 && fails-- > 0) throw new Error("offline");
      sent.push(n);
      return "ok";
    }, undefined, 1);
    [1, 2, 3].forEach((n) => q.push(n));
    expect(await q.drained(1000)).toBe(true);
    expect(sent).toEqual([1, 2, 3]);
  });
  it("tetap melapor terputus sampai ada yang benar-benar terkirim", async () => {
    let online = false;
    const reports: boolean[] = [];
    const q = new SendQueue<number>(async () => (online ? "ok" : "retry"), (_, failing) => reports.push(failing), 5);
    q.push(1);
    await new Promise((r) => setTimeout(r, 12));
    reports.length = 0;
    q.push(2);
    expect(reports).toEqual([true]);
    online = true;
    expect(await q.drained(1000)).toBe(true);
    expect(reports.at(-1)).toBe(false);
  });
  it("melapor kalau belum terkirim sampai batas waktu", async () => {
    const q = new SendQueue<number>(async () => "retry", undefined, 5);
    q.push(1);
    expect(await q.drained(30)).toBe(false);
  });
});

describe("mesin contoh", () => {
  it("menyelesaikan kalimat terakhir saat dihentikan", async () => {
    vi.useFakeTimers();
    const interim: string[] = [];
    const final: Array<{ source: string; target: string | null }> = [];
    const engine = new SampleEngine("id", "en", { onInterim: (c) => interim.push(c.source), onFinal: (c) => final.push(c) });
    engine.start();
    vi.advanceTimersByTime(1500);
    expect(interim.length).toBeGreaterThan(1);
    expect(final).toHaveLength(0);
    await engine.stop();
    expect(final).toEqual([{ source: SAMPLE_SPEECH[0].id, target: SAMPLE_SPEECH[0].en }]);
    vi.advanceTimersByTime(10_000);
    expect(final).toHaveLength(1);
  });
  it("tidak menerjemahkan kalau terjemahan dimatikan", async () => {
    vi.useFakeTimers();
    const targets: Array<string | null> = [];
    const engine = new SampleEngine("en", null, { onInterim: (c) => targets.push(c.target), onFinal: (c) => targets.push(c.target) });
    engine.start();
    vi.advanceTimersByTime(5000);
    await engine.stop();
    expect(new Set(targets)).toEqual(new Set([null]));
  });
});
