import Link from "next/link";
import { redirect } from "next/navigation";
import { DeleteEvent } from "@/components/delete-event";
import { getEvent, getSegments } from "@/lib/data";
import { clock, dateText, duration, langPair, timeText } from "@/lib/format";
import { LANG_NAME } from "@/lib/types";

export const metadata = { title: "Transkrip" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (event.status !== "ended") redirect(`/acara/${id}`);
  const segments = await getSegments(id);
  const langs = event.target_lang ? [event.source_lang, event.target_lang] : [event.source_lang];
  const file = (format: string) => `/acara/${id}/unduh/${format}`;
  return (
    <>
      <p><Link href="/transkrip">Semua transkrip</Link></p>
      <div className="head" style={{ marginTop: 14 }}>
        <div>
          <h1>{event.title}</h1>
          <p>
            {dateText(event.started_at!)}, {timeText(event.started_at!)} sampai {timeText(event.ended_at!)} WIB. {duration(event.active_seconds)}, {langPair(event.source_lang, event.target_lang)}
            {event.speaker_name && `. Pembicara ${event.speaker_name}`}
          </p>
        </div>
      </div>
      {event.end_reason === "idle" && <p className="notice warn">Acara ini ditutup otomatis karena 30 menit tidak ada suara.</p>}
      {event.end_reason === "abandoned" && <p className="notice warn">Acara ini ditutup otomatis karena dijeda lebih dari 12 jam.</p>}
      <p className="notice">Ringkasan AI: segera hadir. Untuk sekarang tersedia transkrip lengkapnya.</p>
      {segments.length ? (
        <>
          <div className="row" style={{ margin: "20px 0" }}>
            <a className="btn plain" href={file("pdf")}>Unduh PDF</a>
            <a className="btn plain" href={file("docx")}>Unduh Word</a>
            {langs.map((l) => <a key={l} className="btn plain" href={`${file("srt")}?bahasa=${l}`}>Subtitle {LANG_NAME[l]} (SRT)</a>)}
          </div>
          <ol className="lines">
            {segments.map((s) => (
              <li key={s.seq} className={`line${event.target_lang ? " pair" : ""}`}>
                <time>{clock(s.start_ms / 1000)}</time>
                <p lang={event.source_lang}>{s.source_text}</p>
                {event.target_lang && <p lang={event.target_lang}>{s.target_text ?? "Terjemahan tidak tersedia"}</p>}
              </li>
            ))}
          </ol>
        </>
      ) : <p className="card">Tidak ada teks yang tersimpan di acara ini.</p>}
      <div className="section">
        <DeleteEvent id={id} from="transkrip" label="Hapus transkrip" warning="Teks asli, terjemahan, dan pertanyaan penonton dihapus permanen. Jatah jam yang sudah terpakai tidak kembali." />
      </div>
    </>
  );
}
