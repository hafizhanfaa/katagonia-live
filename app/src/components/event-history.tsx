import Link from "next/link";
import { dateText, duration, langPair } from "@/lib/format";
import type { Lang } from "@/lib/types";

export type EndedEvent = {
  id: string;
  title: string;
  source_lang: Lang;
  target_lang: Lang | null;
  ended_at: string;
  active_seconds: number;
};
export type Quote = { text: string; translation?: string | null };

/** Acara yang sudah selesai, dikenali dari kalimatnya dan bukan cuma dari judulnya. */
export function EventHistory({ events, quotes }: { events: EndedEvent[]; quotes: Map<string, Quote> }) {
  return (
    <ul className="history">
      {events.map((e) => {
        const quote = quotes.get(e.id);
        return (
          <li key={e.id}>
            <div>
              <h3>{e.title}</h3>
              <p className="muted">{langPair(e.source_lang, e.target_lang)}</p>
            </div>
            {quote ? (
              <p className="quote">
                {quote.text}
                {quote.translation && <small lang={e.target_lang ?? undefined}>{quote.translation}</small>}
              </p>
            ) : <p className="muted">Tidak ada teks yang tersimpan.</p>}
            <p className="muted">{dateText(e.ended_at)}<br />{duration(e.active_seconds)}</p>
            <Link href={`/acara/${e.id}/transkrip`}>Lihat transkrip<span className="sr"> {e.title}</span></Link>
          </li>
        );
      })}
    </ul>
  );
}
