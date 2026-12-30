import { deleteEvent } from "@/app/(panel)/actions";
import { redirect } from "next/navigation";
import { Back } from "@/components/back";
import { DeleteDialog } from "@/components/delete-dialog";
import { Period } from "@/components/local-time";
import { getEvent, getSegments } from "@/lib/data";
import { clock, duration, langPair } from "@/lib/format";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.transcripts);

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (event.status !== "ended") redirect(`/acara/${id}`);
  const [segments, { lang, t }] = await Promise.all([getSegments(id), getUi()]);
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];
  const file = (format: string) => `/acara/${id}/unduh/${format}`;
  return (
    <>
      <Back to="transcripts" />
      <div className="head">
        <div>
          <h1>{event.title}</h1>
          <p>
            <Period from={event.started_at!} to={event.ended_at!} /> {duration(event.active_seconds, lang)}, {langPair(event.source_lang, event.target_lang, lang)}
            {event.speaker_name && t.transcripts.speaker(event.speaker_name)}
          </p>
        </div>
      </div>
      {event.end_reason === "idle" && <p className="notice warn">{t.transcripts.idle}</p>}
      {event.end_reason === "abandoned" && <p className="notice warn">{t.transcripts.abandoned}</p>}
      <p className="notice">{t.transcripts.summary}</p>
      {segments.length ? (
        <>
          <div className="row" style={{ margin: "20px 0" }}>
            <a className="btn plain" href={file("pdf")}>{t.transcripts.pdf}</a>
            <a className="btn plain" href={file("docx")}>{t.transcripts.word}</a>
            {langs.map((l) => <a key={l} className="btn plain" href={`${file("srt")}?bahasa=${l}`}>{t.transcripts.subtitle(t.lang[l])}</a>)}
          </div>
          <ol className="lines">
            {segments.map((s) => (
              <li key={s.seq} className={`line${event.target_lang ? " pair" : ""}`}>
                <time>{clock(s.start_ms / 1000)}</time>
                <p lang={event.source_lang}>{s.source_text}</p>
                {event.target_lang && <p lang={event.target_lang}>{s.target_text ?? t.transcripts.untranslated}</p>}
              </li>
            ))}
          </ol>
        </>
      ) : <p className="card">{t.transcripts.noText}</p>}
      <div className="section">
        <DeleteDialog action={deleteEvent} id={id} name={event.title} then="/transkrip" label={t.transcripts.remove} title={t.transcripts.removeTitle} warning={t.events.removeText} />
      </div>
    </>
  );
}
