"use client";

import { useEffect, useRef, useState } from "react";
import { MicrophonePicker } from "./microphone-picker";
import { useUi } from "./ui-text";
import type { Voice } from "@/lib/engine/types";
import { loudness, type MicError, microphoneFor, openMicrophone } from "@/lib/microphone";

type State = "idle" | "asking" | "quiet" | "good" | "denied" | "missing";

/** Mengukur kerasnya suara di laptop ini saja. Tidak ada suara yang dikirim atau disimpan. */
export function MicTest({ voice }: { voice: Voice }) {
  const { t } = useUi();
  const [state, setState] = useState<State>("idle");
  const [level, setLevel] = useState(0);
  const cleanup = useRef<(() => void) | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      cleanup.current?.();
    };
  }, []);

  async function start() {
    setState("asking");
    // Harus dibuat saat tombol diklik. Kalau menunggu izin dulu, Firefox membiarkannya mati dan bar tidak bergerak.
    const audio = new AudioContext();
    let stream: MediaStream;
    try {
      stream = await openMicrophone(microphoneFor(voice));
    } catch (e) {
      void audio.close();
      return setState((e as MicError).problem);
    }
    if (gone.current) { // halamannya sudah ditinggalkan sebelum izin dijawab
      stream.getTracks().forEach((track) => track.stop());
      return void audio.close();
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
  function stop() {
    cleanup.current?.();
    setLevel(0);
    setState("idle");
  }
  const running = state === "quiet" || state === "good";
  return (
    <div className="stack">
      <p role="status">{t.mic[state]}</p>
      <MicrophonePicker
        voice={voice} refresh={running ? "menyala" : "mati"} disabled={state === "asking"}
        onPick={() => {
          stop();
          if (running || state === "missing") void start();
        }}
      />
      <div className="meter" role="meter" aria-label={t.mic.level} aria-valuemin={0} aria-valuemax={100} aria-valuenow={level}>
        <i style={{ width: `${level}%` }} />
      </div>
      <div>
        <button
          type="button" className="btn plain" disabled={state === "asking"}
          onClick={() => (running ? stop() : void start())}
        >
          {running ? t.mic.done : t.mic.check}
        </button>
      </div>
    </div>
  );
}
