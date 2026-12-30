/** Isian RELAY_URL menjadi alamat WebSocket. Kosong atau salah tulis berarti tetap memakai siaran Supabase. */
export function relayAddress(value: string | undefined) {
  const url = value?.trim().replace(/\/+$/, "") ?? "";
  return /^https?:\/\/[^\s/]+$/.test(url) ? url.replace(/^http/, "ws") : "";
}

type Options = {
  url: string;
  code: string;
  /** Hanya operator. Diminta ulang di setiap percobaan karena token masuk berganti selama acara. */
  token?: () => Promise<string | undefined>;
  onOpen?: () => void;
  /** Hanya saat sambungan yang tadinya jalan terputus. */
  onDown?: () => void;
  onMessage?: (event: string, payload: unknown) => void;
};
export type Relay = { send: (message: object | "cek") => boolean; close: () => void };

const PING_MS = 25_000;
const ANSWER_MS = 8000;
const RETRY_MAX_MS = 15_000;

/** Sambungan ke perantara di folder siaran/. Menyambung sendiri lagi sampai ditutup. */
export function openRelay({ url, code, token, onOpen, onDown, onMessage }: Options): Relay {
  let socket: WebSocket | null = null;
  let tries = 0;
  let closed = false;
  let opened = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let answer: ReturnType<typeof setTimeout> | undefined; // batas waktu jawaban, supaya sambungan yang mati diam-diam ketahuan
  let attempt = 0;

  const isOpen = () => socket?.readyState === 1;
  const later = () => {
    clearTimeout(retry);
    // Jeda acak supaya semua ponsel tidak kembali di saat yang sama.
    retry = setTimeout(connect, Math.min(RETRY_MAX_MS, 500 * 2 ** tries++) * (0.5 + Math.random()));
  };
  const drop = () => {
    const old = socket;
    socket = null;
    clearTimeout(answer);
    if (!old || closed) return;
    old.onopen = old.onmessage = old.onclose = null;
    old.close();
    if (opened) onDown?.();
    opened = false;
    later();
  };
  const expect = () => {
    clearTimeout(answer);
    answer = setTimeout(drop, ANSWER_MS);
  };
  const ping = () => {
    if (socket && socket.readyState >= 2) return drop(); // penutupan yang tidak pernah selesai
    if (!isOpen()) return;
    socket!.send("ping");
    expect();
  };

  async function connect() {
    const mine = ++attempt;
    clearTimeout(retry);
    const key = token && await token().catch(() => undefined);
    if (closed || mine !== attempt) return;
    if (token && !key) return later();
    const ws = new WebSocket(`${url}/acara/${code}`, key ? ["katagonia", key] : ["katagonia"]);
    socket = ws;
    expect();
    ws.onopen = () => {
      opened = true;
      ping();
      onOpen?.();
    };
    ws.onmessage = ({ data }) => {
      clearTimeout(answer);
      tries = 0;
      if (data === "pong") return;
      const { event, payload } = JSON.parse(data) as { event: string; payload: unknown };
      onMessage?.(event, payload);
    };
    ws.onclose = drop;
  }

  const beat = setInterval(ping, PING_MS);
  /** Internet kembali atau layar dinyalakan lagi: periksa sekarang, jangan menunggu giliran. */
  const wake = () => {
    if (document.visibilityState !== "visible") return;
    if (socket) return ping();
    tries = 0;
    void connect();
  };
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  void connect();

  return {
    send(message) {
      if (!isOpen()) return false;
      socket!.send(typeof message === "string" ? message : JSON.stringify(message));
      return true;
    },
    close() {
      closed = true;
      clearInterval(beat);
      clearTimeout(retry);
      clearTimeout(answer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
      if (socket) socket.onopen = socket.onmessage = socket.onclose = null;
      socket?.close();
      socket = null;
    },
  };
}
