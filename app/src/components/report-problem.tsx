"use client";

import { usePathname } from "next/navigation";
import { useContext, useId, useRef, useState } from "react";
import type { FormState } from "@/app/(panel)/actions";
import { browserName } from "@/lib/browser-name";
import type { Voice } from "@/lib/engine/types";
import { dbMessage } from "@/lib/errors";
import { pageName, UUID } from "@/lib/page-name";
import { shrinkImage } from "@/lib/shrink-image";
import { browserClient } from "@/lib/supabase/browser";
import { ActionForm } from "./action-form";
import { Field, FormResult } from "./field";
import { useUi } from "./ui-text";

/** Sama dengan batas di database. */
const SHORTEST = 5;

/** Dikirim langsung dari browser, karena di layar operator halamannya tidak boleh dimuat ulang. */
export function ReportProblem({ voice }: { voice: Voice }) {
  const { t } = useUi();
  const path = usePathname();
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  const [image, setImage] = useState("");
  const [shrinking, setShrinking] = useState<"" | "busy" | "failed">("");
  /** Gambar yang terakhir dipilih. Mengecilkannya butuh waktu, jadi pengiriman menunggu ini. */
  const latest = useRef<Promise<string>>(undefined);
  const sent = useRef(false);

  function clear() {
    latest.current = undefined;
    setImage("");
    setShrinking("");
  }
  async function take(file: File) {
    const mine = shrinkImage(file);
    latest.current = mine;
    setImage("");
    setShrinking("busy");
    const url = await mine.catch(() => "");
    if (latest.current !== mine) return; // sudah diganti gambar lain
    setImage(url);
    setShrinking(url ? "" : "failed");
  }

  async function send(_: FormState, form: FormData): Promise<FormState> {
    const body = String(form.get("body")).trim();
    if (body.length < SHORTEST) return { field: "body", error: t.tooShort(SHORTEST) };
    const picture = await latest.current?.catch(() => "");
    if (!picture) return { field: "image", error: latest.current ? t.report.imageFailed : t.error.image_required };
    const { data, error } = await browserClient().rpc("send_report", {
      p_body: body, p_page: pageName(path),
      p_browser: browserName(navigator.userAgent), p_event: UUID.exec(path)?.[0],
      p_version: process.env.APP_VERSION, p_engine: voice, p_image: picture.split(",")[1],
    });
    if (error) return { error: dbMessage(error, t) };
    sent.current = true;
    return { ok: t.report.sent(data as number) };
  }
  return (
    <>
      <button type="button" className="link" onClick={() => dialog.current?.showModal()}>{t.report.open}</button>
      <dialog
        ref={dialog} className="report" aria-labelledby={heading}
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (!file || sent.current) return; // teks biasa tetap ditempel ke kolomnya
          e.preventDefault();
          void take(file);
        }}
        onClose={() => {
          if (sent.current) { // formulir kosong untuk laporan berikutnya
            setRound(round + 1);
            clear();
          }
          sent.current = false;
        }}
      >
        <h2 id={heading}>{t.report.open}</h2>
        <ActionForm key={round} action={send} submit={t.report.send} onClose={() => dialog.current?.close()}>
          <p>{t.report.help}</p>
          <Field label={t.report.what} name="body" rows={4} required minLength={SHORTEST} maxLength={2000} placeholder={t.report.example} />
          <ImageField image={image} state={shrinking} onTake={take} onRemove={clear} />
          <p className="notice">{t.report.included}</p>
        </ActionForm>
      </dialog>
    </>
  );
}

function ImageField({ image, state, onTake, onRemove }: { image: string; state: "" | "busy" | "failed"; onTake: (file: File) => void; onRemove: () => void }) {
  const { t } = useUi();
  const id = useId();
  const result = useContext(FormResult);
  const [missing, setMissing] = useState(false);
  const refused = result.field === "image" ? result.error : "";
  const error = image || state === "busy" ? "" : state === "failed" ? t.report.imageFailed : missing ? t.error.image_required : refused;
  return (
    <div className="field">
      {image ? <span className="label">{t.report.image}</span> : <label htmlFor={id}>{t.report.image}</label>}
      {image ? (
        <div className="attached">
          {/* eslint-disable-next-line @next/next/no-img-element -- gambarnya hanya ada di browser ini */}
          <img src={image} alt={t.report.imagePreview} width={120} height={80} />
          <button type="button" className="link danger" onClick={() => { setMissing(false); onRemove(); }}>{t.report.imageRemove}</button>
        </div>
      ) : (
        <input
          id={id} type="file" accept="image/*" className="file" required={state !== "busy"} aria-describedby={`${id}-info`} aria-invalid={Boolean(error)}
          onInvalid={(e) => {
            e.preventDefault(); // menggantikan balon pesan bawaan browser
            setMissing(true);
            if (e.currentTarget.form?.querySelector(":invalid") === e.currentTarget) e.currentTarget.focus();
          }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // supaya gambar yang sama bisa dipilih lagi
            if (file) onTake(file);
          }}
        />
      )}
      {error ? <p className="field-error" id={`${id}-info`} role="alert">{error}</p>
        : <p id={`${id}-info`} role={state === "busy" ? "status" : undefined}>{state === "busy" ? t.report.imageBusy : t.report.imageHelp}</p>}
    </div>
  );
}
