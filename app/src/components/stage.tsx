import Form from "next/form";
import Link from "next/link";
import { CopyButton } from "@/components/copy-link";
import { viewerUrl } from "@/lib/env";
import { langPair, timeText } from "@/lib/format";
import { eventQr } from "@/lib/qr";
import type { EventRow } from "@/lib/types";

const STATUS = { live: "Sedang berlangsung", paused: "Dijeda", draft: "Siap dimulai", ended: "Selesai" } as const;

/** Panel utama dashboard untuk acara yang sedang berjalan atau berikutnya. */
export async function EventStage({ event }: { event: EventRow }) {
  const draft = event.status === "draft";
  return (
    <section className="stage" aria-labelledby="panggung">
      <div>
        <p className={`stage-status${event.status === "live" ? " live" : ""}`}>{STATUS[event.status]}</p>
        <h2 id="panggung" className={event.title.length > 45 ? "long" : undefined}>{event.title}</h2>
        <p className="stage-info">
          {langPair(event.source_lang, event.target_lang)}
          {event.speaker_name && `, pembicara ${event.speaker_name}`}
          {!draft && event.started_at && `, mulai ${timeText(event.started_at)} WIB`}
        </p>
        <div className="row">
          <Link className="btn light" href={draft ? `/acara/${event.id}` : `/acara/${event.id}/langsung`}>{draft ? "Siapkan acara" : "Buka acara"}</Link>
          <CopyButton className="btn outline" url={viewerUrl(event.code)} label="Salin tautan penonton" />
        </div>
      </div>
      <figure className="stage-qr">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
        <img src={await eventQr(event.code)} alt="Kode QR untuk penonton" width={176} height={176} />
        <figcaption>Pindai untuk membuka teks di ponsel</figcaption>
      </figure>
    </section>
  );
}

export function NewEventStage() {
  return (
    <section className="stage" aria-labelledby="panggung">
      <div>
        <h2 id="panggung">Siapkan acara berikutnya</h2>
        <Form action="/acara/baru" className="stage-form">
          <div>
            <label htmlFor="nama">Nama acara</label>
            <input id="nama" name="nama" className="input" required minLength={3} maxLength={120} placeholder="mis. Pidato pembukaan" autoComplete="off" />
          </div>
          <button className="btn light">Buat acara</button>
        </Form>
      </div>
    </section>
  );
}

export function NoPlanStage() {
  return (
    <section className="stage" aria-labelledby="panggung">
      <div>
        <h2 id="panggung">Pilih paket untuk acara pertama</h2>
        <p className="stage-info">Akun Anda belum punya paket. Setelah memilih, Anda bisa langsung membuat acara.</p>
        <Link className="btn light" href="/langganan">Lihat pilihan paket</Link>
      </div>
    </section>
  );
}
