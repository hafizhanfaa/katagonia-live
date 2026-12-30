"use client";

import { useEffect, useState } from "react";
import { canRecognize } from "@/lib/engine/gratis/recognition";
import type { Lang } from "@/lib/types";

/** Peringatan sebelum acara dimulai, karena acara yang sudah mulai tidak bisa dibatalkan. */
export function SpeechCheck({ lang, translated }: { lang: Lang; translated: boolean }) {
  const [able, setAble] = useState(true);
  useEffect(() => {
    let gone = false;
    void canRecognize(lang).then((yes) => { if (!gone) setAble(yes); });
    return () => { gone = true; };
  }, [lang]);
  return (
    <>
      {!able && <p className="notice warn" role="alert">Browser ini belum bisa mengubah suara menjadi teks. Buka halaman ini di Google Chrome di laptop, lalu mulai acara dari sana.</p>}
      <p className="muted">
        Mesin suara: <strong>gratis, untuk uji coba</strong>. Suara dikenali oleh layanan bawaan browser{translated && " dan teksnya diterjemahkan oleh MyMemory"}. Jangan dipakai untuk pidato rahasia.
        {translated && " Jatah terjemahan gratis terbatas setiap hari. Kalau habis, teks asli tetap berjalan."}
      </p>
    </>
  );
}
