// Halaman uji sementara di Cloudflare: mengukur keterlambatan teks sampai ke ponsel. Tidak tersambung ke data pelanggan.
import { Acara as Relay } from "../src/index.js";
import page from "./halaman.html";

export class Acara extends Relay {
  webSocketMessage(sender, message) {
    // Pencocok jam: ponsel dan laptop menghitung selisih jamnya dengan jam server.
    if (typeof message === "string" && message.startsWith("jam:") && message.length < 40) return sender.send(JSON.stringify({ jam: message.slice(4), server: Date.now() }));
    super.webSocketMessage(sender, message);
  }
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (Date.now() > Date.parse(env.SAMPAI)) return new Response("Uji ini sudah selesai.", { status: 410 });
    if (pathname === "/") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
    const room = env.ACARA.getByName("uji-asia", { locationHint: "apac-se" });
    if (pathname === "/jumlah") return Response.json({ penonton: await room.jumlah() });
    if (pathname !== "/ws" || request.headers.get("upgrade") !== "websocket") return new Response("Tidak ditemukan", { status: 404 });
    const key = searchParams.get("kunci");
    if (key && key !== env.KUNCI) return new Response("Kunci salah", { status: 403 });
    const headers = new Headers(request.headers);
    headers.set("x-peran", key ? "operator" : "penonton");
    return room.fetch(new Request(request, { headers }));
  },
};
