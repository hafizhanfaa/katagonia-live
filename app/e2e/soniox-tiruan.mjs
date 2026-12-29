// Soniox tiruan untuk tes: membuat kunci sementara dan mengirim kata lewat WebSocket.
// Bentuk pesannya mengikuti docs.soniox.com/api-reference/stt/websocket-api. Suaranya tidak didengarkan.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

export const SPEECH = [
  ["Selamat pagi, Bapak dan Ibu.", "Good morning, ladies and gentlemen."],
  ["Hari ini kita bertemu Dr. Sari.", "Today we meet Dr. Sari."],
  // Dua kalimat asli menjadi satu terjemahan, tepat sebelum pembicara berhenti sejenak.
  ["Beliau membawa surat jalan nomor 1.250. Silakan diterima.", "She brought delivery note number 1,250, please accept it."],
];
const WORD_MS = 90;
const words = (text) => text.split(/(?=\s)/);

export async function fakeSoniox(port, mainKey) {
  const keys = new Set();
  const seen = { configs: [], bytes: 0, keys: 0, reused: 0 };
  let mode = "ok";

  const http = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const request = JSON.parse(body);
    if (req.headers.authorization !== `Bearer ${mainKey}` || request.usage_type !== "transcribe_websocket" || !request.single_use) return res.writeHead(401).end("{}");
    const key = `temp-${randomUUID()}`;
    keys.add(key);
    seen.keys += 1;
    res.writeHead(201, { "Content-Type": "application/json" }).end(JSON.stringify({ api_key: key, expires_at: new Date(Date.now() + 60_000).toISOString() }));
  });
  const sockets = new WebSocketServer({ noServer: true, handleProtocols: () => "soniox-api-key" });
  http.on("upgrade", (req, socket, head) => {
    if (mode === "mati") return socket.destroy();
    const key = req.headers["sec-websocket-protocol"]?.split(",")[1]?.trim();
    if (!keys.delete(key)) { seen.reused += 1; return socket.destroy(); }
    sockets.handleUpgrade(req, socket, head, (ws) => talk(ws));
  });

  function talk(ws) {
    const send = (data) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(data));
    let timer, at = 0, clock = 0, draft = "";
    const token = (text, translation_status, is_final = true) => ({ text, is_final, confidence: 0.9, translation_status, ...(translation_status !== "translation" && { start_ms: clock, end_ms: clock + WORD_MS }) });
    const result = (tokens, extra) => send({ tokens, final_audio_proc_ms: clock, total_audio_proc_ms: clock, ...extra });
    /** Kata asli muncul sementara, lalu pasti. Terjemahannya menyusul satu kalimat di belakang. */
    function* script() {
      for (;; at = (at + 1) % SPEECH.length) {
        const [source, target] = SPEECH[at];
        const lead = clock ? " " : "";
        for (const w of words(lead + source)) {
          draft = w;
          yield [token(w, "original", false)];
          draft = "";
          yield [token(w, "original")];
        }
        for (const w of words(lead + target)) yield [token(w, "translation")];
        if (at === SPEECH.length - 1) yield [token("<end>", "original")];
      }
    }
    ws.on("message", (data, binary) => {
      if (binary) { seen.bytes += data.length; return; }
      const text = data.toString();
      if (!text) { // akhir suara: kata terakhir dipastikan
        if (mode === "putus-akhir") return ws.terminate();
        clearInterval(timer);
        if (draft) result([token(draft, "original")]);
        return result([], { finished: true });
      }
      const message = JSON.parse(text);
      if (message.type === "ping") return send({ type: "pong", id: message.id });
      if (!message.model) return;
      seen.configs.push(message);
      if (mode === "saldo") return send({ error_code: 402, error_type: "organization_balance_exhausted", error_message: "Organization balance exhausted." });
      send({ type: "reconnect" });
      const lines = script();
      timer = setInterval(() => { clock += WORD_MS; result(lines.next().value); }, WORD_MS);
    });
    ws.on("close", () => clearInterval(timer));
  }

  await new Promise((done) => http.listen(port, "127.0.0.1", done));
  return {
    seen,
    mode(next) {
      mode = next;
      if (next === "mati") for (const ws of sockets.clients) ws.terminate();
    },
    close() {
      for (const ws of sockets.clients) ws.terminate();
      http.close();
    },
  };
}
