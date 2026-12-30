"use client";

import { useEffect, useState } from "react";
import { useUi } from "./ui-text";
import { canRecognize } from "@/lib/engine/gratis/recognition";
import type { Lang } from "@/lib/types";

/** Peringatan sebelum acara dimulai, karena acara yang sudah mulai tidak bisa dibatalkan. */
export function SpeechCheck({ lang, translated }: { lang: Lang; translated: boolean }) {
  const { t } = useUi();
  const [able, setAble] = useState(true);
  useEffect(() => {
    let gone = false;
    void canRecognize(lang).then((yes) => { if (!gone) setAble(yes); });
    return () => { gone = true; };
  }, [lang]);
  return (
    <>
      {!able && <p className="notice warn" role="alert">{t.prep.unable}</p>}
      <p className="muted">{t.prep.engine} <strong>{t.prep.free}</strong>. {translated ? t.prep.freeTranslated : t.prep.freePlain}</p>
    </>
  );
}
