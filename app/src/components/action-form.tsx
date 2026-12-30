"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/(panel)/actions";
import { FormResult } from "./field";
import { guarded } from "@/lib/form-action";
import { useUi } from "./ui-text";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  /** Tidak bisa dibatalkan. Selama dikirim, dialognya tidak bisa ditutup supaya tidak dikira batal. */
  danger?: boolean;
  /** Untuk formulir di dalam dialog: ada tombol Batal, dan setelah berhasil tinggal pesannya. */
  onClose?: () => void;
};

/** Form dengan pesan berhasil/gagal. Isian tidak hilang kalau server menolak. */
export function ActionForm({ action, submit, children, className = "stack", resetOnSuccess, danger, onClose }: Props) {
  const { t } = useUi();
  const [state, run, pending] = useActionState(guarded(action, t), {});
  const done = Boolean(onClose && state.ok);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && resetOnSuccess) form.current?.reset(); }, [state, resetOnSuccess]);
  const locked = Boolean(danger && pending);
  useEffect(() => {
    const dialog = locked && form.current?.closest("dialog");
    if (!dialog) return;
    const stay = (e: Event) => { if (!(e instanceof KeyboardEvent) || e.key === "Escape") e.preventDefault(); };
    // `cancel` saja tidak cukup: Chrome tetap menutup dialog pada Escape kedua.
    dialog.addEventListener("cancel", stay);
    window.addEventListener("keydown", stay);
    return () => { dialog.removeEventListener("cancel", stay); window.removeEventListener("keydown", stay); };
  }, [locked]);
  return (
    <form
      ref={form} className={className}
      onSubmit={(e) => {
        // Bukan atribut `action`, karena React mengosongkan isian setelah action selesai.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {!done && <FormResult value={state}>{children}</FormResult>}
      {state.error && !state.field && <p className="notice error" role="alert">{state.error}</p>}
      {state.ok && <p className="notice" role="status">{state.ok}</p>}
      <div className="actions">
        {onClose && <button type="button" className="btn plain" disabled={locked} onClick={onClose}>{done ? t.close : t.cancel}</button>}
        {!done && <button className={danger ? "btn danger" : "btn"} disabled={pending}>{pending ? t.wait : submit}</button>}
      </div>
    </form>
  );
}
