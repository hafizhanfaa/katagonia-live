import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { DeleteEvent } from "@/components/delete-event";
import { MicTest } from "@/components/mic-test";
import { SpeechCheck } from "@/components/speech-check";
import { StartEvent } from "@/components/start-event";
import { getAccount, getEvent } from "@/lib/data";
import { viewerUrl } from "@/lib/env";
import { langPair } from "@/lib/format";
import { eventQr } from "@/lib/qr";
import { voiceFor } from "@/lib/speech";
import { KIND_NAME, LANG_NAME } from "@/lib/types";

export const metadata = { title: "Persiapan acara" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [account, event] = await Promise.all([getAccount(), getEvent(id)]);
  if (event.status === "ended") redirect(`/acara/${id}/transkrip`);
  if (event.status !== "draft") redirect(`/acara/${id}/langsung`);
  const voice = voiceFor(account.email);
  const url = viewerUrl(event.code);
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];

  return (
    <>
      <div className="head">
        <div>
          <h1>{event.title}</h1>
          <p>{KIND_NAME[event.kind]}, {langPair(event.source_lang, event.target_lang)}{event.speaker_name && `, pembicara ${event.speaker_name}`}</p>
        </div>
        <div className="row"><StartEvent id={id} /></div>
      </div>
      <div className="prep">
        <div className="stack">
          <section className="card stack"><h2>Cek mikrofon</h2><MicTest />
            {voice === "soniox" && <p className="muted">Mesin suara: <strong>Soniox</strong></p>}
            {voice === "browser" && <SpeechCheck lang={event.source_lang} translated={event.target_lang !== null} />}
          </section>
          <section className="card stack">
            <h2>Layar di lokasi dan siaran</h2>
            <p>Buka di komputer yang tersambung ke layar. Teks muncul sendiri begitu acara dimulai.</p>
            <div className="links">
              {langs.map((l) => (
                <a key={l} href={`/a/${event.code}/layar?bahasa=${l}`} target="_blank" rel="noreferrer">Layar LED, {LANG_NAME[l]}</a>
              ))}
              {account.limits?.can_overlay
                ? langs.map((l) => (
                    <a key={l} href={`/a/${event.code}/siaran?bahasa=${l}`} target="_blank" rel="noreferrer">Teks untuk video siaran, {LANG_NAME[l]}</a>
                  ))
                : <p className="muted">Teks untuk video siaran tersedia di paket Per acara dan Pro. <Link href="/langganan">Lihat paket</Link></p>}
            </div>
          </section>
        </div>
        <section className="card stack">
          <h2>Untuk penonton</h2>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR berupa data URL */}
          <img className="qr" src={await eventQr(event.code)} alt="Kode QR untuk penonton" width={220} height={220} />
          <p>Penonton memindai QR ini atau membuka tautannya. Tidak perlu akun atau aplikasi.</p>
          <p>Beri tahu pembicara bahwa acara ini ditranskripsikan. Pemberitahuan yang sama tampil di ponsel penonton.</p>
          <CopyLink url={url} />
        </section>
      </div>
      <div className="section">
        <DeleteEvent id={id} from="dashboard" label="Hapus acara" warning="Tautan dan QR acara ini tidak bisa dipakai lagi." />
      </div>
    </>
  );
}
