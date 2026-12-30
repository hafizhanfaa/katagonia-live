import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

try { process.loadEnvFile(".env.local"); } catch { /* sudah ada di lingkungan */ }
const { proxy } = await import("@/proxy");

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const HOUR = 3600;
/** Sesi yang masih berlaku ditanyakan ke server; yang sudah lewat waktunya diperpanjang dulu. Keduanya bisa terganggu. */
const session = (until: number) => ({
  access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "x", exp: until })}.${Buffer.from("tanda").toString("base64url")}`,
  token_type: "bearer", expires_in: HOUR, expires_at: until, refresh_token: "r", user: { id: "x" },
});
/** Meminta halaman sebagai orang yang sudah login, sementara server login menjawab seperti ini. */
async function visit(path: string, answer: (url: string, init: RequestInit) => Promise<Response>, left = HOUR) {
  vi.stubGlobal("fetch", vi.fn(answer));
  const name = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0]}-auth-token`;
  const cookie = `${name}=base64-${Buffer.from(JSON.stringify(session(Math.floor(Date.now() / 1000) + left))).toString("base64url")}`;
  vi.useFakeTimers();
  const from = Date.now();
  const asked = proxy(new NextRequest(`http://localhost:3000${path}`, { headers: { cookie } })).then((res) => ({ res, seconds: (Date.now() - from) / 1000 }));
  await vi.advanceTimersByTimeAsync(60_000);
  const { res, seconds } = await asked;
  expect(seconds).toBeLessThan(10);
  return { status: res.status, to: res.headers.get("location"), page: res.headers.get("x-middleware-rewrite"), cleared: /max-age=0/i.test(res.headers.get("set-cookie") ?? "") };
}
const json = (status: number, body: object) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("server login terganggu", () => {
  const TROUBLE = {
    "503": json(503, { message: "sibuk" }), "500": json(500, { message: "rusak" }), "429": json(429, { code: "over_request_rate_limit" }),
    "jaringan putus": async () => { throw new TypeError("fetch failed"); },
    "tidak pernah menjawab": (_: string, init: RequestInit) => new Promise<Response>((_, no) => init.signal?.addEventListener("abort", () => no(init.signal!.reason))),
  };
  for (const [state, left] of [["masih berlaku", HOUR], ["sudah lewat waktunya", -HOUR]] as const) {
    it.each(Object.entries(TROUBLE))(`tidak mengeluarkan operator yang sesinya ${state}: %s`, async (_, answer) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(await visit("/acara/1/langsung", answer, left)).toEqual({ status: 503, to: null, page: "http://localhost:3000/galat/akun", cleared: false });
    });
  }

  it("sesi yang tidak bisa diperpanjang lagi ke halaman masuk", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { status, to } = await visit("/dashboard", json(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" }), -HOUR);
    expect([status, to]).toEqual([307, "http://localhost:3000/masuk?lanjut=%2Fdashboard"]);
  });

  it("sesi yang memang berakhir tetap ke halaman masuk, dan kembali ke alamat lengkapnya", async () => {
    const { status, to } = await visit("/laporan?cari=macet&nomor=3", json(403, { code: "session_not_found", message: "Session not found" }));
    expect([status, to]).toEqual([307, `http://localhost:3000/masuk?lanjut=${encodeURIComponent("/laporan?cari=macet&nomor=3")}`]);
  });
});
