import Form from "next/form";
import Link from "next/link";
import { Field } from "./field";
import { CopyButton } from "@/components/copy-link";
import { StartedAt } from "@/components/local-time";
import { viewerUrl } from "@/lib/env";
import { langPair } from "@/lib/format";
import { eventQr } from "@/lib/qr";
import type { EventRow } from "@/lib/types";
import { getUi } from "@/lib/ui/server";

/** Panel utama dashboard untuk acara yang sedang berjalan atau berikutnya. */
export async function EventStage({ event }: { event: EventRow }) {
  const { lang, t } = await getUi();
  const draft = event.status === "draft";
  return (
    <section className="stage" aria-labelledby="panggung">
      <div>
        <p className={`stage-status${event.status === "live" ? " live" : ""}`}>{t.events.status[event.status]}</p>
        <h2 id="panggung" className={event.title.length > 45 ? "long" : undefined}>{event.title}</h2>
        <p className="stage-info">
          {langPair(event.source_lang, event.target_lang, lang)}
          {event.speaker_name && t.events.speaker(event.speaker_name)}
          {!draft && event.started_at && <StartedAt at={event.started_at} />}
        </p>
        <div className="row">
          <Link className="btn light" href={draft ? `/acara/${event.id}` : `/acara/${event.id}/langsung`}>{draft ? t.events.prepareEvent : t.events.openEvent}</Link>
          <CopyButton className="btn outline" url={viewerUrl(event.code)} label={t.events.copyViewer} />
        </div>
      </div>
      <figure className="stage-qr">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
        <img src={await eventQr(event.code)} alt={t.qrAlt} width={176} height={176} />
        <figcaption>{t.events.scan}</figcaption>
      </figure>
    </section>
  );
}

export async function NewEventStage() {
  const { t } = await getUi();
  return (
    <section className="stage" aria-labelledby="panggung">
      <div>
        <h2 id="panggung">{t.events.next}</h2>
        <Form action="/acara/baru" className="stage-form">
          <Field label={t.events.name} name="nama" required minLength={3} maxLength={120} placeholder={t.events.nameExample} autoComplete="off" />
          <button className="btn light">{t.events.create}</button>
        </Form>
      </div>
    </section>
  );
}

export async function NoPlanStage() {
  const { t } = await getUi();
  return (
    <section className="stage" aria-labelledby="panggung">
      <div>
        <h2 id="panggung">{t.events.noPlanTitle}</h2>
        <p className="stage-info">{t.events.noPlan}</p>
        <Link className="btn light" href="/langganan">{t.events.choosePlan}</Link>
      </div>
    </section>
  );
}
