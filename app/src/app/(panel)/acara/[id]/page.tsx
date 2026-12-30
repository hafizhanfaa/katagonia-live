import { deleteEvent } from "@/app/(panel)/actions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Back } from "@/components/back";
import { CopyLink } from "@/components/copy-link";
import { DeleteDialog } from "@/components/delete-dialog";
import { MicTest } from "@/components/mic-test";
import { SpeechCheck } from "@/components/speech-check";
import { StartEvent } from "@/components/start-event";
import { getAccount, getEvent } from "@/lib/data";
import { viewerUrl } from "@/lib/env";
import { langPair } from "@/lib/format";
import { eventQr } from "@/lib/qr";
import { voiceFor } from "@/lib/speech";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.prep.title);

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [account, event, { lang, t }] = await Promise.all([getAccount(), getEvent(id), getUi()]);
  if (event.status === "ended") redirect(`/acara/${id}/transkrip`);
  if (event.status !== "draft") redirect(`/acara/${id}/langsung`);
  const voice = voiceFor(account.email);
  const url = viewerUrl(event.code);
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];

  return (
    <>
      <Back to="events" />
      <div className="head">
        <div>
          <h1>{event.title}</h1>
          <p>{t.kind[event.kind]}, {langPair(event.source_lang, event.target_lang, lang)}{event.speaker_name && t.events.speaker(event.speaker_name)}</p>
        </div>
        <div className="row"><StartEvent id={id} /></div>
      </div>
      <div className="prep">
        <div className="stack">
          <section className="card stack"><h2>{t.prep.mic}</h2><MicTest voice={voice} />
            {voice === "soniox" && <p className="muted">{t.prep.engine} <strong>Soniox</strong></p>}
            {voice === "browser" && <SpeechCheck lang={event.source_lang} translated={event.target_lang !== null} />}
          </section>
          <section className="card stack">
            <h2>{t.prep.screens}</h2>
            <p>{t.prep.screensHelp}</p>
            <div className="links">
              {langs.map((l) => (
                <a key={l} href={`/a/${event.code}/layar?bahasa=${l}`} target="_blank" rel="noreferrer">{t.led(t.lang[l])}</a>
              ))}
              {account.limits?.can_overlay
                ? langs.map((l) => (
                    <a key={l} href={`/a/${event.code}/siaran?bahasa=${l}`} target="_blank" rel="noreferrer">{t.prep.overlay(t.lang[l])}</a>
                  ))
                : <p className="muted">{t.prep.overlayPlan} <Link href="/langganan">{t.seePlans}</Link></p>}
            </div>
          </section>
        </div>
        <section className="card stack">
          <h2>{t.prep.viewers}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
          <img className="qr" src={await eventQr(event.code)} alt={t.qrAlt} width={220} height={220} />
          <p>{t.prep.viewersHelp}</p>
          <p>{t.prep.consent}</p>
          <CopyLink url={url} />
        </section>
      </div>
      <div className="section">
        <DeleteDialog action={deleteEvent} id={id} name={event.title} then="/dashboard" label={t.prep.remove} title={t.prep.removeTitle} warning={t.prep.removeText} />
      </div>
    </>
  );
}
