import Link from "next/link";
import { getAccount } from "@/lib/data";
import { dateText, duration, langPair, timeText } from "@/lib/format";
import { serverClient } from "@/lib/supabase/server";
import { EVENT_COLUMNS, KIND_NAME, type EventRow } from "@/lib/types";

export const metadata = { title: "Acara" };

export default async function Page() {
  const account = await getAccount();
  const db = await serverClient();
  const [open, ended] = await Promise.all([
    db.from("events").select(EVENT_COLUMNS).neq("status", "ended").order("created_at", { ascending: false }).limit(50).returns<EventRow[]>(),
    db.from("events").select(EVENT_COLUMNS).eq("status", "ended").order("ended_at", { ascending: false }).limit(5).returns<EventRow[]>(),
  ]);
  if (open.error) throw open.error;
  if (ended.error) throw ended.error;
  const running = open.data.filter((e) => e.status !== "draft");
  const drafts = open.data.filter((e) => e.status === "draft");

  return (
    <>
      <div className="head">
        <div>
          <h1>Acara</h1>
          <p>Teks langsung dan terjemahan untuk pidato dan presentasi.</p>
        </div>
        <Link className="btn" href={account.plan ? "/acara/baru" : "/langganan"}>{account.plan ? "Buat acara" : "Pilih paket"}</Link>
      </div>

      {!account.plan && <p className="notice warn">Akun Anda belum punya paket. Pilih paket dulu untuk membuat acara.</p>}

      {running.map((e) => (
        <div className="card row" key={e.id}>
          <span className={e.status === "live" ? "tag live" : "tag"}>{e.status === "live" ? "Sedang berlangsung" : "Dijeda"}</span>
          <div>
            <p className="title">{e.title}</p>
            <p className="muted">{langPair(e.source_lang, e.target_lang)}, mulai {timeText(e.started_at!)} WIB</p>
          </div>
          <Link className="btn push" href={`/acara/${e.id}/langsung`}>Buka acara</Link>
        </div>
      ))}

      {drafts.length > 0 && (
        <section className="section">
          <h2>Siap dimulai</h2>
          <div className="stack">
            {drafts.map((e) => (
              <div className="card row" key={e.id}>
                <div>
                  <p className="title">{e.title}</p>
                  <p className="muted">{KIND_NAME[e.kind]}, {langPair(e.source_lang, e.target_lang)}</p>
                </div>
                <Link className="btn plain push" href={`/acara/${e.id}`}>Siapkan</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2>Acara terakhir</h2>
        {ended.data.length ? (
          <>
            <table className="table">
              <thead><tr><th>Acara</th><th>Bahasa</th><th>Tanggal</th><th>Durasi</th><th><span className="sr">Aksi</span></th></tr></thead>
              <tbody>
                {ended.data.map((e) => (
                  <tr key={e.id}>
                    <td>{e.title}</td>
                    <td>{langPair(e.source_lang, e.target_lang)}</td>
                    <td>{dateText(e.ended_at!)}</td>
                    <td>{duration(e.active_seconds)}</td>
                    <td><Link href={`/acara/${e.id}/transkrip`}>Lihat transkrip</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="section"><Link href="/transkrip">Lihat semua transkrip</Link></p>
          </>
        ) : (
          <p className="card">Belum ada acara yang selesai. Transkripnya muncul di sini setelah acara pertama Anda diakhiri.</p>
        )}
      </section>
    </>
  );
}
