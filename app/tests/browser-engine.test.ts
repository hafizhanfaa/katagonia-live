import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrowserEngine } from "@/lib/engine/gratis/browser";
import { ask, decode, QuotaError, split, type Translate } from "@/lib/engine/gratis/mymemory";

class Fake {
  static all: Fake[] = [];
  static silent = false;
  onstart?: () => void; onend?: () => void;
  onerror?: (e: { error: string }) => void;
  onresult?: (e: { results: { isFinal: boolean; 0: { transcript: string } }[] }) => void;
  results: { isFinal: boolean; 0: { transcript: string } }[] = [];
  stopped = false;
  constructor() { Fake.all.push(this); }
  start() { if (!Fake.silent) setTimeout(() => this.onstart?.(), 10); }
  stop() { this.stopped = true; setTimeout(() => this.onend?.(), 10); }
  abort() { this.stopped = true; }
  say(transcript: string, isFinal = true) {
    if (this.results.at(-1)?.isFinal === false) this.results.pop();
    this.results.push({ isFinal, 0: { transcript } });
    this.onresult?.({ results: this.results });
  }
}
const now = () => Fake.all.at(-1)!;
const tick = (ms = 20) => vi.advanceTimersByTimeAsync(ms);

function run(translate: Translate | null) {
  const final: (string | null)[][] = [], states: string[] = [], interim: (string | null)[][] = [];
  const engine = new BrowserEngine("id", translate, {
    onInterim: (c) => interim.push([c.source, c.target]),
    onFinal: (c) => final.push([c.source, c.target]),
    onState: (s) => states.push(s.name),
  });
  engine.start();
  return { engine, final, states, interim };
}
const slow = (ms: Record<string, number>): Translate => (t) => new Promise((done) => setTimeout(() => done(`en ${t}`), ms[t] ?? 100));

beforeEach(() => {
  vi.useFakeTimers();
  Fake.all = [];
  Fake.silent = false;
  vi.stubGlobal("window", { webkitSpeechRecognition: Fake });
  vi.stubGlobal("navigator", { onLine: true, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("mesin gratis di browser", () => {
  it("menyimpan sesuai urutan ucapan walau terjemahan kedua datang lebih dulu", async () => {
    const { final, interim } = run(slow({ Satu: 500, Dua: 50 }));
    await tick();
    now().say("satu");
    now().say("dua");
    now().say("tig", false);
    expect(interim.at(-1)).toEqual(["Satu Dua Tig", ""]);
    await tick(200);
    expect(final).toEqual([]);
    await tick(400);
    expect(final).toEqual([["Satu", "En Satu"], ["Dua", "En Dua"]]);
    expect(interim.at(-1)).toEqual(["Tig", ""]);
  });

  it("menyimpan kata yang terputus saat browser menutup sesi, lalu membuka sesi baru", async () => {
    const { final } = run(null);
    await tick(2000);
    now().say("belum sele", false);
    now().onend!();
    await tick();
    now().say("lanjut");
    await tick();
    expect(Fake.all.length).toBe(2);
    expect(final).toEqual([["Belum sele", null], ["Lanjut", null]]);
  });

  it("menyelesaikan kalimat dan terjemahannya saat dijeda, lalu tidak menyala lagi", async () => {
    const { engine, final } = run(slow({}));
    await tick();
    now().say("terakhir", false);
    const stopped = engine.stop();
    now().say("terakhir sekali");
    await tick(200);
    await stopped;
    expect(final).toEqual([["Terakhir sekali", "En Terakhir sekali"]]);
    await tick(60_000);
    expect(Fake.all.length).toBe(1);
  });

  it("tetap mencatat teks asli kalau jatah habis, dan berhenti meminta terjemahan", async () => {
    const translate = vi.fn<Translate>().mockRejectedValue(new QuotaError());
    const { final, states } = run(translate);
    await tick();
    now().say("satu");
    await tick();
    now().say("dua");
    await tick();
    expect(final).toEqual([["Satu", null], ["Dua", null]]);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toBe("untranslated");
  });

  it("pulih kalau hanya satu terjemahan yang gagal", async () => {
    const translate = vi.fn<Translate>().mockRejectedValueOnce(new Error("putus")).mockResolvedValue("two");
    const { final, states } = run(translate);
    await tick();
    now().say("satu");
    await tick();
    now().say("dua");
    await tick();
    expect(final).toEqual([["Satu", null], ["Dua", "Two"]]);
    expect(states.slice(-2)).toEqual(["untranslated", "listening"]);
  });

  it("menjelaskan browser yang tidak bisa, termasuk yang diam saja atau selalu gagal", async () => {
    vi.stubGlobal("window", {});
    expect(run(null).states).toEqual(["connecting", "unsupported"]);
    vi.stubGlobal("window", { SpeechRecognition: Fake });
    Fake.silent = true;
    const quiet = run(null);
    await tick(9000);
    expect(quiet.states).toEqual(["connecting", "unsupported"]);
    Fake.silent = false;
    const { states } = run(null);
    for (let i = 0; i < 6 && states.at(-1) !== "unsupported"; i++) {
      await tick(5000);
      now().onerror?.({ error: "network" });
      now().onend?.();
    }
    expect(states).toContain("reconnecting");
    expect(states.at(-1)).toBe("unsupported");
  });

  it("menyambung lagi setelah jaringan putus, dan berhenti kalau izin dicabut", async () => {
    const { states, final } = run(null);
    await tick();
    now().say("halo");
    now().onerror!({ error: "network" });
    now().onend!();
    expect(states.at(-1)).toBe("reconnecting");
    await tick(1000);
    expect(states.at(-1)).toBe("listening");
    now().onerror!({ error: "not-allowed" });
    expect(states.at(-1)).toBe("denied");
    const count = Fake.all.length;
    await tick(60_000);
    expect([Fake.all.length, final.length]).toEqual([count, 1]);
  });
});

describe("mymemory", () => {
  const reply = (body: object, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));
  const get = () => ask("halo", "id", "en", new AbortController().signal);
  it("memotong di antara kata dan membersihkan kode HTML", () => {
    expect(split("satu dua tiga empat", 9)).toEqual(["satu dua", "tiga", "empat"]);
    expect(split("  ", 9)).toEqual([]);
    expect(decode("It&#39;s &quot;R&amp;D&quot; &#x2019; &tidakada;")).toBe('It\'s "R&D" ’ &tidakada;');
  });
  it("tidak pernah menganggap peringatan jatah sebagai terjemahan", async () => {
    reply({ responseStatus: 200, responseData: { translatedText: "Hello" } });
    expect(await get()).toBe("Hello");
    reply({ responseStatus: 200, responseDetails: "", responseData: { translatedText: "IMPORT QUOTA" } });
    expect(await get()).toBe("IMPORT QUOTA");
    reply({ responseStatus: 429, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY." } });
    await expect(get()).rejects.toBeInstanceOf(QuotaError);
    reply({ responseStatus: "200", responseData: { translatedText: "MYMEMORY WARNING: x" } });
    await expect(get()).rejects.toBeInstanceOf(QuotaError);
    reply({ responseStatus: "403", responseData: { translatedText: "INVALID LANGUAGE PAIR" } });
    await expect(get()).rejects.not.toBeInstanceOf(QuotaError);
  });

  it("memakai mikrofon pilihan di setiap sesi, dan memberi tahu saat kabelnya dicabut", async () => {
    const track = { stop: vi.fn(), readyState: "live", onended: null as null | (() => void) };
    const asked: unknown[] = [], given: unknown[] = [];
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ id: "mixer", label: "Mixer" }) });
    vi.stubGlobal("navigator", {
      onLine: true, userAgentData: { mobile: false, brands: [{ brand: "Chromium", version: "140" }] },
      mediaDevices: { getUserMedia: async (o: { audio: { deviceId?: unknown } }) => { asked.push(o.audio.deviceId); return { getTracks: () => [track] }; } },
    });
    const start = vi.spyOn(Fake.prototype, "start").mockImplementation(function (this: Fake, ...args: unknown[]) { given.push(args[0]); setTimeout(() => this.onstart?.(), 10); });
    const { states } = run(null);
    await tick(2000);
    now().onend!();
    await tick();
    expect(asked).toEqual([{ exact: "mixer" }]);
    expect(given).toEqual([track, track]);
    expect(track.stop).not.toHaveBeenCalled();
    track.onended!();
    expect(states.at(-1)).toBe("missing");
    expect(track.stop).toHaveBeenCalled();
    start.mockRestore();
  });
  it("mengabaikan pilihan di browser yang belum bisa, supaya yang dicek sama dengan yang dipakai", async () => {
    const asked: unknown[] = [];
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ id: "mixer", label: "Mixer" }) });
    vi.stubGlobal("navigator", { onLine: true, mediaDevices: { getUserMedia: async (o: { audio: { deviceId?: unknown } }) => { asked.push(o.audio.deviceId); return { getTracks: () => [{ stop() {} }] }; } } });
    run(null);
    await tick();
    expect(asked).toEqual([undefined]);
  });
});
