"use client";

import Image from "next/image";
import { useEffect } from "react";
import { setLang, TEXT, useLang } from "./text";

/** Bingkai halaman akun: logo, pilihan bahasa, dan kartu biru di samping formulir. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  const t = TEXT[lang];
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  /* Halaman awal bukan halaman React, jadi tautannya harus memuat penuh (<a>, bukan <Link>). */
  /* eslint-disable @next/next/no-html-link-for-pages */
  return (
    <div className="auth-body">
      <header className="auth-top">
        <a className="auth-logo" href="/" aria-label={t.home}><Image src="/beranda/assets/images/logo.png" alt="" width={196} height={110} priority /></a>
        <div className="auth-top-actions">
          <a className="auth-back" href="/"><span aria-hidden="true">←</span> <span>{t.back}</span></a>
          <button className="auth-lang" type="button" aria-label={t.switchLang} onClick={() => setLang(lang === "en" ? "id" : "en")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {lang === "en" ? <img src="/beranda/assets/icons/flag-uk.svg" alt="" width={26} height={26} /> : <span className="flag-id" aria-hidden="true" />}
            {lang.toUpperCase()}
          </button>
        </div>
      </header>
      <main className="auth-main">
        <div className="auth-card">
          <aside className="auth-aside">
            <p className="auth-kicker">KATAGONIA LIVE</p>
            <p className="auth-aside-title"><span>{t.a1}</span> <span>{t.a2}</span> <span className="auth-better">{t.a3}</span></p>
            <ul className="auth-points">{t.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </aside>
          <section className="auth-form-wrap">{children}</section>
        </div>
      </main>
    </div>
  );
}
