import Link from "next/link";
import { redirect } from "next/navigation";
import { EventHistory, type EndedEvent } from "@/components/event-history";
import { EventStage, NewEventStage, NoPlanStage } from "@/components/stage";
import { getAccount, isAdmin } from "@/lib/data";
import { langPair } from "@/lib/format";
import { serverClient } from "@/lib/supabase/server";
import { EVENT_COLUMNS, type EventRow } from "@/lib/types";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.events);

export default async function Page() {
  // Semua jalan masuk berakhir di sini, jadi admin diteruskan ke halamannya.
  if (await isAdmin()) redirect("/laporan");
  const [account, { lang, t }] = await Promise.all([getAccount(), getUi()]);
  const db = await serverClient();
  const [open, ended] = await Promise.all([
    db.from("events").select(EVENT_COLUMNS).neq("status", "ended").order("created_at", { ascending: false }).limit(50).returns<EventRow[]>(),
    db.from("events").select("id,title,source_lang,target_lang,ended_at,active_seconds").eq("status", "ended").order("ended_at", { ascending: false }).limit(5).returns<EndedEvent[]>(),
  ]);
  if (open.error) throw open.error;
  if (ended.error) throw ended.error;

  // Acara yang sedang berjalan selalu didahulukan, lalu acara yang terakhir dibuat.
  const main = open.data.find((e) => e.status !== "draft") ?? open.data[0];
  const others = open.data.filter((e) => e !== main);

  return (
    <>
      <div className="head">
        <h1>{t.menu.events}</h1>
        {account.plan && main && <Link className="btn" href="/acara/baru">{t.events.create}</Link>}
      </div>

      {main ? <EventStage event={main} /> : account.plan ? <NewEventStage /> : <NoPlanStage />}

      {others.length > 0 && (
        <section className="section">
          <h2>{t.events.ready}</h2>
          <ul className="queue">
            {others.map((e) => (
              <li key={e.id}>
                <div>
                  <h3>{e.title}</h3>
                  <p className="muted">{t.kind[e.kind]}, {langPair(e.source_lang, e.target_lang, lang)}</p>
                </div>
                <Link className="btn plain" href={`/acara/${e.id}`}>{t.events.prepare}<span className="sr"> {e.title}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>{t.events.ended}</h2>
          {ended.data.length > 0 && <Link href="/transkrip">{t.events.all}</Link>}
        </div>
        {ended.data.length
          ? <EventHistory events={ended.data} />
          : <p className="empty">{t.events.empty}</p>}
      </section>
    </>
  );
}
