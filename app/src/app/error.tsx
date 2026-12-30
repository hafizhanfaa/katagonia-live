"use client";

import { useEffect } from "react";
import { MessagePage } from "@/components/message-page";
import { isOffline } from "@/lib/errors";
import { logError } from "@/lib/log-error";
import { useCookieUi } from "@/components/ui-text";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { lang, t } = useCookieUi();
  const offline = isOffline(error);
  useEffect(() => logError("broken", error), [error]);
  return (
    <MessagePage lang={lang} title={offline ? t.page.offline : t.page.broken} action={<button className="btn" onClick={() => retry()}>{t.live.retry}</button>}>
      {offline ? t.page.offlineHelp : t.page.brokenHelp}
      {error.digest && t.page.report(error.digest)}
    </MessagePage>
  );
}
