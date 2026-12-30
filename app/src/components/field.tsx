"use client";

import { createContext, useContext, useId, useState } from "react";
import type { FormState } from "@/app/(panel)/actions";
import { UI, type UiLang } from "@/lib/ui";
import { useUi } from "./ui-text";

/** Jawaban terakhir dari server, supaya pesan muncul di kolom yang dimaksud. */
export const FormResult = createContext<FormState>({});

type Control = HTMLInputElement | HTMLTextAreaElement;
type Props = Omit<React.ComponentProps<"input">, "ref"> & { name: string; label: string; rows?: number; lang?: UiLang };

/** Kolom isian dengan nama dan pesan galat di bawahnya. Dengan `rows` menjadi kolom beberapa baris. */
export function Field({ label, rows, lang, ...props }: Props) {
  const id = useId();
  const ui = useUi();
  const t = UI[lang ?? ui.lang];
  const result = useContext(FormResult);
  const [local, setLocal] = useState("");
  const [answered, setAnswered] = useState<FormState>();
  const error = local || (result.field === props.name && result !== answered ? result.error : "");

  const shared = {
    id, className: "input", "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-galat` : undefined,
    onInput: () => { setLocal(""); setAnswered(result); },
    onInvalid: (e: React.InvalidEvent<Control>) => {
      e.preventDefault(); // menggantikan balon pesan bawaan browser
      const el = e.currentTarget;
      setLocal(el.validity.valueMissing ? t.required : el.validity.tooShort ? t.tooShort(el.minLength) : el.validationMessage);
      const first = [...(el.form?.elements ?? [])].find((x) => "validity" in x && !(x as Control).validity.valid);
      if (first === el) el.focus();
    },
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {rows ? <textarea {...(props as React.ComponentProps<"textarea">)} {...shared} rows={rows} /> : <input {...props} {...shared} />}
      {error && <p className="field-error" id={`${id}-galat`} role="alert">{error}</p>}
    </div>
  );
}
