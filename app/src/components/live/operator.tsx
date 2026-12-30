"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CopyLink } from "@/components/copy-link";
import { BrowserEngine } from "@/lib/engine/gratis/browser";
import { translator } from "@/lib/engine/gratis/mymemory";
import { SampleEngine } from "@/lib/engine/sample";
import { SonioxEngine } from "@/lib/engine/soniox/engine";
import type { Caption, CaptionEngine, EngineHandlers, EngineState, Voice } from "@/lib/engine/types";
import { dbMessage } from "@/lib/errors";
import { clock, langPair, timeText } from "@/lib/format";
import { MIC_PROBLEM } from "@/lib/microphone";
import { SendQueue } from "@/lib/send-queue";
import { browserClient } from "@/lib/supabase/browser";
import { LANG_NAME, type EventRow, type EventStatus, type Question } from "@/lib/types";
import { useWakeLock } from "./use-live";

type Line = Caption & { id: string; at: string };
type Outgoing = { id: string; caption: Caption; durationMs: number };
type Props = {
  /** Berbeda setiap kali server membuat halaman ini. */
  renderId: string;
  event: EventRow;
  elapsed: number;
  history: Line[];
  url: string;
  qr: string;
  canOverlay: boolean;
  voice: Voice;
  /** Server punya jatah terjemahan yang lebih besar. */
  sharedQuota: boolean;
};

const ENGINE_TEXT: Record<EngineState["name"], [title: string, text: string]> = {
  connecting: ["Menyalakan mikrofon", "Kalau browser meminta izin mikrofon, pilih Izinkan."],
  listening: ["Mikrofon menyala", "Ucapan pembicara diubah menjadi teks. Biarkan halaman ini terbuka."],
  reconnecting: ["Sambungan ke mesin suara terputus", "Sedang disambungkan lagi. Ucapan selama terputus bisa tidak tercatat."],
  denied: ["Mikrofon belum diizinkan", MIC_PROBLEM.denied],
  missing: ["Mikrofon tidak terbaca", MIC_PROBLEM.missing],
  untranslated: ["Mikrofon menyala, terjemahan berhenti", "Jatah terjemahan gratis hari ini habis, atau layanannya tidak menjawab. Penonton melihat teks aslinya."],
  unsupported: ["Browser ini belum bisa mengenali suara", "Buka acara ini di Google Chrome di laptop: tutup halaman ini, masuk dengan akun yang sama di Chrome, lalu buka acaranya."],
  refused: ["Mesin suara berhenti", "Sambungan ditolak. Coba lagi, atau hubungi pengelola Katagonia Live."],
};

const INTERIM_MS = 400;
const POLL_MS = 5000;
const IDLE_WARN_MS = 15 * 60_000;
/** Halaman yang sudah pernah ditinggalkan. Tombol Kembali memunculkannya lagi dengan data lama. */
const left = new Set<string>();
type View = "both" | "source" | "target";

export function Operator(props: Props) {
  const [owned, setOwned] = useState<boolean | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Dua tab yang sama-sama mengirim teks akan membuat kalimat dobel.
  useEffect(() => {
    clearTimeout(leaving.current);
    if (left.has(props.renderId)) return window.location.reload();
    if (!navigator.locks) return void setTimeout(() => setOwned(true));
    let blocked = false;
    const abort = new AbortController();
    let release = () => {};
    const waiting = setTimeout(() => { blocked = true; setOwned(false); }, 1200);
    navigator.locks.request(`katagonia-${props.event.id}`, { signal: abort.signal }, () => {
      clearTimeout(waiting);
      // Selama menunggu, tab lain sudah menambah teks. Ambil data terbaru dulu.
      if (blocked) window.location.reload();
      else setOwned(true);
      return new Promise<void>((resolve) => { release = resolve; });
    }).catch(() => {});
    return () => {
      clearTimeout(waiting);
      abort.abort();
      release();
      leaving.current = setTimeout(() => left.add(props.renderId));
    };
  }, [props.event.id, props.renderId]);

  if (owned === null) return <main className="center" role="status"><p>Membuka acara…</p></main>;
  if (!owned) {
    return (
      <main className="center">
        <h1>Acara ini sedang dijalankan di tab lain</h1>
        <p>Tutup tab itu kalau Anda ingin melanjutkan dari sini. Halaman ini terbuka sendiri setelahnya.</p>
        <Link className="btn plain" href="/dashboard">Ke dashboard</Link>
      </main>
    );
  }
  return <Running {...props} />;
}

function Running({ event, elapsed, history, url, qr, canOverlay, voice, sharedQuota }: Props) {
  const router = useRouter();
  const [db] = useState(browserClient);
  const [status, setStatus] = useState<EventStatus>(event.status);
  const [lines, setLines] = useState<Line[]>(history);
  const [interim, setInterim] = useState<Caption | null>(null);
  const [view, setView] = useState<View>(event.target_lang ? "both" : "source");
  const [seconds, setSeconds] = useState(elapsed);
  const [failing, setFailing] = useState(false);
  const [viewers, setViewers] = useState<number | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [busy, setBusy] = useState<"" | "status" | "end">("");
  const [error, setError] = useState("");
  const [idle, setIdle] = useState(false);
  const [mic, setMic] = useState<EngineState>({ name: "connecting" });
  const engine = useRef<CaptionEngine | null>(null);
  const queue = useRef<SendQueue<Outgoing> | null>(null);
  const lastFinal = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const endDialog = useRef<HTMLDialogElement>(null);
  const qrDialog = useRef<HTMLDialogElement>(null);
  useWakeLock(true);

  const toTranscript = useCallback(() => router.replace(`/acara/${event.id}/transkrip`), [router, event.id]);

  // Mesin teks, antrean kirim, dan siaran ke penonton hidup selama halaman ini terbuka.
  useEffect(() => {
    lastFinal.current = Date.now();
    const channel = db.channel(`acara:${event.code}`, { config: { private: true } });
    let joined = false;
    let gone = false;
    let nextSeq = history.length + 1;
    void db.realtime.setAuth().then(() => {
      if (!gone) channel.subscribe((state) => { joined = state === "SUBSCRIBED"; });
    });

    const sending = new SendQueue<Outgoing>(async ({ id, caption, durationMs }) => {
      const { data, error } = await db.rpc("add_segment", {
        p_event: event.id, p_client: id, p_source: caption.source, p_target: caption.target, p_duration_ms: durationMs,
      });
      if (!error) {
        nextSeq = (data as number) + sending.size; // nomor pasti dari server
        return "ok";
      }
      if (error.message === "wrong_status" || error.message === "not_found") return "drop"; // acara sudah ditutup
      return "retry";
    }, (_, fail) => setFailing(fail));
    queue.current = sending;

    let lastSent = 0;
    const handlers: EngineHandlers = {
      onInterim(caption) {
        setInterim(caption);
        const now = Date.now();
        if (!joined || now - lastSent < INTERIM_MS) return;
        lastSent = now;
        void channel.send({ type: "broadcast", event: "interim", payload: { s: caption.source, t: caption.target, n: nextSeq } });
      },
      onFinal(caption, durationMs) {
        const id = crypto.randomUUID();
        nextSeq += 1;
        lastFinal.current = Date.now();
        setInterim(null);
        setLines((old) => [...old, { ...caption, id, at: new Date().toISOString() }]);
        sending.push({ id, caption, durationMs });
      },
      onState: setMic,
    };
    const { target_lang } = event;
    const source = voice === "soniox" ? new SonioxEngine(event.id, target_lang !== null, handlers)
      : voice === "browser" ? new BrowserEngine(event.source_lang, target_lang && translator({ ...event, target_lang }, sharedQuota), handlers)
      : new SampleEngine(event.source_lang, event.target_lang, handlers, history.length);
    engine.current = source;
    if (event.status === "live") source.start();
    return () => {
      gone = true;
      void source.stop();
      void db.removeChannel(channel);
    };
    // Hanya sekali per acara; perubahan status diatur lewat tombol di bawah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  useEffect(() => {
    if (status !== "live") return;
    const from = Date.now() - seconds * 1000;
    const timer = setInterval(() => {
      setSeconds((Date.now() - from) / 1000);
      setIdle(Date.now() - lastFinal.current > IDLE_WARN_MS);
    }, 1000);
    return () => clearInterval(timer);
    // `seconds` hanya titik awal hitungan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Menutup halaman ini menghentikan teks untuk semua penonton.
  useEffect(() => {
    if (status !== "live") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  useEffect(() => {
    let stop = false;
    async function poll() {
      const [row, count, asked] = await Promise.all([
        db.from("events").select("status").eq("id", event.id).maybeSingle(),
        db.rpc("count_viewers", { p_event: event.id }),
        db.from("questions").select("id,name,body,lang,answered,created_at").eq("event_id", event.id)
          .eq("answered", false).order("created_at", { ascending: false }).limit(50).returns<Question[]>(),
      ]);
      if (stop) return;
      if (row.data?.status === "ended") return toTranscript();
      if (!count.error) setViewers(count.data as number);
      if (!asked.error) setQuestions(asked.data);
    }
    void poll();
    const timer = setInterval(poll, POLL_MS);
    return () => { stop = true; clearInterval(timer); };
  }, [db, event.id, toTranscript]);

  useEffect(() => {
    const el = list.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 260) el.scrollTo({ top: el.scrollHeight });
  }, [lines, interim]);

  async function change(action: "pause" | "resume") {
    setBusy("status");
    setError("");
    if (action === "pause") {
      await engine.current?.stop();
      await queue.current?.drained(5000);
    }
    const { error } = await db.rpc("set_event_status", { p_event: event.id, p_action: action });
    setBusy("");
    if (error) {
      setError(dbMessage(error));
      if (action === "pause") engine.current?.start();
      return;
    }
    setIdle(false);
    lastFinal.current = Date.now();
    setStatus(action === "pause" ? "paused" : "live");
    if (action === "resume") engine.current?.start();
  }

  async function end() {
    setBusy("end");
    setError("");
    await engine.current?.stop(); // kalimat terakhir diselesaikan dulu
    const saved = await queue.current?.drained(15_000);
    const { error } = saved === false
      ? { error: { message: "offline", code: "" } }
      : await db.rpc("set_event_status", { p_event: event.id, p_action: "end" });
    if (!error) return toTranscript();
    setBusy("");
    if (status === "live") engine.current?.start();
    endDialog.current?.close();
    // Tanpa kode berarti permintaannya tidak pernah sampai ke server.
    setError(error.code ? dbMessage(error) : "Acara belum diakhiri karena internet terputus. Periksa internet, lalu coba lagi.");
  }

  async function answer(id: number) {
    setQuestions((old) => old.filter((q) => q.id !== id));
    const { error } = await db.from("questions").update({ answered: true }).eq("id", id);
    if (error) setError(dbMessage(error));
  }

  const real = voice !== "sample" && status === "live";
  const stuck = real && ["denied", "missing", "refused", "unsupported"].includes(mic.name);
  const weak = real && ["reconnecting", "untranslated"].includes(mic.name);
  const [voiceTitle, voiceText] = status !== "live" ? ["Teks dijeda", "Penonton melihat “Teks dijeda sebentar”."]
    : real ? ENGINE_TEXT[mic.name]
    : ["Suara contoh sedang berjalan", "Teks ini pidato contoh. Mikrofon tidak dipakai."];
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];
  const row = (key: string, at: string | null, caption: Caption, now = false) => (
    <li key={key} className={`line${view === "both" ? " pair" : ""}${now ? " now" : ""}`}>
      <time dateTime={at ?? undefined}>{at ? timeText(at) : "Kini"}</time>
      {view !== "target" && <p lang={event.source_lang}>{caption.source}</p>}
      {view !== "source" && <p lang={event.target_lang ?? undefined}>{caption.target || "…"}</p>}
    </li>
  );

  return (
    <div className="op">
      <header className="op-top">
        <a href="/dashboard" target="_blank" rel="noreferrer"><Image src="/logo.png" alt="Buka dashboard di tab baru" width={586} height={137} priority /></a>
        <div>
          <h1 className="title">{event.title}</h1>
          <p className="muted">{langPair(event.source_lang, event.target_lang)}</p>
        </div>
        <span className={`push ${status === "live" ? "tag live" : "tag"}`}>{status === "live" ? "LIVE" : "Dijeda"} {clock(seconds)}</span>
        <button className="btn plain" disabled={busy !== ""} onClick={() => change(status === "live" ? "pause" : "resume")}>
          {busy === "status" ? "Sebentar…" : status === "live" ? "Jeda" : "Lanjutkan"}
        </button>
        <button className="btn danger" disabled={busy !== ""} onClick={() => endDialog.current?.showModal()}>Akhiri acara</button>
      </header>

      <main className="op-main" ref={list} tabIndex={0} aria-label="Teks langsung">
        <div className="row">
          <h2 style={{ fontSize: "1.5rem" }}>Teks langsung</h2>
          {event.target_lang && (
            <div className="seg push" role="group" aria-label="Tampilan teks">
              {([["both", "Berdampingan"], ["source", "Asli saja"], ["target", "Terjemahan saja"]] as const).map(([v, label]) => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>
              ))}
            </div>
          )}
        </div>
        <ol className="lines">
          {lines.map((l) => row(l.id, l.at, l))}
          {status === "live" && interim && row("kini", null, interim, true)}
        </ol>
        {!lines.length && !interim && <p className="card section">Menunggu kalimat pertama dari pembicara.</p>}
      </main>

      <aside className="op-side" aria-label="Penonton dan layar">
        <section>
          <h2>Penonton di ponsel</h2>
          <p className="big">{viewers ?? "…"}</p>
          <p className="muted">sedang membaca</p>
        </section>
        <section>
          <h2>Pertanyaan penonton</h2>
          {questions.length ? (
            <ul className="questions">
              {questions.map((q) => (
                <li key={q.id}>
                  <p lang={q.lang}>{q.body}</p>
                  <p className="muted">{q.name ?? "Tanpa nama"}, {timeText(q.created_at)}</p>
                  <button className="link" onClick={() => answer(q.id)}>Tandai selesai</button>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Belum ada pertanyaan baru.</p>}
        </section>
        <section className="stack" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>Bagikan</h2>
          <button className="btn plain" onClick={() => qrDialog.current?.showModal()}>Tampilkan QR</button>
          <div className="links">
            {langs.map((l) => (
              <a key={l} href={`/a/${event.code}/layar?bahasa=${l}`} target="_blank" rel="noreferrer">Layar LED, {LANG_NAME[l]}</a>
            ))}
            {canOverlay && langs.map((l) => (
              <a key={l} href={`/a/${event.code}/siaran?bahasa=${l}`} target="_blank" rel="noreferrer">Video siaran, {LANG_NAME[l]}</a>
            ))}
          </div>
        </section>
      </aside>

      <footer className="op-foot">
        <div className={stuck ? "notice error row" : weak ? "notice warn" : undefined} role={stuck ? "alert" : "status"}>
          <p><strong className="title">{voiceTitle}</strong><br />{voiceText}{mic.name === "refused" && stuck && mic.code ? ` Kode ${mic.code}.` : ""}</p>
          {stuck && <button className="btn plain" onClick={() => engine.current?.start()}>Coba lagi</button>}
        </div>
        {failing && <p className="notice warn push" role="status">Internet terputus. Teks disimpan dulu di laptop ini dan dikirim setelah tersambung.</p>}
        {error && <p className="notice error push" role="alert">{error}</p>}
        {idle && (
          <div className="notice warn row push" role="alert">
            <span>Sudah 15 menit tidak ada suara. Acara ditutup sendiri setelah 30 menit.</span>
            <button className="btn plain" onClick={async () => {
              const { error } = await db.rpc("keep_event_open", { p_event: event.id });
              if (error) return setError(dbMessage(error));
              lastFinal.current = Date.now();
              setIdle(false);
            }}>Masih berlangsung</button>
          </div>
        )}
      </footer>

      <dialog ref={endDialog} aria-labelledby="akhiri" onCancel={(e) => busy && e.preventDefault()}>
        <h2 id="akhiri">Akhiri acara untuk semua penonton?</h2>
        <p>Teks langsung hilang dari ponsel, layar LED, dan video siaran. Acara yang sudah diakhiri tidak bisa dibuka lagi. Transkripnya tersimpan di akun Anda.</p>
        <div className="actions">
          <button className="btn plain" disabled={busy !== ""} onClick={() => endDialog.current?.close()}>Batal</button>
          <button className="btn danger" disabled={busy !== ""} onClick={end}>{busy === "end" ? "Menyimpan kalimat terakhir…" : "Ya, akhiri acara"}</button>
        </div>
      </dialog>
      <dialog ref={qrDialog} aria-labelledby="qr">
        <h2 id="qr">Ajak penonton membaca</h2>
        <div className="stack">
          <p>Pindai QR atau buka tautan ini di ponsel.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
          <img className="qr" style={{ maxWidth: 320, margin: "0 auto" }} src={qr} alt="Kode QR untuk penonton" width={320} height={320} />
          <CopyLink url={url} />
          <button className="btn" onClick={() => qrDialog.current?.close()}>Tutup</button>
        </div>
      </dialog>
    </div>
  );
}
