"use client";

import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { FormState } from "@/app/(panel)/actions";
import { browserName } from "@/lib/browser-name";
import { dbMessage } from "@/lib/errors";
import { browserClient } from "@/lib/supabase/browser";
import { ActionForm } from "./action-form";
import { Field } from "./field";
import { useUi } from "./ui-text";

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/;

/** Dikirim langsung dari browser, karena di layar operator halamannya tidak boleh dimuat ulang. */
export function ReportProblem() {
  const { t } = useUi();
  const path = usePathname();
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  const sent = useRef(false);

  async function send(_: FormState, form: FormData): Promise<FormState> {
    const { data, error } = await browserClient().rpc("send_report", {
      p_body: String(form.get("body")).trim(), p_page: path.replace(UUID, "[id]"),
      p_browser: browserName(navigator.userAgent), p_event: UUID.exec(path)?.[0],
    });
    if (error) return { error: dbMessage(error, t) };
    sent.current = true;
    return { ok: t.report.sent(data as number) };
  }
  return (
    <>
      <button type="button" className="link" onClick={() => dialog.current?.showModal()}>{t.report.open}</button>
      <dialog ref={dialog} className="report" aria-labelledby={heading} onClose={() => {
        if (sent.current) setRound(round + 1); // formulir kosong untuk laporan berikutnya
        sent.current = false;
      }}>
        <h2 id={heading}>{t.report.open}</h2>
        <ActionForm key={round} action={send} submit={t.report.send} onClose={() => dialog.current?.close()}>
          <p>{t.report.help}</p>
          <Field label={t.report.what} name="body" rows={4} required minLength={5} maxLength={2000} placeholder={t.report.example} />
          <p className="notice">{t.report.included}</p>
        </ActionForm>
      </dialog>
    </>
  );
}
