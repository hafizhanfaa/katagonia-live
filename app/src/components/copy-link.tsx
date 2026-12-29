"use client";

import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [state, setState] = useState<"" | "ok" | "fail">("");
  return (
    <div className="stack" style={{ gap: 10 }}>
      <input className="input" readOnly value={url} aria-label="Tautan penonton" onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button" className="btn plain"
        onClick={() => navigator.clipboard.writeText(url).then(() => setState("ok"), () => setState("fail"))}
      >
        {state === "ok" ? "Tersalin" : "Salin tautan"}
      </button>
      {state === "fail" && <p role="alert">Belum tersalin. Pilih teks di atas, lalu salin sendiri.</p>}
    </div>
  );
}
