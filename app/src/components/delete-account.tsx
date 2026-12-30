"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { deleteAccount } from "@/app/(panel)/actions";
import { ActionForm } from "./action-form";
import { Field } from "./field";
import { useUi } from "./ui-text";

export function DeleteAccount() {
  const { t: ui } = useUi();
  const t = ui.settings;
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  return (
    <>
      <button type="button" className="btn plain" onClick={() => dialog.current?.showModal()}>{t.remove}</button>
      {/* Kata sandi yang sudah diketik tidak boleh tertinggal setelah dialognya ditutup. */}
      <dialog ref={dialog} aria-labelledby={heading} onClose={() => setRound(round + 1)}>
        <h2 id={heading}>{t.removeTitle}</h2>
        <ActionForm key={round} action={deleteAccount} submit={t.removeSubmit} danger onClose={() => dialog.current?.close()}>
          <p>{t.removeText}</p>
          <p>{t.removeSave} <Link href="/transkrip">{ui.menu.transcripts}</Link>.</p>
          <Field label={t.removePassword} name="password" type="password" required autoComplete="current-password" />
        </ActionForm>
      </dialog>
    </>
  );
}
