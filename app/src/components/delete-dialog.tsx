"use client";

import { useActionState, useId, useRef } from "react";
import type { FormState } from "@/app/(panel)/actions";
import { guarded } from "@/lib/form-action";
import { useUi } from "./ui-text";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  id: string | number;
  name: string;
  /** Tujuan setelah dihapus. Kosong di daftar, karena barisnya hilang sendiri. */
  then?: string;
  /** Pencarian yang sedang dibuka, supaya hasilnya tampil lagi setelah dihapus. */
  search?: string;
  label: string;
  title: string;
  warning: string;
};

/** Tombol Hapus dengan pertanyaan sekali lagi sebelum datanya benar-benar hilang. */
export function DeleteDialog({ action, id, name, then, search, label, title, warning }: Props) {
  const { t } = useUi();
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, run, pending] = useActionState(guarded(action, t), {});
  return (
    <div>
      <button type="button" className="link danger" onClick={() => dialog.current?.showModal()}>{label}<span className="sr"> {name}</span></button>
      <dialog ref={dialog} aria-labelledby={heading}>
        <h2 id={heading}>{title}</h2>
        <p className="title">{name}</p>
        <p>{warning}</p>
        {state.error && <p className="notice error" role="alert">{state.error}</p>}
        <form action={run} className="actions">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="then" value={then ?? ""} />
          <input type="hidden" name="cari" value={search ?? ""} />
          <button type="button" className="btn plain" onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button className="btn danger" disabled={pending}>{pending ? t.events.removing : t.events.remove}</button>
        </form>
      </dialog>
    </div>
  );
}
