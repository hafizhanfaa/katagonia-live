import { deleteEvent } from "@/app/(panel)/actions";
import Link from "next/link";
import { DeleteDialog } from "./delete-dialog";
import { LocalDate } from "./local-time";
import { duration, langPair } from "@/lib/format";
import type { Lang } from "@/lib/types";
import { getUi } from "@/lib/ui/server";

export type EndedEvent = {
  id: string;
  title: string;
  source_lang: Lang;
  target_lang: Lang | null;
  ended_at: string;
  active_seconds: number;
  /** Kalimat yang cocok dengan pencarian. Hanya ada saat mencari. */
  snippet?: string | null;
};

export async function EventHistory({ events }: { events: EndedEvent[] }) {
  const { lang, t } = await getUi();
  return (
    <ul className="history">
      {events.map((e) => (
        <li key={e.id}>
          <div>
            <h3>{e.title}</h3>
            <p className="muted">{langPair(e.source_lang, e.target_lang, lang)}</p>
            {e.snippet && <p className="quote">{e.snippet}</p>}
          </div>
          <p className="muted"><LocalDate at={e.ended_at} /><br />{duration(e.active_seconds, lang)}</p>
          <div className="history-actions">
            <Link className="btn plain" href={`/acara/${e.id}/transkrip`}>{t.events.open}<span className="sr"> {e.title}</span></Link>
            <DeleteDialog action={deleteEvent} id={e.id} name={e.title} label={t.events.remove} title={t.events.removeTitle} warning={t.events.removeText} />
          </div>
        </li>
      ))}
    </ul>
  );
}
