"use client";

import { useRef, useState } from "react";
import { browserName } from "@/lib/browser-name";
import { viewerClient } from "@/lib/supabase/viewer";
import type { Lang } from "@/lib/types";
import { Field } from "../field";
import { WORDS } from "./words";

/** Laporan penonton dibaca admin Katagonia Live, bukan operator acaranya. */
export function ViewerReport({ code, viewer, ui }: { code: string; viewer: React.RefObject<string>; ui: Lang }) {
  const w = WORDS[ui];
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setState("sending");
    setError("");
    const { data: result, error: failed } = await viewerClient().rpc("send_viewer_report", {
      p_code: code, p_viewer: viewer.current, p_body: String(data.get("problem")),
      p_browser: browserName(navigator.userAgent), p_version: process.env.APP_VERSION,
    });
    if (!failed && result === "ok") return setState("sent");
    setState("idle");
    setError(result === "too_fast" ? w.reportTooFast : result === "ended" ? w.ended : result === "invalid" ? w.reportInvalid : result === "rude" ? w.rude : result === "link" ? w.link : w.reportFailed);
  }
  return (
    <>
      <button className="view-report" aria-label={w.report} onClick={() => dialog.current?.showModal()}>{w.reportShort}</button>
      <dialog ref={dialog} className="report" lang={ui} aria-labelledby="lapor" onClose={() => { setState("idle"); setError(""); }}>
        <h2 id="lapor">{w.report}</h2>
        {state === "sent" ? (
          <>
            <p role="status">{w.reportSent}</p>
            <div className="actions"><button className="btn" onClick={() => dialog.current?.close()}>{w.back}</button></div>
          </>
        ) : (
          <form className="stack" onSubmit={submit}>
            <p>{w.reportHelp}</p>
            <Field label={w.reportWhat} name="problem" lang={ui} rows={3} required minLength={5} maxLength={500} />
            <p className="notice">{w.reportIncluded}</p>
            {error && <p className="notice error" role="alert">{error}</p>}
            <div className="actions">
              <button type="button" className="btn plain" onClick={() => dialog.current?.close()}>{w.cancel}</button>
              <button className="btn" disabled={state === "sending"}>{state === "sending" ? w.sending : w.reportSend}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
