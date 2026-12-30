import { DurableObject } from "cloudflare:workers";

const PROTOCOL = "katagonia";
/** Saat acara berlangsung, selesai otomatis ketahuan paling lambat setelah jeda ini. */
const CHECK_LIVE_MS = 10_000;
const CHECK_QUIET_MS = 60_000;
const RETRY_MS = 2000;
const MAX_MESSAGE = 20_000;

const rpc = async (env, name, body, token) => {
  try {
    const answer = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: env.SUPABASE_KEY, "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return answer.ok ? await answer.json() : null;
  } catch {
    return null;
  }
};
const peek = (env, code) => rpc(env, "peek_event", { p_code: code });
const over = (status) => status === "ended" || status === "not_found";

const isText = (message) => {
  if (message.length > MAX_MESSAGE) return false;
  try {
    const { event, payload } = JSON.parse(message);
    const number = event === "segment" ? payload.seq : event === "interim" ? payload.n : null;
    return Number.isInteger(number) && typeof payload.s === "string" && (payload.t === null || typeof payload.t === "string");
  } catch {
    return false;
  }
};

/** Satu acara satu ruang. Teks hanya diteruskan, tidak disimpan. */
export class Acara extends DurableObject {
  asking = false;
  askAgain = false;

  constructor(ctx, env) {
    super(ctx, env);
    // Dijawab tanpa membangunkan ruang, supaya sambungan yang mati diam-diam ketahuan oleh ponsel.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    const role = request.headers.get("x-peran");
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role]);
    await this.ctx.storage.put("code", request.headers.get("x-kode"));
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + CHECK_LIVE_MS);
    if (role === "operator") this.ctx.waitUntil(this.check()); // penonton yang menunggu langsung tahu acaranya mulai
    return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": PROTOCOL } });
  }

  async webSocketMessage(sender, message) {
    if (!this.ctx.getTags(sender).includes("operator")) return sender.close(1008, "Hanya operator");
    if (typeof message !== "string") return;
    if (message === "cek") return this.check();
    if (isText(message)) this.tell(message, "penonton");
  }

  async alarm() {
    if (!this.ctx.getWebSockets().length) return this.ctx.storage.deleteAll();
    await this.check();
  }

  /** Status selalu ditanyakan ke Supabase, tidak pernah dipercaya dari laptop. Satu per satu, supaya jawaban lama tidak menimpa yang baru. */
  async check() {
    this.askAgain = true;
    if (this.asking) return;
    this.asking = true;
    try {
      while (this.askAgain) {
        this.askAgain = false;
        await this.ask();
      }
    } finally {
      this.asking = false;
    }
  }

  async ask() {
    const code = await this.ctx.storage.get("code");
    if (!code) return;
    const status = (await peek(this.env, code))?.status;
    if (!status) return this.ctx.storage.setAlarm(Date.now() + RETRY_MS); // tidak ada jawaban bukan berarti selesai
    if (status !== await this.ctx.storage.get("status")) {
      await this.ctx.storage.put("status", status);
      this.tell(JSON.stringify({ event: "status", payload: { status } }));
    }
    if (!over(status)) return this.ctx.storage.setAlarm(Date.now() + (status === "live" ? CHECK_LIVE_MS : CHECK_QUIET_MS));
    for (const socket of this.ctx.getWebSockets()) socket.close(1000, "Acara selesai");
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  tell(message, role) {
    for (const socket of this.ctx.getWebSockets(role)) {
      try { socket.send(message); } catch { /* sudah putus */ }
    }
  }
}

export default {
  async fetch(request, env) {
    const code = new URL(request.url).pathname.match(/^\/acara\/([a-z0-9]{10})$/)?.[1];
    if (!code) return new Response("Tidak ditemukan", { status: 404 });
    if (request.headers.get("upgrade") !== "websocket") return new Response("Butuh WebSocket", { status: 426 });

    // Browser tidak bisa mengirim header sendiri, jadi token operator dititipkan di daftar protokol, bukan di alamat.
    const [protocol, token] = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
    if (protocol !== PROTOCOL) return new Response("Protokol salah", { status: 400 });

    if (token) {
      if (await rpc(env, "can_send_topic", { p_topic: `acara:${code}` }, token) !== true) return new Response("Bukan operator", { status: 403 });
    } else {
      const event = await peek(env, code);
      if (!event) return new Response("Coba lagi", { status: 503 });
      if (event.status === "not_found") return new Response("Tidak ditemukan", { status: 404 });
      if (event.status === "ended") return new Response("Acara selesai", { status: 410 });
    }
    const headers = new Headers(request.headers);
    headers.set("x-peran", token ? "operator" : "penonton");
    headers.set("x-kode", code);
    headers.delete("sec-websocket-protocol"); // token tidak perlu ikut masuk ke ruang
    // Tanpa petunjuk ini, ruang dibuat dekat orang pertama yang masuk dan tidak bisa pindah.
    return env.ACARA.getByName(code, { locationHint: "apac-se" }).fetch(new Request(request, { headers }));
  },
};
