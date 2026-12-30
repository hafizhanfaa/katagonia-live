"use client";

import Link from "next/link";
import { MessagePage } from "./message-page";
import { useCookieUi } from "./ui-text";

/** Bahasanya dibaca di browser. Kalau dibaca di server, semua halaman statis ikut menjadi dinamis. */
export function NotFoundPage() {
  const { lang, t } = useCookieUi();
  return (
    <MessagePage lang={lang} title={t.page.notFound} action={<Link className="btn" href="/dashboard">{t.live.toDashboard}</Link>}>
      {t.page.notFoundHelp}
    </MessagePage>
  );
}
