import Link from "next/link";
import { EventHistory, type EndedEvent } from "@/components/event-history";
import { EventStage, NewEventStage, NoPlanStage } from "@/components/stage";
import { getAccount, getOpenings } from "@/lib/data";
import { langPair } from "@/lib/format";
import { serverClient } from "@/lib/supabase/server";
import { EVENT_COLUMNS, KIND_NAME, type EventRow } from "@/lib/types";

export const metadata = { title: "Acara" };

export default async function Page() {
  const account = await getAccount();
  const db = await serverClient();
  const [open, ended] = await Promise.all([
    db.from("events").select(EVENT_COLUMNS).neq("status", "ended").order("created_at", { ascending: false }).limit(50).returns<EventRow[]>(),
    db.from("events").select("id,title,source_lang,target_lang,ended_at,active_seconds").eq("status", "ended").order("ended_at", { ascending: false }).limit(5).returns<EndedEvent[]>(),
  ]);
  if (open.error) throw open.error;
  if (ended.error) throw ended.error;
  const openings = await getOpenings(ended.data.map((e) => e.id));

  // Acara yang sedang berjalan selalu didahulukan, lalu acara yang terakhir dibuat.
  const main = open.data.find((e) => e.status !== "draft") ?? open.data[0];
  const others = open.data.filter((e) => e !== main);

  return (
    <>
      <div className="head">
        <h1>Acara</h1>
        {account.plan && main && <Link className="btn" href="/acara/baru">Buat acara</Link>}
      </div>

      {main ? <EventStage event={main} /> : account.plan ? <NewEventStage /> : <NoPlanStage />}

      {others.length > 0 && (
        <section className="section">
          <h2>Juga siap dimulai</h2>
          <ul className="queue">
            {others.map((e) => (
              <li key={e.id}>
                <div>
                  <h3>{e.title}</h3>
                  <p className="muted">{KIND_NAME[e.kind]}, {langPair(e.source_lang, e.target_lang)}</p>
                </div>
                <Link className="btn plain" href={`/acara/${e.id}`}>Siapkan<span className="sr"> {e.title}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Yang sudah selesai</h2>
          {ended.data.length > 0 && <Link href="/transkrip">Lihat semua transkrip</Link>}
        </div>
        {ended.data.length
          ? <EventHistory events={ended.data} quotes={openings} />
          : <p className="empty">Belum ada acara yang selesai. Kalimat pembuka dan transkripnya muncul di sini setelah acara pertama Anda diakhiri.</p>}
      </section>
    </>
  );
}
