"use client";

import { useEffect, useId, useRef, useState } from "react";

type Props = { name: string; label: string; options: { value: string; label: string }[]; defaultValue: string };

/**
 * Dropdown dengan gaya sendiri, karena daftar bawaan browser tidak bisa diberi gaya di semua browser.
 * Cara kerja papan ketiknya mengikuti pola "select-only combobox" dari W3C.
 */
export function Select({ name, label, options, defaultValue }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const chosen = Math.max(0, options.findIndex((o) => o.value === value));
  const [active, setActive] = useState(chosen);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function show(at = chosen) {
    setActive(at);
    setOpen(true);
  }
  function choose(at: number) {
    setValue(options[at].value);
    setOpen(false);
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const last = options.length - 1;
    const move: Record<string, number> = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last };
    if (e.key === "Tab") return open ? choose(active) : undefined;
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "Enter" || e.key === " ") {
      if (open) choose(active);
      else show();
    } else if (e.key in move) {
      if (open) setActive(move[e.key]);
      else show(e.key === "Home" || e.key === "End" ? move[e.key] : chosen);
    } else if (e.key.length === 1) {
      const from = open ? active : chosen;
      const order = [...options.keys()].map((i) => (from + 1 + i) % options.length);
      const hit = order.find((i) => options[i].label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (hit === undefined) return;
      show(hit);
    } else return;
    e.preventDefault();
  }

  return (
    <div className="field">
      <span className="label" id={`${id}-nama`} onClick={() => box.current?.focus()}>{label}</span>
      <div className="select">
        <div
          ref={box} className="input" role="combobox" tabIndex={0} aria-labelledby={`${id}-nama`}
          aria-expanded={open} aria-controls={`${id}-daftar`} aria-activedescendant={open ? `${id}-${active}` : undefined}
          onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}
        >
          {options[chosen].label}
        </div>
        <ul ref={list} id={`${id}-daftar`} role="listbox" aria-labelledby={`${id}-nama`} hidden={!open}>
          {options.map((o, i) => (
            <li
              key={o.value} id={`${id}-${i}`} role="option" aria-selected={i === chosen} className={i === active ? "active" : undefined}
              onMouseDown={(e) => e.preventDefault()} onMouseMove={() => i !== active && setActive(i)} onClick={() => choose(i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      </div>
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
