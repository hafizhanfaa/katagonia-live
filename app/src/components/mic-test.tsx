"use client";

import { useEffect, useRef, useState } from "react";

type State = "idle" | "asking" | "quiet" | "good" | "denied" | "missing";
const TEXT: Record<State, string> = {
  idle: "Pastikan suara dari mikrofon panggung atau mixer masuk ke laptop ini.",
  asking: "Izinkan pemakaian mikrofon di browser.",
  quiet: "Mikrofon menyala, tetapi belum ada suara. Coba bicara.",
  good: "Suara terdengar. Mikrofon siap dipakai.",
  denied: "Browser menolak akses mikrofon. Buka izinnya lewat ikon di sebelah alamat situs.",
  missing: "Mikrofon tidak ditemukan. Periksa kabel atau pengaturan suara laptop.",
};

/** Mengukur kerasnya suara di laptop ini saja. Tidak ada suara yang dikirim atau disimpan. */
export function MicTest() {
  const [state, setState] = useState<State>("idle");
  const [level, setLevel] = useState(0);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  async function start() {
    setState("asking");
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      return setState((e as DOMException).name === "NotAllowedError" ? "denied" : "missing");
    }
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let heard = 0;
    setState("quiet");
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
      setLevel(Math.min(100, Math.round(rms * 400)));
      if (rms > 0.02 && ++heard === 5) setState("good");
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
