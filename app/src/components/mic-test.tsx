"use client";

import { useEffect, useRef, useState } from "react";
import { loudness, MIC_PROBLEM, type MicError, openMicrophone } from "@/lib/microphone";

type State = "idle" | "asking" | "quiet" | "good" | "denied" | "missing";
const TEXT: Record<State, string> = {
  idle: "Pastikan suara dari mikrofon panggung atau mixer masuk ke laptop ini.",
  asking: "Izinkan pemakaian mikrofon di browser.",
  quiet: "Mikrofon menyala, tetapi belum ada suara. Coba bicara.",
  good: "Suara terdengar. Mikrofon siap dipakai.",
  ...MIC_PROBLEM,
};

/** Mengukur kerasnya suara di laptop ini saja. Tidak ada suara yang dikirim atau disimpan. */
export function MicTest() {
  const [state, setState] = useState<State>("idle");
  const [level, setLevel] = useState(0);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  async function start() {
    setState("asking");
    // Harus dibuat saat tombol diklik. Kalau menunggu izin dulu, Firefox membiarkannya mati dan bar tidak bergerak.
    const audio = new AudioContext();
    let stream: MediaStream;
    try {
      stream = await openMicrophone();
    } catch (e) {
      void audio.close();
      return setState((e as MicError).problem);
    }
    const analyser = audio.createAnalyser();
    analyser.fftSize = 8192; // sekitar 0,2 detik, supaya tidak ada suara yang terlewat di antara dua pengukuran
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let heard = 0;
    setState("quiet");
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const now = loudness(samples);
      setLevel(now);
      if (now > 40 && ++heard === 5) setState("good");
    }, 100);
    cleanup.current = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void audio.close();
      cleanup.current = null;
    };
  }
  const running = state === "quiet" || state === "good";
  return (
    <div className="stack">
      <p role="status">{TEXT[state]}</p>
      <div className="meter" role="meter" aria-label="Kerasnya suara" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level}>
        <i style={{ width: `${level}%` }} />
      </div>
      <div>
        <button
          type="button" className="btn plain" disabled={state === "asking"}
          onClick={() => {
            if (!running) return void start();
            cleanup.current?.();
            setLevel(0);
            setState("idle");
          }}
        >
          {running ? "Selesai mengecek" : "Cek mikrofon"}
        </button>
      </div>
    </div>
  );
}
