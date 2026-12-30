"use client";

import { useEffect } from "react";
import { logError } from "@/lib/log-error";
import { useCookieUi } from "@/components/ui-text";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => logError("broken", error), [error]);
  const { lang, t } = useCookieUi();
  return (
    <html lang={lang}>
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "20vh 24px", color: "#283272" }}>
        <title>Katagonia Live</title>
        <h1>{t.page.broken}</h1>
        <p>{t.page.brokenHelp}</p>
        <button onClick={() => retry()} style={{ padding: "12px 24px", font: "inherit" }}>{t.live.retry}</button>
      </body>
    </html>
  );
}
