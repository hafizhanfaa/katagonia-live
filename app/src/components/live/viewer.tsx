"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MessagePage } from "@/components/message-page";
import { Field } from "@/components/field";
import { viewerClient } from "@/lib/supabase/viewer";
import { LANG_NAME, LANG_SHORT, type Lang } from "@/lib/types";
import { pick, useLive, useWakeLock } from "./use-live";
import { ViewerReport } from "./viewer-report";
import { WORDS } from "./words";

const ZOOMS = [0.85, 1, 1.2, 1.45, 1.75];

export function Viewer({ code, relay }: { code: string; relay: string }) {
  const { status, info, lines, interim, online, viewer } = useLive(code, relay, false);
  const [choice, setChoice] = useState<Lang | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showOriginal, setShowOriginal] = useState(true);
  const [follow, setFollow] = useState(true);
  const body = useRef<HTMLDivElement>(null);
  const ask = useRef<HTMLDialogElement>(null);
  useWakeLock(status === "live");

  useEffect(() => {
    if (follow) body.current?.scrollTo({ top: body.current.scrollHeight });
  }, [follow, lines, interim, zoom, choice, showOriginal]);

  const browserLang: Lang = typeof navigator !== "undefined" && !navigator.language.toLowerCase().startsWith("id") ? "en" : "id";
  const ui = choice ?? browserLang;
  const w = WORDS[ui];
  if (status === "ended") return <MessagePage lang={ui} title={w.ended}>{w.thanks}</MessagePage>;
  if (status === "not_found") return <MessagePage lang={ui} title={w.missing}>{w.missingHelp}</MessagePage>;
  if (status === "full") return <MessagePage lang={ui} title={w.full}>{w.fullHelp}</MessagePage>;
  // Bahasa ponsel baru diketahui di browser, jadi server boleh berbeda di layar pembuka ini.
  if (!info) return <main className="center" role="status"><p suppressHydrationWarning>{online ? w.opening : w.connecting}</p></main>;

  const langs: Lang[] = info.target ? [info.source, info.target] : [info.source];
  const lang = langs.includes(ui) ? ui : info.source;
  const withOriginal = showOriginal && lang !== info.source;
  const now = interim && pick(interim, lang, info.source);

  return (
    <main className="view" lang={lang}>
      <header className="view-top" lang={ui}>
        <div className="row">
          <Image src="/logo-putih.png" alt="Katagonia Live" width={590} height={142} priority />
          {status === "live" && <span className="tag live push">LIVE</span>}
        </div>
        <h1>{info.title}</h1>
        {info.speaker && <p>{info.speaker}</p>}
        <div className="view-tools">
          {langs.length > 1 && langs.map((l) => (
            <button key={l} className="round" aria-pressed={l === lang} aria-label={LANG_NAME[l]} onClick={() => setChoice(l)}>
              {LANG_SHORT[l]}
            </button>
          ))}
          <ViewerReport code={code} viewer={viewer} ui={ui} />
          <button className="round" aria-label={w.smaller} disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>A−</button>
          <button className="round" aria-label={w.bigger} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>A+</button>
        </div>
      </header>

      <div
        ref={body} className="view-body" tabIndex={0} aria-label={w.textArea}
        style={{ "--zoom": ZOOMS[zoom] } as CSSProperties}
        onScroll={(e) => {
          const el = e.currentTarget;
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
        }}
      >
        <p className="muted" lang={ui}>{w.notice}</p>
        {!online && <p className="notice warn" role="status" lang={ui}>{w.lost}</p>}
        {status === "draft" && <p className="notice" role="status" lang={ui}>{w.soon}</p>}
        <ol role="log" aria-live="polite">
          {lines.map((l) => (
            <li key={l.seq}>
              {pick(l, lang, info.source)}
              {withOriginal && l.t !== null && <small lang={info.source}>{l.s}</small>}
            </li>
          ))}
        </ol>
        {status === "paused" && <p className="notice" role="status" lang={ui}>{w.paused}</p>}
        {status === "live" && interim && (
          <div className="view-now" aria-hidden="true">
            {now || "…"}
            {withOriginal && interim.t !== null && <small lang={info.source}>{interim.s}</small>}
          </div>
        )}
        {status === "live" && !interim && !lines.length && <p className="notice" role="status" lang={ui}>{w.waiting}</p>}
      </div>

      <footer className="view-foot" lang={ui}>
        {!follow && <button className="btn to-now" onClick={() => setFollow(true)}>{w.toNow}</button>}
        {lang !== info.source && (
          <button className="btn plain" onClick={() => setShowOriginal(!showOriginal)}>
            {showOriginal ? w.hideOriginal : w.showOriginal}
          </button>
        )}
        <button className="btn plain" disabled={status === "draft"} onClick={() => ask.current?.showModal()}>{w.ask}</button>
      </footer>
      <AskDialog dialog={ask} code={code} viewer={viewer} lang={lang} ui={ui} />
    </main>
  );
}

function AskDialog({ dialog, code, viewer, lang, ui }: {
  dialog: React.RefObject<HTMLDialogElement | null>; code: string; viewer: React.RefObject<string>; lang: Lang; ui: Lang;
}) {
  const w = WORDS[ui];
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setState("sending");
    setError("");
    const { data: result, error: failed } = await viewerClient().rpc("ask_question", {
      p_code: code, p_viewer: viewer.current, p_body: String(data.get("body")), p_name: String(data.get("name")), p_lang: lang,
    });
    if (!failed && result === "ok") {
      form.reset();
      return setState("sent");
    }
    setState("idle");
    setError(result === "too_fast" ? w.too_fast : result === "invalid" ? w.invalid : result === "ended" ? w.ended : result === "rude" ? w.rude : result === "link" ? w.link : w.askFailed);
  }

  return (
    <dialog ref={dialog} lang={ui} aria-labelledby="tanya" onClose={() => { setState("idle"); setError(""); }}>
      <h2 id="tanya">{w.ask}</h2>
      {state === "sent" ? (
        <>
          <p role="status">{w.sent}</p>
          <div className="actions"><button className="btn" onClick={() => dialog.current?.close()}>{w.back}</button></div>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <p>{w.askHelp}</p>
          <Field label={w.question} name="body" lang={ui} rows={3} required minLength={3} maxLength={300} />
          <Field label={w.name} name="name" lang={ui} maxLength={60} autoComplete="name" />
          {error && <p className="notice error" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="btn plain" onClick={() => dialog.current?.close()}>{w.cancel}</button>
            <button className="btn" disabled={state === "sending"}>{state === "sending" ? w.sending : w.send}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
