import { DurableObject } from "cloudflare:workers";

const PROTOCOL = "katagonia";

/** Satu acara satu ruang. Teks hanya diteruskan, tidak disimpan. */
export class Acara extends DurableObject {
  async fetch(request) {
    const [client, server] = Object.values(new WebSocketPair());
    // Penyambungan tidur saat tidak ada teks, jadi waktu diam tidak dihitung.
    this.ctx.acceptWebSocket(server, [request.headers.get("x-peran")]);
    return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": PROTOCOL } });
  }

  webSocketMessage(sender, message) {
    if (!this.ctx.getTags(sender).includes("operator") || typeof message !== "string") return;
    for (const viewer of this.ctx.getWebSockets("penonton")) {
      try { viewer.send(message); } catch { /* sudah putus */ }
    }
  }

  jumlah() {
    return this.ctx.getWebSockets("penonton").length;
  }
}

const rpc = async (env, name, body, token = env.SUPABASE_KEY) => {
  const answer = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return answer.ok ? answer.json() : null;
};

export default {
  async fetch(request, env) {
    const code = new URL(request.url).pathname.match(/^\/acara\/([\w-]{1,40})$/)?.[1];
    if (!code) return new Response("Tidak ditemukan", { status: 404 });
    if (request.headers.get("upgrade") !== "websocket") return new Response("Butuh WebSocket", { status: 426 });

    // Browser tidak bisa mengirim header sendiri, jadi token operator dititipkan di daftar protokol, bukan di alamat.
    const [protocol, token] = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
    if (protocol !== PROTOCOL) return new Response("Protokol salah", { status: 400 });

    if (token) {
      if (await rpc(env, "can_send_topic", { p_topic: `acara:${code}` }, token) !== true) return new Response("Bukan operator", { status: 403 });
    } else {
      const event = await rpc(env, "peek_event", { p_code: code });
      if (!event) return new Response("Coba lagi", { status: 503 });
      if (event.status === "not_found") return new Response("Tidak ditemukan", { status: 404 });
      if (event.status === "ended") return new Response("Acara selesai", { status: 410 });
    }
    const headers = new Headers(request.headers);
    headers.set("x-peran", token ? "operator" : "penonton");
    // Tanpa petunjuk ini, ruang dibuat dekat orang pertama yang masuk dan tidak bisa pindah.
    return env.ACARA.getByName(code, { locationHint: "apac-se" }).fetch(new Request(request, { headers }));
  },
};
