"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CopyLink } from "@/components/copy-link";
import { Icon } from "@/components/icons";
import { useUi } from "@/components/ui-text";
import { BrowserEngine } from "@/lib/engine/gratis/browser";
import { translator } from "@/lib/engine/gratis/mymemory";
import { SampleEngine } from "@/lib/engine/sample";
import { SonioxEngine } from "@/lib/engine/soniox/engine";
import type { Caption, CaptionEngine, EngineHandlers, EngineState, Voice } from "@/lib/engine/types";
import { dbMessage } from "@/lib/errors";
import { clock, langPair, timeText } from "@/lib/format";
import { SendQueue } from "@/lib/send-queue";
import { browserClient } from "@/lib/supabase/browser";
import { LANG_SHORT, type EventRow, type EventStatus, type Lang, type Question } from "@/lib/types";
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

const INTERIM_MS = 400;
const POLL_MS = 5000;
const IDLE_WARN_MS = 15 * 60_000;
/** Halaman yang sudah pernah ditinggalkan. Tombol Kembali memunculkannya lagi dengan data lama. */
const left = new Set<string>();
type View = "both" | "source" | "target";

export function Operator(props: Props) {
  const { lang, t } = useUi();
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

  if (owned === null) return <main className="center" role="status" lang={lang}><p>{t.live.opening}</p></main>;
  if (!owned) {
    return (
      <main className="center" lang={lang}>
        <h1>{t.live.otherTab}</h1>
        <p>{t.live.otherTabHelp}</p>
        <Link className="btn plain" href="/dashboard">{t.live.toDashboard}</Link>
      </main>
    );
  }
  return <Running {...props} />;
}

function Running({ event, elapsed, history, url, qr, canOverlay, voice, sharedQuota }: Props) {
  const router = useRouter();
  const { lang, t: ui } = useUi();
  const t = ui.live;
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
      setError(dbMessage(error, ui));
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
    setError(error.code ? dbMessage(error, ui) : t.notEnded);
  }

  async function answer(id: number) {
    setQuestions((old) => old.filter((q) => q.id !== id));
    const { error } = await db.from("questions").update({ answered: true }).eq("id", id);
    if (error) setError(dbMessage(error, ui));
  }

  const real = voice !== "sample" && status === "live";
  const stuck = real && ["denied", "missing", "refused", "unsupported"].includes(mic.name);
  const weak = real && ["reconnecting", "untranslated"].includes(mic.name);
  const [voiceTitle, voiceText] = status !== "live" ? [t.pausedTitle, t.pausedText]
    : real ? t.engine[mic.name]
    : [t.sampleTitle, t.sampleText];
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];
  const row = (key: string, at: string | null, caption: Caption, now = false) => (
    <li key={key} className={`line${view === "both" ? " pair" : ""}${now ? " now" : ""}`}>
      <time dateTime={at ?? undefined}>{at ? timeText(at, lang) : t.now}</time>
      {view !== "target" && <p lang={event.source_lang}>{caption.source}</p>}
      {view !== "source" && <p lang={event.target_lang ?? undefined}>{caption.target || "…"}</p>}
    </li>
  );

  return (
    <div className="op" lang={lang}>
      <header className="op-top">
        <a href="/dashboard" target="_blank" rel="noreferrer"><Image src="/logo.png" alt={t.openDashboard} width={586} height={137} priority /></a>
        <div>
          <h1 className="title">{event.title}</h1>
          <p className="muted">{langPair(event.source_lang, event.target_lang, lang)}</p>
        </div>
        <span className={`push ${status === "live" ? "tag live" : "tag"}`}>{status === "live" ? "LIVE" : t.paused} {clock(seconds)}</span>
        <button className="btn plain" disabled={busy !== ""} onClick={() => change(status === "live" ? "pause" : "resume")}>
          {busy === "status" ? ui.wait : status === "live" ? t.pause : t.resume}
        </button>
        <button className="btn danger" disabled={busy !== ""} onClick={() => endDialog.current?.showModal()}>{t.end}</button>
      </header>

      <main className="op-main" ref={list} tabIndex={0} aria-label={t.text}>
        <div className="row">
          <h2 style={{ fontSize: "1.5rem" }}>{t.text}</h2>
          {event.target_lang && (
            <div className="seg push" role="group" aria-label={t.view}>
              {(["both", "source", "target"] as const).map((v) => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{t[v]}</button>
              ))}
            </div>
          )}
        </div>
        <ol className="lines">
          {lines.map((l) => row(l.id, l.at, l))}
          {status === "live" && interim && row("kini", null, interim, true)}
        </ol>
        {!lines.length && !interim && <p className="card section">{t.waiting}</p>}
      </main>

      <aside className="op-side" aria-label={t.side}>
        <section className="op-audience">
          {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
          <img src={qr} alt={ui.qrAlt} width={116} height={116} />
          <div>
            <p><strong>{viewers ?? "…"}</strong>{t.readers}</p>
            <button className="link" onClick={() => qrDialog.current?.showModal()}>{t.enlargeQr}</button>
          </div>
        </section>
        <section className="op-questions" aria-labelledby="pertanyaan">
          <h2 id="pertanyaan">{t.questions}{questions.length > 0 && <> <span className="count">{questions.length}</span></>}</h2>
          {questions.length ? (
            <ul>
              {questions.map((q) => (
                <li key={q.id}>
                  <p lang={q.lang}>{q.body}</p>
                  <div>
                    <span>{q.name ?? t.anonymous}, {timeText(q.created_at, lang)}</span>
                    <button className="link" onClick={() => answer(q.id)}>{t.answered}</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p>{t.noQuestions}</p>}
        </section>
        <section className="op-screens">
          <h2>{t.screens}</h2>
          <p>{t.screensHelp}</p>
          <ScreenLinks icon="screen" name={t.led} href={`/a/${event.code}/layar`} langs={langs} />
          {canOverlay && <ScreenLinks icon="video" name={t.overlay} href={`/a/${event.code}/siaran`} langs={langs} />}
        </section>
      </aside>

      <footer className="op-foot">
        <div className={stuck ? "notice error row" : weak ? "notice warn" : undefined} role={stuck ? "alert" : "status"}>
          <p><strong className="title">{voiceTitle}</strong><br />{voiceText}{mic.name === "refused" && stuck && mic.code ? t.code(mic.code) : ""}</p>
          {stuck && <button className="btn plain" onClick={() => engine.current?.start()}>{t.retry}</button>}
        </div>
        {failing && <p className="notice warn push" role="status">{t.offline}</p>}
        {error && <p className="notice error push" role="alert">{error}</p>}
        {idle && (
          <div className="notice warn row push" role="alert">
            <span>{t.idle}</span>
            <button className="btn plain" onClick={async () => {
              const { error } = await db.rpc("keep_event_open", { p_event: event.id });
              if (error) return setError(dbMessage(error, ui));
              lastFinal.current = Date.now();
              setIdle(false);
            }}>{t.still}</button>
          </div>
        )}
      </footer>

      <dialog ref={endDialog} aria-labelledby="akhiri" onCancel={(e) => busy && e.preventDefault()}>
        <h2 id="akhiri">{t.endTitle}</h2>
        <p>{t.endText}</p>
        <div className="actions">
          <button className="btn plain" disabled={busy !== ""} onClick={() => endDialog.current?.close()}>{ui.cancel}</button>
          <button className="btn danger" disabled={busy !== ""} onClick={end}>{busy === "end" ? t.saving : t.endYes}</button>
        </div>
      </dialog>
      <dialog ref={qrDialog} aria-labelledby="qr">
        <h2 id="qr">{t.invite}</h2>
        <div className="stack">
          <p>{t.inviteHelp}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
          <img className="qr" style={{ maxWidth: 320, margin: "0 auto" }} src={qr} alt={ui.qrAlt} width={320} height={320} />
          <CopyLink url={url} />
          <button className="btn" onClick={() => qrDialog.current?.close()}>{ui.close}</button>
        </div>
      </dialog>
    </div>
  );
}

function ScreenLinks({ icon, name, href, langs }: { icon: "screen" | "video"; name: string; href: string; langs: Lang[] }) {
  const { t } = useUi();
  return (
    <div className="screen">
      <Icon name={icon} />{name}
      <span>
        {langs.map((l) => (
          <a key={l} href={`${href}?bahasa=${l}`} target="_blank" rel="noreferrer">
            <span aria-hidden="true">{LANG_SHORT[l]}</span><span className="sr">{name}, {t.lang[l]}</span>
          </a>
        ))}
      </span>
    </div>
  );
}
