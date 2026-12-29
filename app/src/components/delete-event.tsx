"use client";

import { useActionState, useRef } from "react";
import { deleteEvent } from "@/app/(panel)/actions";

export function DeleteEvent({ id, from, label, warning }: { id: string; from: "transkrip" | "dashboard"; label: string; warning: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, run, pending] = useActionState(deleteEvent, {});
  return (
    <>
      <button type="button" className="link danger" onClick={() => dialog.current?.showModal()}>{label}</button>
      <dialog ref={dialog} aria-labelledby="hapus">
        <h2 id="hapus">{label}?</h2>
        <p>{warning}</p>
        {state.error && <p className="notice error" role="alert">{state.error}</p>}
        <form action={run} className="actions">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="from" value={from} />
          <button type="button" className="btn plain" onClick={() => dialog.current?.close()}>Batal</button>
          <button className="btn danger" disabled={pending}>{pending ? "Menghapus…" : "Hapus"}</button>
        </form>
      </dialog>
    </>
  );
}
