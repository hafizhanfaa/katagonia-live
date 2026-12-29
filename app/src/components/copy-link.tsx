"use client";

import { useState } from "react";

export function CopyButton({ url, label, className }: { url: string; label: string; className: string }) {
  const [state, setState] = useState<"" | "ok" | "fail">("");
  return (
    <>
      <button
        type="button" className={className}
        onClick={() => navigator.clipboard.writeText(url).then(() => setState("ok"), () => setState("fail"))}
      >
        {state === "ok" ? "Tersalin" : label}
      </button>
      {state === "fail" && <p role="alert" style={{ overflowWrap: "anywhere" }}>Belum tersalin. Salin sendiri: {url}</p>}
    </>
  );
}

export function CopyLink({ url }: { url: string }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <input className="input" readOnly value={url} aria-label="Tautan penonton" onFocus={(e) => e.currentTarget.select()} />
      <CopyButton className="btn plain" url={url} label="Salin tautan" />
    </div>
  );
}
