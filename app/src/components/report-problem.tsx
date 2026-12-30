"use client";

import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { FormState } from "@/app/(panel)/actions";
import { browserName } from "@/lib/browser-name";
import type { Voice } from "@/lib/engine/types";
import { dbMessage } from "@/lib/errors";
import { pageName, UUID } from "@/lib/page-name";
import { shrinkImage } from "@/lib/shrink-image";
import { browserClient } from "@/lib/supabase/browser";
import { ActionForm } from "./action-form";
import { Field } from "./field";
import { useUi } from "./ui-text";

/** Dikirim langsung dari browser, karena di layar operator halamannya tidak boleh dimuat ulang. */
export function ReportProblem({ voice }: { voice: Voice }) {
  const { t } = useUi();
  const path = usePathname();
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  const [image, setImage] = useState("");
  const sent = useRef(false);

  async function send(_: FormState, form: FormData): Promise<FormState> {
    const { data, error } = await browserClient().rpc("send_report", {
      p_body: String(form.get("body")).trim(), p_page: pageName(path),
      p_browser: browserName(navigator.userAgent), p_event: UUID.exec(path)?.[0],
      p_version: process.env.APP_VERSION, p_engine: voice, p_image: image.split(",")[1],
    });
    if (error) return { error: dbMessage(error, t) };
    sent.current = true;
    return { ok: t.report.sent(data as number) };
  }
  return (
    <>
      <button type="button" className="link" onClick={() => dialog.current?.showModal()}>{t.report.open}</button>
      <dialog ref={dialog} className="report" aria-labelledby={heading} onClose={() => {
        if (sent.current) { // formulir kosong untuk laporan berikutnya
          setRound(round + 1);
          setImage("");
        }
        sent.current = false;
      }}>
        <h2 id={heading}>{t.report.open}</h2>
        <ActionForm key={round} action={send} submit={t.report.send} onClose={() => dialog.current?.close()}>
          <p>{t.report.help}</p>
          <Field label={t.report.what} name="body" rows={4} required minLength={5} maxLength={2000} placeholder={t.report.example} />
          <ImageField image={image} onChange={setImage} />
          <p className="notice">{t.report.included}</p>
        </ActionForm>
      </dialog>
    </>
  );
}

function ImageField({ image, onChange }: { image: string; onChange: (url: string) => void }) {
  const { t } = useUi();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);

  async function take(file: File | undefined) {
    if (!file) return;
    setFailed(false);
    try {
      onChange(await shrinkImage(file));
    } catch {
      onChange("");
      setFailed(true);
    }
    if (input.current) input.current.value = ""; // supaya gambar yang sama bisa dipilih lagi
  }
  return (
    <div className="field">
      {image ? <span className="label">{t.report.image}</span> : <label htmlFor={id}>{t.report.image}</label>}
      {image ? (
        <div className="attached">
          {/* eslint-disable-next-line @next/next/no-img-element -- gambarnya hanya ada di browser ini */}
          <img src={image} alt={t.report.imagePreview} width={120} height={80} />
          <button type="button" className="link danger" onClick={() => onChange("")}>{t.report.imageRemove}</button>
        </div>
      ) : (
        <input ref={input} id={id} type="file" accept="image/*" className="file" aria-describedby={`${id}-info`} aria-invalid={failed} onChange={(e) => void take(e.target.files?.[0])} />
      )}
      {failed ? <p className="field-error" id={`${id}-info`} role="alert">{t.report.imageFailed}</p> : <p id={`${id}-info`}>{t.report.imageHelp}</p>}
    </div>
  );
}
