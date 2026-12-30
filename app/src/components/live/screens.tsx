"use client";

import Image from "next/image";
import { LANG_NAME, type Lang } from "@/lib/types";
import { pick, useLive, useWakeLock, type LiveInfo, type LiveLine } from "./use-live";
import { WORDS } from "./words";

/** Kalimat sekarang dan satu kalimat sebelumnya. */
function latest(lines: LiveLine[], interim: { s: string; t: string | null } | null, lang: Lang, source: Lang) {
  const text = (l?: { s: string; t: string | null }) => (l ? pick(l, lang, source) : "");
  const current = text(interim ?? undefined);
  return current
    ? { old: text(lines.at(-1)), current }
    : { old: text(lines.at(-2)), current: text(lines.at(-1)) };
}
const choose = (wanted: Lang | null, info: LiveInfo): Lang =>
  wanted && (wanted === info.source || wanted === info.target) ? wanted : (info.target ?? info.source);

export function LedScreen({ code, relay, wanted, qr }: { code: string; relay: string; wanted: Lang | null; qr: string }) {
  const { status, info, lines, interim } = useLive(code, relay, true);
  useWakeLock(status !== "ended");
  const lang = info && choose(wanted, info);
  const { old, current } = info && lang ? latest(lines, interim, lang, info.source) : { old: "", current: "" };
  const w = WORDS[lang ?? wanted ?? "id"];
  const message =
    status === "ended" ? w.ledEnded
    : status === "paused" ? w.paused
    : status === "draft" ? w.ledSoon
    : status === "not_found" ? w.missing
    : status === "loading" ? w.opening
    : null;

  return (
    <main className="led">
      <div className="led-top">
        <Image src="/logo-putih.png" alt="Katagonia Live" width={590} height={142} priority />
        {status === "live" && lang && <span>{LANG_NAME[lang]}</span>}
      </div>
      {message ? (
        <div className="led-text"><p className="cur" role="status">{message}</p></div>
      ) : (
        <div className="led-text" lang={lang ?? undefined}>
          {info?.speaker && <p className="who">{info.speaker}</p>}
          {old && <p className="old">{old}</p>}
          <p className="cur">{current}</p>
        </div>
      )}
      {status !== "ended" && status !== "not_found" && (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
          <img src={qr} alt={w.qr} width={300} height={300} />
          {w.scan}
        </figure>
      )}
    </main>
  );
}

/** Latar transparan untuk ditempel di video siaran. Kosong saat tidak ada teks, termasuk ketika gangguan. */
export function BroadcastOverlay({ code, relay, wanted }: { code: string; relay: string; wanted: Lang | null }) {
  const { status, info, lines, interim } = useLive(code, relay, true);
  const text = status === "live" && info ? latest(lines, interim, choose(wanted, info), info.source).current : "";
  return <main className="overlay">{text && <div><p>{text}</p></div>}</main>;
}
