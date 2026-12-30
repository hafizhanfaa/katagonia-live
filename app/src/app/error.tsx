"use client";

import { MessagePage } from "@/components/message-page";
import { useCookieUi } from "@/components/ui-text";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { lang, t } = useCookieUi();
  return (
    <MessagePage lang={lang} title={t.page.broken} action={<button className="btn" onClick={() => retry()}>{t.live.retry}</button>}>
      {t.page.brokenHelp}
      {error.digest && t.page.report(error.digest)}
    </MessagePage>
  );
}
