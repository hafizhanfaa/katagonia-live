"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CopyLink } from "@/components/copy-link";
import { Icon } from "@/components/icons";
import { useZone } from "@/components/local-time";
import { MicrophonePicker } from "@/components/microphone-picker";
import { chosenMicrophone } from "@/lib/microphone";
import { ReportProblem } from "@/components/report-problem";
import { useUi } from "@/components/ui-text";
import { deviceId } from "@/lib/device-id";
import { BrowserEngine } from "@/lib/engine/gratis/browser";
import { translator } from "@/lib/engine/gratis/mymemory";
import { SampleEngine } from "@/lib/engine/sample";
import { SonioxEngine } from "@/lib/engine/soniox/engine";
import type { Caption, CaptionEngine, EngineHandlers, EngineState, Voice } from "@/lib/engine/types";
import { dbMessage } from "@/lib/errors";
import { clock, langPair, timeText } from "@/lib/format";
import { log } from "@/lib/log";
import { errorCode } from "@/lib/log-code";
import { openRelay, type Relay } from "@/lib/relay";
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
  /** Alamat perantara siaran. Kosong berarti lewat Supabase. */
  relay: string;
  qr: string;
  canOverlay: boolean;
  voice: Voice;
  /** Server punya jatah terjemahan yang lebih besar. */
  sharedQuota: boolean;
};

const INTERIM_MS = 400;
/** Kiriman teks yang tidak dijawab selama ini diulang. Nomornya sama, jadi tidak akan dobel. */
const ANSWER_MS = 10_000;
/** Lama perantara putus sebelum dicatat. */
const RELAY_CUT_MS = 10_000;
const POLL_MS = 5000;
const IDLE_WARN_MS = 15 * 60_000;
/** Halaman yang sudah pernah ditinggalkan. Tombol Kembali memunculkannya lagi dengan data lama. */
const left = new Set<string>();
type View = "both" | "source" | "target";
/** Bagian Navigation API yang dipakai. Browser yang belum punya tetap bisa keluar tanpa pertanyaan. */
type Leaving = Event & { navigationType: string };
/** Siapa yang menjalankan acara ini: belum tahu, halaman ini, tab lain, atau laptop lain. */
type Owner = "unknown" | "here" | "tab" | "laptop";

/** `true`: laptop ini operatornya. `false`: laptop lain. Error: tidak ada jawaban dari server. */
async function claim(event: string, force = false) {
  const { data, error } = await browserClient().rpc("claim_event", { p_event: event, p_operator: deviceId("katagonia-operator-id"), p_force: force });
  return error ?? (data as boolean);
}
const watchOnline = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

export function Operator(props: Props) {
  const { lang, t } = useUi();
  const [owner, setOwner] = useState<Owner>("unknown");
  const lose = useCallback(() => setOwner("laptop"), []);
  const [error, setError] = useState("");
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Dua tab yang sama-sama mengirim teks akan membuat kalimat dobel.
  useEffect(() => {
    clearTimeout(leaving.current);
    if (left.has(props.renderId)) return window.location.reload();
    let blocked = false;
    let closed = false;
    const open = async () => {
      // Tanpa jawaban tetap dibuka. Server menolak teks dari laptop yang bukan operatornya.
      const mine = await claim(props.event.id);
      if (!closed) setOwner(mine === false ? "laptop" : "here");
    };
    if (!navigator.locks) {
      void open();
      return () => { closed = true; };
    }
    const abort = new AbortController();
    let release = () => {};
    const waiting = setTimeout(() => { blocked = true; setOwner("tab"); }, 1200);
    navigator.locks.request(`katagonia-${props.event.id}`, { signal: abort.signal }, () => {
      clearTimeout(waiting);
      // Selama menunggu, tab lain sudah menambah teks. Ambil data terbaru dulu.
      if (blocked) window.location.reload();
      else void open();
      return new Promise<void>((resolve) => { release = resolve; });
    }).catch(() => {});
    return () => {
      closed = true;
      clearTimeout(waiting);
      abort.abort();
      release();
      leaving.current = setTimeout(() => left.add(props.renderId));
    };
  }, [props.event.id, props.renderId]);

  async function takeOver() {
    const mine = await claim(props.event.id, true);
    if (mine === true) return window.location.reload(); // supaya teks dari laptop sebelumnya ikut terbawa
    setError(dbMessage(mine || null, t));
  }

  if (owner === "unknown") return <main className="center" role="status" lang={lang}><p>{t.live.opening}</p></main>;
  if (owner !== "here") {
    const laptop = owner === "laptop";
    return (
      <main className="center" lang={lang}>
        <h1>{laptop ? t.live.otherLaptop : t.live.otherTab}</h1>
        <p>{laptop ? t.live.otherLaptopHelp : t.live.otherTabHelp}</p>
        {laptop && error && <p className="notice error" role="alert">{error}</p>}
        {laptop && <button className="btn" onClick={takeOver}>{t.live.takeOver}</button>}
        <Link className="btn plain" href="/dashboard">{t.live.toDashboard}</Link>
      </main>
    );
  }
  return <Running {...props} onLost={lose} />;
}

function Running({ event, elapsed, history, url, relay, qr, canOverlay, voice, sharedQuota, onLost }: Props & { onLost: () => void }) {
  const router = useRouter();
  const { lang, t: ui } = useUi();
  const t = ui.live;
  const zone = useZone();
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine, () => true);
  /** Pindah halaman yang memang dimaksud, jadi tidak perlu ditahan atau dimuat ulang. */
  const going = useRef(false);
  const [db] = useState(browserClient);
  const lost = useCallback(() => {
    going.current = true;
    onLost();
  }, [onLost]);
  const reachable = useRef(true);
  /** Wi-Fi yang tersambung tanpa internet hanya terlihat dari kiriman yang gagal, bukan dari `navigator.onLine`. */
  const reached = useCallback((now: boolean) => {
    if (now === reachable.current) return;
    reachable.current = now;
    log(now ? "net.online" : "net.offline", { event: event.id });
  }, [event.id]);
  const [status, setStatus] = useState<EventStatus>(event.status);
  const [lines, setLines] = useState<Line[]>(history);
  const [interim, setInterim] = useState<Caption | null>(null);
  const [view, setView] = useState<View>(event.target_lang ? "both" : "source");
  const [seconds, setSeconds] = useState(elapsed);
  const [failing, setFailing] = useState(false);
  const [viewers, setViewers] = useState<number | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [busy, setBusy] = useState<"" | "status" | "mic" | "end">("");
  const [error, setError] = useState("");
  const [idle, setIdle] = useState(false);
  const [mic, setMic] = useState<EngineState>({ name: "connecting" });
  const engine = useRef<CaptionEngine | null>(null);
  const queue = useRef<SendQueue<Outgoing> | null>(null);
  const stage = useRef<Relay | null>(null);
  const lastFinal = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  /** Halaman yang baru dibuka selalu mulai dari teks terakhir. */
  const scrolled = useRef(false);
  const endDialog = useRef<HTMLDialogElement>(null);
  const qrDialog = useRef<HTMLDialogElement>(null);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  useWakeLock(true);

  const toTranscript = useCallback(() => {
    going.current = true;
    router.replace(`/acara/${event.id}/transkrip`);
  }, [router, event.id]);

  // Mesin teks, antrean kirim, dan siaran ke penonton hidup selama halaman ini terbuka.
  useEffect(() => {
    lastFinal.current = Date.now();
    const channel = relay ? null : db.channel(`acara:${event.code}`, { config: { private: true } });
    let joined = false;
    let gone = false;
    let nextSeq = history.length + 1;
    let refusal = ""; // supaya penolakan yang sama tidak dicatat di setiap percobaan
    let cut: ReturnType<typeof setTimeout> | undefined;
    let relayState = "";
    const relayIs = (now: "up" | "down") => {
      if (now !== relayState) log(`relay.${now}`, { event: event.id });
      relayState = now;
    };
    /** Putus sebentar itu biasa. Yang dicatat hanya yang lebih lama, dan bukan karena internetnya. */
    const watchRelay = () => {
      clearTimeout(cut);
      cut = setTimeout(() => {
        if (!navigator.onLine || !reachable.current) return watchRelay();
        relayIs("down");
      }, RELAY_CUT_MS);
    };
    let unsent: object[] = []; // sudah tersimpan, tetapi perantara sedang putus
    const line = relay ? openRelay({
      url: relay,
      code: event.code,
      token: async () => (await db.auth.getSession()).data.session?.access_token,
      onOpen() {
        for (const message of unsent) line?.send(message);
        unsent = [];
        clearTimeout(cut);
        relayIs("up"); // juga saat pertama tersambung, karena halamannya mungkin dimuat ulang selagi perantara mati
      },
      onDown: watchRelay,
    }) : null;
    if (line) watchRelay();
    stage.current = line;
    if (channel) void db.realtime.setAuth().then(() => {
      if (!gone) channel.subscribe((state) => { joined = state === "SUBSCRIBED"; });
    });

    const sending = new SendQueue<Outgoing>(async ({ id, caption, durationMs }) => {
      const { data, error } = await db.rpc("add_segment", {
        p_event: event.id, p_client: id, p_source: caption.source, p_target: caption.target, p_duration_ms: durationMs, p_operator: deviceId("katagonia-operator-id"),
      }).abortSignal(AbortSignal.timeout(ANSWER_MS));
      reached(!error || Boolean(error.code)); // berkode berarti server menjawab
      if (!error) {
        refusal = "";
        nextSeq = (data as number) + sending.size; // nomor pasti dari server
        // Lewat Supabase, database sendiri yang menyiarkan kalimatnya. Isinya harus sama dengan yang tersimpan.
        const saved = {
          event: "segment",
          payload: { seq: data, s: caption.source.trim(), t: (event.target_lang && caption.target?.trim()) || null, at: new Date().toISOString() },
        };
        if (line && !line.send(saved)) unsent = [...unsent.slice(-19), saved];
        return "ok";
      }
      if (error.message === "not_operator") {
        log("action.taken_over", { event: event.id });
        lost();
        return "drop"; // laptop lain sudah mengambil alih
      }
      if (error.message === "wrong_status" || error.message === "not_found") return "drop"; // acara sudah ditutup
      if (error.code && error.code !== refusal) log("action.text_failed", { detail: error.code, event: event.id });
      refusal = error.code;
      return "retry";
    }, (_, fail) => setFailing(fail));
    queue.current = sending;

    let lastSent = 0;
    const handlers: EngineHandlers = {
      onInterim(caption) {
        setInterim(caption);
        const now = Date.now();
        if (now - lastSent < INTERIM_MS || !(line || joined)) return;
        lastSent = now;
        const message = { event: "interim", payload: { s: caption.source, t: caption.target, n: nextSeq } };
        if (line) line.send(message);
        else void channel?.send({ type: "broadcast", ...message });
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
      clearTimeout(cut);
      gone = true;
      void source.stop();
      line?.close();
      if (channel) void db.removeChannel(channel);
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

  // Tombol Kembali tidak memicu peringatan di atas, karena halamannya diganti tanpa dimuat ulang.
  useEffect(() => {
    const nav = (window as { navigation?: EventTarget }).navigation;
    if (status !== "live" || !nav) return;
    const hold = (e: Event) => {
      if ((e as Leaving).navigationType !== "traverse" || !e.cancelable || going.current) return;
      e.preventDefault();
      if (!leaveDialog.current?.open) leaveDialog.current?.showModal();
    };
    nav.addEventListener("navigate", hold);
    return () => nav.removeEventListener("navigate", hold);
  }, [status]);

  // Halaman sebelumnya tersimpan dari sebelum acara dimulai dan masih menawarkan "Mulai acara".
  useEffect(() => () => { if (!going.current) setTimeout(() => router.refresh()); }, [router]);

  useEffect(() => {
    let stop = false;
    async function poll() {
      const [mine, row, count, asked] = await Promise.all([
        claim(event.id),
        db.from("events").select("status").eq("id", event.id).maybeSingle(),
        db.rpc("count_viewers", { p_event: event.id }),
        db.from("questions").select("id,name,body,lang,answered,created_at").eq("event_id", event.id)
          .eq("answered", false).order("created_at", { ascending: false }).limit(50).returns<Question[]>(),
      ]);
      if (stop) return;
      if (row.data?.status === "ended") return toTranscript();
      if (mine === false) {
        log("action.taken_over", { event: event.id });
        return lost();
      }
      if (!count.error) setViewers(count.data as number);
      if (!asked.error) setQuestions(asked.data);
    }
    void poll();
    const timer = setInterval(poll, POLL_MS);
    return () => { stop = true; clearInterval(timer); };
  }, [db, event.id, toTranscript, lost]);

  useEffect(() => {
    const el = list.current;
    if (!el || (scrolled.current && el.scrollHeight - el.scrollTop - el.clientHeight >= 260)) return; // operator sedang membaca teks lama
    el.scrollTo({ top: el.scrollHeight });
    scrolled.current = true;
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
      log("action.status_failed", { detail: errorCode(error), event: event.id });
      if (action === "pause") engine.current?.start();
      return;
    }
    stage.current?.send("cek");
    setIdle(false);
    lastFinal.current = Date.now();
    setStatus(action === "pause" ? "paused" : "live");
    if (action === "resume") engine.current?.start();
  }

  /** Kalimat yang sedang berjalan diselesaikan dulu dengan mikrofon lama. */
  async function changeMic() {
    log(chosenMicrophone() ? "voice.mic_picked" : "voice.mic_standard", { event: event.id }); // namanya tidak ikut, karena bisa memuat nama orang
    if (status !== "live") return; // mikrofon barunya dipakai saat acara dilanjutkan
    setBusy("mic");
    setMic({ name: "connecting" });
    await engine.current?.stop();
    engine.current?.start();
    setBusy("");
  }

  async function end() {
    setBusy("end");
    setError("");
    await engine.current?.stop(); // kalimat terakhir diselesaikan dulu
    const saved = await queue.current?.drained(15_000);
    const { error } = saved === false
      ? { error: { message: "offline", code: "" } }
      : await db.rpc("set_event_status", { p_event: event.id, p_action: "end" });
    if (!error) {
      stage.current?.send("cek"); // supaya teks berhenti di semua layar saat ini juga
      return toTranscript();
    }
    setBusy("");
    if (status === "live") engine.current?.start();
    endDialog.current?.close();
    // Tanpa kode berarti permintaannya tidak pernah sampai ke server.
    setError(error.code ? dbMessage(error, ui) : t.notEnded);
    log("action.end_failed", { detail: errorCode(error), event: event.id });
  }

  async function answer(id: number) {
    setQuestions((old) => old.filter((q) => q.id !== id));
    const { error } = await db.from("questions").update({ answered: true }).eq("id", id);
    if (error) setError(dbMessage(error, ui));
  }

  const real = voice !== "sample" && status === "live";
  const stuck = real && ["denied", "missing", "refused", "unsupported"].includes(mic.name);
  const weak = real && ["reconnecting", "untranslated"].includes(mic.name);
  const cut = failing || (status === "live" && !online);
  const micCode = mic.name === "untranslated" ? (mic.quota ? "translate.quota" : "translate.failed") : `voice.${mic.name}`;
  const micDetail = mic.name === "refused" ? mic.code : undefined;
  useEffect(() => {
    if (real && micCode !== "voice.connecting") log(micCode, { detail: micDetail, event: event.id });
  }, [real, micCode, micDetail, event.id]);
  useEffect(() => reached(online), [online, reached]);
  const [voiceTitle, voiceText] = cut && !stuck ? t.offline : status !== "live" ? [t.pausedTitle, t.pausedText]
    : real ? t.engine[mic.name]
    : [t.sampleTitle, t.sampleText];
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];
  const row = (key: string, at: string | null, caption: Caption, now = false) => (
    <li key={key} className={`line${view === "both" ? " pair" : ""}${now ? " now" : ""}`}>
      <time dateTime={at ?? undefined}>{at ? timeText(at, lang, zone) : t.now}</time>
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
                    <span>{q.name ?? t.anonymous}, {timeText(q.created_at, lang, zone)}</span>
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
        <div className="op-report"><ReportProblem voice={voice} /></div>
      </aside>

      <footer className="op-foot">
        <div className={stuck ? "notice error row" : cut || weak ? "notice warn" : undefined} role={stuck ? "alert" : "status"}>
          <p><strong className="title">{voiceTitle}</strong><br />{voiceText}{mic.name === "refused" && stuck && mic.code ? t.code(mic.code) : ""}</p>
          {stuck && <button className="btn plain" onClick={() => engine.current?.start()}>{t.retry}</button>}
        </div>
        {voice !== "sample" && <div className="op-mic"><MicrophonePicker voice={voice} refresh={mic.name} disabled={busy !== ""} up onPick={changeMic} /></div>}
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
      <dialog ref={leaveDialog} aria-labelledby="keluar">
        <h2 id="keluar">{t.leaveTitle}</h2>
        <p>{t.leaveText}</p>
        <div className="actions">
          <button className="btn danger" onClick={() => { going.current = true; router.push("/dashboard"); }}>{t.leave}</button>
          <button className="btn" onClick={() => leaveDialog.current?.close()}>{t.stay}</button>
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
