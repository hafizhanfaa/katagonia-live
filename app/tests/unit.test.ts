import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_SPEECH, SampleEngine } from "@/lib/engine/sample";
import { authMessage, emailRule, nameRule, newPasswordRule, passwordScore } from "@/lib/auth-rules";
import { browserName } from "@/lib/browser-name";
import { errorCode, logDetail, serverDetail } from "@/lib/log-code";
import { likelyCauses } from "@/lib/cause";
import { errorPlace } from "@/lib/log-error";
import { clock, dateText, duration, srtTime, timeText, zoneName } from "@/lib/format";
import { UI } from "@/lib/ui";
import { relayAddress } from "@/lib/relay";
import { searchText } from "@/lib/search-text";
import { SendQueue } from "@/lib/send-queue";
import { srt } from "@/lib/srt";

afterEach(() => vi.useRealTimers());

describe("laporan masalah", () => {
  const reported = "2026-12-30T14:07:00Z";
  const row = (minute: number, code: string, detail: string | null = null) => ({ at: `2026-12-30T14:${String(minute).padStart(2, "0")}:00Z`, code, detail });
  const found = (...logs: ReturnType<typeof row>[]) => likelyCauses(logs, reported).map((c) => [c.code, c.minutes, c.ongoing]);

  it("menduga penyebabnya, yang belum pulih lebih dulu", () => {
    expect(found(row(0, "event.started"), row(5, "relay.down"))).toEqual([["relay.down", 2, true]]);
    expect(found(row(1, "relay.down"), row(3, "net.offline"), row(4, "net.online"), row(5, "translate.quota"))).toEqual([["translate.quota", 2, true], ["relay.down", 6, true], ["net.offline", 4, false]]);
    expect(found(row(1, "voice.reconnecting"), row(2, "voice.listening"), row(4, "voice.reconnecting"), row(6, "voice.listening"))).toEqual([["voice.reconnecting", 3, false]]);
  });
  it("mendahulukan gangguan operator di atas galat satu ponsel, kecuali penonton yang melapor", () => {
    const logs = [row(1, "net.offline"), row(2, "net.online"), row(5, "viewer.script_error")];
    expect(likelyCauses(logs, reported).map((c) => c.code)).toEqual(["net.offline", "viewer.script_error"]);
    expect(likelyCauses(logs, reported, true).map((c) => c.code)).toEqual(["viewer.script_error", "net.offline"]);
  });
  it("tidak menuduh kejadian yang wajar, dan tidak menyebut satu galat dua kali", () => {
    expect(found(row(0, "event.started"), row(1, "voice.listening"), row(2, "voice.mic_picked"), row(3, "net.online"), row(4, "relay.up"))).toEqual([]);
    expect(found(row(3, "server.error", "123,Error,/dashboard"), row(3, "page.broken", "123"))).toEqual([["server.error", 4, false]]);
  });
  it("setiap kejadian punya arti, dan setiap gangguan punya saran", () => {
    for (const { report } of Object.values(UI)) {
      for (const code of Object.keys(report.logs)) {
        const { length } = likelyCauses([{ ...row(1, code) }], reported);
        if (length && !code.startsWith("auth.")) expect(report.advice, code).toHaveProperty([code]);
      }
    }
  });
  it("mencatat letak galat tanpa pesan, id, atau kode acara", () => {
    const error = Object.assign(new TypeError("Isi pidato rahasia"), { stack: "TypeError: Isi pidato rahasia\n    at x (https://situs.test/_next/static/chunks/0a-b_1.js?dpl=1:12:345)" });
    expect(errorPlace(error, "/acara/0b9f3c52-1111-4222-8333-444455556666/langsung")).toBe("TypeError,/acara/[id]/langsung,0a-b_1.js:12:345");
    expect(errorPlace(error, "/a/9gr6j6997b/layar")).toBe("TypeError,/a/[code]/layar,0a-b_1.js:12:345");
  });
});

describe("relayAddress", () => {
  it("menerima alamat yang benar dan kembali ke Supabase kalau kosong atau salah tulis", () => {
    expect(relayAddress(" https://siaran.contoh.dev/ ")).toBe("wss://siaran.contoh.dev");
    expect(relayAddress("http://127.0.0.1:8787")).toBe("ws://127.0.0.1:8787");
    for (const wrong of [undefined, "", " ", "siaran.contoh.dev", "wss://siaran.contoh.dev", "https://a b", "https://siaran.contoh.dev/acara"]) expect(relayAddress(wrong)).toBe("");
  });
});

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

describe("catatan sistem", () => {
  it("membuang kalimat dan email dari rincian", () => {
    expect(logDetail("1234567@E394")).toBe("1234567");
    expect(logDetail("nama@contoh.test")).toBe("nama");
    expect(logDetail("TypeError")).toBe("TypeError");
    expect(logDetail("")).toBeUndefined();
    expect(errorCode({ code: "P0001", message: "quota" })).toBe("quota");
    expect(errorCode({ code: "23514", message: 'new row violates check, value "Isi pidato"' })).toBe("23514");
    expect(errorCode({ code: "", message: "TypeError: Failed to fetch" })).toBe("offline");
  });
  it("galat server dicatat tanpa pesannya", () => {
    const wrapped = Object.assign(new Error('{"code":"42501","message":"permission denied, Isi pidato"}'), { digest: "306296120" });
    expect(serverDetail(wrapped, "/acara/[id]/langsung")).toBe("306296120,Error,42501,/acara/[id]/langsung");
    expect(serverDetail(new TypeError("Isi pidato"), "/glosarium")).toBe("TypeError,/glosarium");
    expect(serverDetail(null, "")).toBeNull();
  });
  it("mengenali browser dan sistemnya", () => {
    const of = (tail: string) => browserName(`Mozilla/5.0 ${tail}`);
    expect(of("(Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")).toBe("Chrome 140, Windows");
    expect(of("(Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0")).toBe("Edge 140, Windows");
    expect(of("(iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari 18, iOS");
    expect(browserName("")).toBe("");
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
    expect(authMessage({ code: "email_address_not_authorized", status: 400 })).toBe("noEmail");
  });
});

describe("kata pencarian", () => {
  it("membuang huruf kendali dan tidak memotong emoji", () => {
    expect(["  halo\u0000dunia ", "\u0000", undefined, ["a"], "x".repeat(99) + "😀😀"].map(searchText)).toEqual(["halo dunia", "", "", "", "x".repeat(99) + "😀"]);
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
