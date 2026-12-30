"use client";

import { useState } from "react";
import { useUi } from "./ui-text";

export function CopyButton({ url, label, className }: { url: string; label: string; className: string }) {
  const { t } = useUi();
  const [state, setState] = useState<"" | "ok" | "fail">("");
  return (
    <>
      <button
        type="button" className={className}
        onClick={() => navigator.clipboard.writeText(url).then(() => setState("ok"), () => setState("fail"))}
      >
        {state === "ok" ? t.copied : label}
      </button>
      {state === "fail" && <p role="alert" style={{ overflowWrap: "anywhere" }}>{t.notCopied} {url}</p>}
    </>
  );
}

export function CopyLink({ url }: { url: string }) {
  const { t } = useUi();
  return (
    <div className="stack" style={{ gap: 10 }}>
      <input className="input" readOnly value={url} aria-label={t.viewerLink} onFocus={(e) => e.currentTarget.select()} />
      <CopyButton className="btn plain" url={url} label={t.copyLink} />
    </div>
  );
}
