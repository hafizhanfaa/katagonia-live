import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

try { process.loadEnvFile(".env.local"); } catch { /* sudah ada di lingkungan */ }
const { proxy } = await import("@/proxy");

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const later = Math.floor(Date.now() / 1000) + 3600;
const session = {
  access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "x", exp: later })}.${Buffer.from("tanda").toString("base64url")}`,
  token_type: "bearer", expires_in: 3600, expires_at: later, refresh_token: "r", user: { id: "x" },
};
/** Meminta halaman sebagai orang yang sudah login, sementara server login menjawab seperti ini. */
async function visit(path: string, answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(answer));
  const name = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0]}-auth-token`;
  const cookie = `${name}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const res = await proxy(new NextRequest(`http://localhost:3000${path}`, { headers: { cookie } }));
  return { status: res.status, to: res.headers.get("location"), page: res.headers.get("x-middleware-rewrite"), cleared: /max-age=0/i.test(res.headers.get("set-cookie") ?? "") };
}
const json = (status: number, body: object) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

describe("server login terganggu", () => {
  it("tidak mengeluarkan operator, apa pun bentuk gangguannya", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const answer of [json(503, { message: "sibuk" }), json(500, { message: "rusak" }), json(429, { code: "over_request_rate_limit" }), async () => { throw new TypeError("fetch failed"); }]) {
      expect(await visit("/acara/1/langsung", answer)).toEqual({ status: 503, to: null, page: "http://localhost:3000/galat/akun", cleared: false });
    }
  });

  it("sesi yang memang berakhir tetap ke halaman masuk, dan kembali ke alamat lengkapnya", async () => {
    const { status, to } = await visit("/laporan?cari=macet&nomor=3", json(403, { code: "session_not_found", message: "Session not found" }));
    expect([status, to]).toEqual([307, `http://localhost:3000/masuk?lanjut=${encodeURIComponent("/laporan?cari=macet&nomor=3")}`]);
  });
});
