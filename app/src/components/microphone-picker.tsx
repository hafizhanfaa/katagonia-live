"use client";

import { useEffect, useState } from "react";
import { canPickMicrophone, chooseMicrophone, chosenMicrophone, listMicrophones, type Microphone } from "@/lib/microphone";
import type { Voice } from "@/lib/engine/types";
import { Select } from "./select";
import { useUi } from "./ui-text";

type Props = {
  voice: Voice;
  /** Berubah setelah izin diberikan, karena nama mikrofon baru terlihat setelah itu. */
  refresh: string;
  disabled?: boolean;
  /** Di layar acara, yang tempatnya sempit. */
  up?: boolean;
  /** Pilihannya sudah disimpan saat ini dipanggil. */
  onPick: () => void;
};

export function MicrophonePicker({ voice, refresh, disabled, up, onPick }: Props) {
  const { t } = useUi();
  const [found, setFound] = useState<{ preferred: string; all: Microphone[] } | null>(null);
  const [able, setAble] = useState(true);
  const [picked, setPicked] = useState<Microphone | null>(null);

  useEffect(() => {
    let gone = false;
    const look = async () => {
      const now = await listMicrophones();
      if (gone) return;
      setAble(canPickMicrophone(voice));
      setPicked(chosenMicrophone());
      setFound(now);
    };
    void look();
    navigator.mediaDevices?.addEventListener("devicechange", look);
    return () => {
      gone = true;
      navigator.mediaDevices?.removeEventListener("devicechange", look);
    };
  }, [voice, refresh]);

  if (!able) return up ? null : <p className="muted">{t.mic.cannotPick}</p>;
  if (!found?.all.length) return null;
  const options = [
    { value: "", label: found.preferred ? `${t.mic.standard} (${found.preferred})` : t.mic.standard },
    ...found.all.map(({ id, label }) => ({ value: id, label })),
  ];
  if (picked && !found.all.some((m) => m.id === picked.id)) options.push({ value: picked.id, label: t.mic.gone(picked.label) });
  return (
    <Select
      label={t.mic.pick} options={options} value={picked?.id ?? ""} disabled={disabled} up={up}
      onChange={(id) => {
        const next = found.all.find((m) => m.id === id) ?? null;
        if (id && !next) return; // yang sudah dicabut tidak bisa dipilih
        chooseMicrophone(next);
        setPicked(next);
        onPick();
      }}
    />
  );
}
